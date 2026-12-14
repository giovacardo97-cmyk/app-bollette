#!/usr/bin/env python3
"""Crea apps-script/Cruscotto.html (il cruscotto da computer) partendo dall'app Android.

Stessa grafica e stesse funzioni dell'app: cambia solo il modo di parlare col foglio
(google.script.run invece della chiave) e le risorse esterne (logo incorporato, pdf.js da cdnjs).
Uso: python3 tools/cruscotto.py
"""
import base64, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
assets = root / 'app/src/main/assets'
s = (assets / 'index.html').read_text(encoding='utf-8')
logo = 'data:image/webp;base64,' + base64.b64encode((assets / 'logo.webp').read_bytes()).decode()

SHIM = """<script>
window.APP_CONFIG = { url: 'gas://cruscotto', key: 'cruscotto', pin: '' };
window.CRUSCOTTO = true;
(function(){
  const call = req => new Promise((ok, ko) => google.script.run
    .withSuccessHandler(t => ok({ ok: true, json: async () => JSON.parse(t) }))
    .withFailureHandler(ko).cruscotto(req));
  const orig = window.fetch.bind(window);
  window.fetch = (url, opt) => {
    opt = opt || {};
    if (typeof url !== 'string' || url.indexOf('gas://') !== 0) return orig(url, opt);
    if ((opt.method || 'GET') === 'POST') return call({ metodo: 'POST', corpo: JSON.parse(opt.body) });
    const q = {}; new URLSearchParams(url.split('?')[1] || '').forEach((v, k) => { q[k] = v; });
    return call(q);
  };
})();
</script>"""

def rep(a, b, n=None):
    global s
    c = s.count(a)
    assert c and (n is None or c == n), (a, c)
    s = s.replace(a, b)

rep('<script src="config.js"></script>', SHIM, 1)
rep('logo.webp', logo)
rep("'pdfjs/pdf.min.js'", "'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js'", 1)
rep("'pdfjs/pdf.worker.min.js'", "'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'", 1)
rep('</style>', '#setBtn{display:none}\n</style>', 1)
rep("'Le mie bollette · Versione '", "'Le mie bollette · cruscotto · Versione '", 1)
out = root / 'apps-script/Cruscotto.html'
out.write_text(s, encoding='utf-8')
print(out, len(s.encode()), 'byte')
