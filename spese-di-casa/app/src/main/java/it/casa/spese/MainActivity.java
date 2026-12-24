package it.casa.spese;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.JavascriptInterface;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

public class MainActivity extends Activity {
    private WebView web;
    private android.webkit.ValueCallback<Uri[]> sceltaFile;
    private static final int SCEGLI_FILE = 41;
    private Uri fotoUri;
    private WebView stampa;
    private boolean daWidget, caricata;
    private Cassa cassa;
    private static final int SBLOCCO = 42;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // sicurezza: niente screenshot o registrazioni, anteprima oscurata tra le app aperte
        getWindow().setFlags(android.view.WindowManager.LayoutParams.FLAG_SECURE, android.view.WindowManager.LayoutParams.FLAG_SECURE);
        final WebViewAssetLoader loader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void imposta(final boolean scuro) {
                runOnUiThread(() -> applicaBarre(scuro));
            }
        }, "AndroidTema");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void orizzontale(final boolean si) {
                runOnUiThread(() -> setRequestedOrientation(si
                        ? android.content.pm.ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE
                        : android.content.pm.ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED));
            }
        }, "AndroidSchermo");
        final android.content.Context ctx = getApplicationContext();
        cassa = new Cassa(ctx);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public boolean disponibile() { return cassa.disponibile(); }
            @JavascriptInterface public boolean aperta() { return cassa.aperta(); }
            @JavascriptInterface public void chiudi() { cassa.chiudi(); }
            @JavascriptInterface public String leggi(String nome) { return cassa.leggi(nome); }
            @JavascriptInterface public boolean scrivi(String nome, String valore) { return cassa.scrivi(nome, valore); }
            @JavascriptInterface public void sblocca() { runOnUiThread(() -> chiediSblocco(false)); }
        }, "AndroidCassa");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void programma(String json) { Avvisi.salva(ctx, json); }
        }, "AndroidAvvisi");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void aggiorna(String saldo, String mese) { SaldoWidget.salva(ctx, saldo, mese); }
        }, "AndroidWidget");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface
            public void pdf(final String titolo, final String html) { runOnUiThread(() -> stampaPdf(titolo, html)); }
        }, "AndroidStampa");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
            @Override
            public void onPageFinished(WebView v, String url) { caricata = true; chiamaWidget(); }
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if ("appassets.androidplatform.net".equals(u.getHost())) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception e) { }
                return true;
            }
        });
        web.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override
            public boolean onCreateWindow(WebView v, boolean dialog, boolean user, android.os.Message msg) {
                WebView.HitTestResult h = v.getHitTestResult();
                String url = h != null ? h.getExtra() : null;
                if (url != null) { try { startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url))); } catch (Exception e) { } }
                return false;
            }
            @Override
            public boolean onShowFileChooser(WebView v, android.webkit.ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (sceltaFile != null) sceltaFile.onReceiveValue(null);
                sceltaFile = cb;
                boolean soloFoto = true;
                String[] tipi = params.getAcceptTypes();
                if (tipi == null || tipi.length == 0) soloFoto = false;
                else for (String t : tipi) if (t == null || !t.startsWith("image/")) soloFoto = false;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                if (soloFoto) i.setType("image/*");
                else {
                    i.setType("*/*");
                    i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
                }
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                Intent scelta = Intent.createChooser(i, soloFoto ? "Foto dello scontrino" : "Scegli il file");
                fotoUri = null;
                if (soloFoto) {
                    // per lo scontrino si può anche scattare la foto al momento
                    try {
                        java.io.File dir = new java.io.File(getCacheDir(), "foto");
                        dir.mkdirs();
                        java.io.File f = new java.io.File(dir, "scontrino-" + System.currentTimeMillis() + ".jpg");
                        fotoUri = androidx.core.content.FileProvider.getUriForFile(MainActivity.this, getPackageName() + ".file", f);
                        Intent cam = new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE);
                        cam.putExtra(android.provider.MediaStore.EXTRA_OUTPUT, fotoUri);
                        cam.addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        scelta.putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{cam});
                    } catch (Exception e) { fotoUri = null; }
                }
                try {
                    startActivityForResult(scelta, SCEGLI_FILE);
                } catch (Exception e) {
                    sceltaFile = null;
                    return false;
                }
                return true;
            }
        });
        s.setSupportMultipleWindows(true);
        setContentView(web);
        daWidget = getIntent() != null && "it.casa.spese.AGGIUNGI".equals(getIntent().getAction());
        Avvisi.canale(this);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 5);
        if (state != null) web.restoreState(state);
        else web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    private void js(String codice) { web.evaluateJavascript(codice, null); }

    /** Sblocco: impronta (o codice del telefono) e poi apertura della cassaforte. */
    private void chiediSblocco(boolean soloCodice) {
        if (!cassa.disponibile()) { js("window.sbloccoNativo&&window.sbloccoNativo(false)"); return; }
        if (Build.VERSION.SDK_INT >= 29 && !soloCodice) {
            android.hardware.biometrics.BiometricPrompt.Builder b = new android.hardware.biometrics.BiometricPrompt.Builder(this)
                    .setTitle("Spese di casa")
                    .setSubtitle("Sblocca con l'impronta o con il codice del telefono");
            if (Build.VERSION.SDK_INT >= 30)
                b.setAllowedAuthenticators(android.hardware.biometrics.BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | android.hardware.biometrics.BiometricManager.Authenticators.DEVICE_CREDENTIAL);
            else
                b.setDeviceCredentialAllowed(true);
            try {
                b.build().authenticate(new android.os.CancellationSignal(), getMainExecutor(),
                        new android.hardware.biometrics.BiometricPrompt.AuthenticationCallback() {
                            @Override public void onAuthenticationSucceeded(android.hardware.biometrics.BiometricPrompt.AuthenticationResult r) { dopoSblocco(); }
                            @Override public void onAuthenticationError(int codice, CharSequence msg) { js("window.sbloccoAnnullato&&window.sbloccoAnnullato()"); }
                        });
                return;
            } catch (Exception e) { /* si passa al codice del telefono */ }
        }
        android.app.KeyguardManager km = (android.app.KeyguardManager) getSystemService(KEYGUARD_SERVICE);
        Intent i = km == null ? null : km.createConfirmDeviceCredentialIntent("Spese di casa", "Sblocca con l'impronta o con il codice del telefono");
        if (i == null) { js("window.sbloccoNativo&&window.sbloccoNativo(false)"); return; }
        try { startActivityForResult(i, SBLOCCO); } catch (Exception e) { js("window.sbloccoNativo&&window.sbloccoNativo(false)"); }
    }

    private boolean riprovato;
    private void dopoSblocco() {
        String r = cassa.apri();
        if ("ok".equals(r)) { riprovato = false; js("window.sbloccoNativo&&window.sbloccoNativo(true)"); return; }
        // impronta "debole" che non apre il Keystore: si chiede una volta il codice del telefono
        if ("auth".equals(r) && !riprovato) { riprovato = true; chiediSblocco(true); return; }
        riprovato = false;
        js("window.sbloccoNativo&&window.sbloccoNativo(false)");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == SBLOCCO) {
            if (res == RESULT_OK) dopoSblocco();
            else { riprovato = false; js("window.sbloccoAnnullato&&window.sbloccoAnnullato()"); }
            return;
        }
        if (req != SCEGLI_FILE) { super.onActivityResult(req, res, data); return; }
        if (sceltaFile == null) return;
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            android.content.ClipData clip = data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                out = new Uri[clip.getItemCount()];
                for (int k = 0; k < out.length; k++) out[k] = clip.getItemAt(k).getUri();
            } else if (data.getData() != null) {
                out = new Uri[]{ data.getData() };
            }
        }
        if (out == null && res == RESULT_OK && fotoUri != null) out = new Uri[]{ fotoUri };
        fotoUri = null;
        sceltaFile.onReceiveValue(out);
        sceltaFile = null;
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if ("it.casa.spese.AGGIUNGI".equals(intent.getAction())) { daWidget = true; chiamaWidget(); }
    }

    /** Tasto + del widget: apre il modulo della nuova spesa (dopo il PIN, se serve). */
    private void chiamaWidget() {
        if (!daWidget || !caricata) return;
        daWidget = false;
        web.evaluateJavascript("window.daWidget&&window.daWidget()", null);
    }

    /** PDF di fine anno: la pagina preparata dall'app va al servizio di stampa di Android («Salva come PDF»). */
    private void stampaPdf(final String titolo, String html) {
        stampa = new WebView(this);
        stampa.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView v, String url) {
                android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
                if (pm == null) return;
                pm.print(titolo, v.createPrintDocumentAdapter(titolo),
                        new android.print.PrintAttributes.Builder().setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4).build());
            }
        });
        stampa.loadDataWithBaseURL("https://appassets.androidplatform.net/assets/", html, "text/html", "utf-8", null);
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){return window.indietro?window.indietro():0})()",
            v -> { if (!"1".equals(v)) finish(); });
    }

    private void applicaBarre(boolean scuro) {
        int bg = scuro ? Color.parseColor("#0E0F12") : Color.parseColor("#F2F3F5");
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(bg);
        web.setBackgroundColor(bg);
        View d = getWindow().getDecorView();
        int f = d.getSystemUiVisibility();
        f = scuro ? (f & ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR) : (f | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        if (Build.VERSION.SDK_INT >= 26)
            f = scuro ? (f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR) : (f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        d.setSystemUiVisibility(f);
    }
}
