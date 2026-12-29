/* Diario (#diario): cosa è successo nelle librerie di tutti i profili, a cartoline, un giorno alla volta.
 *
 * Non salva le novità da nessuna parte: ogni salvataggio del sito è un commit su data/ con data, messaggio e profilo
 * ("Visto S1 · E24: Hunter × Hunter [Lukeson76]"), e il diario li legge dalla storia di GitHub.
 * RULES dice quali messaggi diventano una novità; quelli che non riconosce (valori, correzioni, unioni…) non compaiono.
 * Chi cambia il testo di un messaggio di salvataggio deve controllare anche RULES.
 *
 * Giorno senza novità: si apre l'ultimo in cui è successo qualcosa. Le frecce saltano i giorni vuoti.
 * "Mi piace": data/likes.json, comune a tutti: [{ id: "<giorno>|<id profilo>|<novità>", by: [<id profilo>] }]
 */
const Diary = (() => {
  const A = () => window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => A().esc(s ?? '');
  const key = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const fmtH = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
  const LIKES = 'data/likes.json';
  const PAGE = 100;
  const MAX_CACHE = 3000;

  // lista del profilo in cui finisce "+ Alla mia lista"
  const SEC = {
    games: { files: ['games', 'collection', 'backlog', 'upcoming'], one: 'gioco', many: 'giochi', wish: 'vuole giocare a', to: 'backlog', toLabel: 'Da giocare' },
    manga: { files: ['manga'], one: 'fumetto', many: 'fumetti', wish: 'vuole leggere', to: 'manga', toLabel: 'Da comprare' },
    books: { files: ['books', 'books-wishlist'], one: 'libro', many: 'libri', wish: 'vuole leggere', to: 'books-wishlist', toLabel: 'Da comprare' },
    movies: { files: ['movies', 'movies-watchlist', 'movies-owned'], one: 'film', many: 'film', wish: 'vuole vedere', to: 'movies-watchlist', toLabel: 'Da vedere' },
    series: { files: ['series', 'series-watchlist'], one: 'serie', many: 'serie', wish: 'vuole vedere', to: 'series-watchlist', toLabel: 'Da vedere' },
    consoles: { files: ['consoles'], one: 'console', many: 'console' },
  };
  const WHERE = { fumetti: ['lib', 'manga'], manga: ['lib', 'manga'], libreria: ['lib', 'books'], 'libri da comprare': ['todo', 'books'], 'film visti': ['seen', 'movies'],
    'film da vedere': ['todo', 'movies'], 'film in possesso': ['own', 'movies'], serie: ['lib', 'series'], 'serie da vedere': ['todo', 'series'] };

  // tipo di novità: ordine = importanza (se lo stesso titolo ne ha più d'una nel giorno, comanda la prima)
  const KINDS = {
    join: { verb: 'ha creato il suo profilo' },
    plat: { verb: 'ha platinato' },
    finish: { verb: 'ha finito' },
    drop: { verb: 'ha abbandonato' },
    seen: { verb: 'ha visto' },
    read: { verb: 'ha finito di leggere' },
    goalDone: { verb: 'ha raggiunto un obiettivo', extra: 'obiettivo raggiunto' },
    tierShare: { verb: 'ha condiviso la tier list', extra: 'condivisa' },
    start: { verb: 'ha iniziato' },
    resume: { verb: 'ha ripreso' },
    eps: { verb: 'ha visto' },
    vols: { verb: 'ha comprato' },
    volsUpd: { verb: 'ha aggiornato i volumi di' },
    hours: { verb: 'ha giocato a' },
    rank: { verb: 'ha messo in classifica' },
    buy: { verb: 'ha comprato' },
    pre: { verb: 'ha preordinato' },
    console: { verb: 'ha aggiunto la console' },
    own: { verb: 'ha messo in collezione', extra: 'anche in collezione' },
    lib: { verb: 'ha aggiunto' },
    raffica: { verb: 'ha visto' },
    wait: { verb: 'aspetta l\'uscita di', extra: 'tra le uscite' },
    todo: { verb: 'vuole giocare a', extra: 'nella lista delle cose da fare' },
    favEps: { verb: 'ha scelto gli episodi preferiti di' },
    fav: { verb: 'ha un nuovo preferito', extra: '★ tra i preferiti' },
    tier: { verb: 'ha lavorato alla tier list' },
    goals: { verb: 'ha scelto gli obiettivi' },
  };
  const ORDER = Object.keys(KINDS);

  // messaggio (senza "[profilo]") → novità. `undo` = annulla quelle dello stesso titolo nello stesso giorno
  const score = (v) => (v == null || v === '' ? null : Number(v));
  const RULES = [
    [/^Visto S(\d+) · E(\d+): (.+)$/, (m) => ({ k: 'eps', sec: 'series', t: m[3], ep: [+m[1], +m[2]] })],
    [/^Arrivato a S(\d+) · E(\d+): (.+)$/, (m) => ({ k: 'eps', sec: 'series', t: m[3], ep: [+m[1], +m[2]], jump: true })],
    [/^Aggiunto \((.+?)\): (.+)$/, (m) => WHERE[m[1]] && { k: WHERE[m[1]][0], sec: WHERE[m[1]][1], t: m[2] }],
    [/^(Finito|Platinato|Abbandonato)(?: \(voto (\d+)\))?: (.+)$/, (m) => ({ k: { Finito: 'finish', Platinato: 'plat', Abbandonato: 'drop' }[m[1]], sec: 'games', t: m[3], score: score(m[2]) })],
    [/^(Finita|Abbandonata|Vista) \(voto (\d+)\): (.+)$/, (m) => ({ k: { Finita: 'finish', Abbandonata: 'drop', Vista: 'finish' }[m[1]], sec: 'series', t: m[3], score: score(m[2]) })],
    [/^Visto \(voto (\d+)\): (.+)$/, (m) => ({ k: 'seen', sec: 'movies', t: m[2], score: score(m[1]) })],
    [/^Raffica: (\d+) film vist[oi]$/, (m) => ({ k: 'raffica', sec: 'movies', t: 'Raffica di film', n: +m[1] })],
    [/^Iniziato: (.+)$/, (m) => ({ k: 'start', sec: 'games', t: m[1] })],
    [/^Ripreso: (.+)$/, (m) => ({ k: 'resume', sec: 'games', t: m[1] })],
    [/^Iniziata: (.+)$/, (m) => ({ k: 'start', sec: 'series', t: m[1] })],
    [/^Ore aggiornate: (.+)$/, (m) => ({ k: 'hours', sec: 'games', t: m[1] })],
    [/^Aggiunto gioco(?: \(voto (\d+)\))?: (.+)$/, (m) => ({ k: 'rank', sec: 'games', t: m[2], score: score(m[1]) })],
    [/^Aggiunto alla collezione: (.+)$/, (m) => ({ k: 'own', sec: 'games', t: m[1] })],
    [/^(?:Aggiunto al backlog|Dalla collezione al backlog|Dalle uscite al backlog): (.+)$/, (m) => ({ k: 'todo', sec: 'games', t: m[1] })],
    [/^Aggiunta uscita: (.+)$/, (m) => ({ k: 'wait', sec: 'games', t: m[1] })],
    [/^Preordinato: (.+)$/, (m) => ({ k: 'pre', sec: 'games', t: m[1] })],
    [/^Comprat[oi] (\d+) volum[ei]: (.+)$/, (m) => ({ k: 'vols', sec: 'manga', t: m[2], n: +m[1] })],
    [/^Volumi aggiornati: (.+)$/, (m) => ({ k: 'volsUpd', sec: 'manga', t: m[1] })],
    [/^Comprato: (.+)$/, (m) => ({ k: 'buy', sec: null, t: m[1] })],
    [/^Letto: (.+)$/, (m) => ({ k: 'read', sec: 'books', t: m[1] })],
    [/^Aggiunta console: (.+)$/, (m) => ({ k: 'console', sec: 'consoles', t: m[1] })],
    [/^Aggiunto ai preferiti: (.+)$/, (m) => ({ k: 'fav', sec: null, t: m[1] })],
    [/^Episodi preferiti: (.+)$/, (m) => ({ k: 'favEps', sec: 'series', t: m[1] })],
    [/^Tier list condivisa: (.+)$/, (m) => ({ k: 'tierShare', sec: 'tier', t: m[1] })],
    [/^Tier list non più condivisa: (.+)$/, (m) => ({ undo: ['tierShare'], t: m[1] })],
    [/^Tier list: (.+)$/, (m) => ({ k: 'tier', sec: 'tier', t: m[1] })],
    [/^Obiettivi (\d+) \(.+?\): fatto (.+)$/, (m) => ({ k: 'goalDone', sec: null, t: m[2], year: m[1] })],
    [/^Obiettivi (\d+) \(.+?\): tolta la spunta a (.+)$/, (m) => ({ undo: ['goalDone'], t: m[2] })],
    [/^Obiettivi (\d+) \((.+?)\): (?!tolti)(.+)$/, (m) => ({ k: 'goals', sec: 'goals', t: `Obiettivi ${m[1]}`, note: `${m[2]}: ${/^\d+$/.test(m[3]) ? `${m[3]} da finire` : m[3]}` })],
    [/^Tolto dalla collezione: (.+)$/, (m) => ({ undo: ['own'], t: m[1] })],
    [/^Tolto dal backlog: (.+)$/, (m) => ({ undo: ['todo'], t: m[1] })],
    [/^(?:Tolto dai giochi in corso|Dai giochi in corso al backlog): (.+)$/, (m) => ({ undo: ['start', 'resume', 'hours'], t: m[1] })],
    [/^Eliminata uscita: (.+)$/, (m) => ({ undo: ['wait', 'pre', 'buy'], t: m[1] })],
    [/^Da comprare: (.+)$/, (m) => ({ undo: ['pre', 'buy'], t: m[1] })],
    [/^Tolta console: (.+)$/, (m) => ({ undo: ['console'], t: m[1] })],
    [/^Tolto dai preferiti: (.+)$/, (m) => ({ undo: ['fav'], t: m[1] })],
    [/^Da leggere: (.+)$/, (m) => ({ undo: ['read'], t: m[1] })],
    [/^Di nuovo letto: (.+)$/, (m) => ({ redo: ['read'], t: m[1] })], // "Annulla" della spunta: rimette la lettura tolta quel giorno, se c'era
    [/^Tier list eliminata: (.+)$/, (m) => ({ undo: ['tier', 'tierShare'], t: m[1] })],
    [/^Eliminato gioco: (.+)$/, (m) => ({ undo: ['plat', 'finish', 'drop', 'start', 'resume', 'hours', 'rank', 'fav'], t: m[1] })],
    [/^Eliminato: (.+)$/, (m) => ({ undo: ['finish', 'drop', 'seen', 'read', 'start', 'eps', 'vols', 'volsUpd', 'own', 'lib', 'todo', 'buy', 'favEps', 'fav'], t: m[1] })],
  ];
  function parse(msg) {
    let m = msg.match(/^Nuovo profilo: (.+)$/);
    if (m) return { k: 'join', sec: 'join', t: m[1], who: m[1] };
    m = msg.match(/^(.*) \[([^\]]+)\]$/s);
    if (!m) return null;
    for (const [re, fn] of RULES) { const x = m[1].match(re); if (x) { const e = fn(x); return e ? { ...e, who: m[2] } : null; } }
    return null;
  }

  // ---------- storia dei salvataggi (dal più recente) ----------
  const st = { log: null, end: false, repo: null, days: null, users: () => [], day: null, seq: 0, error: null, last: 0, refreshing: null, files: new Map(), likes: null, view: false, shown: null, moving: false, liking: false };
  const repoKey = () => { const c = Storage.getConfig(); return `${c.owner}/${c.repo}@${c.branch || 'main'}`; };
  const cacheKey = () => `tgl-diary-${st.repo}`;
  const dayOf = (ms) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const dayStart = (day) => new Date(`${day}T00:00`).getTime();

  function boot() {
    if (st.repo === repoKey()) return;
    st.repo = repoKey(); st.log = null; st.end = false; st.days = null; st.last = 0; st.likes = null; st.files.clear();
    try { const c = JSON.parse(localStorage.getItem(cacheKey()) || 'null'); if (Array.isArray(c?.log) && c.log.length) { st.log = c.log; st.end = !!c.end; } } catch { /* si rilegge da GitHub */ }
  }
  function setLog(log, end) {
    st.log = log; st.end = end; st.days = null;
    const cut = log.length > MAX_CACHE;
    try { localStorage.setItem(cacheKey(), JSON.stringify({ log: cut ? log.slice(0, MAX_CACHE) : log, end: end && !cut })); } catch { /* memoria piena: si rilegge ogni volta */ }
  }
  // i salvataggi nuovi, fino a ritrovare quelli già in memoria
  function refresh() {
    boot();
    if (!st.refreshing) {
      const { repo } = st;
      st.refreshing = (async () => {
        const known = new Set((st.log || []).map((c) => c[0]));
        const fresh = []; const got = new Set(); let end = false; let met = false; let until = null;
        for (let i = 0; i < 6 && !met; i++) {
          const page = await Storage.commits('data', until, PAGE);
          const add = page.filter((c) => !got.has(c[0]));
          for (const c of add) { if (known.has(c[0])) { met = true; break; } got.add(c[0]); fresh.push(c); }
          if (page.length < PAGE || !add.length) { end = true; break; }
          if (!known.size) break; // prima volta: basta la prima pagina, il resto arriva sfogliando
          until = page[page.length - 1][1];
        }
        if (st.repo !== repo) return;
        st.last = Date.now(); st.error = null;
        if (met) { if (fresh.length) { setLog([...fresh, ...st.log], st.end); st.files.clear(); } } else { setLog(fresh, end); st.files.clear(); }
      })().finally(() => { st.refreshing = null; });
    }
    return st.refreshing;
  }
  async function older() {
    const { repo } = st; const log = st.log;
    const page = await Storage.commits('data', log[log.length - 1][1], PAGE);
    if (st.repo !== repo || st.log !== log) return;
    const known = new Set(log.map((c) => c[0]));
    const add = page.filter((c) => !known.has(c[0]));
    setLog([...log, ...add], page.length < PAGE || !add.length);
  }

  // ---------- novità di un giorno ----------
  function days() {
    if (st.days) return st.days;
    const map = new Map();
    for (const [sha, iso, msg] of st.log || []) {
      const e = parse(msg); if (!e) continue;
      const at = Date.parse(iso); const d = dayOf(at);
      if (!map.has(d)) map.set(d, []);
      map.get(d).push({ ...e, sha, at });
    }
    st.days = map;
    return map;
  }
  const complete = (day) => st.end || (st.log?.length && Date.parse(st.log[st.log.length - 1][1]) < dayStart(day));

  function cards(day) {
    const list = days().get(day); if (!list) return [];
    const byName = new Map(st.users().map((u) => [u.name, u]));
    const events = []; const undone = [];
    for (const e of list.slice().reverse()) { // dal mattino alla sera
      const u = byName.get(e.who); if (!u) continue;
      const same = (x, kinds) => x.u === u && key(x.t) === key(e.t) && kinds.includes(x.k);
      if (e.undo) { for (let i = events.length - 1; i >= 0; i--) if (same(events[i], e.undo)) undone.push(...events.splice(i, 1)); continue; }
      if (e.redo) { const i = undone.findLastIndex((x) => same(x, e.redo)); if (i >= 0) events.push(...undone.splice(i, 1)); continue; }
      events.push({ ...e, u });
    }
    // stesso profilo e stesso titolo: una cartolina sola
    const groups = [];
    for (const e of events) {
      let g = groups.find((x) => x.u === e.u && key(x.t) === key(e.t) && (x.sec === e.sec || !x.sec || !e.sec));
      if (!g) { g = { u: e.u, t: e.t, sec: e.sec, ev: [], at: 0 }; groups.push(g); }
      g.sec = g.sec || e.sec; g.t = e.t; g.ev.push(e); g.at = Math.max(g.at, e.at);
    }
    groups.forEach((g) => {
      g.k = ORDER.find((k) => g.ev.some((e) => e.k === k));
      g.score = g.ev.filter((e) => e.k === g.k && e.score != null).pop()?.score ?? null;
      g.id = `${day}|${g.u.id}|${key(g.t)}`;
    });
    // tante cose uguali insieme (es. 40 giochi in collezione): una cartolina che le riassume
    const out = []; const bulk = new Map();
    groups.forEach((g) => { const b = `${g.u.id}|${g.k}|${g.sec || (g.k === 'buy' ? 'games' : null)}`; if (!bulk.has(b)) bulk.set(b, []); bulk.get(b).push(g); });
    const NO_BULK = ['plat', 'finish', 'eps', 'start', 'tierShare'];
    bulk.forEach((gs, b) => {
      if (gs.length < 4 || NO_BULK.includes(gs[0].k)) { out.push(...gs); return; }
      gs.sort((x, y) => y.at - x.at);
      out.push({ ...gs[0], many: gs, id: `${day}|${b}` });
    });
    return out.sort((x, y) => y.at - x.at);
  }
  const hasNews = (day) => cards(day).length > 0;
  const sorted = () => [...days().keys()].sort().reverse();
  const nextDay = (day) => sorted().filter((d) => d > day && hasNews(d)).pop() || null;
  // il giorno con novità più vicino, da `day` (o prima di `day`) all'indietro; scarica altra storia se serve
  async function findBack(day, strict) {
    for (let i = 0; i < 30; i++) {
      const d = sorted().find((x) => (strict ? x < day : x <= day) && hasNews(x));
      if (d && complete(d)) return d;
      if (st.end || !st.log?.length) return d || null;
      const n = st.log.length; await older();
      if (st.log.length === n && !st.end) return d || null;
    }
    return null;
  }

  // ---------- dettagli e copertine dalle liste dei profili ----------
  function file(u, kind) {
    const path = `${u.dir}/${kind}.json`;
    if (!st.files.has(path)) st.files.set(path, Storage.load(path).then((r) => (Array.isArray(r.data) ? r.data : [])).catch(() => []));
    return st.files.get(path);
  }
  const sameTitle = (kind) => (x) => key(kind === 'consoles' ? x.name : x.title);
  async function lookup(u, sec, title) {
    const secs = SEC[sec] ? [sec] : ['games', 'manga', 'books', 'movies', 'series'].filter((s) => (Array.isArray(u.sections) && u.sections.length ? u.sections : ['games']).includes(s));
    let hit = null;
    for (const s of secs) {
      const files = await Promise.all(SEC[s].files.map((k) => file(u, k)));
      for (let i = 0; i < files.length; i++) {
        const x = files[i].find((it) => sameTitle(SEC[s].files[i])(it) === key(title));
        if (!x) continue;
        const c = x.cover || x.image || '';
        if (!hit) hit = { sec: s, kind: SEC[s].files[i], item: x, cover: c }; else if (!hit.cover && c) hit.cover = c;
      }
      if (hit) return hit;
    }
    return null;
  }
  // i numeri di adesso (ore, volumi) valgono per quel giorno solo se il titolo non è stato più toccato dopo
  // (preferiti, cuori e numerazione degli episodi non cambiano né ore né voto)
  const HARMLESS = /^(?:Aggiunto ai preferiti|Tolto dai preferiti|Episodi preferiti|Numeri degli episodi|Mi piace|Tolto mi piace): /;
  const untouched = (g) => {
    const end = ` ${g.t} [${g.u.name}]`; const last = Math.max(...g.ev.map((e) => e.at));
    return !(st.log || []).some(([, iso, msg]) => msg.endsWith(end) && Date.parse(iso) > last && !HARMLESS.test(msg));
  };

  function describe(g, hit) {
    if (g.many) {
      const n = g.many.length; const s = SEC[g.sec] || SEC.games; const known = g.k === 'fav' || g.k === 'goalDone' ? null : s;
      const names = g.many.slice(0, 3).map((x) => x.t);
      return { verb: g.k === 'fav' ? 'ha scelto' : g.k === 'goalDone' ? 'ha raggiunto' : g.k === 'todo' ? s.wish : KINDS[g.k].verb,
        title: g.k === 'fav' ? `${n} preferiti` : g.k === 'goalDone' ? `${n} obiettivi` : `${n} ${g.k === 'tier' ? 'tier list' : (known || s).many}`,
        sub: `${names.join(', ')}${n > 3 ? ` e ${n - 3 === 1 ? 'un altro' : `altri ${n - 3}`}` : ''}` };
    }
    const it = hit?.item;
    // con epAbs chi guarda conta gli episodi dall'inizio della serie: i messaggi hanno sempre il numero della stagione
    const ep = ([s, e]) => `S${s} · E${it?.epAbs && Array.isArray(it.seasons) && s - 1 <= it.seasons.length ? it.seasons.slice(0, s - 1).reduce((a, b) => a + b, e) : e}`;
    const live = it && untouched(g); const sub = []; let { verb } = KINDS[g.k]; let title = g.t; let sc = g.score;
    const has = (k) => g.ev.some((e) => e.k === k);
    const sum = (k) => g.ev.filter((e) => e.k === k).reduce((a, e) => a + (e.n || 0), 0);
    if (g.k === 'todo') verb = SEC[g.sec]?.wish || verb;
    if (g.k === 'join') title = 'Nuovo profilo';
    if (g.k === 'raffica') { const n = sum('raffica'); title = `${n} film`; sub.push('Con la raffica'); }
    if (g.k === 'goals') sub.push(...new Map(g.ev.map((e) => [e.note.split(':')[0], e.note])).values());
    if (g.k === 'goalDone') sub.push(`Obiettivi ${g.ev[0].year}`);
    if (g.sec === 'consoles' && it?.model) sub.push(it.model);
    if (g.sec === 'games' && it?.console) sub.push(it.console);
    if ((g.sec === 'books' || g.sec === 'manga') && it?.author) sub.push(it.author);
    if (g.sec === 'movies' && it?.year) sub.push(String(it.year));
    if (['start', 'resume', 'hours', 'finish', 'plat', 'drop'].includes(g.k) && g.sec === 'games' && live && it.hours) sub.push(`${['start', 'resume', 'hours'].includes(g.k) ? 'già ' : ''}${fmtH.format(it.hours)} ${it.hours === 1 ? 'ora' : 'ore'}`);
    if (has('eps')) {
      const eps = g.ev.filter((e) => e.k === 'eps'); const last = eps[eps.length - 1]; const first = eps[0];
      if (eps.some((e) => e.jump)) sub.push(`Fino a ${ep(last.ep)}`);
      else if (eps.length === 1) sub.push(ep(last.ep));
      else sub.push(`${eps.length} episodi, da ${ep(first.ep)} a ${ep(last.ep)}`);
    }
    if (has('vols')) { const n = sum('vols'); sub.push(`${n} ${n === 1 ? 'volume' : 'volumi'}`); }
    if (g.sec === 'manga' && live && !it.single && it.total) {
      const v = Object.entries(it.vols || {}).filter(([i]) => +i <= it.total); const own = v.length; const read = v.filter(([, s]) => s === 'read').length;
      if (own) sub.push(g.k === 'volsUpd' ? `${own} su ${it.total}, letti ${read}` : `ora ${own} su ${it.total}`);
    }
    if (has('favEps') && it?.favEps) {
      const day = dayOf(g.at); const f = it.favEps.filter((x) => x.at && dayOf(Date.parse(x.at)) === day).sort((a, b) => a.s - b.s || a.e - b.e);
      if (f.length) sub.push(`${f.length === 1 ? 'preferito' : 'preferiti'} ★ ${f.slice(0, 3).map((x) => ep([x.s, x.e])).join(', ')}${f.length > 3 ? ` e ${f.length - 3 === 1 ? 'un altro' : `altri ${f.length - 3}`}` : ''}`);
    }
    if (sc == null && live && ['rank', 'seen', 'lib'].includes(g.k) && it.score != null) sc = it.score;
    [...new Set(g.ev.map((e) => e.k))].forEach((k) => { if (k !== g.k && KINDS[k].extra) sub.push(k === 'todo' && SEC[g.sec]?.toLabel ? `in ${SEC[g.sec].toLabel}` : KINDS[k].extra); });
    return { verb, title, sub: sub.join(', ').replace(/^./, (c) => c.toUpperCase()), score: sc };
  }

  // ---------- disegno ----------
  const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.3a4.3 4.3 0 0 1 7.5 2.7c0 5.4-7.5 10-7.5 10z"/></svg>';
  const me = () => A().profile();
  const avatar = (u) => `<img class="di-av" src="${esc(A().avatarUrl(u.avatar))}" alt="" width="36" height="36">`;
  const cov = (sec, url, title, cls) => (sec === 'games' || !sec ? A().gameCover(url, title, cls) : A().coverHTML(url, title, cls));
  const time = (ms) => new Date(ms).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  function dayLabel(day, short) {
    const today = dayOf(Date.now()); const y = new Date(); y.setDate(y.getDate() - 1);
    if (day === today) return 'Oggi';
    if (day === dayOf(y.getTime())) return 'Ieri';
    const d = new Date(`${day}T12:00`);
    const s = d.toLocaleDateString('it-IT', { ...(short ? {} : { weekday: 'long' }), day: 'numeric', month: 'long', ...(d.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) });
    return s[0].toUpperCase() + s.slice(1);
  }
  // una cartolina che riassume tiene anche i cuori messi quando le novità erano ancora separate
  const idsOf = (g) => [g.id, ...(g.many || []).map((x) => x.id)];
  const likesOf = (g) => [...new Set((st.likes || []).filter((x) => idsOf(g).includes(x.id)).flatMap((x) => x.by))];
  function likeHTML(g) {
    const names = new Map(st.users().map((u) => [u.id, u.name])); const by = likesOf(g).filter((x) => names.has(x));
    const mine = by.includes(me().id); const own = g.u.id === me().id;
    if (own && !by.length) return '';
    const who = by.map((x) => names.get(x)).join(', ');
    if (own) return `<span class="di-like on" title="Piace a ${esc(who)}">${HEART}<span>Piace a ${esc(who)}</span></span>`;
    return `<button type="button" class="di-like${mine ? ' on' : ''}" data-di-like="${esc(g.id)}" aria-pressed="${mine}" aria-label="Mi piace${by.length ? ` (${by.length})` : ''}"${who ? ` title="Piace a ${esc(who)}"` : ''}>${HEART}${by.length ? `<span>${by.length}</span>` : ''}</button>`;
  }
  // il titolo è già in una delle mie liste? (solo se posso salvare)
  async function canAdd(g, hit) {
    if (g.many || g.u.id === me().id || !hit || !SEC[hit.sec]?.to || !A().canWrite()) return false;
    if (!A().sections().includes(hit.sec)) return false;
    if (hit.sec === 'games') await Promise.all(SEC.games.files.map((k) => file(me(), k)));
    return !(await lookup(me(), hit.sec, g.t));
  }
  // la tier list condivisa di una cartolina: per nome o, se poi è stata rinominata, per il momento in cui è stata condivisa
  const findShared = (all, g) => { const l = all.filter((x) => x.shared); return l.find((x) => key(x.name) === key(g.t)) || l.find((x) => Math.abs(Date.parse(x.sharedAt) - g.at) < 120000); };
  async function cardHTML(g) {
    const hits = await Promise.all((g.many || [g]).slice(0, 4).map((x) => (x.sec === 'join' || x.sec === 'tier' || x.sec === 'goals' ? null : lookup(x.u, x.sec, x.t))));
    const hit = hits[0]; const d = describe(g, hit);
    let covers;
    if (g.k === 'raffica') {
      const day = dayOf(g.at);
      const seen = (await file(g.u, 'movies')).filter((m) => m.via === 'raffica' && m.addedAt && dayOf(Date.parse(m.addedAt)) === day);
      covers = seen.slice(0, 4).map((m) => cov('movies', m.cover, m.title, ''));
      if (seen.length) d.sub = `${seen.slice(0, 3).map((m) => m.title).join(', ')}${seen.length > 3 ? ` e ${seen.length - 3 === 1 ? 'un altro' : `altri ${seen.length - 3}`}` : ''}`;
    } else if (g.many) covers = g.many.slice(0, 4).map((x, i) => cov(x.sec || hits[i]?.sec, hits[i]?.cover, x.t, ''));
    // tier list condivisa: le prime copertine e il pulsante per guardarla
    const tl = g.sec === 'tier' && !g.many ? findShared(await file(g.u, 'tiers'), g) : null;
    if (tl) covers = tl.rows.flatMap((r) => tl.items.filter((i) => i.row === r.id)).slice(0, 4).map((i) => cov('games', i.cover, i.title, ''));
    if (g.k === 'join') covers = [`<img class="di-bigav" src="${esc(A().avatarUrl(g.u.avatar))}" alt="">`];
    else if (g.sec === 'goals') covers = [`<span class="cover di-year" aria-hidden="true">${esc(d.title.replace(/\D/g, ''))}</span>`];
    else if (!covers?.length) covers = [cov(g.sec || hit?.sec, hit?.cover, g.t, '')];
    const tone = SEC[g.sec || hit?.sec] ? (g.sec || hit.sec) : 'other';
    const add = await canAdd(g, hit);
    const like = likeHTML(g);
    const see = tl && A().sections().includes('games') ? `<a class="di-add" href="#classifica/tier/${encodeURIComponent(g.u.id)}/${encodeURIComponent(tl.id)}">Guarda la tier list</a>` : '';
    const addBtn = add ? `<button type="button" class="di-add" data-di-add="${esc(g.id)}">+ ${esc(SEC[hit.sec].toLabel)}</button>` : '';
    return `<article class="di-card" data-di="${esc(g.id)}">
      <div class="di-who">${avatar(g.u)}<span><strong>${esc(g.u.name)}</strong> ${esc(d.verb)}</span><time>${time(g.at)}</time></div>
      <div class="di-main di-${tone}"><div class="di-covers n${covers.length}">${covers.join('')}</div>
        <div class="di-text"><h3>${esc(d.title)}</h3>${d.sub ? `<p>${esc(d.sub)}</p>` : ''}${d.score != null ? `<span class="di-score score ${A().scoreClass(d.score)}" aria-label="Voto ${d.score}">${d.score}</span>` : ''}</div></div>
      ${like || addBtn || see ? `<div class="di-actions">${like}${see}${addBtn}</div>` : ''}</article>`;
  }

  const box = () => $('#diary');
  const CHEV = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  function shell(day, body, note = '') {
    const prev = !st.end || sorted().some((d) => d < day && hasNews(d));
    box().innerHTML = `<div class="di-nav"><button type="button" data-di-go="prev" aria-label="Giorno prima" ${prev ? '' : 'disabled'}>${CHEV('M15 5l-7 7 7 7')}</button>
      <h2>${esc(dayLabel(day))}</h2><button type="button" data-di-go="next" aria-label="Giorno dopo" ${nextDay(day) ? '' : 'disabled'}>${CHEV('M9 5l7 7-7 7')}</button></div>
      ${note ? `<p class="di-note">${note}</p>` : ''}<div class="di-list">${body}</div>`;
  }
  const errorHTML = (msg) => `<div class="card empty-state"><p>Non riesco a leggere le novità: ${esc(msg)}</p><button type="button" class="btn" data-di-go="retry">Riprova</button></div>`;

  async function render(keep) {
    if (!st.view || !me()) return;
    const seq = ++st.seq;
    if (!st.log) { box().innerHTML = st.error ? errorHTML(st.error) : '<p class="muted">Caricamento…</p>'; return; }
    const today = dayOf(Date.now()); let day; let list;
    try {
      day = await findBack(st.day || today, false);
      if (!day && st.day) day = nextDay(st.day);
      if (seq !== st.seq) return;
      if (!day) { box().innerHTML = '<div class="card empty-state"><p>Ancora nessuna novità.</p><p class="muted">Appena qualcuno aggiunge, inizia o finisce qualcosa lo trovi qui.</p></div>'; return; }
      list = await Promise.all(cards(day).map(cardHTML));
    } catch (e) { if (seq === st.seq) box().innerHTML = errorHTML(e.message); return; }
    if (seq !== st.seq) return;
    st.shown = day; st.today = today;
    shell(day, list.join(''), !st.day && day !== today ? 'Oggi ancora niente di nuovo: ecco l\'ultima giornata con novità.' : '');
    markSeen();
    if (!keep) window.scrollTo(0, 0);
  }
  const loadLikes = async () => { const r = await Storage.load(LIKES); st.likes = Array.isArray(r.data) ? r.data : []; };

  async function show(day) {
    boot(); st.view = true; st.day = /^\d{4}-\d\d-\d\d$/.test(day || '') ? day : null;
    render();
    const n = st.log?.[0]?.[0];
    try { await Promise.all([refresh(), loadLikes()]); } catch (e) { st.error = e.message; if (st.log) A().toast(`Novità non aggiornate: ${e.message}`, 'error'); }
    if (!n || st.likes?.length || st.log?.[0]?.[0] !== n || st.error) render(true);
  }
  function hide() { st.view = false; st.seq++; }

  async function go(dir) {
    if (st.moving) return;
    if (dir === 'retry') { st.error = null; show(st.day); return; }
    st.moving = true;
    try {
      const d = dir === 'next' ? nextDay(st.shown) : await findBack(st.shown, true);
      if (!st.view) return;
      if (d) location.replace(`#diario/${d}`); else { A().toast('Non ci sono novità più vecchie.'); render(true); }
    } catch (e) { A().toast(e.message, 'error'); } finally { st.moving = false; }
  }

  // ---------- mi piace e "+ alla mia lista" ----------
  const findCard = (id) => cards(st.shown).find((g) => g.id === id);
  async function redraw(g) {
    const el = Array.from(document.querySelectorAll('.di-card')).find((x) => x.dataset.di === g.id);
    const { seq } = st; const html = await cardHTML(g);
    if (el?.isConnected && seq === st.seq) { const had = el.contains(document.activeElement) && Object.keys(document.activeElement.dataset)[0]; const t = document.createElement('template'); t.innerHTML = html; const n = t.content.firstElementChild; el.replaceWith(n); if (had === 'diLike') n.querySelector('[data-di-like]')?.focus(); }
  }
  async function like(id) {
    const g = findCard(id); if (!g || st.liking) return;
    if (!A().canWrite()) { A().toast('Per mettere "Mi piace" serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const pid = me().id; const on = !likesOf(g).includes(pid); const ids = idsOf(g);
    const mutate = (list) => {
      const x = list.find((l) => l.id === id);
      if (on) { if (!x) list.push({ id, by: [pid] }); else if (!x.by.includes(pid)) x.by.push(pid); return list; }
      list.forEach((l) => { if (ids.includes(l.id)) l.by = l.by.filter((p) => p !== pid); });
      return list.filter((l) => l.by.length);
    };
    const before = st.likes || []; st.liking = true;
    st.likes = mutate(structuredClone(before)); redraw(g);
    try { st.likes = await Storage.update(LIKES, mutate, `${on ? 'Mi piace' : 'Tolto mi piace'}: ${g.many ? describe(g).title : g.t} [${me().name}]`); } catch (e) { st.likes = before; A().toast(e.message, 'error'); } finally { st.liking = false; }
    redraw(g);
  }
  async function addToMine(id, btn) {
    const g = findCard(id); if (!g || btn.disabled) return;
    btn.disabled = true;
    const pid = me().id; const hit = await lookup(g.u, g.sec, g.t); if (!hit || me()?.id !== pid) return;
    const x = hit.item; const now = new Date().toISOString(); const { to, toLabel } = SEC[hit.sec];
    const base = { id: A().uid(), title: x.title, cover: hit.cover || '' };
    const item = {
      games: { ...base, console: x.console || '', notes: '', time: null, addedAt: now },
      manga: { ...base, author: x.author || '', pub: x.pub || '', total: x.total || 1, single: x.single ? true : null, notes: '', tags: Array.isArray(x.tags) ? x.tags : [], vols: {}, variants: {}, readYears: {}, addedAt: now },
      books: { ...base, author: x.author || '', notes: '', addedAt: now },
      movies: { ...base, year: x.year || null, director: x.director || '', notes: '', ...(x.wikidataId ? { wikidataId: x.wikidataId } : {}), addedAt: now },
      series: { ...base, year: x.year || null, seasons: Array.isArray(x.seasons) ? x.seasons : [], tvmazeId: x.tvmazeId || null, where: '', notes: '', addedAt: now },
    }[hit.sec];
    const label = { games: 'Aggiunto al backlog', manga: 'Aggiunto (fumetti)', books: 'Aggiunto (libri da comprare)', movies: 'Aggiunto (film da vedere)', series: 'Aggiunto (serie da vedere)' }[hit.sec];
    try {
      const saved = await A().save(to, (list) => { if (!list.some((l) => key(l.title) === key(item.title))) list.push(item); return list; }, `${label}: ${item.title}`);
      A().saved(to, saved);
      st.files.set(`${me().dir}/${to}.json`, Promise.resolve(saved));
      A().toast(`“${item.title}” aggiunto in ${toLabel} ✔`);
      redraw(g);
    } catch (e) { A().toast(e.message, 'error'); btn.disabled = false; }
  }

  // ---------- Home e pallino in alto ----------
  const seenKey = () => `tgl-diary-seen-${me().id}`;
  function newestOther() { // ultima novità degli altri, guardando le giornate più recenti già in memoria
    for (const d of sorted().slice(0, 14)) { const g = cards(d).find((x) => x.u.id !== me().id); if (g) return g.at; }
    return 0;
  }
  function dot() {
    let seen = 0; try { seen = Number(localStorage.getItem(seenKey())) || 0; } catch { /* ignore */ }
    const on = newestOther() > seen;
    $('#diary-btn').classList.toggle('new', on);
    $('#diary-btn').setAttribute('aria-label', on ? 'Diario, ci sono novità' : 'Diario');
  }
  function markSeen() { // visto quando si apre l'ultima giornata, non sfogliando quelle vecchie
    const t = newestOther();
    if (t && st.shown >= dayOf(t)) try { localStorage.setItem(seenKey(), String(t)); } catch { /* ignore */ }
    dot();
  }
  async function homeCard() {
    const el = $('#diary-card'); const pid = me().id; const from = dayOf(Date.now() - 6 * 864e5); const list = [];
    for (const d of sorted()) { if (d < from || list.length >= 2) break; for (const g of cards(d)) if (g.u.id !== pid && !list.some((x) => x.g.u === g.u && key(x.g.t) === key(g.t))) list.push({ g, d }); }
    const rows = await Promise.all(list.slice(0, 2).map(async ({ g, d }) => {
      const hit = ['join', 'tier', 'goals'].includes(g.sec) ? null : await lookup(g.u, g.sec, g.t); const x = describe(g, hit);
      return `<a class="dh-row" href="#diario/${d}">${avatar(g.u)}<span class="dh-main"><span><strong>${esc(g.u.name)}</strong> ${esc(x.verb)} <strong>${esc(x.title)}</strong></span><small>${esc(dayLabel(d, true))}</small></span>${g.sec === 'join' || g.sec === 'goals' ? '' : cov(g.sec || hit?.sec, hit?.cover, g.t, 'sm')}</a>`;
    }));
    if (me()?.id !== pid) return;
    el.hidden = !rows.length;
    el.innerHTML = rows.length ? `<div class="card-head"><h2>Novità dagli altri</h2><a href="#diario" class="link">Apri il diario →</a></div>${rows.join('')}` : '';
  }
  // all'apertura del sito e quando si torna sulla pagina (al massimo ogni 10 minuti): pallino e riquadro in Home
  async function home(force) {
    if (!me()) return;
    boot();
    if (st.users().length < 2) { $('#diary-card').hidden = true; }
    if (st.log) { dot(); homeCard(); }
    if (st.view && !st.day && st.today && st.today !== dayOf(Date.now())) render(true); // è passata la mezzanotte
    if (!force && Date.now() - st.last < 600000) return;
    const n = st.log?.[0]?.[0];
    try { await refresh(); } catch { return; } // senza rete o oltre il limite di GitHub: resta quello che c'è
    if (me() && st.log?.[0]?.[0] !== n) { dot(); homeCard(); if (st.view && !st.day) render(true); }
  }

  function bind(users) {
    st.users = users;
    box().addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.diGo) go(b.dataset.diGo);
      if (b.dataset.diLike) like(b.dataset.diLike);
      if (b.dataset.diAdd) addToMine(b.dataset.diAdd, b);
    });
  }
  return { bind, show, hide, home, parse, cards };
})();
