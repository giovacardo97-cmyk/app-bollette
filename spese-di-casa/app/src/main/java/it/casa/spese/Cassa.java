package it.casa.spese;

import android.app.KeyguardManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.security.SecureRandom;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Cassaforte dei dati dell'app: indirizzo e chiave dello script, cache delle spese e delle bollette, spese da inviare.
 * I valori sono cifrati (AES-GCM) con una chiave casuale dell'app; quella chiave a sua volta è cifrata con una chiave
 * del Keystore di Android che si usa solo subito dopo l'impronta o il codice del telefono. Copiare i file dell'app non basta per leggerli.
 */
class Cassa {
    private static final String ALIAS = "spese_cassa";
    private final Context ctx;
    private final SharedPreferences p;
    private volatile byte[] dati;   // chiave dei dati, in memoria solo mentre l'app è sbloccata

    Cassa(Context c) {
        ctx = c.getApplicationContext();
        p = ctx.getSharedPreferences("cassa", Context.MODE_PRIVATE);
    }

    /** Il telefono ha un blocco schermo (impronta, PIN, sequenza…): solo così la cassaforte ha senso. */
    boolean disponibile() {
        KeyguardManager km = (KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
        return km != null && km.isDeviceSecure();
    }

    boolean aperta() { return dati != null; }

    void chiudi() { dati = null; }

    private SecretKey chiaveTelefono() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(ALIAS)) return (SecretKey) ks.getKey(ALIAS, null);
        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .setUserAuthenticationRequired(true)
                .setInvalidatedByBiometricEnrollment(false);
        if (Build.VERSION.SDK_INT >= 30)
            b.setUserAuthenticationParameters(30, KeyProperties.AUTH_BIOMETRIC_STRONG | KeyProperties.AUTH_DEVICE_CREDENTIAL);
        else
            b.setUserAuthenticationValidityDurationSeconds(30);
        KeyGenerator g = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        g.init(b.build());
        return g.generateKey();
    }

    /**
     * Da chiamare subito dopo l'impronta o il codice. Restituisce "ok", "auth" se il telefono
     * non ha ancora dato il permesso (serve il codice), oppure "errore".
     */
    synchronized String apri() {
        try {
            SecretKey k = chiaveTelefono();
            String w = p.getString("chiave", null);
            if (w == null) {
                byte[] nuova = new byte[32];
                new SecureRandom().nextBytes(nuova);
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.ENCRYPT_MODE, k);
                p.edit().putString("chiave", b64(c.getIV()) + ":" + b64(c.doFinal(nuova))).commit();
                dati = nuova;
            } else {
                String[] x = w.split(":");
                Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
                c.init(Cipher.DECRYPT_MODE, k, new GCMParameterSpec(128, d64(x[0])));
                dati = c.doFinal(d64(x[1]));
            }
            return "ok";
        } catch (android.security.keystore.UserNotAuthenticatedException e) {
            return "auth";
        } catch (android.security.keystore.KeyPermanentlyInvalidatedException e) {
            // il blocco schermo è stato tolto o cambiato del tutto: la vecchia cassaforte non si apre più.
            // Si riparte da vuota (i dati veri stanno nel foglio; indirizzo e chiave vanno reinseriti).
            try { KeyStore ks = KeyStore.getInstance("AndroidKeyStore"); ks.load(null); ks.deleteEntry(ALIAS); } catch (Exception x) { }
            p.edit().clear().commit();
            return "auth";
        } catch (Exception e) {
            return "errore";
        }
    }

    String leggi(String nome) {
        byte[] d = dati;
        String v = p.getString("v_" + nome, null);
        if (d == null || v == null) return "";
        try {
            String[] x = v.split(":");
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(d, "AES"), new GCMParameterSpec(128, d64(x[0])));
            return new String(c.doFinal(d64(x[1])), StandardCharsets.UTF_8);
        } catch (Exception e) {
            return "";
        }
    }

    boolean scrivi(String nome, String valore) {
        byte[] d = dati;
        if (d == null) return false;
        try {
            byte[] iv = new byte[12];
            new SecureRandom().nextBytes(iv);
            Cipher c = Cipher.getInstance("AES/GCM/NoPadding");
            c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(d, "AES"), new GCMParameterSpec(128, iv));
            byte[] out = c.doFinal(valore.getBytes(StandardCharsets.UTF_8));
            return p.edit().putString("v_" + nome, b64(iv) + ":" + b64(out)).commit();
        } catch (Exception e) {
            return false;
        }
    }

    private static String b64(byte[] b) { return Base64.encodeToString(b, Base64.NO_WRAP); }
    private static byte[] d64(String s) { return Base64.decode(s, Base64.NO_WRAP); }
}
