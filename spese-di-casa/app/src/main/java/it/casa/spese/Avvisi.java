package it.casa.spese;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

/** Avvisi locali (bollette in scadenza, il 15 del mese): l'app manda l'elenco, qui si programmano le sveglie. */
public class Avvisi extends BroadcastReceiver {
    static final String CANALE = "avvisi";
    static final int BASE = 1000;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("avvisi", Context.MODE_PRIVATE); }

    /** Salva l'elenco (JSON [{t, titolo, testo}]) e riprogramma tutto. */
    static void salva(Context c, String json) {
        prefs(c).edit().putString("elenco", json).apply();
        programma(c);
    }

    static PendingIntent sveglia(Context c, int i, String titolo, String testo) {
        Intent it = new Intent(c, Avvisi.class).setAction("it.casa.spese.AVVISO." + i);
        if (titolo != null) { it.putExtra("titolo", titolo); it.putExtra("testo", testo); it.putExtra("n", BASE + i); }
        return PendingIntent.getBroadcast(c, BASE + i, it, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    /** Cancella le sveglie di prima e programma quelle ancora nel futuro. */
    static void programma(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        SharedPreferences p = prefs(c);
        int prima = p.getInt("quante", 0);
        for (int i = 0; i < prima; i++) am.cancel(sveglia(c, i, null, null));
        int n = 0;
        try {
            JSONArray a = new JSONArray(p.getString("elenco", "[]"));
            long ora = System.currentTimeMillis();
            for (int i = 0; i < a.length() && n < 30; i++) {
                JSONObject o = a.getJSONObject(i);
                long t = o.getLong("t");
                if (t <= ora) continue;
                PendingIntent pi = sveglia(c, n, o.optString("titolo"), o.optString("testo"));
                if (Build.VERSION.SDK_INT >= 23) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, t, pi);
                else am.set(AlarmManager.RTC_WAKEUP, t, pi);
                n++;
            }
        } catch (Exception e) { }
        p.edit().putInt("quante", n).apply();
    }

    static void canale(Context c) {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || nm.getNotificationChannel(CANALE) != null) return;
        NotificationChannel ch = new NotificationChannel(CANALE, "Bollette e saldo", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Bollette in scadenza e promemoria del 15 del mese");
        nm.createNotificationChannel(ch);
    }

    @Override
    public void onReceive(Context c, Intent intent) {
        String a = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) { programma(c); return; }
        String titolo = intent.getStringExtra("titolo");
        if (titolo == null) return;
        canale(c);
        Intent apri = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pi = PendingIntent.getActivity(c, 7, apri, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        android.app.Notification.Builder b = Build.VERSION.SDK_INT >= 26
                ? new android.app.Notification.Builder(c, CANALE) : new android.app.Notification.Builder(c);
        String testo = intent.getStringExtra("testo");
        b.setSmallIcon(R.drawable.ic_notifica).setContentTitle(titolo).setContentText(testo)
                .setStyle(new android.app.Notification.BigTextStyle().bigText(testo))
                .setColor(0xFF00B386).setContentIntent(pi).setAutoCancel(true);
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        try { if (nm != null) nm.notify(intent.getIntExtra("n", BASE), b.build()); } catch (SecurityException e) { }
    }
}
