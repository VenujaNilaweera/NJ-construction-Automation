package com.njconsultants.bms;

import static org.junit.Assert.assertArrayEquals;
import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assert.fail;

import org.json.JSONObject;
import org.junit.Before;
import org.junit.Test;

import java.util.HashMap;
import java.util.Map;

/** Ways around the login on the phone. The lists were made by the PC's own code. */
public class LoginTest {
    private static final String PIN = "482915";
    private final Map<String, String> saved = new HashMap<>();
    private long now = 1000;
    private Login login;

    private Login open() {
        Login l = new Login(new Login.Memory() {
            @Override
            public String get(String name) {
                return saved.get(name);
            }

            @Override
            public void put(String name, String value) {
                saved.put(name, value);
            }
        }, () -> now);
        l.setKey(key(), SERVER);
        return l;
    }

    private static byte[] key() {
        byte[] k = new byte[32];
        java.util.Arrays.fill(k, (byte) 'k');
        return k;
    }

    private void refused(String name, String pin, String message) {
        try {
            login.login(name, pin);
            fail("accepted");
        } catch (Login.Refused e) {
            assertTrue(e.getMessage(), e.getMessage().startsWith(message));
        }
    }

    @Before
    public void start() {
        login = open();
    }

    @Test
    public void withoutAListEverythingIsLocked() {
        login.receive("");
        login.receive("rubbish");
        refused("Venuja", PIN, "No logins");
        assertNull(login.operator(false, "pump"));
    }

    @Test
    public void chosenLockTimeIsUsedAndNeverKeepsTheLogin() throws Exception {
        login.receive(V2);
        assertEquals(5, login.lockMinutes());
        login.setLockMinutes(60);
        login.login("Venuja", PIN);
        now += 59 * 60000L;
        assertNotNull(login.operator(false, "pump"));
        now += 61 * 60000L;  // the 59 minutes above were used, so idling starts again
        assertNull(login.operator(false, "pump"));
        login.login("Venuja", PIN);
        login.setLockMinutes(0);
        now += 30L * 24 * 3600000L;
        assertNotNull(login.operator(false, "pump"));
        login.setLockMinutes(99999);  // refused: stays as it was
        assertEquals(0, login.lockMinutes());
    }

    @Test
    public void pinFromThePcWorksAndTimesOut() throws Exception {
        login.receive(V2);
        refused("Venuja", "482916", "Wrong");
        login.login(" venuja", PIN);
        assertArrayEquals(new String[]{"Venuja", "0"}, login.operator(false, "pump"));
        now += Login.TIMEOUT_MS;
        login.touch();                                           // cannot wake a timed-out login
        assertNull(login.operator(false, "pump"));
        assertArrayEquals(new String[]{"Venuja", "1"}, login.operator(true, "pump"));   // alarm
        assertNull(login.operator(false, "pump"));
        login = open();                                          // app closed and opened: not logged in
        assertNull(login.operator(false, "pump"));
        assertNotNull(login.operator(true, "pump"));
        login.logout();
        assertNull(login.operator(false, "pump"));
        assertArrayEquals(new String[]{Login.NOBODY, "1"}, login.operator(true, "pump"));   // alarm: no login needed
    }

    @Test
    public void closingTheAppGivesNoNewTries() throws Exception {
        login.receive(V2);
        for (int i = 0; i < Login.MAX_FAILURES; i++) {
            login = open();
            refused("Venuja", "000001", "Wrong");
        }
        login = open();
        refused("Venuja", PIN, "Too many");
        now += Login.LOCKED_MS;
        login.login("Venuja", PIN);
    }

    @Test
    public void removedUserIsOutAndAnOldListIsIgnored() throws Exception {
        login.receive(V2);
        login.login("Venuja", PIN);
        login.receive(V3_WITHOUT_VENUJA);
        assertNull(login.operator(false, "pump"));
        login.receive(V2);                                       // someone puts the old list back
        refused("Venuja", PIN, "Wrong");
        login = open();
        refused("Venuja", PIN, "Wrong");
    }

    /** Made by someone who has the connection file, but not the server's stamp. */
    @Test
    public void fakeListIsRefused() throws Exception {
        login.receive(FAKE_OTHER_STAMP);
        login.receive(FAKE_NO_STAMP);
        login.receive(FAKE_CHANGED);
        refused("Thief", PIN, "No logins");
        login.receive(V2);
        login.receive(FAKE_OTHER_STAMP);
        refused("Thief", PIN, "Wrong");
        login.login("Venuja", PIN);
        login.setKey(key(), "");                                 // an old connection file accepts no list
        assertNull(login.operator(false, "pump"));
    }

    @Test
    public void onlyWhatTheAdminTicked() throws Exception {
        login.receive(V2);
        login.login("Guard", "739164");                          // Guard: sees lights, controls lights
        assertNotNull(login.operator(false, "lights"));
        assertNull(login.operator(false, "pump"));
        assertNull(login.operator(false, "valve"));
        assertTrue(login.may("v", "lights"));
        assertFalse(login.may("v", "energy"));
        login.logout();
        assertFalse(login.may("v", "lights"));
    }

    @Test
    public void alarmOpensOnlyStopping() {
        for (PlantModel.Device d : PlantModel.Device.values()) {
            assertFalse(Login.quickAction(d, true, true));
            assertFalse(Login.quickAction(d, false, false));
            assertEquals(d == PlantModel.Device.PUMP || d == PlantModel.Device.VALVE, Login.quickAction(d, false, true));
        }
    }

    /** The phone and the PC must make the same key from the private key. This one is only for the test. */
    @Test
    public void sameKeyAsThePc() throws Exception {
        String pem = "-----BEGIN RSA PRIVATE KEY-----MIICXAIBAAKBgQDKAx4YzT4+rj6HL6Z6gqDKjhUa0+17yjwsagipSlcqd08ElXD+I6bWcUHnYfkQ2O3YytSoYAVdfAJwgUhSv3kLJ1Ef5Zje0DlKvP9IDCgKK4gA3pdc1lP5oxcZcEwZ1e4s3TXs+xWEu0KEpop8yiyHTc5wPYdqIjZvT02louWnCwIDAQABAoGAf/dnmlhxhK1GKMazk8mp54YHsn3rY05hvdTRdcQE4X7AjGvKLwMQjakjEVrLtrNkP7+E5MAmxehndzM+SETIfHpdlaulGToXuOAaDY7qAUkUUZzJhOkkY/k9jVcCL1BedkAp/aRXQSegP5gsBgZutQAwbzyoUn0gZGlcdi1v7wkCQQD03U9kk62tldnR/uU2Falkf2ILfL0n4L+FT0uSNH6uEO4ntOCFhdkKxS4qHQJDmmdIbtf8lZR4N6tLwqrf/PJ1AkEA0zLsu4j8+N+YT3DmsYthh32q6QM3wRbj00rxQNnMPLoJcg9ojyilEUBAbRNXq4vk8N+bhwqXjYaCsCLmIQoDfwJAEbLhZzKpbg+Tw/L5nFQqf0IZ0xy8C2LaVQdrPfEfavN8U1BmniATlQy1joO0QzCo4HpqkC47ogjcD8jNUw1UdQJBAJd4r5a04hIwcxGOvLXbbEB7ncduml8u5okU98B2NGfdWYbnjCsYkIK13T8dn0QWmkUzal1I+Hb1YOeor/pEL0sCQF9KeXqzzLjQHEhwygVJkQawCTRKteOOovL3wlXqbwkjec/6gqsNK0cYBiTsCiFTiyUypw2eqPps1I5AOnueIsM="
                + "-----END RSA PRIVATE KEY-----";
        assertEquals("18c4da37d62653863df92a53e54368259bd5220db42283387b9a1b111bb0fa7e", new java.math.BigInteger(1, Login.shareKey(pem)).toString(16));
    }

    @Test
    public void otherKeyCannotReadTheList() {
        assertNull(Login.unseal(new byte[32], V2));
        JSONObject list = Login.unseal(key(), V2);
        assertNotNull(list);
    }

    // made with Backend/app/services (seal, hash_pin), key = 32 x 'k'
    private static final String V2 = "WT52eOdV64LOUy/ZcGwiH3xkUy73JfPJqeUoXo92G3BkqKaJXYCRe8IlFwO6LHwAagV1jyTKwYr+KitU8PnPrWNR0uv3KXeU8lHhA5+vTivxZAbCb6RlPRyFKBEFJawHbE+w5a8FwRCqZ6qrBcGymtm4xamerZ9IBQoREE5YneLS6qROEhMGLenT9tEBG1QWVvC9TJp6qnon2OAcphWtvVB2/C5p5LZmEeXahg5HRzABTVFk8L3SY2TQBqrsomZnJIQHRY1+7ti9X5P8jcKpwQQjsmRqUcHoAfJBLtWsBQmlSketpY9G9x+7aTsUYW08lqyb/ZWX4jmFjeyU2aeKNn4bz8IzeNdJQT1OJ+6uVbLeTnUWBCozL2c7Ow2zpNJ0FW15rnt7p8pKsGNRs+JLfiViUsLUATRustnsMllElxh2dh8rydVzjmOylotBPYV6+iO7UltswUhLHv0jmFWA2ZfVfY4KNfUbyfxk0sDDr143enTrMU8rAjIhoz5a1UsWi9WyQPESWpMaQGSMfD9qvIoxs0+QnJAip+tNl461Kxvnexy1DOfYsTCrH7xp/n0zzXJW0byq+uuY+zwxF/0/FjuJfIkb4HaOJHRx9+//Rmj5YAoy7eQKsHGaQ9LsgpE4C6W2aqhegKAP4eaZx0kexoQEi608RjpeE5NgOK9Z9258SF6dieSu8gmX58hpv/gIlqj2nvjMS78ohgCBVI0nj0MGTGW07M7sYatOGypcrRf9r0nzmHMvh8ukGC6PK8oggu0=";
    private static final String V3_WITHOUT_VENUJA = "kZslBXOYNsm4xsZ1ruKFzeHTsj57aNh55JmumwHdYwMe+gqKmeEv5DWd0SY0nxDIf907fTCffQTLOtvTBxRxr+5LjGwC7NUfnzXHzxHTckF0/MiU06jQiMMgJXsbmca3BGODkSxFY/Mcp3mRUVlXu3Fqi+fmJPhCCJaK0YPC4le3ujq14ybdN/fuPzqLYj62TU809eGMZRw06k/p1rvr07IOlhwnrrUM0wdwvoCdfNNOAT9JvMkSBKL8cmJ9kVAB7sxFdXhYOOUm8kWyJNPHpabTW5fYdLXcQ5XUOOCbSNv53fl/Ymag1fA5l1do0ZX1oi8SW/cWLMQ2ke9nzs4on2bPTOJtGv3kpyOr9vUFHLDbtlD80yp5SO2XiwQbxNcHW2UhfmnKvl5k+LGPYpkYF2R2NM4QDtSrIYJN/QqTwplKbxu+yFAL3+OVA8sNOJxBQzMgXqci66Ng60CfpeRMYJAMF0CReFBtZzAnejLdyKug7zo5ryNNxbU=";
    private static final String SERVER = "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEfWVmObenJyMPmLZQNPyVBtsAW4tnU1w5FhHigRzwzxxo8RLQO/KcwQavkCxh3tHJ/zknbD2q3TYv49jtbiBw1g==";
    private static final String FAKE_OTHER_STAMP = "aXQBCfECEf1VQByV+dbii5mBMINzBeClKfT+K5FohZk4vhgtnQdAlX52q0Pr3auvplohE1kiuOPL/Mq7YQ+3Obw0cuaugbiNJlYD2Qrtg9qppd3ToOg3AeL7EpQGieqb67RaUz+BiTvxAfSl0hF3rnfuC37eapoPMa+2nmvNChrq0+qLg6HG+H01PzcBTo82wXQzmPdZJpgIkh12wRjfG0GfxioD5HID/XQt6QOoTwJwRewXdAtPAS4YLznQPq9n0hFl6mxla05LuSIBZgmh4yFjSnim0wsPRbN+zhlvubow3W4roUqUU8AGWrp7j5hQGlvTsgMROWncaGZq5xDTSj26UavNmwMtntkYaE2t63rsU7BwHhN7Svn0EMitxUMKzC5VOABg4SQWWSH8GcDSj8dd9Qi0fRYnso426jxq6FLyvmh2UltxK9DerI097d3ZFZo/D3nl578b86p9cS9s1mCvVgtjTVCFyR66PnxJ9D/lzDhtp0Q=";
    private static final String FAKE_NO_STAMP = "kz8uE9+ZgC3KyGbpKmtb9qmHnXPVBFFgkzN9MdXnnCADmPkLdrsgpzIiljri0qgulIC9qqKv4IcnQAy8SqYELvoUrfIyTHH1xyISWf8SjO30UVUMPj+QaS+hyUlfMp0jxB24M41zKDZOYHVkdAnUJfALWvLwv35FUFiTk94UhQ/VKpYs5dVjTqLcCXVPhcPId+EG25MfKW2QnHZunNCCGv9+7mS5KS1oOcPE57RqrLaegb0/GGTe6XSE4H8Hj3pG/6PEVMdmI+h9hEZVDdw3NrloYfx4sUK5PP/H9m/17g==";
    private static final String FAKE_CHANGED = "FyQnfnCZVoXwWVKBPO/L4t0yYiqzH/UHUwA1of/LmFlDraIryea2LY1ZHb6UUZlenbrlwou105Tz+43np/UwejuYWYgCq39LWKmNWFxrTT1IDHsMeYBjsIPhkPbOb//bDs0pD+8GQOgdOfcTBmO4X388/eQ1gS9rs8fbRqeo2Q17oNWeen1tJtQZrzJbp4E02VO9T+7pYznCzUJ+FZHYsfT5lkMWrnP8jqUkRAjaVJ3kzt7d/YERY2ET1DXPF68cWrnq0ezkGhyxzisTA46pTi3m6exwVOTAceEipBJJty5IF+KZ3/rw/uEEZ77d7mzpY/TT0VPt3Jnab1FjwpgdW0/2i3LidheS//Fdh3JzIXSgjRt98m4pVs5O5sx1MfcOR1wftuy6I99PAP6lpAqcCHYbF4EhAlRwBE/HUjfugseVT8If7IEXXgO7M7Tq3bruBcphb9hRidV/A2cZW0QZz/0+RuBswjs9f1OBmfHbzEnBTknOMVg=";
}
