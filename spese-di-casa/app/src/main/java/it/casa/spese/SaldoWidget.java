package it.casa.spese;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.widget.RemoteViews;

/** Widget sulla schermata Home: saldo tra Giovi e Simo, totale del mese e tasto + per aggiungere una spesa. */
public class SaldoWidget extends AppWidgetProvider {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("widget", Context.MODE_PRIVATE); }

    static void salva(Context c, String saldo, String mese) {
        prefs(c).edit().putString("saldo", saldo).putString("mese", mese).apply();
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        int[] ids = m.getAppWidgetIds(new ComponentName(c, SaldoWidget.class));
        for (int id : ids) disegna(c, m, id);
    }

    static void disegna(Context c, AppWidgetManager m, int id) {
        SharedPreferences p = prefs(c);
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_saldo);
        v.setTextViewText(R.id.wSaldo, p.getString("saldo", "Apri l'app per vedere il saldo"));
        v.setTextViewText(R.id.wMese, p.getString("mese", ""));
        Intent apri = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.wCorpo, PendingIntent.getActivity(c, 21, apri, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        Intent nuova = new Intent(c, MainActivity.class).setAction("it.casa.spese.AGGIUNGI").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        v.setOnClickPendingIntent(R.id.wPiu, PendingIntent.getActivity(c, 22, nuova, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE));
        m.updateAppWidget(id, v);
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        for (int id : ids) disegna(c, m, id);
    }
}
