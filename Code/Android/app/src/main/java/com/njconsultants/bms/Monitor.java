package com.njconsultants.bms;

import android.content.Context;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.PowerManager;
import android.os.Build;
import android.os.SystemClock;
import android.provider.Settings;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.text.ParseException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;

/**
 * The one place that talks to AWS. It runs while the app is on screen or the background
 * service is on, raises the notifications and hands the screens their state.
 * All changing fields except `waiting` are used on its single worker thread only.
 */
final class Monitor {

    interface Listener {
        void onState(String json);

        void onMessage(String message);

        /** problem == null: logged in */
        void onLogin(String problem);
    }

    private static final long VISIBLE_MS = 4000;
    private static final long BACKGROUND_MS = 30000;
    private static final long FAST_MS = 1500;
    private static final long FAST_FOR_MS = 15000;
    private static final long COMMAND_TIMEOUT_MS = 15000;
    private static final long COMMAND_TOO_OLD_MS = 5000;
    private static final long LINK_ALARM_AFTER_MS = 120000;
    private static final long REPEAT_TRIP_MS = 30 * 60000L;
    private static final long SAMPLE_EVERY_MS = 30000;

    private static Monitor instance;

    static synchronized Monitor get(Context context) {
        if (instance == null) {
            instance = new Monitor(context.getApplicationContext());
        }
        return instance;
    }

    private final Context context;
    private final Store store;
    private final History history;
    private final Notifier notifier;
    private final Login login;
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();

    private volatile Listener listener;
    private boolean serviceOn;
    private ScheduledFuture<?> next;

    private AwsClient client;
    private String thing = "";
    private PlantModel plant;
    private long receivedAt;          // elapsedRealtime of the last good read
    private long offlineSince = -1;
    private boolean linkAlarmRaised;
    private String linkName = "";
    private boolean catchingUp = true;  // the first read after opening has not finished
    private long tripNoticeAt;
    private String readError;
    private long latencyMs;
    private long lastCommandAt = -FAST_FOR_MS;
    private long lastSampleAt = -SAMPLE_EVERY_MS;
    private String monitorText = "";
    /** Commands the PLC has not taken yet: {value, sentAt}. */
    private final Map<PlantModel.Device, long[]> waiting = new ConcurrentHashMap<>();

    private Monitor(Context context) {
        this.context = context;
        store = new Store(context);
        notifier = new Notifier(context);
        history = new History(context.getApplicationContext());
        login = new Login(store, SystemClock::elapsedRealtime);
        worker.execute(this::connect);
    }

    // ---- called from the activity / service (any thread) --------------------------------

    void setListener(Listener l) {
        listener = l;
        worker.execute(() -> {
            catchingUp = !online();
            push();
            reschedule(0);
        });
    }

    void clearListener(Listener l) {
        if (listener == l) {
            listener = null;
        }
    }

    void setServiceOn(boolean on) {
        worker.execute(() -> {
            serviceOn = on;
            monitorText = "";
            reschedule(0);
        });
    }

    /** The connection file changed. */
    void reconnect() {
        worker.execute(() -> {
            connect();
            catchingUp = true;
            push();
            reschedule(0);
        });
    }

    void setLockMinutes(int minutes) {
        login.setLockMinutes(minutes);
        refresh();
    }

    void refresh() {
        worker.execute(() -> {
            push();
            reschedule(0);
        });
    }

    /** One value for the History screen; empty for someone who may not see history. */
    String series(String key, int hours) {
        try {
            return login.may("v", "history") ? history.series(key, hours, 60).toString() : "{}";
        } catch (JSONException e) {
            return "{}";
        }
    }

    String historyInfo() {
        try {
            return history.info(store.historyLimitMb()).toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    void setHistoryLimit(int mb) {
        worker.execute(() -> {
            store.setHistoryLimitMb(Math.min(Math.max(mb, 5), 500));
            history.keepBelow(store.historyLimitMb());
            push();
        });
    }

    void clearHistory() {
        worker.execute(() -> {
            history.clear();
            push();
        });
    }

    /** The screen was touched. */
    void touch() {
        login.touch();
    }

    void login(String name, String pin) {
        login(name, pin, null);
    }

    /** onRefused runs when the PIN was not accepted (the fingerprint uses it to forget a PIN that was changed). */
    void login(String name, String pin, Runnable onRefused) {
        worker.execute(() -> {
            String problem = null;
            try {
                login.login(name, pin);
            } catch (Login.Refused e) {
                problem = e.getMessage();
                if (onRefused != null) {
                    onRefused.run();
                }
            }
            push();
            Listener l = listener;
            if (l != null) {
                l.onLogin(problem);
            }
        });
    }

    void logout() {
        worker.execute(() -> {
            login.logout();
            push();
        });
    }

    /** "Shut down app": tell the server who did it, for the activity log. Without internet it is not saved. */
    void noteShutDown() {
        worker.execute(() -> {
            if (client == null) {
                return;
            }
            try {
                JSONObject note = new JSONObject().put("u", login.name()).put("d", deviceName())
                        .put("n", Long.toHexString(System.nanoTime() & 0xffffffffL));
                client.publishUpdate(new JSONObject().put("state", new JSONObject().put("reported",
                        new JSONObject().put("app_off", note))).toString());
            } catch (Exception ignored) {
                // shutting down must always work
            }
        });
    }

    /** The name the owner gave this phone, or its model. */
    private String deviceName() {
        String name = Settings.Global.getString(context.getContentResolver(), Settings.Global.DEVICE_NAME);
        if (name == null || name.trim().isEmpty()) {
            name = Build.MANUFACTURER + " " + Build.MODEL;
        }
        return name.length() > 40 ? name.substring(0, 40) : name;
    }

    /** Every command of the app passes here. The login is checked here, not on the screen. */
    void command(String deviceId, boolean on) {
        PlantModel.Device device = PlantModel.Device.byId(deviceId);
        if (device == null) {
            return;
        }
        long asked = SystemClock.elapsedRealtime();
        waiting.put(device, new long[]{on ? 1 : 0, asked});
        worker.execute(() -> {
            if (SystemClock.elapsedRealtime() - asked > COMMAND_TOO_OLD_MS) {
                // The connection was busy. A motor must not start long after the tap.
                waiting.remove(device);
                say("Connection too slow. The command was not sent.");
                push();
                return;
            }
            if (client == null || !online() || plant.commandOf(device) == null) {
                waiting.remove(device);
                say("The building is not connected. Command not sent.");
                push();
                return;
            }
            String[] who = login.operator(Login.quickAction(device, on, plant.pumpTrip), device.right());
            if (who == null) {
                waiting.remove(device);
                say(login.may("c", device.right()) ? "Log in first. The command was not sent." : "Your account may not control the " + device.label + ".");
                push();
                return;
            }
            try {
                JSONObject desired = new JSONObject();
                for (PlantModel.Device d : PlantModel.Device.values()) {
                    desired.put(d.commandKey, JSONObject.NULL);  // never leave an older command waiting
                }
                desired.put(device.commandKey, on ? 1 : 0);
                // Who did it goes into "reported": the PLC does not receive that part.
                JSONObject note = new JSONObject().put("u", who[0]).put("d", deviceName()).put("v", on ? 1 : 0)
                        .put("a", Integer.parseInt(who[1])).put("n", Long.toHexString(System.nanoTime() & 0xffffffffL));
                client.publishUpdate(new JSONObject().put("state", new JSONObject().put("desired", desired)
                        .put("reported", new JSONObject().put("by_" + device.commandKey, note))).toString());
                lastCommandAt = SystemClock.elapsedRealtime();
            } catch (Exception e) {
                waiting.remove(device);
                say("No confirmation from AWS. Check the " + device.label + " before trying again.");
            }
            push();
            reschedule(500);
        });
    }

    void addTask(String title, String date, String time) {
        editTasks(tasks -> tasks.put(new JSONObject().put("id", System.currentTimeMillis())
                .put("title", title).put("date", date).put("time", time)));
    }

    /** done == null deletes the task. */
    void changeTask(String id, Boolean done) {
        editTasks(tasks -> {
            for (int i = 0; i < tasks.length(); i++) {
                JSONObject task = tasks.getJSONObject(i);
                if (String.valueOf(task.getLong("id")).equals(id)) {
                    if (done == null) {
                        tasks.remove(i);
                    } else {
                        task.put("done", (boolean) done);
                    }
                    return;
                }
            }
        });
    }

    private interface TaskEdit {
        void apply(JSONArray tasks) throws JSONException;
    }

    private void editTasks(TaskEdit edit) {
        worker.execute(() -> {
            try {
                JSONArray tasks = store.tasks();
                edit.apply(tasks);
                store.saveTasks(tasks);
            } catch (JSONException ignored) {
                // a damaged list stays as it is
            }
            push();
            reschedule(0);
        });
    }

    // ---- worker thread ----------------------------------------------------------------------

    private void connect() {
        client = null;
        thing = "";
        plant = null;
        login.setKey(null, null);
        waiting.clear();
        offlineSince = -1;
        linkAlarmRaised = false;
        notifier.clearLink();
        JSONObject c = store.connection();
        if (c == null) {
            readError = "Not set up. Import the connection file in Settings.";
            return;
        }
        try {
            client = Store.newClient(c);
            login.setKey(Login.shareKey(c.getString("privateKey")), c.optString("serverKey"));
            thing = c.getString("thing");
            readError = "Connecting…";
        } catch (Exception e) {
            readError = "The connection file is not valid. Import it again in Settings.";
        }
    }

    private void reschedule(long delayMs) {
        if (next != null) {
            next.cancel(false);
            next = null;
        }
        if (listener == null && !serviceOn) {
            return;  // nobody needs data
        }
        next = worker.schedule(this::tick, delayMs, TimeUnit.MILLISECONDS);
    }

    private void tick() {
        try {
            read();
            catchingUp = false;
            settleCommands();
            watchLink();
            checkTasks();
            push();
        } catch (RuntimeException e) {
            readError = "Unexpected error while reading";  // keep monitoring whatever happens
        }
        long now = SystemClock.elapsedRealtime();
        reschedule(now - lastCommandAt < FAST_FOR_MS ? FAST_MS : listener != null ? VISIBLE_MS : BACKGROUND_MS);
    }

    private void read() {
        if (client == null) {
            return;
        }
        long started = SystemClock.elapsedRealtime();
        try {
            PlantModel model = new PlantModel(client.getShadow());
            plant = model;
            login.receive(model.logins);
            receivedAt = SystemClock.elapsedRealtime();
            latencyMs = receivedAt - started;
            readError = null;
        } catch (AwsClient.AwsException e) {
            readError = e.getMessage();
            return;
        } catch (JSONException e) {
            readError = "AWS answered, but there is no plant data. Is the PLC publishing?";
            return;
        } catch (Exception e) {
            readError = "Cannot reach AWS. Check the internet connection.";
            return;
        }
        if (online()) {
            boolean changed = plant.pumpTrip != store.lastPumpTrip();
            if (changed) {
                store.setLastPumpTrip(plant.pumpTrip);
                store.addLog("Water pump trip", plant.pumpTrip);
            }
            // While the pump stays tripped the alert comes back, also when it was swiped away.
            if (changed || (plant.pumpTrip && (tripNoticeAt == 0 || receivedAt - tripNoticeAt >= REPEAT_TRIP_MS))) {
                tripNoticeAt = receivedAt;
                notifier.pumpTrip(plant.pumpTrip);
            }
            levelAlarm("tankLow", 3, "Overhead tank low level", "Overhead tank · low level. Check the water supply.", "The level is back above the minimum.",
                    PlantModel.isLow(plant.tankM(), plant.tankMinM, PlantModel.TANK_HEIGHT_M, store.flag("tankLow")));
            levelAlarm("sumpLow", 4, "Water sump low level", "Water sump · low level. Check the water supply.", "The level is back above the minimum.",
                    PlantModel.isLow(plant.sumpPct(), plant.sumpMinPct, 100, store.flag("sumpLow")));
            sample();
        }
    }

    /** An alarm the phone works out itself started or ended: write it in the log and tell the user, once per change. */
    private void levelAlarm(String flag, int notificationId, String name, String text, String cleared, boolean now) {
        if (now == store.flag(flag)) {
            return;
        }
        store.setFlag(flag, now);
        store.addLog(name, now);
        notifier.alarm(notificationId, name, now ? text : cleared, now);
    }

    /** A command is settled when the PLC reports it, or given up after a while. */
    private void settleCommands() {
        for (Map.Entry<PlantModel.Device, long[]> entry : waiting.entrySet()) {
            PlantModel.Device d = entry.getKey();
            long[] sent = entry.getValue();
            Boolean command = readError == null && plant != null ? plant.commandOf(d) : null;
            if (command != null && command == (sent[0] == 1)) {
                waiting.remove(d, sent);
            } else if (SystemClock.elapsedRealtime() - sent[1] > COMMAND_TIMEOUT_MS) {
                waiting.remove(d, sent);
                say("No answer from the PLC. Check the " + d.label + " before trying again.");
            }
        }
    }

    private boolean phoneOnline() {
        ConnectivityManager manager = context.getSystemService(ConnectivityManager.class);
        Network network = manager.getActiveNetwork();
        NetworkCapabilities c = network == null ? null : manager.getNetworkCapabilities(network);
        return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
    }

    private boolean batteryUnrestricted() {
        return context.getSystemService(PowerManager.class).isIgnoringBatteryOptimizations(context.getPackageName());
    }

    private long ageS() {
        return plant.ageS + (SystemClock.elapsedRealtime() - receivedAt) / 1000;
    }

    private boolean online() {
        return plant != null && ageS() <= PlantModel.STALE_AFTER_S;
    }

    private String problem() {
        if (online()) {
            return null;
        }
        if (client != null && !phoneOnline()) {
            return "This phone has no internet.";
        }
        return readError != null ? readError : "The PLC has stopped sending data.";
    }

    private void watchLink() {
        if (client == null) {
            return;
        }
        long now = SystemClock.elapsedRealtime();
        if (online()) {
            if (linkAlarmRaised) {
                store.addLog(linkName, false);
                notifier.clearLink();
            }
            offlineSince = -1;
            linkAlarmRaised = false;
        } else {
            if (offlineSince < 0) {
                offlineSince = now;
            }
            if (!linkAlarmRaised && now - offlineSince >= LINK_ALARM_AFTER_MS) {
                linkAlarmRaised = true;
                boolean phone = phoneOnline();
                linkName = phone ? "Building data lost" : "Phone offline";
                store.addLog(linkName, true);
                notifier.link(phone ? "No data from the building" : "This phone is offline",
                        "Pump alarms cannot reach you. " + (phone ? problem() : ""));
            }
        }
        if (serviceOn) {
            String text = !online() ? "Waiting for data" : (plant.pumpTrip ? "Pump tripped" : store.flag("tankLow") ? "Tank low" : store.flag("sumpLow") ? "Sump low" : "No alarms")
                    + " at " + new SimpleDateFormat("HH:mm", Locale.US).format(new Date());
            if (!text.equals(monitorText)) {
                monitorText = text;
                notifier.updateMonitoring(text);
            }
        }
    }

    private void checkTasks() {
        try {
            JSONArray tasks = store.tasks();
            boolean changed = false;
            SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US);
            for (int i = 0; i < tasks.length(); i++) {
                JSONObject task = tasks.getJSONObject(i);
                if (task.optBoolean("done") || task.optBoolean("notified")) {
                    continue;
                }
                Date due = format.parse(task.getString("date") + " " + task.getString("time"));
                if (due != null && due.getTime() <= System.currentTimeMillis()) {
                    notifier.reminder(1000 + (int) (task.getLong("id") % 100000),
                            task.getString("title"), task.getString("date") + " · " + task.getString("time"));
                    task.put("notified", true);
                    changed = true;
                }
            }
            if (changed) {
                store.saveTasks(tasks);
            }
        } catch (JSONException | ParseException ignored) {
            // a damaged task is skipped
        }
    }

    private Double sampleKw(int meter) {
        return plant.lost(meter) ? null : (Double) round(plant.kw(meter));
    }

    private void sample() {
        long now = SystemClock.elapsedRealtime();
        if (now - lastSampleAt < SAMPLE_EVERY_MS) {
            return;
        }
        lastSampleAt = now;
        history.add(System.currentTimeMillis(), new Double[]{
                // a lost meter has no value: it is stored as empty
                sampleKw(0), sampleKw(1), sampleKw(2), sampleKw(3), sampleKw(4),
                round(PlantModel.fill(plant.tankRaw) * PlantModel.TANK_HEIGHT_M), (double) plant.waterTotalL},
                store.historyLimitMb());
    }

    private static double round(double v) {
        return Math.round(v * 100) / 100.0;
    }

    /** During a live pump trip the app opens without a login, on the water and alarm screens. */
    private boolean alarmOpen() {
        return online() && plant.pumpTrip;
    }

    private boolean see(String area) {
        return login.may("v", area) || (alarmOpen() && area.equals("water"));
    }

    boolean opened() {
        return login.opened();
    }

    /** Everything the screens show, as one JSON document. */
    private String state() {
        try {
            JSONObject s = new JSONObject()
                    .put("configured", client != null)
                    .put("thing", thing)
                    .put("online", online())
                    .put("phone", phoneOnline())
                    .put("catchingUp", catchingUp)
                    .put("battery", batteryUnrestricted())
                    .put("measuredAt", plant == null ? JSONObject.NULL : System.currentTimeMillis() - ageS() * 1000)
                    .put("cloud", client != null && plant != null && readError == null)
                    .put("problem", problem() == null ? JSONObject.NULL : problem())
                    .put("latencyMs", latencyMs)
                    .put("ageS", plant == null ? JSONObject.NULL : ageS())
                    .put("background", store.backgroundAlerts())
                    .put("notifications", notifier.enabled())
                    .put("theme", store.theme())
                    .put("haptics", store.haptics())
                    .put("lockMin", login.lockMinutes())
                    .put("login", login.state())
                    .put("trip", online() && plant.pumpTrip)
                    .put("log", login.opened() || alarmOpen() ? store.alarmLog() : new JSONArray())
                    .put("tasks", login.may("v", "schedule") ? store.tasks() : new JSONArray());
            if (plant != null && (login.opened() || alarmOpen())) {
                JSONObject devices = new JSONObject();
                for (PlantModel.Device d : PlantModel.Device.values()) {
                    if (!see(d.area())) {
                        continue;
                    }
                    Boolean command = plant.commandOf(d);
                    long[] sent = waiting.get(d);
                    boolean pending = false;
                    if (sent != null) {
                        command = sent[0] == 1;
                        pending = true;
                    }
                    devices.put(d.id, new JSONObject()
                            .put("on", plant.isOn(d))
                            .put("command", command == null ? JSONObject.NULL : command)
                            .put("pending", pending)
                            .put("may", !login.opened() || login.may("c", d.right()) || online() && plant.pumpTrip && !d.right().equals("lights"))
                            .put("free", online() && Login.quickAction(d, command == null || !command, plant.pumpTrip))
                            .put("by", plant.byOf(d) == null ? JSONObject.NULL : plant.byOf(d)));
                }
                double tank = PlantModel.fill(plant.tankRaw);
                double sump = PlantModel.fill(plant.sumpRaw);
                s.put("devices", devices).put("pumpTrip", plant.pumpTrip).put("tankLow", store.flag("tankLow")).put("sumpLow", store.flag("sumpLow"));  // alarms are for everyone
                if (see("energy")) {
                    s.put("meters", plant.meters());
                }
                if (see("water")) {
                    s.put("waterTotal", plant.waterTotalL)
                        .put("tank", new JSONObject().put("fill", tank)
                                .put("metres", tank * PlantModel.TANK_HEIGHT_M).put("label", PlantModel.levelLabel(tank)))
                        .put("sump", new JSONObject().put("fill", sump).put("label", PlantModel.levelLabel(sump)));
                }
            }
            return s.toString();
        } catch (JSONException e) {
            return "{}";
        }
    }

    private void push() {
        Listener l = listener;
        if (l != null) {
            l.onState(state());
        }
    }

    private void say(String message) {
        Listener l = listener;
        if (l != null) {
            l.onMessage(message);
        }
    }
}
