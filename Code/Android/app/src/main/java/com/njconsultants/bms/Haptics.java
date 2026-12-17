package com.njconsultants.bms;

import android.content.Context;
import android.os.Build;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

import java.util.HashMap;
import java.util.Map;

/**
 * A different feel for each kind of action, so the hand knows what happened without looking.
 *
 * Each feel is played the best way the phone can:
 *   1. composed from the motor maker's own click / tick / thud pieces (Android 11+, if the phone has them)
 *   2. else the phone's built-in click (Android 10+), for the simple ones
 *   3. else a short timed pattern
 * The phone's own "touch vibration" setting is respected, and Settings in the app can switch it off.
 */
final class Haptics {

    // the primitive pieces (VibrationEffect.Composition), by name
    private static final int CLICK = VibrationEffect.Composition.PRIMITIVE_CLICK;
    private static final int TICK = VibrationEffect.Composition.PRIMITIVE_TICK;
    private static final int LOW_TICK = VibrationEffect.Composition.PRIMITIVE_LOW_TICK;
    private static final int THUD = VibrationEffect.Composition.PRIMITIVE_THUD;
    private static final int RISE = VibrationEffect.Composition.PRIMITIVE_QUICK_RISE;
    private static final int NONE = -1;

    static final class Feel {
        final int[][] pieces;     // {piece, strength %, pause before it in ms}
        final int builtIn;        // VibrationEffect.EFFECT_*, or NONE
        final long[] timings;     // fallback: ms
        final int[] strengths;    // fallback: 0 (pause) to 255

        Feel(int[][] pieces, int builtIn, long[] timings, int[] strengths) {
            this.pieces = pieces;
            this.builtIn = builtIn;
            this.timings = timings;
            this.strengths = strengths;
        }
    }

    static final Map<String, Feel> FEELS = new HashMap<>();

    private static void feel(String name, int builtIn, long[] timings, int[] strengths, int[]... pieces) {
        FEELS.put(name, new Feel(pieces, builtIn, timings, strengths));
    }

    static {
        // moving around
        feel("tap", VibrationEffect.EFFECT_TICK, new long[]{10}, new int[]{70}, new int[]{TICK, 60, 0});
        feel("back", NONE, new long[]{8}, new int[]{45}, new int[]{LOW_TICK, 55, 0});
        feel("select", VibrationEffect.EFFECT_TICK, new long[]{12}, new int[]{100}, new int[]{TICK, 90, 0});
        feel("key", VibrationEffect.EFFECT_TICK, new long[]{6}, new int[]{50}, new int[]{TICK, 35, 0});
        // a switch: ON snaps in (light, then firm), OFF lets go (firm, then soft)
        feel("on", VibrationEffect.EFFECT_CLICK, new long[]{10, 35, 22}, new int[]{80, 0, 220},
                new int[]{TICK, 45, 0}, new int[]{CLICK, 100, 35});
        feel("off", VibrationEffect.EFFECT_CLICK, new long[]{18, 45, 10}, new int[]{170, 0, 60},
                new int[]{CLICK, 65, 0}, new int[]{LOW_TICK, 50, 45});
        // before something important, and the answer to it
        feel("ask", NONE, new long[]{14, 14, 18}, new int[]{40, 90, 150}, new int[]{RISE, 60, 0});
        feel("success", VibrationEffect.EFFECT_DOUBLE_CLICK, new long[]{14, 80, 26}, new int[]{120, 0, 230},
                new int[]{CLICK, 55, 0}, new int[]{CLICK, 100, 90});
        feel("warning", VibrationEffect.EFFECT_DOUBLE_CLICK, new long[]{20, 90, 20}, new int[]{130, 0, 130},
                new int[]{LOW_TICK, 100, 0}, new int[]{LOW_TICK, 100, 100});
        feel("blocked", NONE, new long[]{8, 40, 8}, new int[]{90, 0, 90},
                new int[]{TICK, 50, 0}, new int[]{TICK, 50, 45});
        feel("error", NONE, new long[]{30, 55, 30, 55, 45}, new int[]{230, 0, 230, 0, 255},
                new int[]{CLICK, 100, 0}, new int[]{CLICK, 100, 70}, new int[]{THUD, 100, 70});
        feel("delete", VibrationEffect.EFFECT_HEAVY_CLICK, new long[]{35}, new int[]{220}, new int[]{THUD, 80, 0});
        // a pump trip while the app is open
        feel("alarm", NONE, new long[]{120, 90, 120, 90, 260}, new int[]{255, 0, 255, 0, 255},
                new int[]{THUD, 100, 0}, new int[]{THUD, 100, 160}, new int[]{CLICK, 100, 160}, new int[]{THUD, 100, 90});
    }

    private final Vibrator vibrator;
    private final Store store;

    Haptics(Context context) {
        vibrator = Build.VERSION.SDK_INT >= 31
                ? context.getSystemService(VibratorManager.class).getDefaultVibrator()
                : context.getSystemService(Vibrator.class);
        store = new Store(context);
    }

    void play(String name) {
        Feel f = FEELS.get(name);
        if (f == null || vibrator == null || !vibrator.hasVibrator() || !store.haptics()) {
            return;
        }
        try {
            VibrationEffect effect = effect(f);
            if (Build.VERSION.SDK_INT >= 33) {
                vibrator.vibrate(effect, VibrationAttributes.createForUsage(
                        "alarm".equals(name) ? VibrationAttributes.USAGE_NOTIFICATION : VibrationAttributes.USAGE_TOUCH));
            } else {
                vibrator.vibrate(effect);
            }
        } catch (RuntimeException ignored) {
            // feedback must never break the app
        }
    }

    private VibrationEffect effect(Feel f) {
        if (Build.VERSION.SDK_INT >= 30) {
            int[] needed = new int[f.pieces.length];
            for (int i = 0; i < needed.length; i++) {
                needed[i] = f.pieces[i][0];
            }
            if (vibrator.areAllPrimitivesSupported(needed)) {
                VibrationEffect.Composition composition = VibrationEffect.startComposition();
                for (int[] p : f.pieces) {
                    composition.addPrimitive(p[0], p[1] / 100f, p[2]);
                }
                return composition.compose();
            }
        }
        if (Build.VERSION.SDK_INT >= 29 && f.builtIn != NONE) {
            return VibrationEffect.createPredefined(f.builtIn);
        }
        if (f.timings.length == 1) {
            return VibrationEffect.createOneShot(f.timings[0], f.strengths[0]);
        }
        return VibrationEffect.createWaveform(f.timings, f.strengths, -1);
    }
}
