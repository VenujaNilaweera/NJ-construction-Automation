package com.njconsultants.bms;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.MessageDigest;
import java.security.PublicKey;
import java.security.Signature;
import java.security.interfaces.RSAPrivateKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Arrays;
import java.util.Base64;
import java.util.Locale;

import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.PBEKeySpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Who may switch equipment from this phone. Same rules and same users as the PC (Backend/app/services/accounts.py).
 * The user list comes encrypted through the AWS shadow and carries the server PC's stamp (ECDSA signature).
 * Only the server can make the stamp; this phone has the public half, from its connection file. No list with the
 * right stamp = control stays locked.
 * The app opens after the first login and stays open until someone logs out; the PIN is asked again for control.
 * Alarm notifications always arrive.
 *
 * Time is measured since the phone started, so changing the phone's clock does not help.
 */
final class Login {
    static final long TIMEOUT_MS = 5 * 60000L;  // until the user picks another time (Settings, Appearance)
    static final int MAX_LOCK_MIN = 24 * 60;
    static final int MAX_FAILURES = 5;
    static final long LOCKED_MS = 5 * 60000L;

    /** What must survive closing the app. */
    interface Memory {
        String get(String name);

        void put(String name, String value);
    }

    interface Clock {
        long now();
    }

    static final class Refused extends Exception {
        Refused(String message) {
            super(message);
        }
    }

    private final Memory memory;
    private final Clock clock;
    static final String NOBODY = "No login";

    private byte[] key;
    private PublicKey server;
    private JSONObject list;
    private String user;        // logged in on this phone; also when timed out
    private String userHash;    // a new PIN ends the login
    private long usedAt;
    private boolean timedOut;
    private long lockedUntil;

    Login(Memory memory, Clock clock) {
        this.memory = memory;
        this.clock = clock;
        user = memory.get("loginUser");
        userHash = memory.get("loginHash");
        timedOut = user != null;  // closing the app ends the login
        if (failures() >= MAX_FAILURES) {
            lockedUntil = clock.now() + LOCKED_MS;  // closing the app does not give new tries
        }
    }

    // ---- the user list ---------------------------------------------------------------------

    static byte[] shareKey(String privateKeyPem) throws GeneralSecurityException {
        RSAPrivateKey rsa = (RSAPrivateKey) AwsClient.readPrivateKey(privateKeyPem);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("nj-bms logins v1".getBytes(StandardCharsets.US_ASCII), "HmacSHA256"));
        return mac.doFinal(rsa.getPrivateExponent().toString(16).getBytes(StandardCharsets.US_ASCII));
    }

    static JSONObject unseal(byte[] key, String text) {
        try {
            byte[] data = Base64.getDecoder().decode(text);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(key, "AES"), new GCMParameterSpec(128, data, 0, 12));
            return new JSONObject(new String(cipher.doFinal(data, 12, data.length - 12), StandardCharsets.UTF_8));
        } catch (GeneralSecurityException | JSONException | RuntimeException e) {
            return null;
        }
    }

    /** Decrypt a list and check the server's stamp. null = not from our server. */
    private JSONObject open(String text) {
        JSONObject envelope = unseal(key, text);
        if (envelope == null || server == null) {
            return null;
        }
        try {
            String inside = envelope.getString("list");
            Signature check = Signature.getInstance("SHA256withECDSA");
            check.initVerify(server);
            check.update(inside.getBytes(StandardCharsets.UTF_8));
            return check.verify(Base64.getDecoder().decode(envelope.getString("stamp"))) ? new JSONObject(inside) : null;
        } catch (GeneralSecurityException | JSONException | RuntimeException e) {
            return null;
        }
    }

    /** A new connection file. The list this phone already knows stays in use. */
    synchronized void setKey(byte[] newKey, String serverKey) {
        key = newKey;
        server = null;
        try {
            if (serverKey != null && !serverKey.isEmpty()) {
                server = KeyFactory.getInstance("EC").generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(serverKey)));
            }
        } catch (GeneralSecurityException | RuntimeException e) {
            server = null;  // an old or damaged file: no list is accepted
        }
        String saved = memory.get("logins");
        list = key == null || saved == null ? null : open(saved);
    }

    /** The list from the shadow. A changed, missing or older list is ignored. */
    synchronized void receive(String text) {
        if (key == null || text == null || text.isEmpty() || text.equals(memory.get("logins"))) {
            return;
        }
        JSONObject fresh = open(text);
        if (fresh == null || (list != null && fresh.optString("server").equals(list.optString("server"))
                && fresh.optLong("version") < list.optLong("version"))) {
            return;
        }
        list = fresh;
        memory.put("logins", text);
        JSONObject entry = find(user);
        if (user != null && (entry == null || !entry.optString("h").equals(userHash))) {
            logout();  // removed, or has a new PIN
        }
    }

    private JSONObject find(String name) {
        JSONArray users = list == null ? null : list.optJSONArray("users");
        for (int i = 0; name != null && users != null && i < users.length(); i++) {
            JSONObject u = users.optJSONObject(i);
            if (u != null && u.optString("n").toLowerCase(Locale.ROOT).equals(name.trim().toLowerCase(Locale.ROOT))) {
                return u;
            }
        }
        return null;
    }

    // ---- log in and out ----------------------------------------------------------------------

    private int failures() {
        String saved = memory.get("loginFailures");
        return saved == null ? 0 : Integer.parseInt(saved);
    }

    synchronized void login(String name, String pin) throws Refused {
        if (list == null) {
            throw new Refused("No logins received yet. Create them in the PC app, under Settings, Users.");
        }
        long wait = lockedUntil - clock.now();
        if (wait > 0) {
            throw new Refused("Too many wrong PINs. Try again in " + (wait / 60000 + 1) + " min.");
        }
        JSONObject entry = find(name);
        // Count the try before checking it: closing the app during the check does not give a free one.
        int tries = failures() + 1;
        memory.put("loginFailures", String.valueOf(tries));
        if (entry == null || !pin.matches("[0-9]{6,12}") || !matches(entry, pin)) {
            if (tries >= MAX_FAILURES) {
                lockedUntil = clock.now() + LOCKED_MS;
            }
            throw new Refused("Wrong username or PIN.");
        }
        memory.put("loginFailures", null);
        user = entry.optString("n");
        userHash = entry.optString("h");
        memory.put("loginUser", user);
        memory.put("loginHash", userHash);
        usedAt = clock.now();
        timedOut = false;
    }

    private boolean matches(JSONObject entry, String pin) {
        try {
            byte[] salt = Base64.getDecoder().decode(entry.getString("s"));
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                    .generateSecret(new PBEKeySpec(pin.toCharArray(), salt, list.getInt("iterations"), 256)).getEncoded();
            return MessageDigest.isEqual(hash, Base64.getDecoder().decode(entry.getString("h")));
        } catch (GeneralSecurityException | JSONException | RuntimeException e) {
            return false;
        }
    }

    synchronized void logout() {
        user = null;
        userHash = null;
        timedOut = false;
        memory.put("loginUser", null);
        memory.put("loginHash", null);
    }

    /** Minutes without use before the login locks; 0 = it stays until the user logs out. */
    int lockMinutes() {
        try {
            String saved = memory.get("lockMin");
            int minutes = saved == null ? -1 : Integer.parseInt(saved);
            if (minutes >= 0 && minutes <= MAX_LOCK_MIN) {
                return minutes;
            }
        } catch (NumberFormatException ignored) {
            // a damaged value: the default below
        }
        return (int) (TIMEOUT_MS / 60000L);
    }

    void setLockMinutes(int minutes) {
        if (minutes >= 0 && minutes <= MAX_LOCK_MIN) {
            memory.put("lockMin", String.valueOf(minutes));
        }
    }

    private boolean active() {
        int minutes = lockMinutes();
        if (user != null && !timedOut && minutes > 0 && clock.now() - usedAt >= minutes * 60000L) {
            timedOut = true;
        }
        return user != null && !timedOut && list != null;
    }

    /** The screen was touched. A login that has timed out stays timed out. */
    synchronized void touch() {
        if (active()) {
            usedAt = clock.now();
        }
    }

    // ---- the check ---------------------------------------------------------------------------

    /**
     * Who sends this command: {name, "1" when allowed because of an alarm}, or null = refused.
     * quick: it answers an alarm, so nobody has to log in for it.
     */
    synchronized String[] operator(boolean quick, String item) {
        if (active() && may("c", item)) {
            usedAt = clock.now();
            return new String[]{user, "0"};
        }
        return quick ? new String[]{user == null ? NOBODY : user, "1"} : null;
    }

    /**
     * The same table as the PC. This phone knows one alarm, the pump trip: stop the pump and close the valve.
     * Starting the pump needs the PIN, because someone may be working on the motor.
     */
    static boolean quickAction(PlantModel.Device device, boolean on, boolean pumpTrip) {
        return pumpTrip && !on && Arrays.asList(PlantModel.Device.PUMP, PlantModel.Device.VALVE).contains(device);
    }

    /**
     * What the admin ticked on the PC. kind "v": may see energy, water, lights, history, schedule.
     * kind "c": may control pump, valve, lights. Not in the list = not allowed.
     */
    synchronized boolean may(String kind, String item) {
        JSONObject entry = find(user);
        JSONArray rights = entry == null ? null : entry.optJSONArray(kind);
        for (int i = 0; rights != null && i < rights.length(); i++) {
            if (item.equals(rights.optString(i))) {
                return true;
            }
        }
        return false;
    }

    private JSONArray rights(String kind, String... items) {
        JSONArray found = new JSONArray();
        for (String item : items) {
            if (may(kind, item)) {
                found.put(item);
            }
        }
        return found;
    }

    synchronized String name() {
        return user == null ? NOBODY : user;
    }

    /** Has someone logged in on this phone? Without it the screens get no values. */
    synchronized boolean opened() {
        return user != null;
    }

    synchronized JSONObject state() throws JSONException {
        boolean in = active();
        return new JSONObject().put("ready", list != null)
                .put("user", in ? user : JSONObject.NULL)
                .put("see", rights("v", "energy", "water", "lights", "history", "schedule"))
                .put("control", rights("c", "pump", "valve", "lights"))
                .put("oldFile", server == null)
                .put("lastUser", user == null ? "" : user);
    }
}
