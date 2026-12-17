package com.njconsultants.bms;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.util.HashMap;
import java.util.Map;

/**
 * Turns the shadow document published by the PLC into what the screens show.
 * Same rules as the PC backend (Backend/app): meter registers are x10, power is calculated
 * from V, A and PF, level 875 counts as full until the real sensor range is known.
 */
final class PlantModel {

    /** Equipment the operator can switch, with its shadow keys: command and confirmed state. */
    enum Device {
        PUMP("pump", "water pump", "pc", "pr"),
        VALVE("valve", "garden valve", "vc", "vo"),
        INDOOR("indoor", "indoor lights", "ci", "li"),
        OUTDOOR("outdoor", "outdoor lights", "co", "lo");

        final String id;
        final String label;
        final String commandKey;
        final String stateKey;

        Device(String id, String label, String commandKey, String stateKey) {
            this.id = id;
            this.label = label;
            this.commandKey = commandKey;
            this.stateKey = stateKey;
        }

        /** The name of this device in the permissions: pump, valve or lights. */
        String right() {
            return this == INDOOR || this == OUTDOOR ? "lights" : id;
        }

        /** The screen this device belongs to. */
        String area() {
            return this == INDOOR || this == OUTDOOR ? "lights" : "water";
        }

        static Device byId(String id) {
            for (Device d : values()) {
                if (d.id.equals(id)) {
                    return d;
                }
            }
            return null;
        }
    }

    static final int FULL_RAW = 875;
    static final double TANK_HEIGHT_M = 1.2;
    static final long STALE_AFTER_S = 20;

    private static final String[] IDS = {"ceb", "gen", "ac", "solar", "car"};
    private static final String[] NAMES = {"CEB", "Generator", "AC", "Solar", "Car Charger"};
    private static final int[] FIRST_REGISTER = {0, 4, 8, 12, 8};  // the car charger shows the AC block until it has its own

    final int[] registers = new int[16];
    final long waterTotalL;
    final int tankRaw;
    final int sumpRaw;
    final boolean pumpTrip;
    final int metersOk;      // bit 0 CEB, 1 generator, 2 AC, 3 solar: the PLC reaches that meter (reported.mb)
    final double tankMinM;    // the minimums from the PC's Settings (reported.lim); the PC defaults until they arrive
    final double sumpMinPct;
    final long ageS;  // how old the values were when read
    final String logins;  // the encrypted user list, see Login
    private final Map<Device, JSONObject> by = new HashMap<>();  // who sent the last command
    private final Map<Device, Boolean> on = new HashMap<>();
    private final Map<Device, Boolean> command = new HashMap<>();  // missing = the PLC does not send it

    PlantModel(String shadowJson) throws JSONException {
        JSONObject shadow = new JSONObject(shadowJson);
        JSONObject reported = shadow.getJSONObject("state").getJSONObject("reported");
        JSONArray m = reported.getJSONArray("m");
        if (m.length() != 16) {
            throw new JSONException("expected 16 meter values");
        }
        for (int i = 0; i < 16; i++) {
            registers[i] = m.getInt(i);
        }
        waterTotalL = reported.getLong("wc");
        tankRaw = reported.getInt("tk");
        sumpRaw = reported.getInt("sp");
        pumpTrip = reported.getInt("a_pump") != 0;
        metersOk = reported.optInt("mb", 15) & 15;  // missing = an older PLC program
        JSONArray limits = reported.optJSONArray("lim");
        tankMinM = limits != null && limits.length() == 2 ? limits.optDouble(0, 0.3) : 0.3;
        sumpMinPct = limits != null && limits.length() == 2 ? limits.optDouble(1, 20.0) : 20.0;
        logins = reported.optString("logins");
        JSONObject times = shadow.getJSONObject("metadata").getJSONObject("reported");
        for (Device d : Device.values()) {
            JSONObject note = reported.optJSONObject("by_" + d.commandKey);
            JSONObject time = times.optJSONObject("by_" + d.commandKey);
            if (note != null && time != null && time.optJSONObject("n") != null) {
                by.put(d, new JSONObject().put("user", note.optString("u")).put("device", note.optString("d"))
                        .put("on", note.optInt("v") == 1).put("alarm", note.optInt("a") == 1)
                        .put("at", time.getJSONObject("n").optLong("timestamp") * 1000));
            }
            on.put(d, reported.getInt(d.stateKey) != 0);
            if (reported.has(d.commandKey)) {
                command.put(d, reported.getInt(d.commandKey) != 0);
            }
        }
        // The motor output needs the command, so "pr" without a command is not a running pump.
        if (Boolean.FALSE.equals(command.get(Device.PUMP))) {
            on.put(Device.PUMP, false);
        }
        long measured = shadow.getJSONObject("metadata").getJSONObject("reported")
                .getJSONObject("wc").getLong("timestamp");
        ageS = Math.max(0, shadow.getLong("timestamp") - measured);
    }

    /** Water in the overhead tank, metres. */
    double tankM() {
        return Math.min(Math.max(tankRaw / (double) FULL_RAW, 0), 1) * TANK_HEIGHT_M;
    }

    /** How full the sump is, percent. */
    double sumpPct() {
        return Math.min(Math.max(sumpRaw / (double) FULL_RAW, 0), 1) * 100;
    }

    /** Same rule as the PC: low below the minimum, and clear again a little above it so a rippling surface cannot flicker. */
    static boolean isLow(double level, double minimum, double full, boolean wasLow) {
        return level < (wasLow && minimum > 0 ? minimum + 0.02 * full : minimum);
    }

    boolean isOn(Device d) {
        return Boolean.TRUE.equals(on.get(d));
    }

    /** null = nobody used an app yet */
    JSONObject byOf(Device d) {
        return by.get(d);
    }

    /** null = not known */
    Boolean commandOf(Device d) {
        return command.get(d);
    }

    /** Active power in kW of a three-phase meter. Solar is negative (it supplies). */
    double kw(int meter) {
        int r = FIRST_REGISTER[meter];
        double kw = Math.sqrt(3) * (registers[r] / 10.0) * (registers[r + 1] / 10.0)
                * Math.abs(registers[r + 3] / 10.0) / 1000;  // the PF sign is leading / lagging, not direction
        return IDS[meter].equals("solar") ? -kw : kw;
    }

    /** The PLC lost this meter: its registers hold old values, which must not be shown. */
    boolean lost(int meter) {
        return (metersOk >> (FIRST_REGISTER[meter] / 4) & 1) == 0;  // one link bit per register block
    }

    JSONArray meters() throws JSONException {
        JSONArray list = new JSONArray();
        for (int i = 0; i < IDS.length; i++) {
            if (lost(i)) {
                list.put(new JSONObject().put("id", IDS[i]).put("name", NAMES[i]).put("lost", true));
                continue;
            }
            int r = FIRST_REGISTER[i];
            double volts = registers[r] / 10.0;
            double amps = registers[r + 1] / 10.0;
            list.put(new JSONObject()
                    .put("id", IDS[i])
                    .put("name", NAMES[i])
                    .put("v", volts)
                    .put("a", amps)
                    .put("hz", registers[r + 2] / 10.0)
                    .put("pf", registers[r + 3] / 10.0)
                    .put("kw", kw(i))
                    .put("kva", Math.sqrt(3) * volts * amps / 1000));
        }
        return list;
    }

    static double fill(int raw) {
        return Math.min(1, Math.max(0, raw / (double) FULL_RAW));
    }

    static String levelLabel(double fill) {
        return fill >= 0.7 ? "High level" : fill <= 0.2 ? "Low level" : "Medium level";
    }
}
