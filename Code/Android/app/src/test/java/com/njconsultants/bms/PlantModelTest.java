package com.njconsultants.bms;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertTrue;
import static org.junit.Assume.assumeTrue;

import org.json.JSONException;
import org.json.JSONObject;
import org.junit.Test;

import java.io.File;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;

public class PlantModelTest {

    /** A message the real PLC published on 8 Dec 2026. */
    private static String shadow(String extra, int age) {
        return "{\"state\":{\"reported\":{\"wc\":20,\"tk\":393,\"sp\":875,"
                + "\"m\":[4220,285,500,10,3970,8,522,8,4215,95,500,10,4210,140,500,9],"
                + "\"pr\":1,\"vo\":0,\"li\":0,\"lo\":1,\"a_pump\":0" + extra + "}},"
                + "\"metadata\":{\"reported\":{\"wc\":{\"timestamp\":1000}}},\"timestamp\":" + (1000 + age) + "}";
    }

    @Test
    public void readsTheRealMessage() throws JSONException {
        PlantModel p = new PlantModel(shadow(",\"pc\":1,\"vc\":0,\"ci\":0,\"co\":1", 3));
        assertEquals(3, p.ageS);
        assertEquals(20.831, p.kw(0), 0.001);          // CEB: same result as the PC backend
        assertTrue(p.kw(3) < 0);                        // solar supplies
        assertTrue(p.isOn(PlantModel.Device.PUMP));
        assertTrue(p.isOn(PlantModel.Device.OUTDOOR));
        assertTrue(p.commandOf(PlantModel.Device.OUTDOOR));
        assertEquals(5, p.meters().length());
    }

    @Test
    public void pumpWithoutCommandIsNotRunning() throws JSONException {
        PlantModel p = new PlantModel(shadow(",\"pc\":0,\"vc\":0,\"ci\":0,\"co\":0", 3));
        assertFalse(p.isOn(PlantModel.Device.PUMP));
    }

    @Test
    public void unknownCommandsStayUnknown() throws JSONException {
        assertNull(new PlantModel(shadow("", 3)).commandOf(PlantModel.Device.VALVE));
    }

    @Test(expected = JSONException.class)
    public void incompleteMessageIsRefused() throws JSONException {
        new PlantModel("{\"state\":{\"reported\":{\"welcome\":\"aws-iot\"}}}");
    }

    @Test
    public void levels() {
        assertEquals(1.0, PlantModel.fill(900), 0);
        assertEquals("Low level", PlantModel.levelLabel(PlantModel.fill(0)));
        assertEquals("High level", PlantModel.levelLabel(PlantModel.fill(875)));
    }

    /** Reads the live shadow with the phone's connection file, when that file is on this PC. */
    @Test
    public void liveAwsWithTheConnectionFile() throws Exception {
        File file = new File("../../../AWS/nj-phone.njkey");
        assumeTrue(file.isFile());
        JSONObject c = new JSONObject(new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8));
        AwsClient aws = new AwsClient(c.getString("endpoint"), c.getString("thing"),
                c.getString("certificate"), c.getString("privateKey"));
        PlantModel p = new PlantModel(aws.getShadow());
        System.out.println("live shadow: age " + p.ageS + " s, CEB " + p.kw(0) + " kW, water " + p.waterTotalL
                + " L, commands known " + (p.commandOf(PlantModel.Device.PUMP) != null));
        // An empty command (all nulls) changes nothing; it proves the phone may publish.
        aws.publishUpdate("{\"state\":{\"desired\":{\"pc\":null,\"vc\":null,\"ci\":null,\"co\":null}}}");
    }
}
