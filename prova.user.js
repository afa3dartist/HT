// ==UserScript==
// @name         HT Roadmap - prova
// @description  Prova: pinta una franja verda a Hattrick per saber si l'extensio s'hi executa. No llegeix ni envia res.
// @version      1.0
// @match        *://*.hattrick.org/*
// @run-at       document-end
// @grant        none
// ==/UserScript==
(function () {
  if (window.top !== window.self) return;
  if (document.getElementById('htr-prova')) return;
  var d = document.createElement('div');
  d.id = 'htr-prova';
  d.textContent = '\u2705 Extensi\u00f3 activa \u00b7 HT Roadmap (prova 1.0)';
  d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:2147483647;background:#1e7c4a;color:#fff;font:700 22px/1.3 -apple-system,Helvetica,Arial,sans-serif;text-align:center;padding:14px 10px;box-shadow:0 2px 10px rgba(0,0,0,.4)';
  d.onclick = function () { d.remove(); };
  (document.body || document.documentElement).appendChild(d);
})();
