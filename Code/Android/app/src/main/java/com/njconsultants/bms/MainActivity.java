package com.njconsultants.bms;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ComponentName;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** One WebView showing the app's own pages (assets). The pages talk to Java through `Android.*`. */
public class MainActivity extends Activity implements Monitor.Listener {
    private static final int PICK_KEY = 1;
    private static final String HOME = "file:///android_asset/index.html";

    private WebView web;
    private FrameLayout root;
    private Store store;
    private Monitor monitor;
    private Haptics haptics;
    private boolean pageReady;
    private String openScreen;
    private String lastState;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        store = new Store(this);
        monitor = Monitor.get(this);
        haptics = new Haptics(this);
        openScreen = getIntent().getStringExtra("screen");

        root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        setContentView(root);
        paintBars(store.theme());
        if (Build.VERSION.SDK_INT >= 30) {
            // Android 15 draws behind the bars: keep the page between them (and above the keyboard).
            root.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets in = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(in.left, in.top, in.right, in.bottom);
                return WindowInsets.CONSUMED;
            });
        }

        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setTextZoom(100);  // the layout is designed for this size
        settings.setAllowContentAccess(false);
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true;  // the app never leaves its own page
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                pageReady = true;
                if (lastState != null) {
                    js("NJ.render(" + lastState + ")");
                }
                monitor.refresh();
                if (openScreen != null) {
                    js("NJ.open(" + JSONObject.quote(openScreen) + ")");
                    openScreen = null;
                }
            }
        });
        web.loadUrl(HOME + "#" + store.theme());

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, 0);
        }
    }

    @Override
    protected void onStart() {
        super.onStart();
        store.setShutDown(false);  // opening the app starts it again
        monitor.setListener(this);
        MonitorService.apply(this);
    }

    @Override
    protected void onStop() {
        monitor.clearListener(this);
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        root.removeView(web);
        web.destroy();
        web = null;
        super.onDestroy();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String screen = intent.getStringExtra("screen");
        if (screen != null) {
            js("NJ.open(" + JSONObject.quote(screen) + ")");
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        monitor.refresh();
    }

    @SuppressWarnings("deprecation")
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.NJ ? NJ.back() : false", handled -> {
            if (!"true".equals(handled)) {
                finish();
            }
        });
    }

    @Override
    public void onState(String json) {
        runOnUiThread(() -> {
            lastState = json;
            js("NJ.render(" + json + ")");
        });
    }

    @Override
    public void onMessage(String message) {
        haptics.play("error");  // Java only sends messages when something did not work
        runOnUiThread(() -> js("NJ.toast(" + JSONObject.quote(message) + ")"));
    }

    @Override
    public void onLogin(String problem) {
        runOnUiThread(() -> js("NJ.loginResult(" + (problem == null ? "null" : JSONObject.quote(problem)) + ")"));
    }

    /** Android calls this for every touch: it keeps the login open. */
    @Override
    public void onUserInteraction() {
        super.onUserInteraction();
        monitor.touch();
    }

    private void js(String code) {
        if (pageReady && web != null) {
            web.evaluateJavascript("window.NJ && " + code, null);
        }
    }

    @SuppressWarnings("deprecation")
    private void paintBars(String theme) {
        int color = Color.parseColor("light".equals(theme) ? "#12296A" : "#151E2E");
        root.setBackgroundColor(color);
        web.setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {  // both bars are dark in both themes: keep light icons
                controller.setSystemBarsAppearance(0, WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                        | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            }
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_KEY || result != RESULT_OK || data == null || data.getData() == null) {
            return;
        }
        try (InputStream in = getContentResolver().openInputStream(data.getData())) {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buffer = new byte[4096];
            for (int n; in != null && out.size() < 100_000 && (n = in.read(buffer)) > 0; ) {
                out.write(buffer, 0, n);
            }
            store.saveConnection(out.toString("UTF-8"));
            monitor.reconnect();
            MonitorService.apply(this);
            js("NJ.imported()");
        } catch (Exception e) {
            onMessage("That is not a valid connection file.");
        }
    }

    private void tryStart(Intent... choices) {
        for (Intent intent : choices) {
            try {
                startActivity(intent);
                return;
            } catch (RuntimeException ignored) {
                // not available on this phone: try the next one
            }
        }
    }

    private Intent appDetails() {
        return new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName()));
    }

    /** What the pages can ask for. The WebView calls these on a background thread. */
    private class Bridge {
        /** No login: anyone holding the phone may stop the app to save its battery. */
        @JavascriptInterface
        public void shutDown() {
            runOnUiThread(() -> {
                monitor.noteShutDown();
                store.setShutDown(true);
                MonitorService.apply(MainActivity.this);  // stops the checks and lets the phone sleep
                finishAndRemoveTask();
            });
        }

        @JavascriptInterface
        public void haptic(String feel) {
            haptics.play(feel);
        }

        @JavascriptInterface
        public void setHaptics(boolean on) {
            store.setHaptics(on);
            haptics.play("on");
            monitor.refresh();
        }

        /** {"available": the phone can do it, "user": who it logs in ("" = not set up)} */
        @JavascriptInterface
        public String bioState() {
            return "{\"available\":" + Fingerprint.usable(MainActivity.this) + ",\"user\":" + JSONObject.quote(Fingerprint.user(store)) + "}";
        }

        /** After a PIN login that worked: keep this PIN behind the fingerprint. */
        @JavascriptInterface
        public void bioEnrol(String name, String pin) {
            runOnUiThread(() -> Fingerprint.enrol(MainActivity.this, store, name, pin, new Fingerprint.Result() {
                @Override
                public void enrolled() {
                    js("NJ.bio('on','')");
                }

                @Override
                public void unlocked(String user, String pin) {
                }

                @Override
                public void failed(String message) {
                    js("NJ.bio('failed'," + JSONObject.quote(message) + ")");
                }
            }));
        }

        /** Ask for the fingerprint and log in. The answer comes through the normal login result. */
        @JavascriptInterface
        public void bioUnlock() {
            runOnUiThread(() -> Fingerprint.unlock(MainActivity.this, store, new Fingerprint.Result() {
                @Override
                public void enrolled() {
                }

                @Override
                public void unlocked(String user, String pin) {
                    // A refused PIN (changed on the PC) is forgotten at once, so it cannot count toward the lock-out again.
                    monitor.login(user, pin, () -> Fingerprint.clear(store));
                }

                @Override
                public void failed(String message) {
                    js("NJ.bio('failed'," + JSONObject.quote(message) + ")");
                }
            }));
        }

        @JavascriptInterface
        public void bioOff() {
            Fingerprint.clear(store);
            runOnUiThread(() -> js("NJ.bio('off','')"));
        }

        @JavascriptInterface
        public void setLock(int minutes) {
            monitor.setLockMinutes(minutes);
        }

        @JavascriptInterface
        public void command(String device, boolean on) {
            monitor.command(device, on);
        }

        @JavascriptInterface
        public void login(String name, String pin) {
            monitor.login(name, pin);
        }

        @JavascriptInterface
        public void logout() {
            monitor.logout();
        }

        @JavascriptInterface
        public void importKey() {
            runOnUiThread(MainActivity.this::pickKey);
        }

        @JavascriptInterface
        public void forgetKey() {
            if (!monitor.opened()) {
                return;  // log in first
            }
            store.forgetConnection();
            monitor.logout();
            monitor.reconnect();
            runOnUiThread(() -> MonitorService.apply(MainActivity.this));
        }

        @JavascriptInterface
        public void setBackground(boolean on) {
            store.setBackgroundAlerts(on);
            runOnUiThread(() -> MonitorService.apply(MainActivity.this));
            monitor.refresh();
        }

        @JavascriptInterface
        public void setTheme(String theme) {
            store.setTheme("light".equals(theme) ? "light" : "dark");
            runOnUiThread(() -> paintBars(store.theme()));
            monitor.refresh();
        }

        @JavascriptInterface
        public void testNotification() {
            new Notifier(MainActivity.this).test();
        }

        @JavascriptInterface
        public void notificationSettings() {
            runOnUiThread(() -> tryStart(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()), appDetails()));
        }

        @JavascriptInterface
        public void batterySettings() {
            runOnUiThread(() -> tryStart(appDetails()));
        }

        /** Xiaomi / Redmi phones need "Autostart" to keep apps running. */
        @JavascriptInterface
        public void autostartSettings() {
            runOnUiThread(() -> tryStart(new Intent().setComponent(new ComponentName("com.miui.securitycenter",
                    "com.miui.permcenter.autostart.AutoStartManagementActivity")), appDetails()));
        }

        @JavascriptInterface
        public String series(String key, int hours) {
            return monitor.series(key, hours);
        }

        @JavascriptInterface
        public String historyInfo() {
            return monitor.historyInfo();
        }

        @JavascriptInterface
        public void setHistoryLimit(int mb) {
            monitor.setHistoryLimit(mb);
        }

        @JavascriptInterface
        public void clearHistory() {
            monitor.clearHistory();
        }

        @JavascriptInterface
        public void addTask(String title, String date, String time) {
            if (!title.trim().isEmpty() && date.matches("\\d{4}-\\d{2}-\\d{2}") && time.matches("\\d{2}:\\d{2}")) {
                monitor.addTask(title.trim(), date, time);
            }
        }

        @JavascriptInterface
        public void setTaskDone(String id, boolean done) {
            monitor.changeTask(id, done);
        }

        @JavascriptInterface
        public void deleteTask(String id) {
            monitor.changeTask(id, null);
        }
    }

    @SuppressWarnings("deprecation")
    private void pickKey() {
        try {
            startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), PICK_KEY);
        } catch (RuntimeException e) {
            onMessage("This phone has no file picker.");
        }
    }
}
