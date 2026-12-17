package com.njconsultants.bms;

import android.app.Activity;
import android.content.Context;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.os.Build;
import android.os.CancellationSignal;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyPermanentlyInvalidatedException;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.nio.charset.StandardCharsets;
import java.security.KeyStore;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/**
 * Unlock with a fingerprint or face, instead of typing the PIN.
 *
 * The PIN the user typed once is kept encrypted with a key that lives in the phone's secure hardware and can only
 * be used right after a successful fingerprint. A fingerprint therefore only types the same PIN for the person:
 * the PIN is still checked against the list the admin made on the PC, so every right the admin set still applies,
 * and a changed PIN ends it. Adding a new fingerprint to the phone also ends it (the key is destroyed).
 */
final class Fingerprint {
    private static final String KEY = "nj_bms_fingerprint";
    private static final String STORE = "AndroidKeyStore";

    interface Result {
        /** The PIN is now kept for this user. */
        void enrolled();

        /** The fingerprint was accepted: log in with this PIN. */
        void unlocked(String user, String pin);

        /** Nothing happened. An empty message means the user chose the PIN instead. */
        void failed(String message);
    }

    private Fingerprint() {
    }

    /** Can this phone do it now: Android 10 or newer, with a strong fingerprint or face set up? */
    static boolean usable(Context context) {
        if (Build.VERSION.SDK_INT < 29) {
            return false;
        }
        BiometricManager manager = context.getSystemService(BiometricManager.class);
        if (manager == null) {
            return false;
        }
        int answer = Build.VERSION.SDK_INT >= 30
                ? manager.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG)
                : manager.canAuthenticate();
        return answer == BiometricManager.BIOMETRIC_SUCCESS;
    }

    /** The user the fingerprint logs in, or "" when it is not set up. */
    static String user(Store store) {
        String[] saved = store.fingerprint();
        return saved == null ? "" : saved[0];
    }

    static void clear(Store store) {
        store.clearFingerprint();
        try {
            KeyStore keys = KeyStore.getInstance(STORE);
            keys.load(null);
            keys.deleteEntry(KEY);
        } catch (Exception ignored) {
            // nothing to delete
        }
    }

    /** Keep this user's PIN behind the fingerprint. The phone asks for the fingerprint once, to lock it away. */
    static void enrol(Activity activity, Store store, String user, String pin, Result result) {
        try {
            clear(store);
            KeyGenParameterSpec.Builder spec = new KeyGenParameterSpec.Builder(KEY, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                    .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                    .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    .setKeySize(256)
                    .setUserAuthenticationRequired(true)
                    .setInvalidatedByBiometricEnrollment(true);
            if (Build.VERSION.SDK_INT >= 30) {
                spec.setUserAuthenticationParameters(0, KeyProperties.AUTH_BIOMETRIC_STRONG);  // every use needs a fingerprint
            } else {
                spec.setUserAuthenticationValidityDurationSeconds(-1);
            }
            KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, STORE);
            generator.init(spec.build());
            SecretKey key = generator.generateKey();
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            prompt(activity, "Set up fingerprint", cipher, new Step() {
                @Override
                public void done(Cipher used) throws Exception {
                    byte[] locked = used.doFinal(pin.getBytes(StandardCharsets.UTF_8));
                    store.setFingerprint(user, Base64.encodeToString(used.getIV(), Base64.NO_WRAP), Base64.encodeToString(locked, Base64.NO_WRAP));
                    result.enrolled();
                }

                @Override
                public void failed(String message) {
                    clear(store);
                    result.failed(message);
                }
            });
        } catch (Exception e) {
            clear(store);
            result.failed("This phone could not set up the fingerprint");
        }
    }

    /** Ask for the fingerprint and give the PIN back. Anything unexpected ends the set-up, so the PIN is used. */
    static void unlock(Activity activity, Store store, Result result) {
        String[] saved = store.fingerprint();
        if (saved == null) {
            result.failed("");
            return;
        }
        try {
            KeyStore keys = KeyStore.getInstance(STORE);
            keys.load(null);
            SecretKey key = (SecretKey) keys.getKey(KEY, null);
            if (key == null) {
                throw new KeyPermanentlyInvalidatedException();
            }
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(saved[1], Base64.NO_WRAP)));
            prompt(activity, "Log in as " + saved[0], cipher, new Step() {
                @Override
                public void done(Cipher used) throws Exception {
                    String pin = new String(used.doFinal(Base64.decode(saved[2], Base64.NO_WRAP)), StandardCharsets.UTF_8);
                    result.unlocked(saved[0], pin);
                }

                @Override
                public void failed(String message) {
                    result.failed(message);
                }
            });
        } catch (KeyPermanentlyInvalidatedException e) {
            clear(store);  // a new fingerprint was added to the phone
            result.failed("The phone's fingerprints changed. Log in with your PIN and set it up again.");
        } catch (Exception e) {
            clear(store);
            result.failed("The fingerprint could not be used. Log in with your PIN.");
        }
    }

    private interface Step {
        void done(Cipher used) throws Exception;

        void failed(String message);
    }

    private static void prompt(Activity activity, String title, Cipher cipher, Step step) {
        BiometricPrompt.Builder builder = new BiometricPrompt.Builder(activity)
                .setTitle(title)
                .setSubtitle("NJ BMS")
                .setConfirmationRequired(false)
                .setNegativeButton("Use PIN", activity.getMainExecutor(), (dialog, which) -> step.failed(""));
        if (Build.VERSION.SDK_INT >= 30) {
            builder.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG);
        }
        builder.build().authenticate(new BiometricPrompt.CryptoObject(cipher), new CancellationSignal(), activity.getMainExecutor(),
                new BiometricPrompt.AuthenticationCallback() {
                    @Override
                    public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result) {
                        try {
                            step.done(result.getCryptoObject().getCipher());
                        } catch (Exception e) {
                            step.failed("The fingerprint could not be used. Log in with your PIN.");
                        }
                    }

                    @Override
                    public void onAuthenticationError(int code, CharSequence message) {
                        boolean chosen = code == BiometricPrompt.BIOMETRIC_ERROR_USER_CANCELED || code == BiometricPrompt.BIOMETRIC_ERROR_CANCELED;  // "Use PIN" has its own listener
                        step.failed(chosen ? "" : String.valueOf(message));
                    }
                });
    }
}
