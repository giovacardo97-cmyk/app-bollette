package it.casa.bollette;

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

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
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
        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                return loader.shouldInterceptRequest(r.getUrl());
            }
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
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"application/pdf", "image/*"});
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(Intent.createChooser(i, "Scegli la bolletta"), SCEGLI_FILE);
                } catch (Exception e) {
                    sceltaFile = null;
                    return false;
                }
                return true;
            }
        });
        s.setSupportMultipleWindows(true);
        setContentView(web);
        if (state != null) web.restoreState(state);
        else web.loadUrl("https://appassets.androidplatform.net/assets/index.html");
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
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
        sceltaFile.onReceiveValue(out);
        sceltaFile = null;
    }

    @Override protected void onSaveInstanceState(Bundle out) { super.onSaveInstanceState(out); web.saveState(out); }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("(function(){var o=document.querySelector('.overlay.on');if(o){o.classList.remove('on');return 1}if(location.hash&&location.hash!=='#home'){location.hash='home';return 1}return 0})()",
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
