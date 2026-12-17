package com.njconsultants.bms;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * What the app keeps on the phone: the AWS connection (encrypted with a key that never leaves
 * the phone's Keystore), the alarm log, maintenance tasks, the recent trend and the options.
 */
final class Store implements Login.Memory {
    private static final String KEY_ALIAS = "nj-connection";
    private static final int MAX_LOG = 100;

    private final SharedPreferences prefs;

    Store(Context context) {
        prefs = context.getSharedPreferences("nj", Context.MODE_PRIVATE);
        new File(context.getFilesDir(), "trend.json").delete();  // the old 24-hour list, now a real database
    }

    // ---- AWS connection -------------------------------------------------------------------

    private SecretKey phoneKey() throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (!store.containsAlias(KEY_ALIAS)) {
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
            generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
                    KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .build());
            generator.generateKey();
        }
        return (SecretKey) store.getKey(KEY_ALIAS, null);
    }

    /** Check a connection file and keep it. Throws when the address or the key is wrong. */
    void saveConnection(String json) throws Exception {
        JSONObject c = new JSONObject(json);
        newClient(c);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, phoneKey());
        byte[] data = cipher.doFinal(c.toString().getBytes(StandardCharsets.UTF_8));
        prefs.edit()
                .putString("connection", Base64.encodeToString(data, Base64.NO_WRAP))
                .putString("connectionIv", Base64.encodeToString(cipher.getIV(), Base64.NO_WRAP))
                .apply();
    }

    JSONObject connection() {
        String data = prefs.getString("connection", null);
        if (data == null) {
            return null;
        }
        try {
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, phoneKey(),
                    new GCMParameterSpec(128, Base64.decode(prefs.getString("connectionIv", ""), Base64.NO_WRAP)));
            return new JSONObject(new String(cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;  // unreadable: ask for the file again
        }
    }

    boolean hasConnection() {
        return prefs.contains("connection");
    }

    static AwsClient newClient(JSONObject c) throws Exception {
        return new AwsClient(c.getString("endpoint"), c.getString("thing"),
                c.getString("certificate"), c.getString("privateKey"));
    }

    void forgetConnection() {
        prefs.edit().remove("connection").remove("connectionIv").apply();
    }

    // ---- login (the rules are in Login) -------------------------------------------------------

    @Override
    public String get(String name) {
        return prefs.getString(name, null);
    }

    /** commit, not apply: a wrong PIN must be counted even if the app is closed at once. */
    @Override
    public void put(String name, String value) {
        prefs.edit().putString(name, value).commit();
    }

    // ---- options ----------------------------------------------------------------------------

    boolean backgroundAlerts() {
        return prefs.getBoolean("background", true);
    }

    void setBackgroundAlerts(boolean on) {
        prefs.edit().putBoolean("background", on).apply();
    }

    /** "Shut down app" was chosen: nothing runs until the app is opened again, also after a phone restart. */
    boolean shutDown() {
        return prefs.getBoolean("shutDown", false);
    }

    void setShutDown(boolean off) {
        prefs.edit().putBoolean("shutDown", off).commit();
    }

    /** {user, iv, locked PIN} behind the fingerprint, or null. See Fingerprint. */
    String[] fingerprint() {
        String user = prefs.getString("fpUser", null);
        String iv = prefs.getString("fpIv", null);
        String locked = prefs.getString("fpPin", null);
        return user == null || iv == null || locked == null ? null : new String[]{user, iv, locked};
    }

    void setFingerprint(String user, String iv, String locked) {
        prefs.edit().putString("fpUser", user).putString("fpIv", iv).putString("fpPin", locked).commit();
    }

    void clearFingerprint() {
        prefs.edit().remove("fpUser").remove("fpIv").remove("fpPin").commit();
    }

    boolean haptics() {
        return prefs.getBoolean("haptics", true);
    }

    void setHaptics(boolean on) {
        prefs.edit().putBoolean("haptics", on).apply();
    }

    String theme() {
        return prefs.getString("theme", "dark");
    }

    void setTheme(String theme) {
        prefs.edit().putString("theme", theme).apply();
    }

    boolean flag(String name) {
        return prefs.getBoolean(name, false);
    }

    void setFlag(String name, boolean value) {
        prefs.edit().putBoolean(name, value).apply();
    }

    boolean lastPumpTrip() {
        return prefs.getBoolean("pumpTrip", false);
    }

    void setLastPumpTrip(boolean trip) {
        prefs.edit().putBoolean("pumpTrip", trip).apply();
    }

    // ---- lists ------------------------------------------------------------------------------

    private JSONArray list(String name) {
        try {
            return new JSONArray(prefs.getString(name, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    JSONArray alarmLog() {
        return list("log");
    }

    /** Newest first. */
    synchronized void addLog(String name, boolean alarm) {
        try {
            JSONArray old = alarmLog();
            JSONArray log = new JSONArray().put(new JSONObject()
                    .put("t", System.currentTimeMillis()).put("name", name).put("alarm", alarm));
            for (int i = 0; i < Math.min(old.length(), MAX_LOG - 1); i++) {
                log.put(old.get(i));
            }
            prefs.edit().putString("log", log.toString()).apply();
        } catch (JSONException ignored) {
            // cannot happen with these values
        }
    }

    JSONArray tasks() {
        return list("tasks");
    }

    void saveTasks(JSONArray tasks) {
        prefs.edit().putString("tasks", tasks.toString()).apply();
    }

    // ---- how much space the history may use (the readings are in History) ------------------

    int historyLimitMb() {
        return prefs.getInt("historyMb", History.DEFAULT_LIMIT_MB);
    }

    void setHistoryLimitMb(int mb) {
        prefs.edit().putInt("historyMb", mb).apply();
    }
}
