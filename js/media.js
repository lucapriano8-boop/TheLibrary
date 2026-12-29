/*
 * Media: le sezioni Fumetti (manga e fumetti: chiave e file "manga"), Libri, Film e Serie TV.
 * La parte Videogiochi resta in app.js e non usa niente di questo file.
 *
 * File di ogni profilo (nella sua cartella, come i giochi):
 *   manga.json            saghe e volumi unici: { title, author, cover, total, vols: { "1": "own" | "read" }, single (volume unico, total 1), tags (es. ["Batman"]), variants ({ "42": "plus" | "only" }), favorite, notes }
 *                         (i volumi che non compaiono in "vols" sono mancanti, cioè da comprare)
 *   books.json            libri posseduti: { title, author, cover, format, read, favorite, notes }
 *   books-wishlist.json   libri da comprare
 *   movies.json           film visti: { title, year, director, cover, score, favorite, review, wikidataId? }
 *                         score null = visto senza voto (fuori classifica e fuori dai numeri dell'anno; la raffica li aggiunge così)
 *   movies-watchlist.json film da vedere
 *   movies-owned.json     film fisici posseduti: { title, cover, format, edition, notes, favorite }
 *   series.json           serie: { title, year, cover, seasons: [episodi per stagione], status, score, at: { s, e }, favorite, favEps?: [{ s, e, name, at }], review }
 *                         status: "In corso" (senza voto) | "Completata" | "Abbandonata"; "at" = ultimo episodio visto
 *   series-watchlist.json serie da vedere
 */
const Media = (() => {
  'use strict';

  const A = () => window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => A().esc(v);
  const cover = (url, title, cls) => A().coverHTML(url, title, cls);
  const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
  const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
  const norm = (t) => (t || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  const range = (a, b) => Array.from({ length: Math.max(0, b - a + 1) }, (_, i) => a + i);
  const now = () => new Date().toISOString();

  const SECTIONS = {
    manga: { hash: 'fumetti', label: 'Fumetti', files: ['manga'], lookup: 'manga',
      tabs: [['home', 'Home', 'home'], ['libreria', 'Libreria', 'shelf'], ['comprare', 'Da comprare', 'cart']] },
    books: { hash: 'libri', label: 'Libri', files: ['books', 'books-wishlist'], lookup: 'book',
      tabs: [['home', 'Home', 'home'], ['libreria', 'Libreria', 'book'], ['comprare', 'Da comprare', 'cart']] },
    movies: { hash: 'film', label: 'Film', files: ['movies', 'movies-watchlist', 'movies-owned'], lookup: 'movie',
      tabs: [['home', 'Home', 'home'], ['classifica', 'Classifica', 'trophy'], ['vedere', 'Da vedere', 'eye'], ['libreria', 'Libreria', 'disc']] },
    series: { hash: 'serie', label: 'Serie TV', files: ['series', 'series-watchlist'], lookup: 'series',
      tabs: [['home', 'Home', 'home'], ['incorso', 'In corso', 'play'], ['classifica', 'Classifica', 'trophy'], ['vedere', 'Da vedere', 'eye']] },
  };
  const FROM_HASH = { fumetti: 'manga', manga: 'manga', libri: 'books', film: 'movies', serie: 'series' };
  const ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
    trophy: '<path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/>',
    shelf: '<path d="M4 4h4v16H4zM10 4h4v16h-4zM16.5 5l3.5 1-3.5 14-3.5-1z"/>',
    cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11.5l2-8H6.2"/>',
    book: '<path d="M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5zM4 19.5A2.5 2.5 0 0 1 6.5 17H20"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    disc: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/>',
    play: '<rect x="3" y="4" width="18" height="14" rx="2"/><path d="M10 8.5v5l4-2.5z M8 21h8"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  };
  const BOOK_FORMATS = ['Cartaceo', 'Ebook', 'Audiolibro'];
  const MOVIE_FORMATS = ['4K UHD', 'Blu-ray', 'DVD', 'Altro'];
  const SERIES_STATUS = ['In corso', 'Completata', 'Abbandonata'];
  // stato della pubblicazione (scrittura dell'opera, non lettura): '' | 'ongoing' | 'ended'
  const PUB = { '': 'Non indicato', ongoing: 'In corso di pubblicazione', ended: 'Conclusa' };
  const pubTag = (p) => (p === 'ongoing' ? tag('✍ In corso', 'blue') : p === 'ended' ? tag('📕 Conclusa') : '');
  const pubSelect = (value, label) => `<label>${label}<select name="pub">${Object.entries(PUB).map(([k, l]) => `<option value="${k}" ${k === (value || '') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`;

  // ---------- dati ----------
  const cache = { pid: null, data: {}, loaded: new Set(), loading: {}, sync: {}, failed: new Set() };
  const cur = { section: null, tab: 'home', filter: {}, search: {}, open: new Set() };
  let work = null; // modifiche in corso dentro la finestra (volumi, episodi)

  const list = (kind) => cache.data[kind] || [];
  const find = (kind, id) => list(kind).find((x) => x.id === id);
  const profileId = () => A().profile()?.id || null;

  function checkProfile() {
    if (cache.pid !== profileId()) { cache.pid = profileId(); cache.data = {}; cache.loaded = new Set(); cache.loading = {}; cache.sync = {}; cache.failed = new Set(); }
  }
  function ensure(section) {
    checkProfile();
    const pid = cache.pid;
    return Promise.all(SECTIONS[section].files.map((kind) => {
      if (cache.loaded.has(kind)) return null;
      if (!cache.loading[kind]) {
        const { loading } = cache; // dopo un cambio profilo è un altro oggetto
        cache.failed.delete(kind);
        loading[kind] = A().load(kind).then((r) => {
          if (cache.pid !== pid) return;
          if (r.source === 'empty') { cache.failed.add(kind); throw new Error(r.warning || 'Dati non disponibili'); } // illeggibile non vuol dire vuoto
          cache.data[kind] = Array.isArray(r.data) ? r.data : [];
          cache.loaded.add(kind);
        }).finally(() => { delete loading[kind]; });
      }
      return cache.loading[kind];
    }));
  }
  const isLoaded = (section) => SECTIONS[section].files.every((k) => cache.loaded.has(k));

  function canWrite() {
    if (A().canWrite()) return true;
    A().toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error');
    return false;
  }
  // salva subito sullo schermo, poi su GitHub; se non riesce torna com'era.
  // Con più salvataggi in corso lo schermo si riallinea a GitHub solo dopo l'ultimo (base = ultima versione salvata)
  async function commit(kind, mutate, message) {
    const { pid } = cache;
    const sync = cache.sync[kind] || (cache.sync[kind] = { n: 0, base: null });
    if (!sync.n) sync.base = list(kind);
    sync.n++;
    cache.data[kind] = mutate(JSON.parse(JSON.stringify(list(kind))));
    render();
    let ok = true;
    try { sync.base = await A().save(kind, mutate, message); } catch (err) { ok = false; A().toast(err.message, 'error'); }
    sync.n--;
    if (!sync.n && cache.pid === pid) { cache.data[kind] = sync.base; render(); }
    return ok;
  }
  // riaprendo il sito: rilegge i file già caricati (magari cambiati da un altro dispositivo)
  async function refresh() {
    const { pid } = cache; if (!pid || pid !== profileId()) return;
    let changed = false;
    await Promise.all([...cache.loaded].map(async (kind) => {
      const before = cache.data[kind];
      const r = await A().load(kind);
      // nel frattempo hai cambiato qualcosa (o profilo): non tocca niente
      if (cache.pid !== pid || r.source !== 'github' || cache.sync[kind]?.n || cache.data[kind] !== before || work || dlg().open) return;
      if (JSON.stringify(r.data) !== JSON.stringify(before)) { cache.data[kind] = r.data; changed = true; }
    }));
    if (changed) render();
  }
  // sposta un titolo da una lista all'altra una volta sola, anche se il pulsante viene toccato due volte
  const moving = new Set();
  async function once(id, fn) {
    if (moving.has(id)) return;
    moving.add(id);
    try { await fn(); } finally { moving.delete(id); }
  }
  const update = (kind, id, patch, message) => commit(kind, (l) => l.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: now() } : x)), message);
  const remove = (kind, id, message) => commit(kind, (l) => l.filter((x) => x.id !== id), message);
  const add = (kind, item, message, front = false) => commit(kind, (l) => (l.some((x) => x.id === item.id) ? l : (front ? [item, ...l] : [...l, item])), message);

  // ---------- manga ----------
  function mStats(m) {
    let own = 0; let read = 0;
    for (let v = 1; v <= m.total; v++) { const s = m.vols?.[v]; if (s === 'own' || s === 'read') own++; if (s === 'read') read++; }
    return { own, read, missing: m.total - own, toRead: own - read };
  }
  const isSingle = (m) => !!m.single;
  // variant: "plus" = hai anche la variant oltre all'edizione normale, "only" = hai solo la variant.
  // Il volume conta comunque una volta sola: chi ha una variant ha il volume (vols[v] è "own" o "read").
  const mVariants = (m) => (m.variants && typeof m.variants === 'object' ? m.variants : {});
  const nVariants = (m) => Object.keys(mVariants(m)).filter((v) => +v <= m.total).length;
  // tag dei fumetti (raggruppano es. tutti i Batman): i più usati prima, scritti come la prima volta
  const mTags = (m) => (Array.isArray(m.tags) ? m.tags : []);
  function allMTags() {
    const n = new Map();
    list('manga').forEach((m) => mTags(m).forEach((t) => { const k = norm(t); const e = n.get(k) || { t, n: 0 }; e.n++; n.set(k, e); }));
    return [...n.values()].sort((a, b) => b.n - a.n || collator.compare(a.t, b.t));
  }
  function parseTags(txt) {
    const known = new Map(allMTags().map((e) => [norm(e.t), e.t])); const out = new Map();
    (txt || '').split(/[,;#]+/).map((t) => t.trim().replace(/\s+/g, ' ')).filter(Boolean).slice(0, 20)
      .forEach((t) => { const k = norm(t); if (!out.has(k)) out.set(k, known.get(k) || t.slice(0, 40)); });
    return [...out.values()];
  }
  const tagChips = (m) => mTags(m).map((t) => tag(`# ${esc(t)}`, 'mtag'));
  // stato di un volume unico: 'read' | 'own' | '' (da comprare)
  const singleState = (m) => m.vols?.[1] || '';
  const SINGLE_STATES = [['', '🛒 Da comprare'], ['own', '📦 Da leggere'], ['read', '✓ Letto']];
  const missingVols = (m, vols = m.vols || {}) => range(1, m.total).filter((v) => !vols[v]);
  const nextToRead = (m) => range(1, m.total).find((v) => m.vols?.[v] === 'own');
  function volRanges(arr) {
    const out = []; let s = null; let p = null;
    arr.forEach((n) => { if (s === null) { s = n; p = n; } else if (n === p + 1) p = n; else { out.push(s === p ? `${s}` : `${s}–${p}`); s = n; p = n; } });
    if (s !== null) out.push(s === p ? `${s}` : `${s}–${p}`);
    return out.join(', ');
  }
  function parseVols(txt, max) {
    const set = new Set();
    (txt || '').replace(/\s*[-–]\s*/g, '-').split(/[,;\s]+/).forEach((part) => { // "1 - 10" vale come "1-10"
      const m = part.match(/^(\d+)(?:[-–](\d+))?$/);
      if (m) range(Math.max(1, +m[1]), Math.min(max, +(m[2] || m[1]))).forEach((n) => set.add(n));
    });
    return [...set].sort((a, b) => a - b);
  }

  // ---------- serie ----------
  const totalEps = (s) => (s.seasons || []).reduce((a, b) => a + b, 0);
  function seenEps(s) {
    if (s.status === 'Completata') return totalEps(s);
    if (!s.at) return 0;
    return s.seasons.slice(0, s.at.s - 1).reduce((a, b) => a + b, 0) + s.at.e;
  }
  // numero di un episodio come lo vuole chi guarda: della stagione (S2 · E9) o, con epAbs, contato dall'inizio della serie (S2 · E35).
  // Nei dati e nei messaggi di salvataggio resta sempre quello della stagione: qui cambia solo come si vede
  const epsBefore = (s, se) => (s.seasons || []).slice(0, se - 1).reduce((a, b) => a + b, 0);
  const epNum = (s, { s: se, e }) => (s?.epAbs && e && se - 1 <= (s.seasons || []).length ? epsBefore(s, se) + e : e);
  const epLabel = (at, s = null) => (at && at.e ? `S${at.s} · E${epNum(s, at)}` : 'Non iniziata');
  function nextEp(s, at = s.at) {
    const a = at && at.e ? at : { s: 1, e: 0 };
    if (a.e < (s.seasons[a.s - 1] || 0)) return { s: a.s, e: a.e + 1 };
    if (a.s < s.seasons.length) return { s: a.s + 1, e: 1 };
    return null;
  }
  // saga dell'anime in cui sei (js/arcs.js): quella del prossimo episodio, o dell'ultimo visto se non ce ne sono altri
  function arcOf(s, at = s.at) {
    const seen = seenEps({ ...s, at, status: '' }); const ep = Math.min(seen + 1, totalEps(s));
    const a = Arcs.at(s.tvmazeId, ep);
    return a && { ...a, seen: Math.max(0, seen - a.from + 1), total: a.to ? a.to - a.from + 1 : null };
  }
  // episodi preferiti: favEps = [{ s, e, name? (titolo da TVmaze), at (quando) }]
  // TVmaze a volte ha solo il titolo originale: giapponese, cinese e coreano non si mostrano (resta "Episodio 24")
  const readable = (t) => (t && !/[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(t) ? t : '');
  const favEps = (s) => (Array.isArray(s.favEps) ? s.favEps : []).filter((x) => x.s >= 1 && x.s <= (s.seasons || []).length && x.e >= 1 && x.e <= s.seasons[x.s - 1])
    .map((x) => (x.name && !readable(x.name) ? { ...x, name: undefined } : x)).sort((a, b) => a.s - b.s || a.e - b.e);
  // titolo di un episodio dall'elenco di TVmaze, solo se le stagioni corrispondono (o almeno il totale, contando dall'inizio)
  function epName(s, names, { s: se, e }) {
    if (!names) return '';
    const L = s.seasons; const T = names.map((x) => x.length);
    if (L.slice(0, se - 1).every((n, i) => n === T[i]) && e <= (T[se - 1] || 0) && L[se - 1] <= T[se - 1]) return readable(names[se - 1][e - 1]);
    if (totalEps(s) !== T.reduce((a, b) => a + b, 0)) return '';
    return readable(names.flat()[L.slice(0, se - 1).reduce((a, b) => a + b, 0) + e - 1]);
  }
  const isLastEp = (s, at) => at && at.s === s.seasons.length && at.e === s.seasons[s.seasons.length - 1];
  const seasonsLabel = (s) => (s.seasons?.length ? `${s.seasons.length} ${s.seasons.length === 1 ? 'stagione' : 'stagioni'} · ${totalEps(s)} episodi` : '');
  function seasonBars(s, at = s.at) {
    return `<div class="m-seasons" aria-hidden="true">${(s.seasons || []).map((n, i) => {
      const seen = s.status === 'Completata' ? n : !at ? 0 : i + 1 < at.s ? n : i + 1 === at.s ? at.e : 0;
      return `<i><b style="width:${Math.round((seen / n) * 100)}%"></b></i>`;
    }).join('')}</div>`;
  }

  // ---------- raffica dei film (js/raffica.js) ----------
  function openRaffica() {
    if (!window.Raffica || !isLoaded('movies')) return;
    const merge = (l, items) => [...l, ...items.filter((x) => !l.some((y) => y.id === x.id))];
    Raffica.open({
      pid: cache.pid,
      movies: () => list('movies'), watchlist: () => list('movies-watchlist'),
      canWrite,
      save: async ({ seen, todo }) => {
        const left = { seen: [], todo: [] };
        if (seen.length && !(await commit('movies', (l) => merge(l, seen), `Raffica: ${seen.length} ${seen.length === 1 ? 'film visto' : 'film visti'}`))) left.seen = seen;
        if (todo.length && !(await commit('movies-watchlist', (l) => merge(l, todo), `Raffica: ${todo.length} da vedere`))) left.todo = todo;
        return left;
      },
      remove: (kind, id) => remove(kind, id, 'Raffica: annullato'),
      done: () => render(),
    });
  }

  // ---------- "Cosa guardo / leggo stasera?" (js/pick.js) ----------
  // serie in corso con un episodio successivo già uscito (se TVmaze dice che non è ancora uscito, salta)
  function pickSeries() {
    return list('series').filter((s) => {
      if (s.status !== 'In corso' || !s.seasons?.length) return false;
      const nx = nextEp(s); if (!nx) return false;
      const n = tvNext(s);
      return !(n && (nx.s > n.s || (nx.s === n.s && nx.e >= n.e)));
    });
  }
  // saghe col volume dopo l'ultimo letto già in casa
  function pickMangaNext(m) {
    const read = range(1, m.total).filter((v) => m.vols?.[v] === 'read');
    const nx = (read.length ? Math.max(...read) : 0) + 1;
    return nx <= m.total && m.vols?.[nx] === 'own' ? nx : null;
  }
  const pickManga = () => list('manga').filter((m) => pickMangaNext(m));
  const pickCard = (text, sub) => (window.Pick ? Pick.cardHTML(text, sub, 'data-m="pick-random"') : '');
  const pickMini = () => '<button type="button" class="btn small pick-mini pick-icon" data-m="pick-random" title="Scegli tu a caso" aria-label="Scegli tu a caso">🎲</button>';
  function openPick() {
    if (cur.section === 'series') {
      Pick.open({ kicker: 'Stasera guarda…', noun: ['serie in corso', 'serie in corso'], ok: () => '▶ Ok, guardo questa',
        pools: [{ key: 'on', label: 'In corso', items: pickSeries(), on: true }],
        card: (s) => {
          const nx = nextEp(s); const left = s.seasons[nx.s - 1] - nx.e;
          return { cover: s.cover, title: s.title, where: s.at?.e ? `Sei arrivato a <b>${epLabel(s.at, s)}</b>` : 'Non l\'hai ancora iniziata',
            label: nx.e === 1 && nx.s > 1 ? 'Si comincia la nuova stagione' : 'Prossimo episodio', big: epLabel(nx, s),
            sub: left ? `Stagione ${nx.s}: dopo questo ne mancano ${left}` : nx.s === s.seasons.length ? 'È l\'ultimo episodio della serie' : `È l'ultimo della stagione ${nx.s}`,
            bar: { n: s.seasons[nx.s - 1], done: nx.e - 1 } };
        } });
    }
    if (cur.section === 'manga') {
      Pick.open({ kicker: 'Stasera leggi…', noun: ['fumetto pronto', 'fumetti pronti'], ok: () => '▶ Ok, leggo questo',
        pools: [{ key: 'on', label: 'Pronte', items: pickManga(), on: true }],
        card: (m) => {
          const nx = pickMangaNext(m); const st = mStats(m);
          if (isSingle(m)) return { cover: m.cover, title: m.title, where: m.author ? esc(m.author) : 'Volume unico', label: 'Volume unico', big: 'Da leggere', sub: 'Ce l\'hai in casa e non l\'hai ancora letto', bar: null };
          return { cover: m.cover, title: m.title, where: nx > 1 ? `Hai letto fino al <b>vol. ${nx - 1}</b>` : 'Non l\'hai ancora iniziata',
            label: 'Prossimo volume', big: `Vol. ${nx}`, sub: st.toRead > 1 ? `Ce l'hai: in casa ne hai ${st.toRead} non letti` : 'Ce l\'hai: è l\'ultimo non letto che hai in casa',
            bar: { n: m.total, done: nx - 1 }, note: `${st.read} ${st.read === 1 ? 'letto' : 'letti'} su ${m.total}${m.pub === 'ongoing' ? ' · saga in corso' : ''}` };
        } });
    }
  }

  // ---------- obiettivi dell'anno: quanto fatto quest'anno ----------
  // ---------- TVmaze: nuovi episodi e stagioni ----------
  const tv = { pid: null, started: false, timer: null };
  const linked = (x) => Number(x?.tvmazeId) > 0;
  const tvKinds = ['series', 'series-watchlist'];
  const tvItems = () => tvKinds.flatMap((kind) => list(kind).filter((x) => linked(x) && (kind !== 'series' || x.status !== 'Abbandonata')).map((x) => ({ kind, x })));
  // confronta le stagioni con TVmaze. Se TVmaze divide le stagioni in modo diverso (anime raccolti in una sola stagione,
  // film contati come stagione…) non propone niente. Altrimenti propone gli episodi usciti per ogni stagione; per la stagione
  // in corso tiene il tuo numero se è tra gli episodi usciti e quelli annunciati.
  function tvGrowth(x) {
    const c = TVmaze.cached(x.tvmazeId);
    if (!c || c.byYear || !c.seasons.length) return null;
    const L = x.seasons || [];
    const T = c.seasons;
    const N = c.announced?.length >= T.length ? c.announced : T;
    if (N.length < L.length) return null; // tu hai più stagioni di TVmaze: numerazione diversa
    const off = (l, t) => Math.abs(l - t) > 3 && (t > 2 * l || t * 2 < l);
    if (L.slice(0, -1).some((l, i) => i < T.length && off(l, T[i]))) return null; // stagioni già finite molto diverse
    const len = Math.max(T.length, L.length);
    const merged = range(0, len - 1).map((i) => {
      const aired = T[i] || 0; const ann = Math.max(N[i] || 0, aired);
      const v = aired >= ann ? aired : Math.min(Math.max(L[i] ?? aired, aired), ann);
      return Math.max(1, v);
    });
    if (merged.length === L.length && merged.every((n, i) => n === L[i])) return null;
    const key = merged.join(',');
    if (x.tvmazeSkip === key) return null;
    const sum = (arr) => arr.reduce((t, n) => t + n, 0);
    const eps = (n) => (n === 1 ? '1 episodio uscito' : `${n} episodi usciti`);
    const newSeasons = merged.length - L.length;
    const d = sum(merged) - sum(L);
    const changedOld = L.some((n, i) => merged[i] !== n && i < L.length - 1);
    const label = newSeasons > 0
      ? `${newSeasons === 1 ? `Nuova stagione ${merged.length}` : `${newSeasons} nuove stagioni`} · ${eps(sum(merged.slice(L.length)))}`
      : d > 0 && !changedOld ? `+${eps(d)}`
        : `Episodi per stagione da correggere (totale ${sum(L)} → ${sum(merged)})`;
    return { merged, key, label };
  }
  // dopo un aggiornamento l'ultimo episodio visto deve restare dentro le stagioni
  function clampAt(at, seasons) {
    if (!at) return at;
    if (at.s > seasons.length) return { s: seasons.length, e: seasons[seasons.length - 1] };
    return at.e > seasons[at.s - 1] ? { s: at.s, e: seasons[at.s - 1] } : at;
  }
  const tvPatch = (x, merged) => ({ seasons: merged, tvmazeSkip: null, ...(x.at ? { at: clampAt(x.at, merged) } : {}) });
  const tvUpdates = () => tvItems().map(({ kind, x }) => ({ kind, x, g: tvGrowth(x) })).filter((u) => u.g);
  const tvDate = (iso) => {
    const d = new Date(iso.length > 10 ? iso : `${iso}T12:00`);
    const days = Math.round((new Date(d.toDateString()) - new Date(new Date().toDateString())) / 864e5);
    if (days === 0) return 'oggi';
    if (days === 1) return 'domani';
    return d.toLocaleDateString('it-IT', days < 7 ? { weekday: 'short', day: 'numeric', month: 'short' } : { day: 'numeric', month: 'short', year: days > 300 ? 'numeric' : undefined });
  };
  const tvNext = (x) => (linked(x) ? TVmaze.cached(x.tvmazeId)?.next : null);
  const tvNextLabel = (x) => { const n = tvNext(x); return n ? `${epLabel(n, x)} ${tvDate(n.date)}` : ''; };
  const TV_SRC = '<p class="muted small tv-src">Dati da <a href="https://www.tvmaze.com" target="_blank" rel="noopener">TVmaze.com</a> (CC BY-SA)</p>';

  // controlla le serie collegate (una per volta, dalla memoria se recenti) e, solo alla fine, ridisegna se qualcosa è cambiato:
  // con tante serie il controllo dura un minuto, e ridisegnare a ogni risposta faceva saltare la pagina
  async function tvRefresh(force = false) {
    if (tv.started && tv.pid === cache.pid && !force) return;
    tv.started = true; tv.pid = cache.pid;
    const pid = cache.pid; let changed = false;
    for (const { x } of tvItems()) {
      if (cache.pid !== pid) return;
      const before = JSON.stringify(TVmaze.cached(x.tvmazeId));
      try { await TVmaze.show(x.tvmazeId); } catch { break; } // offline o TVmaze non raggiungibile: si riprova alla prossima apertura
      if (JSON.stringify(TVmaze.cached(x.tvmazeId)) !== before) changed = true;
    }
    if (changed && cache.pid === pid && cur.section === 'series') render();
  }

  function tvCard() {
    const ups = tvUpdates();
    if (!ups.length) return '';
    return `<div class="card tv-card">
      <div class="card-head"><h2>Episodi da TVmaze</h2>${ups.length > 1 ? '<button type="button" class="btn small primary" data-m="tv-apply-all">Aggiorna tutte</button>' : ''}</div>
      <ol class="mini-list">${ups.map(({ kind, x, g }) => `<li class="mini-item">${cover(x.cover, x.title, 'xs')}
        <span class="mini-main"><span class="mini-title">${esc(x.title)}</span><span class="mini-sub">${esc(g.label)}${kind === 'series' && x.status === 'Completata' ? ' · l\'avevi finita' : ''}</span></span>
        <span class="m-side"><button type="button" class="btn small primary" data-m="tv-apply" data-kind="${kind}" data-mid="${esc(x.id)}">Aggiorna</button><button type="button" class="btn small ghost" data-m="tv-skip" data-kind="${kind}" data-mid="${esc(x.id)}">Ignora</button></span></li>`).join('')}</ol>
      ${TV_SRC}</div>`;
  }
  function tvNextCard(items) {
    const soon = items.filter((x) => { const n = tvNext(x); return n && Date.parse(n.date.length > 10 ? n.date : `${n.date}T12:00`) - Date.now() < 14 * 864e5; })
      .sort((a, b) => tvNext(a).date.localeCompare(tvNext(b).date));
    if (!soon.length) return '';
    return `<div class="card">${cardHead('Prossimi episodi')}<ol class="mini-list">${soon.map((x) => { const n = tvNext(x);
      return `<li class="mini-item">${cover(x.cover, x.title, 'xs')}<span class="mini-main"><span class="mini-title">${esc(x.title)}</span><span class="mini-sub">${epLabel(n, x)}${n.name ? ` · ${esc(n.name)}` : ''}</span></span><span class="mini-date">${esc(tvDate(n.date))}</span></li>`; }).join('')}</ol>${TV_SRC}</div>`;
  }
  function tvLinkPrompt() {
    const n = tvKinds.reduce((a, k) => a + list(k).filter((x) => !linked(x) && !x.tvmazeNo && (k !== 'series' || x.status !== 'Abbandonata')).length, 0);
    if (!n || !A().canWrite()) return '';
    return `<div class="card tv-link-card"><div><strong>Aggiornamenti automatici</strong>
      <p class="muted small">${n === 1 ? '1 serie non è collegata' : `${n} serie non sono collegate`} a TVmaze: collegale per sapere quando escono nuovi episodi e stagioni.</p></div>
      <button type="button" class="btn primary" data-m="tv-link-all">Collega</button></div>`;
  }

  async function tvApply(kind, id) {
    const x = find(kind, id); const g = x && tvGrowth(x);
    if (!g || !canWrite()) return;
    if (await update(kind, id, tvPatch(x, g.merged), `Episodi aggiornati (TVmaze): ${x.title}`)) A().toast(`“${x.title}” aggiornata ✔`);
  }
  async function tvApplyAll() {
    if (!canWrite()) return;
    for (const kind of tvKinds) {
      const ups = new Map(tvUpdates().filter((u) => u.kind === kind).map((u) => [u.x.id, u.g.merged]));
      if (ups.size) await commit(kind, (l) => l.map((x) => (ups.has(x.id) ? { ...x, ...tvPatch(x, ups.get(x.id)), updatedAt: now() } : x)), `Episodi aggiornati (TVmaze): ${ups.size} serie`);
    }
    A().toast('Serie aggiornate ✔');
  }
  function tvSkip(kind, id) {
    const x = find(kind, id); const g = x && tvGrowth(x);
    if (g && canWrite()) update(kind, id, { tvmazeSkip: g.key }, `Ignorato aggiornamento TVmaze: ${x.title}`);
  }

  // collega in blocco le serie senza tvmazeId: propone l'abbinamento per titolo e anno, decidi tu
  async function openTvLink() {
    const items = tvKinds.flatMap((kind) => list(kind).filter((x) => !linked(x) && !x.tvmazeNo && (kind !== 'series' || x.status !== 'Abbandonata')).map((x) => ({ kind, x, m: null })));
    if (!items.length) return;
    flushWork();
    const w = { type: 'tvlink', items, done: 0, choice: {} };
    work = w;
    const draw = () => {
      if (work !== w) return;
      const on = (i, m) => w.choice[i] ?? !!(m?.best && m.sure);
      const body = `<p class="muted small">Cerco ogni serie su TVmaze per titolo e anno. Quelle abbinate con sicurezza sono già spuntate: controlla le altre.
        ${w.done < items.length ? `<br><strong>Cerco… ${w.done}/${items.length}</strong>` : ''}</p>
        <ul class="tv-link-list">${items.map((it, i) => ({ ...it, i }))
          .sort((a, b) => (w.done < items.length ? 0 : (a.m?.sure ? 1 : 0) - (b.m?.sure ? 1 : 0)) || a.i - b.i)
          .map(({ x, m, i }) => `<li>
          <label class="m-check"><input type="checkbox" data-tv-i="${i}" ${on(i, m) ? 'checked' : ''} ${m?.best ? '' : 'disabled'}>
          <span><strong>${esc(x.title)}</strong>${x.year ? ` <span class="muted">(${x.year})</span>` : ''}<br>
          <span class="muted small">${!m ? 'in attesa…' : m.error ? 'ricerca non riuscita' : m.best ? `→ <a href="${esc(m.best.url)}" target="_blank" rel="noopener">${esc(m.best.title)}</a> ${esc([m.best.year, m.best.network].filter(Boolean).join(' · '))}${m.sure ? '' : ' · da controllare'}` : 'non trovata su TVmaze'}</span></span></label></li>`).join('')}</ul>
        ${TV_SRC}`;
      const top = dlg().open ? dlg().scrollTop : 0;
      openDialog('Collega le serie a TVmaze', body, `<span class="spacer"></span><button type="button" class="btn ghost" data-close>Annulla</button>
        <button type="button" class="btn primary" data-m="tv-link-save" ${w.done < items.length ? 'disabled' : ''}>Collega le spuntate</button>`);
      dlg().scrollTop = top;
    };
    draw();
    for (const it of items) {
      if (work !== w) return;
      try { it.m = await TVmaze.match(it.x.title, it.x.year); } catch { it.m = { error: true }; }
      w.done++;
      draw();
    }
  }
  async function saveTvLink() {
    const w = work; if (!w || w.type !== 'tvlink' || !canWrite()) return;
    const picks = $$('#media-dialog [data-tv-i]:checked').map((c) => w.items[+c.dataset.tvI]).filter((it) => it.m?.best);
    work = null; dlg().close();
    if (!picks.length) return;
    for (const kind of tvKinds) {
      const ids = new Map(picks.filter((p) => p.kind === kind).map((p) => [p.x.id, p.m.best.tvmazeId]));
      if (ids.size) await commit(kind, (l) => l.map((x) => (ids.has(x.id) ? { ...x, tvmazeId: ids.get(x.id) } : x)), `Collegate a TVmaze: ${ids.size} serie`);
    }
    A().toast(`${picks.length} ${picks.length === 1 ? 'serie collegata' : 'serie collegate'} a TVmaze ✔`);
    tvRefresh(true);
  }

  const yearOf = (iso) => (iso ? Number(String(iso).slice(0, 4)) : null);
  const thisYear = () => new Date().getFullYear();
  // anno in cui hai visto un film: quelli della raffica non hanno un anno (li hai visti in passato), anche dopo avergli dato il voto
  const movieYear = (m) => m.watchedYear ?? (m.via === 'raffica' ? null : yearOf(m.addedAt));
  function goalDone(section, Y = thisYear()) {
    if (section === 'manga') return list('manga').reduce((a, m) => a + Object.entries(m.readYears || {}).filter(([v, y]) => y === Y && m.vols?.[v] === 'read').length, 0);
    if (section === 'books') return list('books').filter((b) => b.read && b.readYear === Y).length;
    if (section === 'movies') return list('movies').filter((m) => m.score != null && movieYear(m) === Y).length;
    if (section === 'series') return list('series').filter((x) => x.status === 'Completata' && (x.finishedYear ?? yearOf(x.updatedAt || x.addedAt)) === Y).length;
    return 0;
  }
  // contesto per gli obiettivi: titoli da cui pescare e quando un titolo conta come finito
  function goalCtx(section) {
    const same = (a, b) => norm(a) === norm(b);
    const C = (x, sub) => ({ title: x.title, cover: x.cover || '', sub });
    const ctx = { count: (y) => goalDone(section, y), candidates: [], isDone: () => false };
    // un titolo conta come fatto se è stato finito nell'anno della lista o dopo (o se l'anno non è noto)
    const fromYear = (y, year) => !year || y == null || y >= year;
    if (section === 'manga') {
      const fullyRead = (m) => m.total > 0 && range(1, m.total).every((v) => m.vols?.[v] === 'read');
      const lastRead = (m) => { const ys = Object.values(m.readYears || {}); return ys.length ? Math.max(...ys) : null; };
      ctx.candidates = list('manga').filter((m) => !fullyRead(m)).map((m) => { const s = mStats(m); return C(m, isSingle(m) ? 'Volume unico' : `${s.read}/${m.total} letti`); });
      ctx.isDone = (t, year) => list('manga').some((m) => same(m.title, t) && fullyRead(m) && fromYear(lastRead(m), year));
    }
    if (section === 'books') {
      ctx.candidates = [...list('books').filter((b) => !b.read).map((b) => C(b, b.author || 'Da leggere')), ...list('books-wishlist').map((w) => C(w, 'Da comprare'))];
      ctx.isDone = (t, year) => list('books').some((b) => same(b.title, t) && b.read && fromYear(b.readYear, year));
    }
    if (section === 'movies') {
      ctx.candidates = list('movies-watchlist').map((w) => C(w, [w.year, w.director].filter(Boolean).join(' · ') || 'Da vedere'));
      ctx.isDone = (t, year) => list('movies').some((m) => same(m.title, t) && m.score != null && fromYear(movieYear(m), year));
    }
    if (section === 'series') {
      ctx.candidates = [...list('series').filter((x) => x.status === 'In corso').map((x) => C(x, `In corso · ${epLabel(x.at, x)}`)), ...list('series-watchlist').map((w) => C(w, 'Da vedere'))];
      ctx.isDone = (t, year) => list('series').some((x) => same(x.title, t) && x.status === 'Completata' && fromYear(x.finishedYear ?? yearOf(x.updatedAt || x.addedAt), year));
    }
    return ctx;
  }

  // ---------- elementi comuni ----------
  const tag = (t, cls = '') => `<span class="m-tag ${cls}">${t}</span>`;
  const star = (kind, id, on) => `<button type="button" class="star${on ? ' on' : ''}" data-m="fav" data-kind="${kind}" data-mid="${esc(id)}" aria-pressed="${!!on}" title="${on ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}" aria-label="${on ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}">${on ? '★' : '☆'}</button>`;
  const scoreBadge = (s) => `<span class="score ${A().scoreClass(s)}">${s ?? '–'}</span>`;
  const hashOf = (section, tab) => `#${SECTIONS[section].hash}${tab && tab !== 'home' ? `/${tab}` : ''}`;
  const stat = (label, value, sub = '') => `<div class="stat"><div class="stat-label">${label}</div><div class="stat-value">${value}</div><div class="stat-sub">${sub}</div></div>`;
  const cardHead = (title, tab, pick = false) => `<div class="card-head"><h2>${title}</h2>${pick || tab ? `<span class="card-head-r">${pick ? pickMini() : ''}${tab ? `<a href="${hashOf(cur.section, tab)}" class="link">Vedi tutti →</a>` : ''}</span>` : ''}</div>`;

  function row({ kind, id, cov, title, sub = '', note = '', tags = [], side = '', rank = null, act = 'edit', extra = '' }) {
    return `<li class="m-item m-click" data-m="${act}" data-kind="${kind}" data-mid="${esc(id)}">
      ${rank != null ? `<span class="m-rank">${rank}</span>` : ''}${cover(cov, title, 'md')}
      <div class="m-main"><span class="m-title">${esc(title)}</span>${sub || note ? `<span class="m-sub">${esc(sub)}${note}</span>` : ''}
        ${tags.length ? `<div class="m-tags">${tags.join('')}</div>` : ''}${extra}</div>
      ${side ? `<div class="m-side">${side}</div>` : ''}</li>`;
  }
  function mini({ kind, id, cov, title, sub = '', right = '', rank = null, act = 'edit' }) {
    return `<li class="mini-item m-click" data-m="${act}" data-kind="${kind}" data-mid="${esc(id)}">
      ${rank != null ? `<span class="mini-rank">${rank}</span>` : ''}${cover(cov, title, 'xs')}
      <span class="mini-main"><span class="mini-title">${esc(title)}</span><span class="mini-sub">${esc(sub)}</span></span>
      <span class="mini-date">${right}</span></li>`;
  }
  function favShelf(kind, items, act = 'edit') {
    if (!items.length) return '<p class="empty">Tocca ☆ su un titolo per aggiungerlo ai preferiti.</p>';
    return `<div class="m-shelf">${items.slice(0, 12).map((x) => `<button type="button" class="m-shelf-item" data-m="${act}" data-kind="${kind}" data-mid="${esc(x.id)}" title="${esc(x.title)}">${cover(x.cover, x.title, 'fill')}<span>${esc(x.title)}</span></button>`).join('')}</div>`;
  }
  const filters = (key, opts) => `<div class="m-filters">${opts.map(([k, l]) => `<button type="button" class="chip m-chip${(cur.filter[key] || 'all') === k ? ' on' : ''}" data-m="filter" data-key="${key}" data-val="${k}">${l}</button>`).join('')}</div>`;
  const searchBox = (key, ph) => `<div class="toolbar m-toolbar"><input type="search" data-m-search="${key}" placeholder="${ph}" value="${esc(cur.search[key] || '')}" autocomplete="off"></div>`;
  const matches = (key, ...fields) => { const q = norm(cur.search[key]); return !q || fields.some((f) => norm(f).includes(q)); };
  const filterOf = (key) => cur.filter[key] || 'all';
  const byTitle = (a, b) => collator.compare(a.title, b.title);
  const byAdded = (a, b) => (b.addedAt || '').localeCompare(a.addedAt || '');
  function withRanks(items) {
    let rank = 0; let prev = null;
    return items.map((x, i) => { if (x.score !== prev) { rank = i + 1; prev = x.score; } return { x, rank }; });
  }
  const avg = (arr) => (arr.length ? Math.round(arr.reduce((a, x) => a + x.score, 0) / arr.length) : '–');

  function head(title, sub, addLabel) {
    return `<div class="view-head">
      <div class="m-head"><div><h1>${title}</h1>${sub ? `<p class="muted small m-head-sub">${sub}</p>` : ''}</div></div>
      ${addLabel ? `<button type="button" class="btn primary" data-m="add">+ ${addLabel}</button>` : ''}</div>`;
  }

  // ---------- navigazione ----------
  function renderNav() {
    const s = SECTIONS[cur.section];
    if (!s) return;
    $('#media-tabs').innerHTML = s.tabs.map(([k, l]) => `<a href="${hashOf(cur.section, k)}" class="${document.body.dataset.view === 'media' && cur.tab === k ? 'active' : ''}">${l}</a>`).join('')
      + '<a href="#impostazioni" data-view="impostazioni" title="Impostazioni" aria-label="Impostazioni">⚙</a>';
    const nav = $('#media-nav');
    nav.style.gridTemplateColumns = `repeat(${s.tabs.length}, 1fr)`;
    nav.innerHTML = s.tabs.map(([k, l, ic]) => `<a href="${hashOf(cur.section, k)}" class="${document.body.dataset.view === 'media' && cur.tab === k ? 'active' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[ic]}</svg><span>${l}</span></a>`).join('');
  }

  // chiamata da app.js: #fumetti, #fumetti/libreria, #film/classifica…
  function show(hashName, tab) {
    const section = FROM_HASH[hashName];
    if (!section) return;
    if (cur.section !== section) { cur.section = section; }
    cur.tab = SECTIONS[section].tabs.some(([k]) => k === tab) ? tab : 'home';
    renderNav();
    loadSection();
  }
  function loadSection() {
    const { section } = cur;
    const redraw = () => { if (cur.section === section) render(); };
    checkProfile();
    const wait = isLoaded(section) ? null : ensure(section);
    render();
    if (wait) wait.then(redraw).catch((err) => { redraw(); A().toast(err.message, 'error'); });
  }
  function setSection(section) { cur.section = section; renderNav(); }

  // ridisegna riusando le copertine già in pagina: ricrearle le farebbe sparire per un attimo (lampeggio)
  function paint(view, html) {
    const t = document.createElement('template'); t.innerHTML = html;
    const key = (el) => (el.tagName === 'IMG' ? `${el.className}|${el.getAttribute('src')}` : el.dataset.cover);
    const old = new Map();
    view.querySelectorAll('.cover').forEach((el) => { const k = key(el); if (k) old.set(k, [...(old.get(k) || []), el]); });
    t.content.querySelectorAll('img.cover').forEach((el) => { const o = old.get(key(el))?.shift(); if (o) el.replaceWith(o); });
    view.replaceChildren(t.content);
  }
  function render() {
    const view = $('#view-media');
    if (!view || view.hidden || !cur.section) return;
    checkProfile();
    if (!isLoaded(cur.section)) {
      const failed = SECTIONS[cur.section].files.some((k) => cache.failed.has(k));
      view.innerHTML = `${head(SECTIONS[cur.section].label, '')}${failed ? '<div class="card empty-state"><p>Non riesco a leggere i dati di questa sezione.</p><button type="button" class="btn" data-m="reload">Riprova</button></div>' : '<p class="empty">Caricamento…</p>'}`;
      return;
    }
    const focus = document.activeElement?.dataset?.mSearch;
    paint(view, { manga: renderManga, books: renderBooks, movies: renderMovies, series: renderSeries }[cur.section]());
    if (focus) { const inp = $(`[data-m-search="${focus}"]`, view); if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); } }
  }

  // ---------- MANGA ----------
  function mangaRow(m) {
    const s = mStats(m);
    if (isSingle(m)) {
      const st = singleState(m);
      const tags = [tag('Volume unico'), st === 'read' ? tag('✓ Letto', 'ok') : st === 'own' ? tag('Da leggere', 'blue') : tag('Da comprare', 'warn'), ...tagChips(m)];
      return row({ kind: 'manga', id: m.id, cov: m.cover, title: m.title, sub: m.author, tags, side: star('manga', m.id, m.favorite), act: 'volumes' });
    }
    const tags = [pubTag(m.pub), tag(`${s.own}/${m.total} vol.`), s.missing ? tag(`${s.missing} ${s.missing === 1 ? 'mancante' : 'mancanti'}`, 'warn') : tag('Hai tutti i volumi', 'ok')].filter(Boolean);
    if (s.toRead) tags.push(tag(`${s.toRead} da leggere`, 'blue')); else if (s.own) tags.push(tag('✓ Letto tutto', 'ok'));
    if (nVariants(m)) tags.push(tag(`✦ ${nVariants(m)} variant`, 'mtag'));
    tags.push(...tagChips(m));
    const extra = `<div class="m-progress" aria-hidden="true"><i style="width:${(s.read / m.total) * 100}%"></i><i class="own" style="width:${((s.own - s.read) / m.total) * 100}%"></i></div>`;
    return row({ kind: 'manga', id: m.id, cov: m.cover, title: m.title, sub: m.author, tags, side: star('manga', m.id, m.favorite), act: 'volumes', extra });
  }
  // libreria: un gruppo a tendina per ogni tag (es. Batman) con i totali; chiuso mostra quanti volumi, letti e da leggere.
  // Un fumetto con più tag sta in ognuno dei suoi gruppi; quelli senza tag restano sotto, uno per riga.
  function mangaGroups(items) {
    const groups = new Map();
    items.forEach((m) => mTags(m).forEach((t) => { const k = norm(t); if (!groups.has(k)) groups.set(k, { t, items: [] }); groups.get(k).items.push(m); }));
    const searching = !!norm(cur.search.manga);
    const html = [...groups.entries()].sort((a, b) => b[1].items.length - a[1].items.length || collator.compare(a[1].t, b[1].t)).map(([k, g]) => {
      const tot = g.items.map(mStats).reduce((a, s, i) => ({ vols: a.vols + g.items[i].total, own: a.own + s.own, read: a.read + s.read, toRead: a.toRead + s.toRead, missing: a.missing + s.missing }), { vols: 0, own: 0, read: 0, toRead: 0, missing: 0 });
      const open = searching || cur.open.has(`manga:${k}`);
      const covers = g.items.slice(0, 3).map((m) => cover(m.cover, m.title, 'xs')).join('');
      const tags = [tag(`${tot.read} ${tot.read === 1 ? 'letto' : 'letti'}`, 'ok'), tot.toRead ? tag(`${tot.toRead} da leggere`, 'blue') : '', tot.missing ? tag(`${tot.missing} da comprare`, 'warn') : ''].filter(Boolean).join('');
      return `<li class="m-group${open ? ' open' : ''}">
        <button type="button" class="m-group-head" data-m="mgroup" data-v="${esc(k)}" aria-expanded="${open}">
          <span class="m-group-covers" aria-hidden="true">${covers}</span>
          <span class="m-main"><span class="m-title"># ${esc(g.t)}</span>
            <span class="m-sub">${g.items.length} ${g.items.length === 1 ? 'fumetto' : 'fumetti'} · ${tot.vols} ${tot.vols === 1 ? 'volume' : 'volumi'}</span>
            <span class="m-tags">${tags}</span>
            <span class="m-progress" aria-hidden="true"><i style="width:${tot.vols ? (tot.read / tot.vols) * 100 : 0}%"></i><i class="own" style="width:${tot.vols ? (tot.toRead / tot.vols) * 100 : 0}%"></i></span></span>
          <span class="m-group-chev" aria-hidden="true">›</span></button>
        ${open ? `<ul class="m-list m-group-list">${g.items.map(mangaRow).join('')}</ul>` : ''}</li>`;
    }).join('');
    const rest = items.filter((m) => !mTags(m).length).map(mangaRow).join('');
    return `<ul class="m-list">${html}${rest}</ul>`;
  }
  function renderManga() {
    const all = list('manga');
    const stats = all.map((m) => ({ m, s: mStats(m) }));
    const tot = stats.reduce((a, { s }) => ({ own: a.own + s.own, read: a.read + s.read, missing: a.missing + s.missing }), { own: 0, read: 0, missing: 0 });
    if (cur.tab === 'home') {
      const reading = stats.filter(({ s }) => s.toRead > 0).sort((a, b) => a.s.toRead - b.s.toRead);
      const close = stats.filter(({ s }) => s.missing > 0).sort((a, b) => a.s.missing - b.s.missing);
      // in libreria solo quelli di cui hai almeno un volume; gli altri sono solo da comprare
      const inLib = stats.filter(({ s }) => s.own > 0).map(({ m }) => m); const nBuyOnly = all.length - inLib.length;
      const nS = inLib.filter(isSingle).length; const nG = inLib.length - nS;
      const count = [nG ? `${nG} ${nG === 1 ? 'saga' : 'saghe'}` : '', nS ? `${nS} ${nS === 1 ? 'volume unico' : 'volumi unici'}` : ''].filter(Boolean).join(' e ');
      const sub = [count ? `${count} in libreria` : 'Nessun fumetto in libreria', nBuyOnly ? `${nBuyOnly} da comprare` : ''].filter(Boolean).join(' · ');
      return `${head('Fumetti', sub, 'Aggiungi')}
        <div class="stats">${stat('Volumi', fmtInt.format(tot.own), 'posseduti')}${stat('Letti', fmtInt.format(tot.read), `${tot.own ? Math.round((tot.read / tot.own) * 100) : 0}% dei posseduti`)}${stat('Mancanti', fmtInt.format(tot.missing), 'da comprare')}</div>
        ${pickManga().length ? pickCard('Cosa leggo stasera?', pickManga().length === 1 ? 'Ce n\'è uno pronto in casa' : `Ne scelgo uno tra i ${pickManga().length} col prossimo volume in casa`) : ''}
        ${A().goalCard('manga', goalCtx('manga'))}
        <div class="grid-2">
          <div class="card">${cardHead('Prossimo da leggere', 'libreria', pickManga().length > 1)}<ol class="mini-list">${reading.slice(0, 5).map(({ m, s }) => mini({ kind: 'manga', id: m.id, cov: m.cover, title: isSingle(m) ? m.title : `${m.title} · Vol. ${nextToRead(m)}`, sub: isSingle(m) ? 'Volume unico da leggere' : `${s.toRead} ${s.toRead === 1 ? 'volume' : 'volumi'} da leggere`, act: 'volumes' })).join('') || '<li class="empty">Hai letto tutti i volumi che possiedi.</li>'}</ol></div>
          <div class="card">${cardHead('Più vicine al completamento', 'comprare')}<ol class="mini-list">${close.slice(0, 5).map(({ m, s }) => mini({ kind: 'manga', id: m.id, cov: m.cover, title: m.title, sub: isSingle(m) ? 'Volume unico' : `Vol. ${volRanges(missingVols(m))}`, right: isSingle(m) ? 'da comprare' : `${s.missing} ${s.missing === 1 ? 'mancante' : 'mancanti'}`, act: 'buy' })).join('') || '<li class="empty">Nessun volume mancante.</li>'}</ol></div>
        </div>
        <div class="card">${cardHead('★ Preferiti')}${favShelf('manga', all.filter((m) => m.favorite).sort(byTitle), 'volumes')}</div>`;
    }
    if (cur.tab === 'libreria') {
      const f = filterOf('manga');
      const owned = stats.filter(({ s }) => s.own > 0); // quelli senza nessun volume in casa stanno solo in Da comprare
      const items = owned.filter(({ m, s }) => (f === 'all' || (f === 'fav' ? m.favorite : f === 'single' ? isSingle(m) : f === 'ongoing' ? m.pub === 'ongoing' : f === 'ended' ? m.pub === 'ended' : f === 'reading' ? s.toRead > 0 : s.missing > 0)) && matches('manga', m.title, m.author, ...mTags(m)))
        .map(({ m }) => m).sort(byTitle);
      return `${head('Libreria fumetti', 'Tocca un fumetto per segnare i volumi posseduti e letti', 'Aggiungi')}
        ${searchBox('manga', 'Cerca un fumetto, un autore o un tag…')}
        ${filters('manga', [['all', 'Tutte'], ['fav', '★ Preferite'], ['reading', 'Da leggere'], ['missing', 'Mi mancano volumi'], ['single', 'Volumi unici'], ['ongoing', '✍ In corso'], ['ended', '📕 Concluse']])}
        ${items.length ? mangaGroups(items) : `<ul class="m-list"><li class="empty">${owned.length ? 'Nessun fumetto con questo filtro.' : all.length ? 'Nessun fumetto in casa: quelli da comprare sono in “Da comprare”.' : 'Nessun fumetto: aggiungi il primo con “+”.'}</li></ul>`}`;
    }
    // da comprare: le saghe con volumi mancanti
    const items = stats.filter(({ m, s }) => s.missing > 0 && matches('manga-buy', m.title, m.author)).sort((a, b) => a.s.missing - b.s.missing || byTitle(a.m, b.m));
    const nBuy = stats.filter(({ s }) => s.missing).length;
    return `${head('Fumetti da comprare', `${fmtInt.format(tot.missing)} ${tot.missing === 1 ? 'volume mancante' : 'volumi mancanti'} in ${nBuy} ${nBuy === 1 ? 'fumetto' : 'fumetti'}`, 'Aggiungi')}
      ${searchBox('manga-buy', 'Cerca un fumetto…')}
      <ul class="m-list">${items.map(({ m, s }) => row({ kind: 'manga', id: m.id, cov: m.cover, title: m.title, sub: isSingle(m) ? [m.author, 'Volume unico'].filter(Boolean).join(' · ') : `Vol. ${volRanges(missingVols(m))}`,
        tags: isSingle(m) ? [tag('Da comprare', 'warn')] : [tag(`${s.missing} da comprare`, 'warn'), tag(`${s.own}/${m.total} posseduti`)], side: '<span class="m-chev" aria-hidden="true">›</span>', act: 'buy' })).join('')
        || '<li class="empty">Nessun volume mancante: hai tutti i fumetti.</li>'}</ul>`;
  }

  // ---------- LIBRI ----------
  function bookRow(b) {
    return row({ kind: 'books', id: b.id, cov: b.cover, title: b.title,
      sub: [b.author, b.saga].filter(Boolean).join(' · '),
      tags: [tag(esc(b.format || 'Cartaceo')), b.read ? tag(b.readYear ? `✓ Letto nel ${b.readYear}` : '✓ Letto', 'ok') : tag('Da leggere', 'warn'), pubTag(b.pub)].filter(Boolean),
      side: `${star('books', b.id, b.favorite)}<button type="button" class="m-check" role="checkbox" aria-checked="${!!b.read}" data-m="toggle-read" data-mid="${esc(b.id)}" aria-label="${esc(b.title)}: letto" title="${b.read ? 'Letto: tocca per segnarlo da leggere' : 'Da leggere: tocca quando lo hai letto'}"><i aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5.5 12.5l4.2 4.2 8.8-9.2"/></svg></i></button>` });
  }
  function wishRow(kind, w, buttons) {
    return row({ kind, id: w.id, cov: w.cover, title: w.title, sub: [w.year, w.author || w.director, w.where].filter(Boolean).join(' · '),
      tags: [kind === 'series-watchlist' && w.seasons?.length ? tag(seasonsLabel(w)) : '', w.notes ? tag(esc(w.notes)) : ''].filter(Boolean), side: buttons });
  }
  function renderBooks() {
    const books = list('books'); const wish = list('books-wishlist');
    const read = books.filter((b) => b.read).length;
    if (cur.tab === 'home') {
      return `${head('Libri', `${books.length} ${books.length === 1 ? 'libro' : 'libri'} in libreria`, 'Aggiungi libro')}
        <div class="stats">${stat('Libri', books.length, 'posseduti')}${stat('Letti', read, `${books.filter((b) => b.read && b.readYear === new Date().getFullYear()).length} quest'anno`)}${stat('Da comprare', wish.length, 'nella lista')}</div>
        ${A().goalCard('books', goalCtx('books'))}
        <div class="grid-2">
          <div class="card">${cardHead('Da leggere', 'libreria')}<ol class="mini-list">${books.filter((b) => !b.read).sort(byAdded).slice(0, 5).map((b) => mini({ kind: 'books', id: b.id, cov: b.cover, title: b.title, sub: [b.author, b.format].filter(Boolean).join(' · ') })).join('') || '<li class="empty">Hai letto tutti i tuoi libri.</li>'}</ol></div>
          <div class="card">${cardHead('Da comprare', 'comprare')}<ol class="mini-list">${wish.slice().sort(byAdded).slice(0, 5).map((w) => mini({ kind: 'books-wishlist', id: w.id, cov: w.cover, title: w.title, sub: w.author || '' })).join('') || '<li class="empty">La lista è vuota.</li>'}</ol></div>
        </div>
        <div class="card">${cardHead('★ Preferiti')}${favShelf('books', books.filter((b) => b.favorite).sort(byTitle))}</div>`;
    }
    if (cur.tab === 'libreria') {
      const f = filterOf('books');
      const items = books.filter((b) => (f === 'all' || (f === 'fav' ? b.favorite : f === 'ongoing' ? b.pub === 'ongoing' : f === 'ended' ? b.pub === 'ended' : f === 'read' ? b.read : !b.read)) && matches('books', b.title, b.author, b.saga)).sort(byTitle);
      return `${head('Libreria libri', `${read} letti su ${books.length}`, 'Aggiungi libro')}
        ${searchBox('books', 'Cerca un titolo o un autore…')}
        ${filters('books', [['all', 'Tutti'], ['fav', '★ Preferiti'], ['read', 'Letti'], ['unread', 'Da leggere'], ['ongoing', '✍ Saga in corso'], ['ended', '📕 Saga conclusa']])}
        <ul class="m-list">${items.map(bookRow).join('') || `<li class="empty">${books.length ? 'Nessun libro con questo filtro.' : 'Nessun libro: aggiungi il primo con “+”.'}</li>`}</ul>`;
    }
    const items = wish.filter((w) => matches('books-buy', w.title, w.author)).sort(byAdded);
    return `${head('Libri da comprare', 'Con “✔ Comprato” il libro passa in libreria', 'Aggiungi')}
      ${searchBox('books-buy', 'Cerca…')}
      <ul class="m-list">${items.map((w) => wishRow('books-wishlist', w, `<button type="button" class="btn small primary" data-m="bought-book" data-mid="${esc(w.id)}">✔ Comprato</button>`)).join('') || '<li class="empty">La lista è vuota: aggiungi un libro con “+”.</li>'}</ul>`;
  }

  // ---------- FILM ----------
  const epFavChip = (s) => { const n = favEps(s).length; return `<button type="button" class="m-tag m-epfav${n ? ' on' : ''}" data-m="epfav" data-mid="${esc(s.id)}" aria-label="Episodi preferiti di ${esc(s.title)}">${n ? `★ ${n} ep.` : '☆ Episodi'}</button>`; };
  // Home: gli ultimi episodi segnati come preferiti, di tutte le serie
  function epFavCard(all) {
    const items = all.flatMap((s) => favEps(s).map((x) => ({ s, x }))).sort((a, b) => (b.x.at || '').localeCompare(a.x.at || '') || b.x.s - a.x.s || b.x.e - a.x.e);
    if (!items.length) return '';
    const open = cur.open.has('epfav');
    return `<div class="card">${cardHead('★ Episodi preferiti')}<ol class="mini-list">${(open ? items : items.slice(0, 5)).map(({ s, x }) => `<li class="mini-item m-click" data-m="epfav" data-mid="${esc(s.id)}" data-v="${x.s}">${cover(s.cover, s.title, 'xs')}
        <span class="mini-main"><span class="mini-title">${esc(x.name || s.title)}</span>${x.name ? `<span class="mini-sub">${esc(s.title)}</span>` : ''}</span><span class="m-ep">${epLabel(x, s)}</span></li>`).join('')}</ol>
      ${items.length > 5 ? `<button type="button" class="btn small ghost m-more" data-m="epfav-all">${open ? 'Mostra meno' : `Mostra tutti (${items.length})`}</button>` : ''}</div>`;
  }
  function rankRows(kind, items) {
    return withRanks(items).map(({ x, rank }) => row({ kind, id: x.id, cov: x.cover, title: x.title, rank,
      sub: kind === 'series' ? seasonsLabel(x) : [x.year, x.director].filter(Boolean).join(' · '),
      tags: kind === 'series' ? [tag(x.status === 'Abbandonata' ? `Abbandonata${x.at?.e ? ` a ${epLabel(x.at, x)}` : ''}` : 'Completata', x.status === 'Abbandonata' ? 'red' : 'ok'), epFavChip(x)] : [],
      side: `${scoreBadge(x.score)}${star(kind, x.id, x.favorite)}` })).join('');
  }
  function renderMovies() {
    const seen = list('movies').filter((m) => m.score != null).sort((a, b) => b.score - a.score || byTitle(a, b));
    const unrated = list('movies').filter((m) => m.score == null).sort(byTitle);
    const todo = list('movies-watchlist'); const owned = list('movies-owned');
    const scoreOf = new Map(list('movies').map((m) => [norm(m.title), m.score]));
    if (cur.tab === 'home') {
      const all = seen.length + unrated.length;
      return `${head('Film', `${all} film visti${unrated.length ? ` · ${seen.length} in classifica` : ''}`, 'Aggiungi film visto')}
        <div class="stats">${stat('Film visti', all, unrated.length ? `${unrated.length} senza voto` : 'in classifica')}${stat('Voto medio', avg(seen), 'su 100')}${stat('In possesso', owned.length, 'fisici')}</div>
        <button type="button" class="card pick-promo rf-promo" data-m="raffica"><span class="pick-die" aria-hidden="true">⚡</span>
          <span class="pick-promo-t"><strong>Raffica di film</strong><span>${all < 30 ? 'Segna in pochi minuti i film che hai già visto' : 'Ricordati altri film che hai visto: per decennio, genere o regista'}</span></span><span class="pick-chev" aria-hidden="true">›</span></button>
        ${A().goalCard('movies', goalCtx('movies'))}
        <div class="grid-2">
          <div class="card">${cardHead('Top 5', 'classifica')}<ol class="mini-list">${withRanks(seen).slice(0, 5).map(({ x, rank }) => mini({ kind: 'movies', id: x.id, cov: x.cover, title: x.title, sub: [x.year, x.director].filter(Boolean).join(' · '), right: scoreBadge(x.score), rank })).join('') || '<li class="empty">Nessun film in classifica.</li>'}</ol></div>
          <div class="card">${cardHead('Da vedere', 'vedere')}<ol class="mini-list">${todo.slice().sort(byAdded).slice(0, 5).map((w) => mini({ kind: 'movies-watchlist', id: w.id, cov: w.cover, title: w.title, sub: [w.year, w.director].filter(Boolean).join(' · ') })).join('') || '<li class="empty">Niente da vedere.</li>'}</ol></div>
        </div>
        <div class="card">${cardHead('★ Preferiti')}${favShelf('movies', list('movies').filter((m) => m.favorite).sort((a, b) => (b.score ?? -1) - (a.score ?? -1)))}</div>`;
    }
    if (cur.tab === 'classifica') {
      const f = filterOf('movies');
      const chips = [['all', 'Tutti'], ['fav', '★ Preferiti']];
      if (unrated.length) chips.push(['norate', `Senza voto · ${unrated.length}`]);
      if (f === 'norate') {
        const items = unrated.filter((m) => matches('movies', m.title, m.director, m.year));
        return `${head('Film visti senza voto', 'Fuori classifica: tocca “Dai il voto” per farli entrare', 'Aggiungi film visto')}
          ${searchBox('movies', 'Cerca un film o un regista…')}
          ${filters('movies', chips)}
          <ul class="m-list">${items.map((m) => row({ kind: 'movies', id: m.id, cov: m.cover, title: m.title, sub: [m.year, m.director].filter(Boolean).join(' · '),
            tags: [tag('Senza voto')], side: `${star('movies', m.id, m.favorite)}<button type="button" class="btn small primary" data-m="edit" data-kind="movies" data-mid="${esc(m.id)}">Dai il voto</button>` })).join('')
            || '<li class="empty">Nessun film con questa ricerca.</li>'}</ul>`;
      }
      const items = seen.filter((m) => (f === 'all' || m.favorite) && matches('movies', m.title, m.director, m.year));
      return `${head('Classifica film', `${seen.length} film · voto medio ${avg(seen)}`, 'Aggiungi film visto')}
        ${searchBox('movies', 'Cerca un film o un regista…')}
        ${filters('movies', chips)}
        <ul class="m-list">${rankRows('movies', items) || `<li class="empty">${seen.length ? 'Nessun film con questo filtro.' : 'Nessun film: aggiungi il primo con “+”.'}</li>`}</ul>`;
    }
    if (cur.tab === 'vedere') {
      const items = todo.filter((w) => matches('movies-todo', w.title, w.director)).sort(byAdded);
      return `${head('Film da vedere', 'Con “✔ Visto” gli dai il voto e il film entra in classifica', 'Aggiungi')}
        ${searchBox('movies-todo', 'Cerca…')}
        <ul class="m-list">${items.map((w) => wishRow('movies-watchlist', w, `<button type="button" class="btn small primary" data-m="seen-movie" data-mid="${esc(w.id)}">✔ Visto</button>`)).join('') || '<li class="empty">La lista è vuota: aggiungi un film con “+”.</li>'}</ul>`;
    }
    const count = (f) => owned.filter((x) => x.format === f).length;
    const items = owned.filter((x) => matches('movies-owned', x.title, x.edition, x.format)).sort(byTitle);
    return `${head('Film in possesso', `${owned.length} film fisici`, 'Aggiungi film')}
      <div class="stats">${stat('4K UHD', count('4K UHD'))}${stat('Blu-ray', count('Blu-ray'))}${stat('DVD', count('DVD'), count('Altro') ? `+ ${count('Altro')} altri` : '')}</div>
      ${searchBox('movies-owned', 'Cerca un film…')}
      <ul class="m-list">${items.map((x) => { const s = scoreOf.get(norm(x.title)); const isSeen = scoreOf.has(norm(x.title));
        return row({ kind: 'movies-owned', id: x.id, cov: x.cover, title: x.title, tags: [tag(esc(x.format || 'Altro'), 'blue'), x.edition ? tag(esc(x.edition)) : '', !isSeen ? tag('Non ancora visto', 'warn') : s == null ? tag('Visto, senza voto') : ''].filter(Boolean),
          side: `${s != null ? scoreBadge(s) : ''}${star('movies-owned', x.id, x.favorite)}` }); }).join('') || '<li class="empty">Nessun film fisico: aggiungi il primo con “+”.</li>'}</ul>`;
  }

  // ---------- SERIE ----------
  // ordine delle serie in corso, ricordato nel browser
  const SORT_KEY = 'tgl-series-sort';
  function seriesSort() {
    if (!cur.filter['series-sort']) { try { cur.filter['series-sort'] = localStorage.getItem(SORT_KEY) || 'all'; } catch { cur.filter['series-sort'] = 'all'; } }
    return cur.filter['series-sort'] === 'close' ? 'close' : 'all';
  }
  const seriesSortChips = () => filters('series-sort', [['all', '🕒 Recenti'], ['close', '🏁 Vicine alla fine']]).replace('m-filters', 'm-filters m-sort');
  // "919/1180 · Paese di Wano", sempre su una riga (se il nome è troppo lungo finisce con …; intero nella finestra della serie)
  const arcCount = (s) => { const a = arcOf(s); return a ? `<span class="m-arcline" title="Saga: ${esc(a.name)}">${seenEps(s)}/${totalEps(s)} · <b class="m-arc">${esc(a.name)}</b></span>` : ''; };
  function watchingRow(s, compact = false, showLeft = false) {
    const nx = nextEp(s);
    const nLeft = Math.max(0, totalEps(s) - seenEps(s));
    const leftTxt = nLeft ? `${nLeft === 1 ? 'manca 1 episodio' : `mancano ${fmtInt.format(nLeft)} episodi`}` : 'hai visto tutti gli episodi';
    const side = `<span class="m-ep">${epLabel(s.at, s)}</span>${nx ? `<button type="button" class="btn small primary" data-m="plus-ep" data-mid="${esc(s.id)}" title="Segna visto ${epLabel(nx, s)}">+1 ep.</button>` : ''}`;
    if (compact) {
      return `<li class="mini-item m-click" data-m="progress" data-kind="series" data-mid="${esc(s.id)}">${cover(s.cover, s.title, 'xs')}
        <span class="mini-main"><span class="mini-title">${esc(s.title)}</span><span class="mini-sub">${seriesSort() === 'close' ? leftTxt : arcCount(s) || `${seenEps(s)}/${totalEps(s)} episodi`}${tvNext(s) ? `${seriesSort() !== 'close' && arcOf(s) ? 'Prossimo' : ' · prossimo'} ${esc(tvNextLabel(s))}` : ''}</span>${seasonBars(s)}</span>
        <span class="m-side">${side}</span></li>`;
    }
    return row({ kind: 'series', id: s.id, cov: s.cover, title: s.title, sub: arcOf(s) ? '' : `${seenEps(s)}/${totalEps(s)} episodi · ${s.seasons.length} stag.`, note: arcCount(s), side, act: 'progress', extra: seasonBars(s),
      tags: [showLeft ? tag(`🏁 ${leftTxt}`, nLeft <= 3 ? 'ok' : '') : '', tvNext(s) ? tag(`📅 Prossimo: ${esc(tvNextLabel(s))}`, 'blue') : ''].filter(Boolean) });
  }
  function renderSeries() {
    const all = list('series'); const todo = list('series-watchlist');
    const ranked = all.filter((s) => s.score != null && s.status !== 'In corso').sort((a, b) => b.score - a.score || byTitle(a, b));
    // serie in corso: "Recenti" (ultima aggiornata prima) o "Vicine alla fine" (meno episodi mancanti, poi la percentuale più alta)
    const recent = (a, b) => (b.updatedAt || b.addedAt || '').localeCompare(a.updatedAt || a.addedAt || '');
    const left = (x) => Math.max(0, totalEps(x) - seenEps(x));
    const pct = (x) => (totalEps(x) ? seenEps(x) / totalEps(x) : 0);
    const sortClose = seriesSort() === 'close';
    const watching = all.filter((s) => s.status === 'In corso').sort(sortClose ? (a, b) => left(a) - left(b) || pct(b) - pct(a) || recent(a, b) : recent);
    tvRefresh();
    if (cur.tab === 'home') {
      const eps = all.reduce((a, s) => a + seenEps(s), 0);
      return `${head('Serie TV', `${ranked.length} serie viste · ${watching.length} in corso`, 'Aggiungi serie')}
        <div class="stats">${stat('Serie viste', ranked.length, 'in classifica')}${stat('Episodi', fmtInt.format(eps), 'visti')}${stat('Voto medio', avg(ranked), 'su 100')}</div>
        ${pickSeries().length ? pickCard('Cosa guardo stasera?', pickSeries().length === 1 ? 'Ce n\'è una pronta tra quelle in corso' : `Ne scelgo una tra le ${pickSeries().length} in corso`) : ''}
        ${tvCard()}
        ${A().goalCard('series', goalCtx('series'))}
        <div class="card">${cardHead('Stai guardando', 'incorso', pickSeries().length > 1)}${watching.length > 1 ? seriesSortChips() : ''}<ol class="mini-list">${watching.map((s) => watchingRow(s, true)).join('') || '<li class="empty">Nessuna serie in corso.</li>'}</ol></div>
        <div class="grid-2">
          <div class="card">${cardHead('Top 5', 'classifica')}<ol class="mini-list">${withRanks(ranked).slice(0, 5).map(({ x, rank }) => mini({ kind: 'series', id: x.id, cov: x.cover, title: x.title, sub: seasonsLabel(x), right: scoreBadge(x.score), rank })).join('') || '<li class="empty">Nessuna serie in classifica.</li>'}</ol></div>
          <div class="card">${cardHead('Da vedere', 'vedere')}<ol class="mini-list">${todo.slice().sort(byAdded).slice(0, 5).map((w) => mini({ kind: 'series-watchlist', id: w.id, cov: w.cover, title: w.title, sub: [w.year, seasonsLabel(w)].filter(Boolean).join(' · ') })).join('') || '<li class="empty">Niente da vedere.</li>'}</ol></div>
        </div>
        ${tvNextCard([...all.filter((s) => s.status !== 'Abbandonata'), ...todo])}
        <div class="card">${cardHead('★ Preferiti')}${favShelf('series', all.filter((s) => s.favorite).sort(byTitle))}</div>
        ${epFavCard(all)}
        ${tvLinkPrompt()}`;
    }
    if (cur.tab === 'incorso') {
      return `${head('In corso', 'Tocca una serie per scegliere stagione ed episodio; +1 ep. segna il successivo', 'Aggiungi serie')}
        ${pickSeries().length > 1 ? pickCard('Cosa guardo stasera?', `Ne scelgo una tra le ${pickSeries().length} in corso`) : ''}
        ${tvCard()}
        ${watching.length > 1 ? seriesSortChips() : ''}
        <ul class="m-list">${watching.map((s) => watchingRow(s, false, sortClose)).join('') || '<li class="empty">Nessuna serie in corso. Inizia una serie da “Da vedere” o aggiungila con “+”.</li>'}</ul>
        <p class="muted small">Le serie in corso non hanno voto: lo dai quando le finisci o le abbandoni.</p>`;
    }
    if (cur.tab === 'classifica') {
      const f = filterOf('series');
      const items = ranked.filter((s) => (f === 'all' || (f === 'fav' ? s.favorite : s.status === f)) && matches('series', s.title, s.year));
      return `${head('Classifica serie', `${ranked.length} serie · voto medio ${avg(ranked)}`, 'Aggiungi serie')}
        ${searchBox('series', 'Cerca una serie…')}
        ${filters('series', [['all', 'Tutte'], ['fav', '★ Preferite'], ['Completata', 'Completate'], ['Abbandonata', 'Abbandonate']])}
        <ul class="m-list">${rankRows('series', items) || `<li class="empty">${ranked.length ? 'Nessuna serie con questo filtro.' : 'Nessuna serie in classifica.'}</li>`}</ul>`;
    }
    const items = todo.filter((w) => matches('series-todo', w.title, w.where)).sort(byAdded);
    return `${head('Serie da vedere', '“▶ Inizia” la mette tra quelle in corso, “✔ Vista” ti chiede il voto', 'Aggiungi')}
      ${searchBox('series-todo', 'Cerca…')}
      <ul class="m-list">${items.map((w) => wishRow('series-watchlist', w, `<button type="button" class="btn small primary" data-m="start-series" data-mid="${esc(w.id)}">▶ Inizia</button><button type="button" class="btn small" data-m="seen-series" data-mid="${esc(w.id)}">✔ Vista</button>`)).join('') || '<li class="empty">La lista è vuota: aggiungi una serie con “+”.</li>'}</ul>`;
  }

  // ---------- finestra ----------
  const dlg = () => $('#media-dialog');
  function openDialog(title, body, actions = '') {
    $('#media-dialog').innerHTML = `<div class="dialog-head"><h2>${title}</h2><button type="button" class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
      <div class="m-dialog-body">${body}</div>${actions ? `<div class="form-actions">${actions}</div>` : ''}`;
    if (!dlg().open) dlg().showModal();
    dlg().scrollTop = 0;
  }
  // le modifiche fatte nella finestra (volumi, episodi) si salvano quando si chiude o si passa ad altro
  function flushWork() {
    const w = work; work = null;
    if (!w || !w.dirty) return;
    if (w.type === 'vols') {
      const m = find('manga', w.id); if (!m) return;
      const s0 = mStats(m); const s1 = mStats({ ...m, vols: w.vols });
      const bought = s1.own - s0.own;
      const msg = bought > 0 && s1.read === s0.read ? `${bought === 1 ? 'Comprato 1 volume' : `Comprati ${bought} volumi`}: ${m.title}` : `Volumi aggiornati: ${m.title}`;
      // anno in cui ogni volume è stato segnato come letto (per gli obiettivi dell'anno)
      const readYears = { ...(m.readYears || {}) };
      Object.keys(readYears).forEach((v) => { if (w.vols[v] !== 'read') delete readYears[v]; });
      Object.entries(w.vols).forEach(([v, st]) => { if (st === 'read' && m.vols?.[v] !== 'read') readYears[v] = thisYear(); });
      Object.keys(w.variants || {}).forEach((v) => { if (!w.vols[v]) delete w.variants[v]; }); // senza nessuna copia non c'è nemmeno la variant
      update('manga', w.id, { vols: w.vols, readYears, variants: w.variants || {} }, msg);
    }
    if (w.type === 'progress') {
      const s = find('series', w.id); if (!s) return;
      if (w.favDirty) { // senza updatedAt: segnare un preferito non sposta la serie tra le recenti né cambia l'anno in cui è finita
        const favs = w.favs.map((x) => ({ ...x, name: x.name || epName(s, w.names, x) || undefined }));
        commit('series', (l) => l.map((x) => (x.id === w.id ? { ...x, favEps: favs } : x)), `Episodi preferiti: ${s.title}`);
      }
      // anche la numerazione non tocca updatedAt; insieme agli episodi visti basta un salvataggio solo
      const num = !!w.epAbs !== !!s.epAbs ? { epAbs: w.epAbs || undefined } : null;
      if (num && !w.epDirty) commit('series', (l) => l.map((x) => (x.id === w.id ? { ...x, ...num } : x)), `Numeri degli episodi: ${s.title}`);
      if (w.epDirty) update('series', w.id, { at: w.at, ...num }, `Arrivato a ${epLabel(w.at)}: ${s.title}`);
    }
  }

  // --- volumi di una saga
  function openVolumes(id, keepScroll = false) {
    const m = find('manga', id); if (!m) return;
    if (!work || work.type !== 'vols' || work.id !== id) { flushWork(); work = { type: 'vols', id, vols: { ...(m.vols || {}) }, variants: { ...mVariants(m) }, vmode: false, dirty: false }; }
    work.view = 'vols';
    const mm = { ...m, vols: work.vols }; const s = mStats(mm);
    const scroll = dlg().scrollTop;
    if (isSingle(m)) {
      const st = work.vols[1] || '';
      openDialog(esc(m.title), `
      <div class="m-dlg-top">${cover(m.cover, m.title, 'md')}<div class="m-main"><span class="m-sub">${esc(m.author || '')}${m.author ? ' · ' : ''}Volume unico</span>${mTags(m).length ? `<div class="m-tags">${tagChips(m).join('')}</div>` : ''}</div>${star('manga', m.id, m.favorite)}</div>
      <div class="segmented m-single-state" role="group" aria-label="Stato del volume">${SINGLE_STATES.map(([k, l]) => `<button type="button" data-m="svol" data-v="${k}" aria-selected="${st === k}">${l}</button>`).join('')}</div>
      <p class="muted small">Le modifiche si salvano quando chiudi.</p>
      <div class="form-actions left"><button type="button" class="btn small ghost" data-m="edit" data-kind="manga" data-mid="${esc(m.id)}">Modifica</button></div>`,
      '<span class="spacer"></span><button type="button" class="btn primary" data-close>Fatto</button>');
      return;
    }
    openDialog(esc(m.title), `
      <div class="m-dlg-top">${cover(m.cover, m.title, 'md')}<div class="m-main"><span class="m-sub">${esc(m.author || '')}${m.author ? ' · ' : ''}${m.total} volumi nella saga</span>
        <div class="m-tags">${tag(`${s.own} ${s.own === 1 ? 'posseduto' : 'posseduti'}`)}${tag(`${s.read} ${s.read === 1 ? 'letto' : 'letti'}`, 'blue')}${tag(`${s.missing} ${s.missing === 1 ? 'mancante' : 'mancanti'}`, 'warn')}${nVariants({ ...m, variants: work.variants }) ? tag(`✦ ${nVariants({ ...m, variants: work.variants })} variant`, 'mtag') : ''}</div></div>${star('manga', m.id, m.favorite)}</div>
      <div class="segmented m-vmode" role="group" aria-label="Cosa segni toccando un volume">
        <button type="button" data-m="vmode" data-v="" aria-selected="${!work.vmode}">Posseduti e letti</button>
        <button type="button" data-m="vmode" data-v="1" aria-selected="${!!work.vmode}">✦ Variant</button></div>
      <div class="m-vol-grid">${range(1, m.total).map((v) => { const st = work.vols[v]; const va = work.variants[v];
        return `<button type="button" class="m-vol${st === 'read' ? ' read' : st === 'own' ? ' own' : ''}${va ? ` var var-${va}` : ''}" data-m="vol" data-v="${v}" aria-label="Volume ${v}: ${st === 'read' ? 'letto' : st === 'own' ? 'posseduto' : 'mancante'}${va === 'plus' ? ', anche in variant' : va === 'only' ? ', solo in variant' : ''}">${v}</button>`; }).join('')}</div>
      <div class="m-legend"><span><i></i>Mancante (da comprare)</span><span><i class="own"></i>Posseduto</span><span><i class="read"></i>Letto</span><span><b class="vdot">✦</b>Anche la variant</span><span><b class="vdot only">✦</b>Solo la variant</span></div>
      <p class="muted small">${work.vmode ? 'Tocca un volume per segnare la variant: se non avevi l’edizione normale conta come posseduto (solo variant); toccando ancora aggiungi l’edizione normale, poi togli la variant. Ogni volume conta una volta sola.' : 'Tocca un volume: mancante → posseduto → letto → mancante.'} Le modifiche si salvano quando chiudi.</p>
      <div class="form-actions left"><button type="button" class="btn small" data-m="all-read">✓ Tutti i posseduti letti</button>${s.missing ? `<button type="button" class="btn small" data-m="buy" data-kind="manga" data-mid="${esc(m.id)}">🛒 Volumi mancanti</button>` : ''}<button type="button" class="btn small ghost" data-m="edit" data-kind="manga" data-mid="${esc(m.id)}">Modifica</button></div>`,
    '<span class="spacer"></span><button type="button" class="btn primary" data-close>Fatto</button>');
    if (keepScroll) dlg().scrollTop = scroll;
  }
  function cycleVol(v) {
    if (work.vmode && work.view !== 'buy') {
      const va = work.variants[v];
      if (!va) { if (work.vols[v]) work.variants[v] = 'plus'; else { work.vols[v] = 'own'; work.variants[v] = 'only'; } }
      else if (va === 'only') work.variants[v] = 'plus'; // poi hai preso anche l'edizione normale
      else delete work.variants[v];
      work.dirty = true; openVolumes(work.id, true); return;
    }
    const st = work.vols[v];
    if (!st) work.vols[v] = 'own'; else if (st === 'own') work.vols[v] = 'read'; else { delete work.vols[v]; if (work.variants) delete work.variants[v]; }
    work.dirty = true;
    if (work.view === 'buy') openBuy(work.id, true); else openVolumes(work.id, true);
  }
  // --- volumi da comprare di una saga
  function openBuy(id, keepScroll = false) {
    const m = find('manga', id); if (!m) return;
    if (!work || work.type !== 'vols' || work.id !== id) { flushWork(); work = { type: 'vols', id, vols: { ...(m.vols || {}) }, variants: { ...mVariants(m) }, vmode: false, dirty: false }; }
    work.view = 'buy';
    const miss = missingVols(m);
    const scroll = dlg().scrollTop;
    openDialog(`${esc(m.title)}: da comprare`, miss.length ? `
      <p class="muted small">${isSingle(m) ? 'Volume unico: segnalo quando l\'hai comprato' : `${miss.length === 1 ? '1 volume mancante' : `${miss.length} volumi mancanti`} su ${m.total}. Segna quelli che hai comprato`}: si salvano quando chiudi.</p>
      <ul class="m-buy-list">${miss.map((v) => { const got = !!work.vols[v]; return `<li class="${got ? 'got' : ''}"><span class="m-vn">${isSingle(m) ? 'Volume' : `Vol. ${v}`}</span><span class="m-sub">${got ? 'Comprato' : esc(m.title)}</span>
        <button type="button" class="btn small ${got ? 'ghost' : 'primary'}" data-m="buy-vol" data-v="${v}">${got ? 'Annulla' : '✔ Comprato'}</button></li>`; }).join('')}</ul>
      ${isSingle(m) ? `<div class="form-actions left"><button type="button" class="btn small ghost" data-m="edit" data-kind="manga" data-mid="${esc(m.id)}">Modifica</button></div>` : `<div class="form-actions left"><button type="button" class="btn small" data-m="buy-all">✔ Comprati tutti</button><button type="button" class="btn small ghost" data-m="volumes" data-kind="manga" data-mid="${esc(m.id)}">Apri la saga</button></div>`}`
      : `<p class="empty">${isSingle(m) ? 'Ce l\'hai già 🎉' : 'Hai tutti i volumi di questa saga 🎉'}</p>`,
    '<span class="spacer"></span><button type="button" class="btn primary" data-close>Fatto</button>');
    if (keepScroll) dlg().scrollTop = scroll;
  }

  // --- avanzamento di una serie
  function arcLine(s, at) {
    const a = arcOf(s, at); if (!a) return '';
    return `<span class="m-sub">Saga: <b class="m-arc">${esc(a.name)}</b> · ${a.total ? `${a.seen}/${a.total} episodi` : `${a.seen} ${a.seen === 1 ? 'episodio visto' : 'episodi visti'}, in corso`}</span>`;
  }
  // episodi di una stagione; negli anime con le saghe (js/arcs.js) sono divisi per saga, ognuna sotto la sua parentesi che si
  // allunga con gli episodi visti. Le saghe non ancora iniziate restano nascoste (niente spoiler) finché non si chiede di vederle
  const isFav = (s, e) => work.favs.some((x) => x.s === s && x.e === e);
  function epGrid(s, sel, at) {
    const n = s.seasons[sel - 1]; const before = epsBefore(s, sel);
    const cells = (from, to) => `<div class="m-ep-grid">${range(from, to).map((e) => {
      const seen = sel < at.s || (sel === at.s && e <= at.e); const isCur = sel === at.s && e === at.e;
      const fav = isFav(sel, e); const no = epNum(s, { s: sel, e }); const cls = `m-epb${isCur ? ' cur' : seen ? ' seen' : ''}${fav ? ' fav' : ''}`;
      if (work.fmode) return `<button type="button" class="${cls}" data-m="epf" data-s="${sel}" data-v="${e}" aria-pressed="${fav}" ${seen || fav ? '' : 'disabled'} aria-label="Stagione ${sel} episodio ${no} preferito">${no}</button>`;
      return `<button type="button" class="${cls}" data-m="ep" data-v="${e}" aria-label="Stagione ${sel} episodio ${no}${fav ? ', preferito' : ''}">${no}</button>`; }).join('')}</div>`;
    const title = `<h3>${work.fmode ? 'Tocca gli episodi che ti sono piaciuti di più' : 'Tocca l\'ultimo episodio che hai visto'}</h3>`;
    const arcs = (Arcs.list(s.tvmazeId) || []).map((a) => ({ ...a, to: Math.min(a.to || Infinity, totalEps(s)) }))
      .filter((a) => a.from <= before + n && a.to > before);
    if (!arcs.some((a) => a.name)) return title + cells(1, n);
    const seen = seenEps({ ...s, at, status: '' }); const was = work.drawn ?? seen; work.drawn = seen;
    const known = arcs.filter((a) => a.from <= seen + 1); const future = arcs.filter((a) => a.from > seen + 1);
    const block = (a) => {
      const from = Math.max(a.from - before, 1); const to = Math.min(a.to - before, n); const total = a.to - a.from + 1;
      const pct = (x) => Math.round((Math.min(Math.max(x - a.from + 1, 0), total) / total) * 1000) / 10;
      if (!a.name) return `<div class="m-saga">${cells(from, to)}</div>`;
      const got = Math.min(Math.max(seen - a.from + 1, 0), total);
      return `<div class="m-saga" style="--n:${to - from + 1}"><div class="m-saga-t"><b>${esc(a.name)}</b><span>${got}/${total}</span></div>
        <div class="m-brace" aria-hidden="true">${got ? `<i class="${got === total ? 'full' : ''}" style="width:${pct(seen)}%;--was:${pct(was)}%"></i>` : ''}</div>${cells(from, to)}</div>`;
    };
    const hidden = future.some((a) => a.name); const show = !hidden || work.spoiler;
    return `${title}${known.map(block).join('')}
      ${hidden ? `<div class="m-saga-next"><span>${show ? 'Saghe future' : 'Prossimi episodi'}</span><button type="button" class="btn small" data-m="spoiler" aria-label="${show ? 'Nascondi' : 'Mostra'} le saghe future" title="Attenzione: spoiler">${show ? 'Nascondi' : '👁 Mostra saghe'}</button></div>` : ''}
      ${show ? future.map(block).join('') : `<div class="m-saga">${cells(Math.max(future[0].from - before, 1), n)}</div>`}`;
  }
  // elenco dei preferiti della serie sotto la griglia
  function favList(s) {
    const items = favEps({ ...s, favEps: work.favs });
    const rows = items.map((x) => { const name = x.name || epName(s, work.names, x);
      return `<li><span class="m-ep">${epLabel(x, s)}</span><span class="m-favname">${name ? esc(name) : `Episodio ${epNum(s, x)}`}</span>
        <button type="button" class="star on" data-m="epf" data-s="${x.s}" data-v="${x.e}" aria-label="Togli ${epLabel(x, s)} dai preferiti" title="Togli dai preferiti">★</button></li>`; }).join('');
    return `<h3>I tuoi preferiti${items.length ? ` <span class="muted">(${items.length})</span>` : ''}</h3>
      ${items.length ? `<ul class="m-favlist">${rows}</ul>` : '<p class="muted small">Ancora nessuno: tocca il numero di un episodio qui sopra.</p>'}
      ${items.length && linked(s) ? `<p class="muted small">Titoli degli episodi da <a class="link" href="${TVmaze.url(s.tvmazeId)}" target="_blank" rel="noopener">TVmaze</a>.</p>` : ''}`;
  }
  // titoli degli episodi: si chiedono a TVmaze solo quando servono; senza, resta "Episodio 9"
  function loadEpNames(s) {
    const w = work; if (!linked(s) || w.names !== undefined) return;
    w.names = null;
    TVmaze.episodes(s.tvmazeId).then((n) => { w.names = n; if (work === w && w.fmode && dlg().open) openProgress(w.id, w.season, true); }).catch(() => {});
  }
  function toggleEpFav(s, e) {
    if (!work || work.type !== 'progress' || !canWrite()) return;
    const it = find('series', work.id); if (!it) return;
    if (isFav(s, e)) work.favs = work.favs.filter((x) => x.s !== s || x.e !== e);
    else work.favs = [...work.favs, { s, e, name: epName(it, work.names, { s, e }) || undefined, at: now() }];
    work.dirty = true; work.favDirty = true;
    openProgress(work.id, work.season, true);
    $(`.m-epb[data-s="${s}"][data-v="${e}"]`, dlg())?.focus({ preventScroll: true });
  }
  function openProgress(id, season, keepScroll = false, fav = false) {
    let s = find('series', id); if (!s) return;
    const done = s.status !== 'In corso'; // finita o abbandonata: si segnano solo i preferiti
    if (!work || work.type !== 'progress' || work.id !== id) { flushWork(); work = { type: 'progress', id, at: s.at ? { ...s.at } : null, favs: favEps(s), fmode: fav || done, epAbs: !!s.epAbs, dirty: false }; }
    s = { ...s, epAbs: work.epAbs };
    if (work.fmode) loadEpNames(s);
    const at = s.status === 'Completata' ? { s: s.seasons.length, e: s.seasons[s.seasons.length - 1] } : work.at && work.at.e ? work.at : { s: 1, e: 0 };
    const sel = Math.min(season || work.season || (s.status === 'Completata' ? 1 : at.s) || 1, s.seasons.length);
    work.season = sel;
    const scroll = dlg().scrollTop;
    openDialog(esc(s.title), `
      <div class="m-dlg-top">${cover(s.cover, s.title, 'md')}<div class="m-main"><span class="m-sub">${seasonsLabel(s)}</span>
        ${s.status === 'Completata' ? `<span>${tag('Completata', 'ok')}</span>` : `<span>${done ? 'Abbandonata a' : 'Arrivato a'} <strong class="m-ep">${epLabel(work.at, s)}</strong></span>${done ? '' : arcLine(s, work.at)}`}${seasonBars(s, at)}</div>${star('series', s.id, s.favorite)}</div>
      ${done ? '' : `<div class="segmented m-vmode" role="group" aria-label="Cosa segni toccando un episodio">
        <button type="button" data-m="fmode" data-v="" aria-selected="${!work.fmode}">Dove sei arrivato</button>
        <button type="button" data-m="fmode" data-v="1" aria-selected="${!!work.fmode}">★ Preferiti</button></div>`}
      <h3>Stagione</h3>
      <div class="m-filters">${s.seasons.map((n, i) => `<button type="button" class="chip m-chip${i + 1 === sel ? ' on' : ''}" data-m="season" data-v="${i + 1}">S${i + 1} <span class="muted">(${n})</span></button>`).join('')}</div>
      ${s.seasons.length > 1 ? `<div class="m-epnum" role="group" aria-label="Numeri degli episodi"><span>Numeri</span>
        <button type="button" class="chip m-chip${s.epAbs ? '' : ' on'}" data-m="epnum" data-v="" aria-pressed="${!s.epAbs}">Della stagione</button>
        <button type="button" class="chip m-chip${s.epAbs ? ' on' : ''}" data-m="epnum" data-v="1" aria-pressed="${!!s.epAbs}">Di tutta la serie</button></div>` : ''}
      ${epGrid(s, sel, at)}
      ${work.fmode ? favList(s) : ''}
      <p class="muted small">Le modifiche si salvano quando chiudi.</p>
      <div class="form-actions left">${done ? '' : '<button type="button" class="btn small" data-m="finish" data-v="Completata">✔ Finita</button><button type="button" class="btn small" data-m="finish" data-v="Abbandonata">Abbandonata</button>'}<button type="button" class="btn small ghost" data-m="edit" data-kind="series" data-mid="${esc(s.id)}">Modifica serie</button></div>`,
    '<span class="spacer"></span><button type="button" class="btn primary" data-close>Fatto</button>');
    if (keepScroll) dlg().scrollTop = scroll;
  }
  function setEp(e) {
    const s = find('series', work.id);
    work.at = { s: work.season, e }; work.dirty = true; work.epDirty = true;
    if (isLastEp(s, work.at)) { const id = s.id; flushWork(); openRate({ type: 'finish', id, status: 'Completata' }); return; }
    openProgress(s.id, work.season, true);
  }
  function plusEp(id) {
    const s = find('series', id); const nx = s && nextEp(s);
    if (!nx || !canWrite()) return;
    update('series', id, { at: nx }, `Visto ${epLabel(nx)}: ${s.title}`);
    if (isLastEp(s, nx)) openRate({ type: 'finish', id, status: 'Completata' });
    else A().toast(`${s.title}: visto ${epLabel(nx, s)}`);
  }

  // ---------- moduli ----------
  const input = (name, label, value = '', opt = {}) => `<label class="${opt.span ? 'span-2' : ''}">${label}
    <input name="${name}" ${opt.type ? `type="${opt.type}"` : ''} value="${esc(value ?? '')}" ${opt.required ? 'required' : ''} ${opt.ph ? `placeholder="${esc(opt.ph)}"` : ''}
      ${opt.type === 'number' ? `inputmode="numeric" min="${opt.min ?? 0}" ${opt.max ? `max="${opt.max}"` : ''}` : 'maxlength="200"'} autocomplete="off">${opt.hint ? `<span class="muted small">${opt.hint}</span>` : ''}</label>`;
  const select = (name, label, options, value, opt = {}) => `<label class="${opt.span ? 'span-2' : ''}">${label}<select name="${name}">${options.map((o) => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  const textarea = (name, label, value = '') => `<label class="span-2">${label}<textarea name="${name}" rows="3" maxlength="5000">${esc(value || '')}</textarea></label>`;
  const scoreField = (value) => `<div class="span-2 m-score"><span class="m-label">Voto * <span class="muted">(0–100)</span></span>
    <div class="m-score-input"><input type="range" name="score_r" min="0" max="100" value="${value ?? 80}" aria-label="Voto con il cursore">
    <input type="number" name="score" min="0" max="100" inputmode="numeric" required value="${value ?? 80}" aria-label="Voto"></div>
    <span class="muted small">Trascina il cursore oppure scrivi il numero.</span></div>`;
  const titleBlock = (item, lookupKind) => `
    <div class="span-2 title-row"><label>Titolo *<input name="title" required maxlength="200" autocomplete="off" value="${esc(item.title || '')}" data-m-title></label>
      <button type="button" class="btn" data-m="lookup">🔍 Cerca dati</button></div>
    <div class="span-2 lookup" id="m-lookup" hidden data-lookup-kind="${lookupKind}"></div>
    <div class="span-2 cover-row"><div class="cover-preview" id="m-cover-preview">${cover(item.cover, item.title, 'md')}</div>
      <label>Copertina <span class="muted">(facoltativa)</span><input name="cover" type="url" placeholder="https://…" autocomplete="off" value="${esc(item.cover || '')}"></label></div>
    ${lookupKind === 'series' ? `<input type="hidden" name="tvmazeId" value="${linked(item) ? Number(item.tvmazeId) : ''}"><p class="span-2 muted small tv-link-line" id="m-tv-line">${tvLine(item.tvmazeId)}</p>` : ''}`;
  function tvLine(id) {
    return Number(id) > 0
      ? `📡 Collegata a <a href="${TVmaze.url(id)}" target="_blank" rel="noopener">TVmaze</a>: i nuovi episodi ti verranno segnalati. <button type="button" class="link" data-m="tv-unlink">Scollega</button>`
      : '📡 Non collegata a TVmaze: usa “🔍 Cerca dati” e scegli un risultato di TVmaze per ricevere i nuovi episodi.';
  }
  const epsFields = (seasons) => `<div class="m-eps">${seasons.map((n, i) => `<label>Stag. ${i + 1}<input type="number" min="1" max="9999" inputmode="numeric" data-eps="${i}" value="${n}" aria-label="Episodi della stagione ${i + 1}"></label>`).join('')}</div>`;
  const seasonsBlock = (seasons) => `
    ${input('nseasons', 'Stagioni *', seasons.length, { type: 'number', min: 1, max: 99, required: true })}
    <div class="span-2"><span class="m-label">Episodi per stagione</span><div id="m-eps-wrap">${epsFields(seasons)}</div></div>`;

  const FORM_TITLES = {
    manga: ['Aggiungi un fumetto', 'Modifica fumetto'], books: ['Aggiungi un libro', 'Modifica libro'], 'books-wishlist': ['Libro da comprare', 'Modifica libro da comprare'],
    movies: ['Aggiungi un film visto', 'Modifica film'], 'movies-watchlist': ['Film da vedere', 'Modifica film da vedere'], 'movies-owned': ['Aggiungi un film fisico', 'Modifica film fisico'],
    series: ['Aggiungi una serie', 'Modifica serie'], 'series-watchlist': ['Serie da vedere', 'Modifica serie da vedere'],
  };
  const LOOKUP_OF = { manga: 'manga', books: 'book', 'books-wishlist': 'book', movies: 'movie', 'movies-watchlist': 'movie', 'movies-owned': 'movie', series: 'series', 'series-watchlist': 'series' };

  function openForm(kind, id = null, prefill = {}) {
    flushWork();
    const item = id ? find(kind, id) : { ...prefill };
    if (id && !item) return;
    work = { type: 'form', kind, id };
    let fields = titleBlock(item, LOOKUP_OF[kind]);
    if (kind === 'manga') {
      // saga (più volumi) o volume unico (edizione autoconclusiva): i campi dell'altro tipo restano nascosti
      const single = isSingle(item);
      const only = (h, c) => h.replace(/^\s*<label(?: class="([^"]*)")?/, (_, x) => `<label class="${c} ${x || ''}"`);
      fields = `<div class="span-2 segmented m-type" role="group" aria-label="Tipo">
          <button type="button" data-m="mtype" data-v="saga" aria-selected="${!single}">📚 Saga</button>
          <button type="button" data-m="mtype" data-v="single" aria-selected="${single}">📕 Volume unico</button></div>
        <input type="hidden" name="single" value="${single ? '1' : ''}">` + fields
        + input('author', 'Autore', item.author)
        + only(pubSelect(item.pub, 'Pubblicazione della saga'), 'm-saga-only')
        + only(input('total', 'Volumi della saga *', item.total || '', { type: 'number', min: 1, max: 999, hint: 'Quanti volumi esistono finora (se la saga è in corso aggiornalo quando ne escono di nuovi).' }), 'm-saga-only')
        + (id ? '<p class="span-2 muted small m-saga-only">I volumi posseduti e letti si segnano toccando la saga nella libreria.</p>'
          : only(input('own', 'Volumi che possiedi', '', { ph: 'Es. 1-10, 12, 15', hint: 'Gli altri vengono segnati come mancanti e finiscono in “Da comprare”.' }), 'm-saga-only')
            + only(input('variants', 'Variant che possiedi', '', { ph: 'Es. 42-43', hint: 'Contano una volta sola. Una variant di un volume che non hai nell’edizione normale lo conta come posseduto.' }), 'm-saga-only'))
        + `<label class="span-2">Tag <span class="muted">(facoltativi, separati da virgola)</span><input name="tags" value="${esc(mTags(item).join(', '))}" placeholder="Es. Batman, DC" autocomplete="off" maxlength="400">
            <span class="muted small">Raggruppano i fumetti: es. tutti i Batman o tutti i Marvel. In Libreria li filtri.</span></label>`
        + (allMTags().length ? `<div class="span-2 m-tag-pick">${allMTags().slice(0, 24).map((e) => `<button type="button" class="chip m-chip" data-m="addtag" data-v="${esc(e.t)}"># ${esc(e.t)}</button>`).join('')}</div>` : '')
        + `<label class="m-single-only">Stato<select name="sstate">${SINGLE_STATES.map(([k, l]) => `<option value="${k}" ${k === (single ? singleState(item) : 'own') ? 'selected' : ''}>${l}</option>`).join('')}</select></label>`
        + textarea('notes', 'Note', item.notes);
    }
    if (kind === 'books') fields += input('author', 'Autore', item.author) + select('format', 'Formato', BOOK_FORMATS, item.format || 'Cartaceo')
      + input('saga', 'Saga <span class="muted">(se ne fa parte)</span>', item.saga, { ph: 'Es. Le cronache del ghiaccio e del fuoco' }) + pubSelect(item.pub, 'Pubblicazione della saga')
      + `<label class="m-check"><input type="checkbox" name="read" ${item.read ? 'checked' : ''}> L'ho già letto</label>`
      + input('readYear', 'Anno di lettura', (item.read && item.readYear) || '', { type: 'number', min: 1900, max: 2100, ph: String(new Date().getFullYear()) })
      + textarea('notes', 'Note', item.notes);
    if (kind === 'books-wishlist') fields += input('author', 'Autore', item.author, { span: true }) + textarea('notes', 'Note', item.notes);
    if (kind === 'movies') fields += input('year', 'Anno', item.year || '', { type: 'number', min: 1880, max: 2100 }) + input('director', 'Regista', item.director)
      + scoreField(item.score) + `<label class="m-check span-2"><input type="checkbox" name="noscore" ${item.id && item.score == null ? 'checked' : ''}> Visto senza voto <span class="muted">(resta fuori classifica)</span></label>`
      + textarea('review', 'Commento', item.review);
    if (kind === 'movies-watchlist') fields += input('year', 'Anno', item.year || '', { type: 'number', min: 1880, max: 2100 }) + input('director', 'Regista', item.director)
      + input('notes', 'Nota', item.notes, { span: true, ph: 'Es. su Netflix' });
    if (kind === 'movies-owned') fields += select('format', 'Formato', MOVIE_FORMATS, item.format || 'Blu-ray') + input('edition', 'Edizione', item.edition, { ph: 'Es. Steelbook' })
      + textarea('notes', 'Note', item.notes);
    if (kind === 'series') {
      const status = item.status || 'In corso';
      fields += input('year', 'Anno', item.year || '', { type: 'number', min: 1930, max: 2100 }) + select('status', 'Stato', SERIES_STATUS, status)
        + seasonsBlock(item.seasons?.length ? item.seasons : [10]) + '<div class="span-2" id="m-status-extra"></div>' + textarea('review', 'Commento', item.review);
    }
    if (kind === 'series-watchlist') fields += input('year', 'Anno', item.year || '', { type: 'number', min: 1930, max: 2100 }) + input('where', 'Dove vederla', item.where, { ph: 'Es. Netflix' })
      + seasonsBlock(item.seasons?.length ? item.seasons : [10]) + input('notes', 'Nota', item.notes, { span: true });
    const actions = `${id ? '<button type="button" class="btn danger" data-m="delete">Elimina</button>' : ''}<span class="spacer"></span>
      <button type="button" class="btn ghost" data-close>Annulla</button><button type="submit" class="btn primary" form="m-form">Salva</button>`;
    openDialog(FORM_TITLES[kind][id ? 1 : 0], `<form id="m-form" class="form" novalidate><div class="form-grid"${kind === 'manga' ? ` data-single="${isSingle(item) ? 1 : 0}"` : ''}>${fields}</div></form>`, actions);
    if (kind === 'series') statusExtra(item);
    if (!id) setTimeout(() => $('#m-form [name=title]')?.focus(), 50);
  }

  const readSeasons = () => $$('#m-form [data-eps]').map((i) => Math.max(1, Math.min(9999, parseInt(i.value, 10) || 1)));
  function statusExtra(item = {}) {
    const box = $('#m-status-extra'); if (!box) return;
    const f = $('#m-form').elements; const st = f.status.value; const seasons = readSeasons();
    const at = item.at && item.at.e ? item.at : null;
    const posSelects = (allowZero) => {
      const s = Math.min(at?.s || 1, seasons.length);
      return `<div class="form-grid m-pos"><label>${allowZero ? 'Arrivato alla stagione' : 'Lasciata alla stagione'}<select name="at_s">${seasons.map((_, i) => `<option value="${i + 1}" ${i + 1 === s ? 'selected' : ''}>${i + 1}</option>`).join('')}</select></label>
        <label>Episodio<select name="at_e">${epOptions(seasons[s - 1], allowZero, at?.e, item.epAbs ? epsBefore({ seasons }, s) : 0)}</select></label></div>`;
    };
    if (st === 'In corso') box.innerHTML = `${posSelects(true)}<p class="muted small">Serie in corso: niente voto, lo darai quando la finisci.</p>`;
    else if (st === 'Abbandonata') box.innerHTML = `${posSelects(false)}<div class="form-grid">${scoreField(item.score ?? 60)}</div>`;
    else box.innerHTML = `<div class="form-grid">${scoreField(item.score ?? 85)}</div>`;
  }
  const epOptions = (n, allowZero, selected, before = 0) => range(allowZero ? 0 : 1, n || 1).map((e) => `<option value="${e}" ${e === selected ? 'selected' : ''}>${e === 0 ? 'Nessuno' : before + e}</option>`).join('');
  function refreshEpSelect() {
    const f = $('#m-form')?.elements; if (!f?.at_s) return;
    const seasons = readSeasons();
    const prev = f.at_s.value;
    f.at_s.innerHTML = seasons.map((_, i) => `<option value="${i + 1}">${i + 1}</option>`).join('');
    f.at_s.value = Math.min(+prev || 1, seasons.length);
    const e = +f.at_e.value;
    f.at_e.innerHTML = epOptions(seasons[f.at_s.value - 1], f.status.value === 'In corso', e, find('series', work?.id)?.epAbs ? epsBefore({ seasons }, +f.at_s.value) : 0);
  }

  function readScore(f) {
    const n = parseInt(f.score?.value, 10);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
  }

  async function submitForm(e) {
    e.preventDefault();
    const { kind, id } = work || {};
    const form = $('#m-form'); const f = form.elements;
    const val = (n) => (f[n]?.value || '').trim();
    const numv = (n) => { const x = parseInt(val(n), 10); return Number.isFinite(x) ? x : null; };
    const title = val('title');
    if (!title) { f.title.focus(); A().toast('Scrivi il titolo.', 'error'); return; }
    if (!canWrite()) return;
    const base = { title, cover: val('cover') };
    let data;
    if (kind === 'manga' && f.single.value) {
      const prev = id ? find('manga', id) : null;
      const st = val('sstate');
      data = { ...base, author: val('author'), single: true, pub: '', total: 1, notes: val('notes'), tags: parseTags(val('tags')), vols: st ? { 1: st } : {}, variants: {} };
      // anno di lettura (per gli obiettivi): resta quello vecchio se era già letto
      const wasRead = prev?.vols?.[1] === 'read';
      data.readYears = st === 'read' ? (wasRead && prev.readYears?.[1] ? { 1: prev.readYears[1] } : { 1: thisYear() }) : {};
    } else if (kind === 'manga') {
      const total = numv('total');
      if (!total || total < 1) { f.total.focus(); A().toast('Scrivi quanti volumi ha la saga.', 'error'); return; }
      data = { ...base, author: val('author'), pub: val('pub'), total: Math.min(total, 999), notes: val('notes'), tags: parseTags(val('tags')), single: null };
      if (!id) {
        data.vols = {}; data.variants = {};
        parseVols(val('own'), data.total).forEach((v) => { data.vols[v] = 'own'; });
        parseVols(val('variants'), data.total).forEach((v) => { data.variants[v] = data.vols[v] ? 'plus' : 'only'; data.vols[v] = 'own'; });
      } else {
        const m = find('manga', id); data.vols = Object.fromEntries(Object.entries(m.vols || {}).filter(([v]) => +v <= data.total));
        data.variants = Object.fromEntries(Object.entries(mVariants(m)).filter(([v]) => +v <= data.total));
      }
    }
    if (kind === 'books') data = { ...base, author: val('author'), format: val('format'), saga: val('saga'), pub: val('pub'), read: f.read.checked || !!numv('readYear'), readYear: (f.read.checked || numv('readYear')) ? (numv('readYear') || new Date().getFullYear()) : null, notes: val('notes') };
    if (kind === 'books-wishlist') data = { ...base, author: val('author'), notes: val('notes') };
    if (kind === 'movies') {
      const noScore = f.noscore?.checked;
      const score = noScore ? null : readScore(f);
      if (score == null && !noScore) { f.score.focus(); A().toast('Dai un voto da 0 a 100.', 'error'); return; }
      const prev = id ? find('movies', id) : null;
      // dalla raffica (visto in passato, anno sconosciuto): il voto dato adesso non lo fa contare nell'anno
      const watchedYear = prev ? movieYear(prev) : thisYear();
      data = { ...base, year: numv('year'), director: val('director'), score, review: val('review'), watchedYear };
    }
    if (kind === 'movies-watchlist') data = { ...base, year: numv('year'), director: val('director'), notes: val('notes') };
    if (kind === 'movies-owned') data = { ...base, format: val('format'), edition: val('edition'), notes: val('notes') };
    if (kind === 'series' || kind === 'series-watchlist') {
      const seasons = readSeasons();
      data = { ...base, year: numv('year'), seasons, tvmazeId: numv('tvmazeId') || null };
      if (!data.tvmazeId && id && linked(find(kind, id))) data.tvmazeNo = true; // scollegata a mano: non riproporla
      if (data.tvmazeId) data.tvmazeNo = null;
      if (kind === 'series-watchlist') Object.assign(data, { where: val('where'), notes: val('notes') });
      else {
        const status = val('status');
        data.status = status; data.review = val('review');
        if (status === 'In corso') {
          data.score = null;
          const s = numv('at_s') || 1; const ep = numv('at_e') || 0;
          data.at = ep ? { s, e: ep } : (s > 1 ? { s: s - 1, e: seasons[s - 2] } : null);
        } else {
          const score = readScore(f);
          if (score == null) { f.score.focus(); A().toast('Dai un voto da 0 a 100.', 'error'); return; }
          data.score = score;
          data.at = status === 'Completata' ? { s: seasons.length, e: seasons[seasons.length - 1] } : { s: numv('at_s') || 1, e: numv('at_e') || 1 };
          const prev = id ? find('series', id) : null;
          if (status === 'Completata') data.finishedYear = prev?.status === 'Completata' ? (prev.finishedYear ?? yearOf(prev.updatedAt || prev.addedAt)) : thisYear();
        }
      }
    }
    work = null;
    dlg().close();
    if (id) {
      update(kind, id, data, `Modificato: ${title}`);
    } else {
      const item = { id: A().uid(), ...data, addedAt: now() };
      const where = { manga: 'fumetti', books: 'libreria', 'books-wishlist': 'libri da comprare', movies: 'film visti', 'movies-watchlist': 'film da vedere', 'movies-owned': 'film in possesso', series: 'serie', 'series-watchlist': 'serie da vedere' }[kind];
      const ok = await add(kind, item, `Aggiunto (${where}): ${title}`);
      const toBuy = kind === 'manga' && !mStats(item).own; // niente volumi in casa: sta solo in Da comprare
      if (ok) A().toast(toBuy ? `“${title}” aggiunto in Da comprare ✔` : `“${title}” aggiunto ✔`);
      if (ok && kind === 'series') location.hash = hashOf('series', data.status === 'In corso' ? 'incorso' : 'classifica');
    }
  }

  async function deleteItem() {
    const { kind, id } = work || {};
    const item = find(kind, id); if (!item) return;
    if (!confirm(`Eliminare “${item.title}”?`)) return;
    if (!canWrite()) return;
    work = null; dlg().close();
    if (await remove(kind, id, `Eliminato: ${item.title}`)) A().toast(`“${item.title}” eliminato`);
  }

  // --- voto quando un film/una serie esce da "da vedere", o quando una serie finisce
  function openRate(ctx) {
    if (moving.has(ctx.id)) return;
    flushWork();
    const kind = ctx.type === 'movie' ? 'movies-watchlist' : ctx.type === 'series' ? 'series-watchlist' : 'series';
    const item = find(kind, ctx.id); if (!item) return;
    work = { type: 'rate', ctx };
    const text = {
      movie: 'Dagli un voto: il film esce da “Da vedere” ed entra in classifica.',
      series: 'Dagli un voto: la serie esce da “Da vedere” ed entra in classifica.',
      finish: ctx.status === 'Completata' ? 'Hai finito la serie! Dagli un voto: entra in classifica come completata.' : `Abbandonata${item.at?.e ? ` a ${epLabel(item.at, item)}` : ''}: dagli un voto, entra in classifica come abbandonata.`,
    }[ctx.type];
    openDialog(`“${esc(item.title)}”`, `<p class="muted">${text}</p><form id="m-form" class="form" novalidate><div class="form-grid">${scoreField(80)}
      ${ctx.type === 'series' ? select('status', 'Stato', ['Completata', 'Abbandonata'], 'Completata', { span: true }) : ''}</div></form>`,
    '<span class="spacer"></span><button type="button" class="btn ghost" data-close>Annulla</button><button type="submit" class="btn primary" form="m-form">Salva voto</button>');
  }
  async function submitRate(e) {
    e.preventDefault();
    const ctx = work.ctx; const f = $('#m-form').elements;
    const score = readScore(f);
    if (score == null) { f.score.focus(); A().toast('Dai un voto da 0 a 100.', 'error'); return; }
    if (!canWrite()) return;
    work = null; dlg().close();
    const status = f.status?.value;
    await once(ctx.id, () => saveRate(ctx, score, status));
  }
  async function saveRate(ctx, score, status) {
    if (ctx.type === 'movie') {
      const w = find('movies-watchlist', ctx.id);
      const ok = await add('movies', { id: A().uid(), title: w.title, cover: w.cover || '', year: w.year || null, director: w.director || '', score, review: '', watchedYear: thisYear(), addedAt: now() }, `Visto (voto ${score}): ${w.title}`);
      if (ok) { await remove('movies-watchlist', w.id, `Tolto dai film da vedere: ${w.title}`); A().toast(`“${w.title}” in classifica con ${score}`); location.hash = hashOf('movies', 'classifica'); }
    }
    if (ctx.type === 'series') {
      const w = find('series-watchlist', ctx.id); const seasons = w.seasons?.length ? w.seasons : [1];
      const ok = await add('series', { id: A().uid(), title: w.title, cover: w.cover || '', year: w.year || null, seasons, tvmazeId: w.tvmazeId || null, status, score, review: '',
        at: status === 'Completata' ? { s: seasons.length, e: seasons[seasons.length - 1] } : null, finishedYear: status === 'Completata' ? thisYear() : null, addedAt: now() }, `Vista (voto ${score}): ${w.title}`);
      if (ok) { await remove('series-watchlist', w.id, `Tolta dalle serie da vedere: ${w.title}`); A().toast(`“${w.title}” in classifica con ${score}`); location.hash = hashOf('series', 'classifica'); }
    }
    if (ctx.type === 'finish') {
      const s = find('series', ctx.id);
      const patch = { status: ctx.status, score };
      if (ctx.status === 'Completata') { patch.at = { s: s.seasons.length, e: s.seasons[s.seasons.length - 1] }; patch.finishedYear = thisYear(); }
      if (await update('series', s.id, patch, `${ctx.status === 'Completata' ? 'Finita' : 'Abbandonata'} (voto ${score}): ${s.title}`)) {
        A().toast(`“${s.title}” in classifica con ${score}`);
        location.hash = hashOf('series', 'classifica');
      }
    }
  }

  async function startSeries(id) {
    const w = find('series-watchlist', id); if (!w || !canWrite()) return;
    const ok = await add('series', { id: A().uid(), title: w.title, cover: w.cover || '', year: w.year || null, seasons: w.seasons?.length ? w.seasons : [10], tvmazeId: w.tvmazeId || null, status: 'In corso', score: null, at: null, review: '', addedAt: now() }, `Iniziata: ${w.title}`);
    if (ok) { await remove('series-watchlist', w.id, `Tolta dalle serie da vedere: ${w.title}`); A().toast(`“${w.title}” è tra le serie in corso`); location.hash = hashOf('series', 'incorso'); }
  }
  async function boughtBook(id) {
    const w = find('books-wishlist', id); if (!w || !canWrite()) return;
    const ok = await add('books', { id: A().uid(), title: w.title, cover: w.cover || '', author: w.author || '', format: 'Cartaceo', read: false, notes: w.notes || '', addedAt: now() }, `Comprato: ${w.title}`, true);
    if (ok) { await remove('books-wishlist', w.id, `Tolto dai libri da comprare: ${w.title}`); A().toast(`“${w.title}” è in libreria`); }
  }
  // la spunta mostra com'è il libro adesso; "Annulla" rimette anche l'anno di lettura di prima
  function toggleRead(id) {
    const b = find('books', id); if (!b || !canWrite()) return;
    const was = !!b.read; const readYear = b.readYear ?? null; const pid = cache.pid;
    update('books', id, { read: !was, readYear: b.readYear || (was ? null : thisYear()) }, `${was ? 'Da leggere' : 'Letto'}: ${b.title}`);
    A().toast(was ? `“${b.title}” è da leggere` : `“${b.title}” segnato come letto`, 'ok', { label: 'Annulla', run: () => {
      if (cache.pid !== pid || !find('books', id)) return; // nel frattempo è cambiato profilo o il libro non c'è più
      // "Di nuovo letto" e non "Letto": nel diario non è una lettura nuova
      update('books', id, { read: was, readYear }, `${was ? 'Di nuovo letto' : 'Da leggere'}: ${b.title}`);
    } });
  }
  function toggleFav(kind, id) {
    const it = find(kind, id); if (!it || !canWrite()) return;
    const on = !it.favorite;
    update(kind, id, { favorite: on }, `${on ? 'Aggiunto ai preferiti' : 'Tolto dai preferiti'}: ${it.title}`);
    if (dlg().open && work && (work.type === 'vols' || work.type === 'progress') && work.id === id) {
      if (work.type === 'vols') (work.view === 'buy' ? openBuy : openVolumes)(id, true); else openProgress(id, work.season, true);
    }
  }

  // ---------- ricerca dati ----------
  const look = { seq: 0, timer: null, results: [] };
  async function runLookup() {
    const box = $('#m-lookup'); const f = $('#m-form')?.elements;
    if (!box || !f) return;
    const q = f.title.value.trim();
    if (q.length < 2) { box.hidden = true; return; }
    const kind = box.dataset.lookupKind;
    const seq = ++look.seq;
    box.hidden = false;
    box.innerHTML = `<div class="lookup-msg">Cerco “${esc(q)}”…</div>`;
    try {
      let results = [];
      if (kind === 'series') { try { results = await TVmaze.search(q); } catch { results = []; } }
      if (!results.length) results = await Lookup.searchMedia(kind, q);
      if (seq !== look.seq || !$('#m-lookup')) return;
      look.results = results;
      box.innerHTML = results.length
        ? `<div class="lookup-msg">Scegli quello giusto per compilare i dati:</div>${results.map((r, i) => `
          <button type="button" class="lookup-item" data-m="pick" data-v="${i}">${cover(r.cover, r.title, 'sm')}
            <span class="lookup-main"><span class="lookup-title">${esc(r.title)}</span>
            <span class="lookup-sub">${esc([r.year, r.director || r.author, r.network, r.status ? TV_STATUS[r.status] || '' : '', r.nSeasons ? `${r.nSeasons} stagioni` : '', r.nEpisodes ? `${r.nEpisodes} episodi` : '', r.volumes ? `${r.volumes} volumi` : ''].filter(Boolean).join(' · '))}</span></span>
          </button>`).join('')}<button type="button" class="btn ghost small" data-m="lookup-close">Nessuno di questi</button>`
        : `<div class="lookup-msg">Nessun risultato per “${esc(q)}”. Prova col titolo originale o inglese, oppure compila a mano.</div>`;
      if (results.some((r) => r.tvmazeId)) box.insertAdjacentHTML('beforeend', '<div class="lookup-msg muted small">Risultati da TVmaze.com</div>');
    } catch (err) {
      if (seq !== look.seq) return;
      box.innerHTML = `<div class="lookup-msg">⚠️ Ricerca non disponibile: ${esc(err.message)}. Puoi compilare a mano.</div>`;
    }
  }
  const TV_STATUS = { Running: 'in onda', Ended: 'conclusa', 'To Be Determined': 'in attesa', 'In Development': 'in sviluppo' };
  async function pick(i) {
    const r = look.results[i]; const form = $('#m-form'); if (!r || !form) return;
    const f = form.elements;
    if (r.tvmazeId && f.nseasons) {
      // da TVmaze: episodi per stagione esatti (quelli già usciti; se non è ancora uscito niente, quelli annunciati)
      look.seq++;
      $('#m-lookup').innerHTML = '<div class="lookup-msg">Recupero stagioni ed episodi da TVmaze…</div>';
      let info = null;
      try { info = await TVmaze.show(r.tvmazeId, { force: true }); } catch { info = null; }
      if ($('#m-form') !== form) return;
      const seasons = info && !info.byYear ? (info.seasons.length ? info.seasons : info.announced).map((n) => n || 1) : null;
      Object.assign(r, { seasons: seasons?.length ? seasons : null });
      f.tvmazeId.value = r.tvmazeId;
      $('#m-tv-line').innerHTML = tvLine(r.tvmazeId);
      if (!r.seasons) A().toast('Su TVmaze non ci sono ancora episodi: compila le stagioni a mano.', 'info');
    }
    const fill = (n, v) => { if (f[n] && v != null && v !== '' && !String(f[n].value).trim()) f[n].value = v; };
    f.title.value = r.title;
    if (r.cover && !(work?.id && f.cover.value.trim())) f.cover.value = r.cover;
    fill('year', r.year); fill('director', r.director); fill('author', r.author);
    if (r.volumes) fill('total', r.volumes);
    if (f.nseasons && (r.seasons || r.nSeasons) && !(r.tvmazeId && work?.id)) {
      const seasons = r.seasons || (() => { const n = r.nSeasons; const per = r.nEpisodes ? Math.max(1, Math.round(r.nEpisodes / n)) : 10; return range(1, n).map(() => per); })();
      f.nseasons.value = seasons.length;
      $('#m-eps-wrap').innerHTML = epsFields(seasons);
      if (!r.seasons) A().toast('Controlla gli episodi di ogni stagione: ho trovato solo il totale.', 'info');
      if (f.status) statusExtra(find('series', work?.id) || {}); else refreshEpSelect();
    }
    look.seq++;
    $('#m-lookup').hidden = true;
    $('#m-cover-preview').innerHTML = cover(f.cover.value.trim(), f.title.value, 'md');
    if (r.seasons || !f.nseasons) A().toast('Dati compilati: controllali e premi Salva', 'info');
  }

  // ---------- eventi ----------
  function openAdd() {
    const k = { manga: 'manga', books: cur.tab === 'comprare' ? 'books-wishlist' : 'books',
      movies: cur.tab === 'vedere' ? 'movies-watchlist' : cur.tab === 'libreria' ? 'movies-owned' : 'movies',
      series: cur.tab === 'vedere' ? 'series-watchlist' : 'series' }[cur.section];
    if (!k) return;
    if (!A().canWrite()) { A().toast('Per aggiungere serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    openForm(k);
  }

  function onClick(e) {
    const el = e.target.closest('[data-m]');
    if (!el) return;
    const m = el.dataset.m; const kind = el.dataset.kind; const id = el.dataset.mid; const v = el.dataset.v;
    if (m === 'fav') { e.stopPropagation(); toggleFav(kind, id); return; }
    if (m === 'add') openAdd();
    if (m === 'edit') openForm(kind, id);
    if (m === 'volumes') openVolumes(id);
    if (m === 'buy') openBuy(id);
    if (m === 'progress') openProgress(id);
    if (m === 'filter') { cur.filter[el.dataset.key] = el.dataset.val; if (el.dataset.key === 'series-sort') { try { localStorage.setItem(SORT_KEY, el.dataset.val); } catch { /* ignore */ } } render(); }
    if (m === 'toggle-read') toggleRead(id);
    if (m === 'reload') loadSection();
    if (m === 'bought-book') once(id, () => boughtBook(id));
    if (m === 'seen-movie') openRate({ type: 'movie', id });
    if (m === 'raffica') openRaffica();
    if (m === 'seen-series') openRate({ type: 'series', id });
    if (m === 'start-series') once(id, () => startSeries(id));
    if (m === 'plus-ep') plusEp(id);
    if (m === 'pick-random') openPick(); // dado: "pick" è la scelta di un risultato della ricerca dati
    // dentro la finestra
    if (m === 'vol') cycleVol(+v);
    if (m === 'mgroup') { const k = `manga:${v}`; if (cur.open.has(k)) cur.open.delete(k); else cur.open.add(k); render(); return; }
    if (m === 'addtag') {
      const inp = $('#m-form [name=tags]'); if (!inp) return;
      const cur0 = parseTags(inp.value);
      if (!cur0.some((t) => norm(t) === norm(v))) inp.value = [...cur0, v].join(', ');
    }
    if (m === 'vmode') { work.vmode = !!v; openVolumes(work.id, true); return; }
    if (m === 'svol') { if (v) work.vols[1] = v; else delete work.vols[1]; work.dirty = true; openVolumes(work.id, true); }
    if (m === 'mtype') {
      const f = $('#m-form'); if (!f) return;
      f.elements.single.value = v === 'single' ? '1' : '';
      $('.form-grid', f).dataset.single = v === 'single' ? 1 : 0;
      $$('.m-type button', f).forEach((b) => b.setAttribute('aria-selected', b.dataset.v === v));
    }
    if (m === 'all-read') { Object.keys(work.vols).forEach((k) => { work.vols[k] = 'read'; }); work.dirty = true; openVolumes(work.id, true); }
    if (m === 'buy-vol') { if (work.vols[v]) delete work.vols[v]; else work.vols[v] = 'own'; work.dirty = true; openBuy(work.id, true); }
    if (m === 'buy-all') { const mm = find('manga', work.id); missingVols(mm).forEach((n) => { work.vols[n] = 'own'; }); work.dirty = true; openBuy(work.id, true); }
    if (m === 'season') openProgress(work.id, +v, true);
    if (m === 'spoiler') { work.spoiler = !work.spoiler; openProgress(work.id, work.season, true); $('[data-m="spoiler"]', dlg())?.focus({ preventScroll: true }); }
    if (m === 'ep') setEp(+v);
    if (m === 'epf') toggleEpFav(+el.dataset.s, +v);
    if (m === 'epnum' && canWrite()) { work.epAbs = !!v; work.dirty = true; openProgress(work.id, work.season, true); $(`[data-m="epnum"][data-v="${v}"]`, dlg())?.focus({ preventScroll: true }); }
    if (m === 'fmode') { work.fmode = !!v; openProgress(work.id, work.season, true); $(`[data-m="fmode"][data-v="${v}"]`, dlg())?.focus({ preventScroll: true }); }
    if (m === 'epfav') openProgress(id, +v || undefined, false, true);
    if (m === 'epfav-all') { if (cur.open.has('epfav')) cur.open.delete('epfav'); else cur.open.add('epfav'); render(); }
    if (m === 'finish') { const sid = work.id; flushWork(); openRate({ type: 'finish', id: sid, status: v }); }
    if (m === 'delete') deleteItem();
    if (m === 'lookup') { clearTimeout(look.timer); runLookup(); }
    if (m === 'lookup-close') { look.seq++; $('#m-lookup').hidden = true; }
    if (m === 'pick') pick(+v);
    if (m === 'tv-apply') tvApply(kind, id);
    if (m === 'tv-apply-all') tvApplyAll();
    if (m === 'tv-skip') tvSkip(kind, id);
    if (m === 'tv-link-all') openTvLink();
    if (m === 'tv-link-save') saveTvLink();
    if (m === 'tv-unlink') { const f = $('#m-form')?.elements; if (f?.tvmazeId) { f.tvmazeId.value = ''; $('#m-tv-line').innerHTML = tvLine(null); } }
  }

  function bind() {
    $('#view-media').addEventListener('click', onClick);
    const d = dlg();
    d.addEventListener('click', onClick);
    // l'evento arriva dopo la chiusura: se nel frattempo la finestra è stata riaperta con altro, non tocca niente
    d.addEventListener('close', () => { if (d.open) return; flushWork(); work = null; look.seq++; });
    d.addEventListener('submit', (e) => { if (work?.type === 'rate') submitRate(e); else if (work?.type === 'form') submitForm(e); });
    d.addEventListener('input', (e) => {
      const t = e.target; const f = $('#m-form')?.elements;
      if (t.name === 'score_r' && f?.score) f.score.value = t.value;
      if (t.name === 'score' && f?.score_r) { const n = parseInt(t.value, 10); if (Number.isFinite(n)) f.score_r.value = Math.max(0, Math.min(100, n)); }
      if (t.name === 'cover' || t.name === 'title') { const p = $('#m-cover-preview'); if (p) p.innerHTML = cover(f.cover.value.trim(), f.title.value, 'md'); }
      if (t.name === 'title' && work?.type === 'form' && !work.id) { clearTimeout(look.timer); look.timer = setTimeout(runLookup, 700); }
      if (t.name === 'nseasons') {
        const k = Math.max(1, Math.min(99, parseInt(t.value, 10) || 0));
        if (!parseInt(t.value, 10)) return;
        const prev = readSeasons();
        $('#m-eps-wrap').innerHTML = epsFields(range(1, k).map((i) => prev[i - 1] || prev[prev.length - 1] || 10));
        refreshEpSelect();
      }
      if (t.dataset.eps != null) refreshEpSelect();
    });
    d.addEventListener('change', (e) => {
      const t = e.target;
      if (t.name === 'status') statusExtra(find('series', work?.id) || {});
      if (t.name === 'at_s') refreshEpSelect();
      // libri: togliendo "già letto" si svuota l'anno, scrivendo l'anno si spunta "già letto"
      if (work?.type === 'form' && work.kind === 'books') {
        const f = $('#m-form').elements;
        if (t.name === 'read' && !t.checked) f.readYear.value = '';
        if (t.name === 'readYear' && t.value) f.read.checked = true;
      }
      if (t.dataset.tvI != null && work?.type === 'tvlink') work.choice[t.dataset.tvI] = t.checked;
      if (t.name === 'score') { const n = parseInt(t.value, 10); t.value = Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : ''; }
    });
    d.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'title') { e.preventDefault(); clearTimeout(look.timer); runLookup(); } });
    $('#view-media').addEventListener('input', (e) => {
      const key = e.target.dataset?.mSearch; if (!key) return;
      cur.search[key] = e.target.value; render();
    });
  }

  return { SECTIONS, FROM_HASH, show, render, renderNav, setSection, openAdd, bind, hashOf, movieYear, refresh,
    reset: () => { cache.pid = null; checkProfile(); Object.assign(cur, { filter: {}, search: {}, open: new Set() }); } };
})();
