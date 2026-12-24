// ==UserScript==
// @name         HT Roadmap
// @description  Quan obres Hattrick a Safari, llegeix les teves dades (nomes lectura, no canvia res a Hattrick) i les desa al teu repositori privat de GitHub, perque l'app HT Roadmap les rebi sola.
// @version      1.7
// @match        *://*.hattrick.org/*
// @run-at       document-end
// @grant        GM.getValue
// @grant        GM.setValue
// @grant        GM.xmlHttpRequest
// @connect      api.github.com
// ==/UserScript==
(function () {
  'use strict';
  if (window.top !== window.self) return;
  if (!/^www\d*\.hattrick\.org$/.test(location.hostname)) return;
  if (document.getElementById('htr-pill')) return;

  var REPO = 'afa3dartist/ht-dades';            // repositori privat on es desen les dades
  var FILE = 'toc.json';
  var EVERY = 6 * 3600 * 1000;      // com a molt una lectura cada 6 hores
  var WANT = 15 * 60 * 1000;        // v1.4: el llamp de l'app demana una lectura; val durant 15 minuts (temps d'entrar-hi amb contrasenya)
  var RETRY = 15 * 60 * 1000;       // si falla, no es torna a provar fins al cap de 15 minuts
  var API = 'https://api.github.com/repos/' + REPO + '/contents/' + FILE;

  var G = (typeof GM !== 'undefined' && GM && GM.getValue) ? GM : null;
  function getV(k, d) { return G ? Promise.resolve(G.getValue(k, d)).then(function (v) { return v == null ? d : v; }) : Promise.resolve(d); }
  function setV(k, v) { return G ? Promise.resolve(G.setValue(k, v)) : Promise.resolve(); }

  // ---------- petita etiqueta a baix a l'esquerra ----------
  var pill = document.createElement('div');
  pill.id = 'htr-pill';
  // v1.2: Hattrick es veu en mida d'escriptori al mobil i tot queda petit: el retol s'engrandeix en la mateixa proporcio
  var K = Math.max(1, Math.min(3.2, (window.innerWidth || 0) / (screen.width || window.innerWidth || 1)));
  function px(n) { return Math.round(n * K) + 'px'; }
  pill.style.cssText = 'position:fixed;left:' + px(8) + ';bottom:' + px(8) + ';z-index:2147483647;max-width:86vw;background:#1e7c4a;color:#fff;font:600 ' + px(15) + '/1.3 -apple-system,Helvetica,Arial,sans-serif;padding:' + px(9) + ' ' + px(13) + ';border-radius:' + px(22) + ';box-shadow:0 2px 10px rgba(0,0,0,.35);cursor:pointer;transition:opacity .4s';
  var onTap = null, hideT = null;
  pill.addEventListener('click', function () { if (onTap) onTap(); });
  function show(txt, color, tap, hideMs) {
    clearTimeout(hideT);
    pill.textContent = txt; pill.style.background = color || '#1e7c4a'; pill.style.opacity = '1'; pill.style.padding = px(9) + ' ' + px(13); pill.style.fontSize = px(15);
    onTap = tap || null;
    if (!pill.parentNode) (document.body || document.documentElement).appendChild(pill);
    if (hideMs) hideT = setTimeout(idle, hideMs);
  }
  function idle() {            // queda un punt discret; tocar-lo força una lectura
    clearTimeout(hideT);
    pill.textContent = '\u26a1'; pill.style.background = '#1e7c4a'; pill.style.opacity = '.85'; pill.style.padding = px(8) + ' ' + px(12); pill.style.fontSize = px(19);
    onTap = function () { run(true); };
    if (!pill.parentNode) (document.body || document.documentElement).appendChild(pill);
  }

  // ---------- GitHub ----------
  function gh(method, tok, body) {
    var headers = { 'Authorization': 'Bearer ' + tok, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (body) headers['Content-Type'] = 'application/json';
    return fetch(API, { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.text().then(function (t) { return { status: r.status, text: t }; }); })
      .catch(function (e) {
        if (!(G && G.xmlHttpRequest)) throw e;
        return new Promise(function (res, rej) {
          G.xmlHttpRequest({ method: method, url: API, headers: headers, data: body ? JSON.stringify(body) : undefined,
            onload: function (r) { res({ status: r.status, text: r.responseText || '' }); },
            onerror: function () { rej(new Error('sense connexi\u00f3 amb GitHub')); } });
        });
      });
  }
  function ghErr(r) {
    if (r.status === 401) return 'la clau de GitHub no \u00e9s v\u00e0lida o ha caducat';
    if (r.status === 403) return 'la clau no t\u00e9 perm\u00eds d\'escriptura al repositori';
    if (r.status === 404) return 'no trobo el repositori ' + REPO + ' (o la clau no hi t\u00e9 acc\u00e9s)';
    return 'GitHub ha respost ' + r.status;
  }
  async function send(tok, payload) {
    var g = await gh('GET', tok), sha;
    if (g.status === 200) { try { sha = JSON.parse(g.text).sha; } catch (e) {} }
    else if (g.status !== 404) throw Object.assign(new Error(ghErr(g)), { status: g.status });
    var body = { message: 'Lectura de Hattrick', content: btoa(JSON.stringify(payload)) };
    if (sha) body.sha = sha;
    var p = await gh('PUT', tok, body);
    if (p.status !== 200 && p.status !== 201) throw Object.assign(new Error(ghErr(p)), { status: p.status });
  }

  // ---------- lectura de Hattrick (el mateix lector que el marcador «HT -> app») ----------
  async function readHt() {
    const F=async u=>await(await fetch(u,{credentials:'include'})).text(),
    g=async u=>new DOMParser().parseFromString(await F(u),'text/html'),
    T=e=>e?e.textContent.replace(/\s+/g,' ').trim():'',
    N=s=>+String(s).replace(/[^0-9-]/g,''),
    D=s=>{const m=String(s).match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})/);return m?m[3]+'-'+('0'+m[2]).slice(-2)+'-'+('0'+m[1]).slice(-2):''};
    const p=await g('/Club/Players/'),tb=p.querySelector('[id=playersTable] table.tablesorter');
    if(!tb)return null;
    const R=[[...tb.tHead.rows[0].cells].map(c=>c.title)];
    [...tb.tBodies[0].rows].forEach(r=>R.push([...r.cells].map((c,i)=>{const I=c.querySelector('i'),L=I&&I.getAttribute('data-injury-length');return i==0?(c.querySelector('img')||{}).title:i==2?c.getAttribute('data-fullname'):i==5?(I?I.title:''):i==6||i==9?(I?1:''):i==7?(L?(L==String.fromCharCode(8734)?999:L):''):i==8?c.getAttribute('data-sortvalue'):i==10?T(c).split(' ')[0]:i==12||i==13?T(c).replace(/[^0-9.]+/g,''):T(c)})));
    const o={v:3,t:Date.now(),csv:R.map(r=>r.map(v=>'"'+String(v==null?'':v).replace(/"/g,'""')+'"').join(',')).join('\n')},x={};
    let f,s;
    try{f=await g('/Club/Finances/');const t=f.querySelector('[id=mainBody] table');s=await g('/Club/Finances/?reportType=-1');const a=s.querySelectorAll('[id$=ucSeasonSummary_litTotal]'),h=T(s.querySelector('[id=mainBody] h2,[id=mainBody] h3,[id=mainBody] h4')).match(/(\d+)\D*$/);o.fin={cash:N(t.rows[0].cells[1].textContent),res:N(t.rows[1].cells[1].textContent),wk:a[1]?N(a[1].textContent):null,wks:h?+h[1]:0}}catch(e){}
    try{const A=(d,id)=>[...d.querySelectorAll('[id$='+id+'_updRep4] td.right.financeItem')].map(c=>N(c.textContent)),W=k=>({i:A(f,'ctl0'+k+'_ucCurrentFinances_FinanceIncomes'),c:A(f,'ctl0'+k+'_ucCurrentFinances_FinanceCosts')});
    x.fin={cur:W(0),prev:W(1),avg:{i:A(s,'ctl01_ucSeasonSummary_FinanceIncomes'),c:A(s,'ctl01_ucSeasonSummary_FinanceCosts')},g:[...f.querySelectorAll('[id*=ucCurrentFinances_FinanceIncomes] .financeDetailsBox a[href*=matchID]')].map(a=>[N(a.getAttribute('href').match(/matchID=(\d+)/)[1]),N(T(a.closest('tr').cells[1]))])}}catch(e){}
    try{const a=await g('/Club/Stadium/'),r=[...a.querySelector('[id=mainBody] table').rows].map(r=>N(T(r.cells[1])));x.sta={cap:r[2],seats:r.slice(3,7),pot:r[7],maint:r[8]}}catch(e){}
    // v1.7: socis, anim dels socis i ultimes actualitzacions
    try{const q=await g('/Club/Fans/'),M=[["sanguinaris","furiosos","emprenyats","irritats","desmoralitzats","calmats","conformes","satisfets","encantats","feli\u00e7os","ballant als carrers","enviant-te poemes d'amor"],["sanguinarios","furiosos","enfadados","irritados","decepcionados","calmados","satisfechos","contentos","encantados","felices","bailando en las calles","\u00a1ador\u00e1ndote!"],["murderous","furious","angry","irritated","disappointed","calm","content","satisfied","delirious","high on life","dancing in the streets","sending love poems to you"]],rs=[...q.querySelectorAll('[id=mainBody] tr')].map(r=>[...r.cells].map(T)),i=rs.findIndex(r=>r.length>1&&M.some(l=>l.includes(r[r.length-1].toLowerCase())));if(i>0){const w=rs[i][rs[i].length-1].toLowerCase();x.fan={n:N(rs[i-1][rs[i-1].length-1]),m:Math.max(...M.map(l=>l.indexOf(w))),up:rs.filter(r=>r.length>3&&D(r[0])&&/^[+-]?[\d\s]+$/.test(r[2])&&/^[\d\s.]+$/.test(r[3])).map(r=>[D(r[0]),N(r[2]),N(r[3])]).slice(0,10)}}}catch(e){}
    try{const m=await g('/Club/Matches/');x.fx=[...m.querySelectorAll('table.matches-list tr')].filter(r=>r.querySelector('td.date')).map(r=>{const a=r.querySelector('a[href*=matchID]'),i=r.querySelector('img.match-type-svg');return[D(T(r.cells[0])),i?(i.className.match(/match-type-(?!svg)([a-z-]+)/)||[])[1]||'':'',a&&a.innerHTML.trim().indexOf('<strong')==0?1:0,a?N(a.getAttribute('href').match(/matchID=(\d+)/)[1]):0,T(r.cells[3])?1:0]})}catch(e){}
    try{const t=await g('/Club/Transfers/');x.sale=[...t.querySelectorAll('.club-transfer-table a[href*="Player.aspx?playerId="]')].map(a=>{const r=a.closest('tr'),n=r.nextElementSibling,b=r.querySelector('[id$=jsonHighestBid]'),h=r.querySelector('[id$=hidHighestBid]');return[N(a.getAttribute('href').match(/playerId=(\d+)/)[1]),b?N((T(b).match(/[\d ]+/)||[''])[0]):0,h?Math.round(parseFloat(String(h.value).replace(',','.'))||0):0,n?D(T(n)):'']})}catch(e){}
    try{x.est={};for(const[k,n]of[['por',9],['def',3],['cre',8],['ext',5],['pas',7],['ano',4],['pa',2]]){try{const h=await F('/Club/Training/TeamEstimation.aspx?trainingType='+n),m=h.match(/trainingEstimation\s*=\s*(\{.*?\});/s),j=JSON.parse(m[1]);x.est[k]=j.players.filter(q=>q.skillLevel>0).map(q=>[q.playerId,q.skillLevel,q.weeksLeftPrimary,q.weeksLeftSecondary,q.hasPopped?1:0]);x.tr={type:j.trainingType,int:j.trainingLevel,sta:j.trainingLevelStamina,coach:j.trainerLevel,ass:j.assistantTrainerLevel}}catch(e){}}}catch(e){}
    try{const id=(p.documentElement.innerHTML.match(/\/Club\/\?TeamID=(\d+)/i)||[])[1],j=JSON.parse(await F('https://'+location.hostname.replace(/^www/,'m')+'/api/v1/team/trainingCurrent?teamId='+id+'&includeGlobalStats=false&includeTrainedPlayers=true'));
    x.wk={a:j.trainingPeriodStart.slice(0,10),b:j.trainingPeriodEnd.slice(0,10),as:j.assistantTrainerLevels,m:j.matches.map(m=>[m.matchId,m.matchDate.slice(0,10),m.matchType,m.homeTeamId==id?1:0,m.isPlayed?1:0,m.matchPlayers.map(q=>[q.playerId,q.positionId,q.minutesPlayed])])}}catch(e){}
    // v1.6: historial de traspassos (els 25 ultims): id, compra o venda, dia, preu i nom
    try {
      const id = (p.documentElement.innerHTML.match(/\/Club\/\?TeamID=(\d+)/i) || [])[1], t = await g('/Club/Transfers/transfersTeam.aspx?teamId=' + id);
      x.ts = [...t.querySelectorAll('[id=mainBody] table tr')].map(r => {
        const a = r.querySelector('a[href*="playerId=" i]'), k = (r.innerHTML.match(/transfer_(in|out)/i) || [])[1], d = r.innerHTML.match(/TransferDate=(\d{4}-\d{2}-\d{2})/i), c = r.querySelector('td.right');
        return a && k && c ? [N(a.getAttribute('href').match(/playerId=(\d+)/i)[1]), k.toLowerCase(), d ? d[1] : D(T(r.cells[0])), Math.abs(N(T(c))), a.title || T(a)] : null;
      }).filter(Boolean);
    } catch (e) {}
    // v1.3: avatar dels jugadors que encara no tenen dibuix a l'app (un sol cop per jugador; nomes llegeix la seva pagina)
    try {
      const FETS = new Set(['492542441','492890164','489875413','493875337','491954626','490155777','488396866','490337414','491083608','468754298','496752783','470750497','460104240','458398836','501946000','514096088','498639042','446932286','468754283','518612937','510251500','515397092','450399067','502546572','516105032','501290445','503282651','455948730','516758661','515015045','468754297','518318926','444175863']), ids = R.slice(1).map(r => String(r[3])).filter(i => /^\d+$/.test(i) && !FETS.has(i));
      const old = JSON.parse(await getV('av', '{}') || '{}'), av = {};
      for (const id of ids) {
        if (old[id]) { av[id] = old[id]; continue; }
        try {
          const h = await F('/Club/Players/Player.aspx?playerId=' + id);
          const m = h.match(/HT\.FullBodies\.init\((\[.*?\]),\s*"[^"]*",\s*"[^"]*",\s*"[^"]*",\s*(\d+),\s*"[^"]*",\s*\d+,\s*"([^"]*)",\s*(-?\d+),\s*(-?\d+),\s*(-?\d+)\)/);
          const t = h.match(/lt=gentleness(?:&amp;|&)ll=(\d)/);
          if (m) av[id] = { id: +id, L: JSON.parse(m[1]).map(l => [l.url.replace(/^.*\/Img\/Avatar\//, '').replace(/\.png.*$/, ''), l.x, l.y]), body: +m[2], skin: m[3], neck: +m[4], hoff: [+m[5], +m[6]], tr: t ? +t[1] : 2 };
        } catch (e) {}
        await new Promise(r => setTimeout(r, 250));
      }
      await setV('av', JSON.stringify(av));
      x.av = Object.values(av);
    } catch (e) {}
    o.x=x;
    return o;
  }
  async function pack(o) {
    var u = new TextEncoder().encode(JSON.stringify(o)), b = u, z = 'p';
    // v1.1: dins l'extensio de Safari la compressio pot fallar ("Invalid type should be ArrayBuffer"): llavors s'envia sense comprimir
    try {
      if (window.CompressionStream) { b = new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); z = 'z'; }
    } catch (e) { b = u; z = 'p'; }
    var q = ''; for (var i = 0; i < b.length; i++) q += String.fromCharCode(b[i]);
    return z + btoa(q).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  // ---------- clau ----------
  async function askKey() {
    var t = prompt('HT Roadmap \u00b7 enganxa aqu\u00ed la clau de GitHub (comen\u00e7a per github_pat_). Es desa nom\u00e9s dins l\'extensi\u00f3 d\'aquest aparell.');
    t = (t || '').trim();
    if (!t) return;
    await setV('tok', t); await setV('fail', 0);
    run(true);
  }

  // ---------- v1.5: entrar amb la contrasenya que omple l'iPhone ----------
  // No llegeix ni desa mai la contrasenya: nomes mira si Safari ha marcat el camp com a omplert automaticament i llavors prem el boto d'entrar de Hattrick.
  var watchT = null;
  function filled(el) {
    var s = [':autofill', ':-webkit-autofill'];
    for (var i = 0; i < s.length; i++) { try { if (el.matches(s[i])) return true; } catch (e) {} }
    return false;
  }
  function loginBox() {
    var all = document.querySelectorAll('input[type=password]');
    for (var i = 0; i < all.length; i++) {
      var p = all[i]; if (!p.offsetParent) continue;
      for (var b = p.parentElement; b && b !== document.body; b = b.parentElement) {
        var u = b.querySelector('input[autocomplete=username]'), go = b.querySelector('input[id$=butLogin],button[type=submit].primary-button');
        if (u && go) return { u: u, p: p, go: go };
      }
    }
    return null;
  }
  async function loginHelp() {
    var w = +(await getV('want', 0)) || 0, tried = (+(await getV('tried', 0)) || 0) === w, end = w + WANT, since = 0;
    var L = loginBox();
    if (!L) { show('\ud83d\udd11 Entra a Hattrick i les dades es llegiran soles', '#b8791a'); return; }
    show(tried ? '\ud83d\udd11 No s\'ha pogut entrar: fes-ho tu i les dades es llegiran soles' : '\ud83d\udd11 Toca aqu\u00ed per entrar amb la cara', '#b8791a', function () {
      var l = loginBox(); if (l) { l.u.scrollIntoView({ block: 'center' }); l.u.focus(); }
    });
    if (tried) return;          // un sol intent per cada llamp: si la contrasenya no es bona, no s'insisteix
    clearInterval(watchT);
    watchT = setInterval(async function () {
      if (Date.now() > end) { clearInterval(watchT); return; }
      var l = loginBox();
      if (!l || !l.u.value || !filled(l.p)) { since = 0; return; }
      if (!since) { since = Date.now(); return; }
      if (Date.now() - since < 500) return;
      clearInterval(watchT);
      await setV('tried', w);
      show('\u23f3 HT Roadmap: entrant a Hattrick\u2026');
      l.go.click();
    }, 250);
  }

  var busy = false;
  async function run(force) {
    if (busy) return; busy = true;
    var step = '', want = false;
    try {
      if (!G) { show('\u26a0 HT Roadmap: l\'extensi\u00f3 no deixa desar la clau', '#a33'); return; }
      var tok = await getV('tok', '');
      if (!tok) { show('\ud83d\udd11 HT Roadmap: toca per posar la clau', '#b8791a', askKey); return; }
      var now = Date.now(), last = +(await getV('last', 0)) || 0, fail = +(await getV('fail', 0)) || 0;
      want = now - (+(await getV('want', 0)) || 0) < WANT; if (want) force = true;
      if (!force && (now - last < EVERY || now - fail < RETRY)) { idle(); return; }
      show('\u23f3 HT Roadmap: llegint Hattrick\u2026');
      step = 'llegint';
      var o = await readHt();
      if (!o && want) { await loginHelp(); return; }
      if (!o) { await setV('fail', Date.now() - RETRY + 2 * 60 * 1000); idle(); return; }   // sense sessio iniciada: no es fa res (es torna a mirar al cap de 2 min)
      show('\u23f3 HT Roadmap: desant\u2026');
      step = 'preparant';
      var d = await pack(o);
      step = 'desant';
      await send(tok, { v: 1, t: o.t, d: d });
      await setV('last', Date.now()); await setV('fail', 0); await setV('want', 0);
      if (want) show('\u2705 Dades enviades \u00b7 ja pots tornar a l\'app', '#1e7c4a', null, 60000);
      else show('\u2705 HT Roadmap: dades enviades', '#1e7c4a', null, 5000);
    } catch (e) {
      await setV('fail', Date.now()); await setV('want', 0);
      if (e && e.status === 401) show('\ud83d\udd11 HT Roadmap: ' + e.message + ' \u00b7 toca per canviar-la', '#a33', askKey);
      else show('\u26a0 HT Roadmap: ' + (step ? '[' + step + '] ' : '') + (e && e.message || e) + ' \u00b7 toca per tornar-ho a provar', '#a33', function () { run(true); });
    } finally { busy = false; }
  }
  (async function () {
    if (/ht-llegeix/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      await setV('want', Date.now());
    }
    run(false);
  })();
})();
