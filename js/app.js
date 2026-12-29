/* The Library — logica dell'interfaccia (videogiochi, profili, impostazioni; manga, libri, film e serie sono in media.js) */
(() => {
  'use strict';

  // Ordine "logico" degli stati, usato anche per l'ordinamento per stato
  const PLAYING = 'In corso';
  const KNOWN_CONSOLES = ['PS5', 'PS4', 'PS3', 'PS2', 'PS1', 'PS Vita', 'PSP', 'Xbox Series X|S', 'Xbox One', 'Xbox 360', 'Switch', 'Switch 2', 'Wii U', 'Wii', '3DS', 'DS', 'Game Boy', 'PC', 'Steam Deck', 'Mobile'];
  // Nomi delle console scritti sempre allo stesso modo ("Ps5" → "PS5", "Playstation 4" → "PlayStation 4"): vale per i dati letti,
  // per quelli salvati e per i campi dei moduli. Cambia solo maiuscole e spazi; le parole che non conosce restano come sono
  const CONSOLE_WORDS = new Map(['PS', 'PSP', 'PC', 'VR', 'DS', 'DSi', '2DS', '3DS', 'XL', 'NES', 'SNES', 'N64', 'GBA', 'GBC', 'SP',
    'PlayStation', 'Vita', 'One', 'Nintendo', 'Switch', 'Wii', 'U', 'Game', 'Boy', 'GameBoy', 'Advance', 'Color', 'GameCube', 'Lite',
    'Xbox', 'Xbox360', 'Series', 'Steam', 'Deck', 'Mobile'].map((w) => [w.toLowerCase(), w]));
  const fixConsole = (name) => name.trim().replace(/\s+/g, ' ')
    .replace(/[a-z0-9]+/gi, (w) => CONSOLE_WORDS.get(w.toLowerCase()) || w)
    .replace(/\bPS ?([1-5])\b/gi, 'PS$1')
    .replace(/\bSeries ([xs])(\|s)?(?![a-z0-9])/gi, (m) => `Series${m.slice(6).toUpperCase()}`);
  const CONSOLE_FIELD = { games: 'console', upcoming: 'console', backlog: 'console', collection: 'console', consoles: 'name' };
  function fixConsoles(kind, list) {
    const k = CONSOLE_FIELD[kind];
    if (!k || !Array.isArray(list)) return list;
    return list.map((x) => { const v = x && typeof x[k] === 'string' ? fixConsole(x[k]) : null; return v == null || v === x[k] ? x : { ...x, [k]: v }; });
  }
  // stato di acquisto per uscite e backlog
  const OWNED = {
    no: { icon: '🛒', label: 'Da comprare', cls: 'buy-no' },
    preorder: { icon: '📦', label: 'Preordinato', cls: 'buy-pre' },
    yes: { icon: '✔', label: 'Comprato', cls: 'buy-yes' },
  };
  const OWNED_CYCLE = { upcoming: ['no', 'preorder', 'yes'], backlog: ['no', 'yes'] };
  const STATUSES = ['Platinato', 'Completato', 'Giocato', 'Abbandonato'];
  const STATUS_HINT = {
    [PLAYING]: 'In corso (lo sto giocando)',
    'Giocato senza voto': 'Giocato (senza voto, fuori classifica)',
    Platinato: 'Platinato / 100%',
    Completato: 'Completato',
    Giocato: 'Giocato (senza finale)',
    Abbandonato: 'Abbandonato',
  };

  const USERS_FILE = 'data/users.json';

  // sezioni della libreria: ogni profilo sceglie quali vedere (users.json -> "sections"); di base solo i videogiochi
  const ALL_SECTIONS = ['games', 'manga', 'books', 'movies', 'series'];
  const SECTION_INFO = {
    games: { label: 'Videogiochi', short: 'Giochi', hash: 'home', desc: 'Classifica, collezione, backlog e uscite' },
    manga: { label: 'Fumetti', short: 'Fumetti', hash: 'fumetti', desc: 'Manga e fumetti: volumi posseduti, letti e da comprare' },
    books: { label: 'Libri', short: 'Libri', hash: 'libri', desc: 'Libri posseduti, letti e da comprare' },
    movies: { label: 'Film', short: 'Film', hash: 'film', desc: 'Classifica, film da vedere e film fisici' },
    series: { label: 'Serie TV', short: 'Serie', hash: 'serie', desc: 'Episodi, classifica e serie da vedere' },
  };
  const GAME_VIEWS = ['home', 'classifica', 'collezione', 'calendario', 'uscite', 'statistiche'];
  function enabledSections(p = state.profile) {
    const s = Array.isArray(p?.sections) ? p.sections.filter((x) => ALL_SECTIONS.includes(x)) : [];
    return s.length ? ALL_SECTIONS.filter((x) => s.includes(x)) : ['games'];
  }
  const AVATARS = ['cavaliere', 'mago', 'alieno', 'slime', 'fantasma', 'robot', 'ninja', 'teschio',
    'drago', 'gatto', 'rana', 'astronauta', 'vichingo', 'volpe', 'pozione', 'zucca'];
  const avatarUrl = (a) => `assets/avatars/${AVATARS.includes(a) ? a : AVATARS[0]}.svg`;

  // i giochi "in corso" non sono ancora in classifica né nelle statistiche
  const isPlaying = (g) => g.status === PLAYING;
  const finishedGames = () => state.games.filter((g) => !isPlaying(g));
  // "Giocato (senza voto)": conta per ore e anni, ma resta fuori dalla classifica
  const UNRATED = 'Giocato senza voto';
  const isUnrated = (g) => g.status === UNRATED;
  const rankedPool = () => finishedGames().filter((g) => !isUnrated(g));

  const state = {
    statsTab: 'anno',
    recapYear: null,
    compareWith: null,
    compareCache: {},
    users: [],
    profile: null,
    afterProfile: 'home',
    manageProfiles: false,
    editingProfileId: null,
    games: [],
    upcoming: [],
    sortKey: 'score',
    sortDir: 'desc',
    search: '',
    statusFilter: '',
    editingGameId: null,
    editingUpcomingId: null,
    detailId: null,
    pendingUpcomingToRemove: null,
    pendingBacklogToRemove: null,
    backlog: [],
    editingBacklogId: null,
    backlogSort: 'recent',
    favOnly: false,
    chartView: 'bars', // grafico della Home: 'bars' (giochi e ore) o 'squares' (un quadrato per gioco)
    chartTable: false,
    rankView: 'bands', // 'bands' (fasce di voto), 'list' o 'tier' (tier list personali, js/tiers.js)
    bandsOpen: new Set(),
    backlogOwned: '',
    collection: [],
    hardware: [],
    collSection: 'games',
    editingHwId: null,
    hwDetailId: null,
    hwPhoto: null,
    collFormat: '',
    collConsole: null,
    collView: 'list',
    collSearch: '',
    collSort: 'title',
    editingCollId: null,
    collTab: 'new',
    importSel: new Map(),
    importConsole: '',
    importSearch: '',
    busy: false,
    section: 'games',
  };

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  // ---------- utilità ----------
  function esc(v) {
    return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function uid() {
    return (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);
  }
  function num(v) {
    if (v === '' || v == null) return null;
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  const fmtInt = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 0 });
  const fmt1 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
  const fmtDate = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric' });
  const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

  function scoreClass(s) {
    if (s == null) return 'score-none';
    if (s >= 90) return 'score-s';
    if (s >= 75) return 'score-a';
    if (s >= 60) return 'score-b';
    if (s >= 40) return 'score-c';
    return 'score-d';
  }
  function statusChip(status) {
    const cls = { Platinato: 'st-plat', Completato: 'st-done', Giocato: 'st-played', Abbandonato: 'st-drop', [PLAYING]: 'st-playing', [UNRATED]: 'st-unrated' }[status] || '';
    return `<span class="chip ${cls}">${esc(status || '—')}</span>`;
  }

  function initials(title) {
    return (title || '?').replace(/['’]/g, '').replace(/[^\p{L}\p{N} ]/gu, ' ').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?';
  }
  // copertina del gioco, oppure un riquadro con le iniziali
  // copertine mancanti: igdb-data/covers.json (azione notturna, tools/igdb_covers.py) ha l'immagine IGDB per titolo.
  // Si mostra solo collegandosi a images.igdb.com: i dati del profilo non cambiano.
  function igdbCover(title) {
    const id = state.igdbCovers && Object.prototype.hasOwnProperty.call(state.igdbCovers, title) ? state.igdbCovers[title] : '';
    return id ? `https://images.igdb.com/igdb/image/upload/t_cover_big/${encodeURIComponent(id)}.jpg` : '';
  }
  const coverOf = (x) => x.cover || igdbCover(x.title);

  // senza copertina: riquadro colorato (colore fisso per titolo) con il titolo intero; nelle copertine piccole le iniziali
  const PH_TONES = 5;
  function phTone(title) {
    let h = 0;
    for (const ch of title || '') h = (h * 31 + ch.codePointAt(0)) >>> 0;
    return h % PH_TONES;
  }
  const phInner = (title) => `<span class="ph-i">${esc(initials(title))}</span><span class="ph-t">${esc(title || '?')}</span>`;
  function coverHTML(url, title, cls = '', igdb = true) {
    const ph = `<span class="cover ph ph-${phTone(title)} ${cls}" aria-hidden="true">${phInner(title)}</span>`;
    if (!url && igdb) url = igdbCover(title);
    if (!url) return ph;
    return `<img class="cover ${cls}" src="${esc(url)}" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="${esc(initials(title))}" data-t="${esc(title || '')}">`;
  }

  function starButton(g) {
    const on = Boolean(g.favorite);
    return `<button type="button" class="star${on ? ' on' : ''}" data-fav="${esc(g.id)}" aria-pressed="${on}"
      title="${on ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}" aria-label="${on ? 'Togli dai preferiti' : 'Aggiungi ai preferiti'}">${on ? '★' : '☆'}</button>`;
  }

  async function toggleFavorite(id) {
    const g = state.games.find((x) => x.id === id);
    if (!g) return;
    if (!Storage.canWrite()) { toast('Per salvare i preferiti serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const value = !g.favorite;
    const apply = (v) => {
      state.games = state.games.map((x) => (x.id === id ? { ...x, favorite: v } : x));
      renderAll();
      if (state.detailId === id && $('#detail-dialog').open) openDetail(id);
    };
    apply(value); // la stella cambia subito, il salvataggio avviene in background
    try {
      state.games = await save('games', (list) => list.map((x) => (x.id === id ? { ...x, favorite: value } : x)),
        `${value ? 'Aggiunto ai preferiti' : 'Tolto dai preferiti'}: ${g.title}`);
      renderAll();
    } catch (err) {
      apply(!value);
      toast(err.message, 'error');
    }
  }

  // action = { label, run }: pulsante dentro il messaggio (es. Annulla), che resta visibile un po' di più
  function toast(msg, type = 'ok', action = null) {
    const el = $('#toast');
    el.textContent = msg;
    if (action) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'toast-act'; b.textContent = action.label;
      b.addEventListener('click', () => { clearTimeout(toast._t); el.hidden = true; action.run(); }, { once: true });
      el.append(b);
    }
    el.className = `toast ${type}`;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => { el.hidden = true; }, type === 'error' ? 7000 : action ? 6000 : 3000);
  }

  function setBusy(on, label) {
    state.busy = on;
    $$('button[type=submit], #detail-delete, #upcoming-delete').forEach((b) => { b.disabled = on; });
    if (on && label) toast(label, 'info');
  }

  // ---------- routing ----------
  const VIEWS = ['profili', 'home', 'classifica', 'collezione', 'calendario', 'uscite', 'statistiche', 'diario', 'impostazioni'];
  function route() {
    const [v, arg, arg2, arg3] = (location.hash || '#home').slice(1).split('/');
    // la sezione Manga ora si chiama Fumetti: i vecchi indirizzi #manga portano lì
    if (v === 'manga') { location.replace(`#fumetti${arg ? `/${arg}` : ''}`); return; }
    const mediaHash = Media.FROM_HASH[v] ? v : null;
    let view = mediaHash ? 'media' : VIEWS.includes(v) ? v : 'home';
    state.collConsole = view === 'collezione' && arg ? decodeURIComponent(arg) : null;
    if (view !== 'profili' && !state.profile) {
      // nessun profilo scelto: prima la schermata "Chi gioca?"
      state.afterProfile = mediaHash || VIEWS.includes(v) ? (location.hash || '').slice(1) : view;
      view = 'profili';
    }
    if (view !== 'profili' && state.profile) {
      // sezione della pagina; se è spenta per questo profilo si va alla prima accesa
      const enabled = enabledSections();
      const section = mediaHash ? Media.FROM_HASH[mediaHash] : GAME_VIEWS.includes(view) ? 'games' : state.section;
      if (!enabled.includes(section)) {
        if (view === 'impostazioni') state.section = enabled[0];
        else { location.replace(`#${SECTION_INFO[enabled[0]].hash}`); return; }
      } else state.section = section;
    }
    if (view === 'profili') { state.manageProfiles = false; renderProfiles(); }
    VIEWS.forEach((name) => { $(`#view-${name}`).hidden = name !== view; });
    if (view !== 'classifica') Tiers.hide();
    $('#view-media').hidden = view !== 'media';
    // "Tutte le uscite" (#calendario) è una scheda di "Da giocare": nella barra resta acceso Da giocare
    $$('a[data-view]').forEach((a) => a.classList.toggle('active', a.dataset.view === view || (view === 'calendario' && a.dataset.view === 'uscite')));
    document.body.dataset.view = view;
    document.body.dataset.section = state.section;
    const games = state.section === 'games';
    $('#tabs').hidden = !games;
    $('#games-nav').hidden = !games;
    $('#media-tabs').hidden = games;
    $('#media-nav').hidden = games;
    if (!games) Media.setSection(state.section);
    if (view === 'media') Media.show(mediaHash, arg);
    renderSectionBar();
    $$('dialog[open]').forEach((d) => d.close());
    $('#fab-menu').hidden = true;
    if (view === 'impostazioni') fillSettings();
    if (view === 'diario') Diary.show(arg); else Diary.hide();
    if (state.profile && view !== 'profili') Diary.home();
    if (view === 'statistiche' && state.profile) renderStatsView();
    if (view === 'collezione' && state.profile) renderCollection();
    if (view === 'calendario' && state.profile) { renderReleases(); loadReleases(); }
    // tier list condivisa: #classifica/tier/<profilo>/<lista>
    if (view === 'classifica' && arg === 'tier' && arg3 && state.profile) { state.rankView = 'tier'; Tiers.open(arg2, arg3); }
    if (view === 'classifica' && state.profile) renderRanking();
    if (view === 'home') renderChart(); // il grafico si adatta alla larghezza visibile
    if (view === 'uscite' && state.scrollTo) { const el = $(`#${state.scrollTo}`); state.scrollTo = null; requestAnimationFrame(() => el.scrollIntoView()); }
    else window.scrollTo(0, 0);
  }

  // ---------- caricamento ----------
  let lastLoad = 0;
  const fileFor = (kind) => `${state.profile.dir}/${kind}.json`;
  // salvataggi in corso: prima di cambiare profilo si aspetta che finiscano (la risposta riguarda il profilo di prima)
  const pendingSaves = new Set();
  function save(kind, mutate, message, profile = state.profile) {
    const p = Storage.update(`${profile.dir}/${kind}.json`, (list) => fixConsoles(kind, mutate(list)), `${message} [${profile.name}]`);
    pendingSaves.add(p);
    const end = () => pendingSaves.delete(p);
    p.then(end, end);
    return p;
  }
  async function savesDone() {
    while (pendingSaves.size) {
      await Promise.allSettled([...pendingSaves]);
      await new Promise((r) => setTimeout(r)); // chi aspettava può farne partire un altro (es. aggiungi e poi togli dalla lista)
    }
  }

  async function loadAll() {
    if (!state.profile) return;
    lastLoad = Date.now();
    const profileId = state.profile.id;
    const [g, u, b, c, hw, gl] = await Promise.all([
      Storage.load(fileFor('games')), Storage.load(fileFor('upcoming')), Storage.load(fileFor('backlog')),
      Storage.load(fileFor('collection')), Storage.load(fileFor('consoles')), Storage.load(fileFor('goals')),
    ]);
    if (!state.profile || state.profile.id !== profileId) return; // nel frattempo è cambiato profilo
    state.games = fixConsoles('games', g.data);
    state.upcoming = fixConsoles('upcoming', u.data);
    state.backlog = fixConsoles('backlog', b.data);
    state.collection = fixConsoles('collection', c.data);
    state.hardware = fixConsoles('consoles', hw.data);
    state.goals = Array.isArray(gl.data) ? gl.data : [];
    updateBanner(g.warning || u.warning, g.source);
    renderAll();
  }

  function updateBanner(warning, source) {
    const b = $('#banner');
    const cfg = Storage.getConfig();
    let html = '';
    if (warning && source !== 'github') {
      html = `⚠️ ${esc(warning)} — sto mostrando ${source === 'cache' ? "l'ultima copia salvata nel browser" : 'i dati pubblicati sul sito'}.`;
    } else if (!Storage.canWrite(cfg)) {
      html = '🔒 Modalità sola lettura. Per aggiungere o modificare giochi inserisci il token GitHub in <a href="#impostazioni">Impostazioni</a>.';
    }
    b.innerHTML = html;
    b.hidden = !html;
  }

  function renderPlaying() {
    const list = state.games.filter(isPlaying).sort((a, b) => (b.startedAt || '').localeCompare(a.startedAt || ''));
    $('#playing-card').hidden = list.length === 0;
    $('#playing-count').textContent = list.length > 1 ? `${list.length} giochi` : '';
    // il più recente in primo piano con "Finito"; gli altri come copertine (Ore e Backlog sono nella scheda del gioco)
    const [first, ...rest] = list;
    $('#playing-list').innerHTML = first ? `
      <div class="playing-item">
        <button type="button" class="playing-open clickable" data-id="${esc(first.id)}" aria-label="Apri ${esc(first.title)}">
          ${coverHTML(first.cover, first.title, 'md')}
          <span class="playing-text">
            <span class="playing-title">${esc(first.title)}</span>
            <span class="playing-sub">${esc([first.console, first.hours ? `${fmt1.format(first.hours)} ore finora` : ''].filter(Boolean).join(' · '))}</span>
          </span>
        </button>
        <button type="button" class="btn small primary playing-finish" data-action="finish-playing" data-id="${esc(first.id)}">Finito</button>
      </div>
      ${rest.length ? `<div class="playing-next"><span>Poi</span>${rest.map((g) => `<button type="button" class="playing-thumb clickable" data-id="${esc(g.id)}" title="${esc(g.title)}" aria-label="Apri ${esc(g.title)}">${coverHTML(g.cover, g.title, 'xs')}</button>`).join('')}</div>` : ''}` : '';
  }

  // "Cosa gioco stasera?" (js/pick.js): giochi in corso e, a scelta, quelli in Da giocare (già accesi se in corso ce n'è meno di 2)
  const pickDay = (d) => new Date(d + 'T00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' });
  function openPickGames() {
    const playing = state.games.filter(isPlaying);
    const backlog = state.backlog.slice();
    Pick.open({
      kicker: 'Stasera gioca…', noun: ['gioco', 'giochi'], empty: 'Niente in corso e niente in Da giocare.',
      pools: [{ key: 'on', label: 'In corso', items: playing, on: true }, { key: 'todo', label: '+ Da giocare', items: backlog, on: playing.length < 2 }],
      ok: (g) => (isPlaying(g) ? '▶ Ok, gioco a questo' : '▶ Ok, inizio questo'),
      card: (g) => {
        const cov = coverHTML(g.cover, g.title, 'pick-cover');
        if (isPlaying(g)) {
          return { coverHTML: cov, title: g.title, where: esc([g.console, g.startedAt ? `in corso ${/^(1|8|11)\b/.test(pickDay(g.startedAt)) ? 'dall\'' : 'dal '}${pickDay(g.startedAt)}` : 'in corso'].filter(Boolean).join(' · ')),
            label: 'Finora', big: g.hours ? `${fmt1.format(g.hours)} ${g.hours === 1 ? 'ora' : 'ore'}` : 'Ore non ancora segnate',
            sub: g.hours ? 'di gioco' : 'Le aggiungi dalla scheda del gioco' };
        }
        const t = g.time?.main;
        return { coverHTML: cov, title: g.title, where: esc([g.console, 'nella lista Da giocare'].filter(Boolean).join(' · ')),
          label: g.started ? 'Da riprendere' : 'Da iniziare', big: t != null ? `~${fmt1.format(t)} ore` : 'Durata non indicata',
          sub: t != null ? 'Durata della storia principale' : '', note: g.owned === 'no' ? 'Prima va comprato' : '' };
      },
    });
  }
  function renderPickGames() {
    const nPlay = state.games.filter(isPlaying).length; const nTodo = state.backlog.length;
    const sub = nPlay >= 2 ? `Ne scelgo uno tra i ${nPlay} in corso` : nPlay ? 'Ne scelgo uno tra quello in corso e Da giocare' : 'Ne scelgo uno da Da giocare';
    $('#pick-games').innerHTML = nPlay + nTodo ? Pick.cardHTML('Cosa gioco stasera?', sub, 'data-action="pick-game"') : '';
    $('#playing-pick').hidden = nPlay + nTodo < 2;
  }

  function renderAll() {
    if (!state.relBoot) { state.relBoot = true; loadReleases(); loadCovers(); }
    renderPlaying();
    renderPickGames();
    renderStats();
    renderChart();
    renderHomeLists();
    renderRanking();
    renderUpcoming();
    renderReleases();
    renderBacklog();
    renderCollection();
    renderDatalists();
    if (document.body.dataset.view === 'statistiche' && state.profile) renderStatsView();
  }

  // ---------- HOME ----------
  function renderStats() {
    const g = finishedGames();
    const scored = g.filter((x) => x.score != null);
    const avg = scored.length ? scored.reduce((a, x) => a + x.score, 0) / scored.length : null;
    const hours = g.reduce((a, x) => a + (x.hours || 0), 0);
    $('#stat-avg').textContent = avg == null ? '–' : fmt1.format(avg);
    $('#stat-hours').textContent = fmtInt.format(Math.round(hours));
    $('#stat-count').textContent = fmtInt.format(g.length);
    const plat = g.filter((x) => x.status === 'Platinato').length;
    const done = g.filter((x) => x.status === 'Completato').length;
    const fav = g.filter((x) => x.favorite).length;
    $('#stat-count-sub').textContent = g.length ? `${done} completati · ${plat} platinati${fav ? ` · ${fav} ★` : ''}` : 'in libreria';
    const year = new Date().getFullYear();
    void year;
    $('#goal-games').innerHTML = goalCardHTML('games', gamesGoalCtx());
  }

  // ---------- OBIETTIVI DELL'ANNO ----------
  // goals.json nella cartella del profilo: [{ year, games?: numero, ..., lists: { games: [{ title, cover, done? }], manga: [...] } }]
  // Ogni sezione passa un "contesto": count(anno) = quanti fatti in quell'anno, candidates = titoli da cui pescare,
  // isDone(titolo) = se quel titolo risulta già finito. "done" su un elemento è la spunta a mano.
  const GOAL_INFO = {
    games: { unit: 'giochi finiti', ask: 'Quanti giochi vuoi finire', what: 'giochi', from: 'Dal backlog e dai giochi in corso', doneWord: 'finito' },
    manga: { unit: 'volumi letti', ask: 'Quanti volumi vuoi leggere', what: 'saghe', from: 'Saghe ancora da finire', doneWord: 'finita' },
    books: { unit: 'libri letti', ask: 'Quanti libri vuoi leggere', what: 'libri', from: 'Libri da leggere e da comprare', doneWord: 'letto' },
    movies: { unit: 'film visti', ask: 'Quanti film vuoi vedere', what: 'film', from: 'Film da vedere', doneWord: 'visto' },
    series: { unit: 'serie finite', ask: 'Quante serie vuoi finire', what: 'serie', from: 'Serie in corso e da vedere', doneWord: 'finita' },
  };
  const goalNorm = (t) => (t || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  state.goalCtx = {};
  state.goalYear = {};
  const goalRecord = (year) => (state.goals || []).find((x) => x.year === year) || null;
  const goalNumber = (section, year) => goalRecord(year)?.[section] ?? null;
  const goalList = (section, year) => goalRecord(year)?.lists?.[section] || [];
  function goalYears(section) {
    const now = new Date().getFullYear();
    const set = new Set([now, now + 1]);
    (state.goals || []).forEach((r) => { if (r[section] != null || r.lists?.[section]?.length) set.add(r.year); });
    return [...set].sort((a, b) => a - b);
  }
  function gamesGoalCtx() {
    // i giochi "senza voto" (ore messe dalla collezione) non contano nell'anno
    const fin = rankedPool();
    return {
      count: (y) => fin.filter((g) => g.playedYear === y).length,
      // i giochi aggiunti di recente al backlog per primi
      candidates: [...state.backlog.slice().sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || '')).map((b) => ({ title: b.title, cover: b.cover || '', sub: b.console || 'Backlog' })),
        ...state.games.filter(isPlaying).map((g) => ({ title: g.title, cover: g.cover || '', sub: 'In corso' }))],
      // conta come fatto solo se finito nell'anno della lista o dopo (o senza anno indicato)
      isDone: (t, year) => fin.some((g) => goalNorm(g.title) === goalNorm(t) && (!year || !g.playedYear || g.playedYear >= year)),
    };
  }
  function goalCardHTML(section, ctx) {
    if (typeof ctx === 'number') { const n = ctx; ctx = { count: () => n, candidates: [], isDone: () => false }; }
    state.goalCtx[section] = ctx;
    const info = GOAL_INFO[section];
    const now = new Date().getFullYear();
    const year = state.goalYear[section] || now;
    const goal = goalNumber(section, year);
    const items = goalList(section, year);
    const years = goalYears(section);
    const yearChips = `<div class="goal-years">${years.map((y) => `<button type="button" class="goal-year${y === year ? ' on' : ''}" data-goal-year="${section}:${y}">${y}</button>`).join('')}</div>`;
    const head = `<div class="goal-top"><div class="goal-text"><span class="goal-k">Obiettivi</span>${yearChips}</div>
      <button type="button" class="btn small goal-edit" data-goal-edit="${section}">${goal || items.length ? '✎ Modifica' : 'Imposta'}</button></div>`;
    if (!goal && !items.length) {
      return `<div class="goal-card goal-${section}">${head}<p class="goal-ask">${year === now ? `${info.ask} quest'anno? Finora: ${ctx.count(year)}.` : `${info.ask} nel ${year}?`} Puoi anche scegliere proprio quali ${info.what}.</p></div>`;
    }
    let numberHTML = '';
    if (goal) {
      const done = ctx.count(year);
      const start = new Date(year, 0, 1); const end = new Date(year + 1, 0, 1);
      const elapsed = Math.min(1, Math.max(0, (Date.now() - start) / (end - start)));
      const expected = goal * elapsed;
      const status = done >= goal ? 'Obiettivo raggiunto! 🎉' : year > now ? `Si parte il 1° gennaio ${year}` : year < now ? 'Anno concluso'
        : done >= Math.floor(expected) ? 'In linea con il ritmo' : `Indietro di ${Math.ceil(expected - done)} rispetto al ritmo`;
      numberHTML = `<strong class="goal-v">${fmtInt.format(done)} <span>di ${fmtInt.format(goal)} ${info.unit}</span></strong>
        <div class="goal-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${goal}" aria-valuenow="${Math.min(done, goal)}" aria-label="${info.unit}"><i style="width:${Math.min(100, (done / goal) * 100)}%"></i>${year === now ? `<b style="left:${elapsed * 100}%" title="Dove dovresti essere oggi"></b>` : ''}</div>
        <div class="goal-foot"><span>${status}</span><span>${done >= goal ? `+${done - goal} oltre` : `${goal - done} mancanti`}</span></div>`;
    }
    let listHTML = '';
    if (items.length) {
      const isDone = (it) => Boolean(it.done) || ctx.isDone(it.title, year);
      const doneN = items.filter(isDone).length;
      const shown = state.goalOpen?.[section] ? items : items.slice(0, 6);
      listHTML = `<div class="goal-list-head"><span>La lista · ${doneN} di ${items.length}</span>${doneN === items.length ? '<span>Completata! 🎉</span>' : ''}</div>
        <div class="goal-bar thin"><i style="width:${(doneN / items.length) * 100}%"></i></div>
        <ul class="goal-items">${shown.map((it) => { const d = isDone(it); const auto = !it.done && ctx.isDone(it.title, year);
          return `<li><button type="button" class="goal-item${d ? ' done' : ''}" data-goal-toggle="${section}:${items.indexOf(it)}" ${auto ? 'disabled' : ''} aria-pressed="${d}"
            title="${auto ? `Già ${info.doneWord}` : d ? 'Togli la spunta' : 'Segna come fatto'}">
            <span class="goal-check" aria-hidden="true">${d ? '✓' : ''}</span>${coverHTML(it.cover, it.title, 'xs')}<span class="goal-item-t">${esc(it.title)}</span></button></li>`; }).join('')}</ul>
        ${items.length > 6 ? `<button type="button" class="link goal-more" data-goal-more="${section}">${state.goalOpen?.[section] ? 'Mostra meno' : `Mostra tutti (${items.length})`}</button>` : ''}`;
    }
    return `<div class="goal-card goal-${section}">${head}${numberHTML}${listHTML}</div>`;
  }
  function refreshGoals() { renderStats(); Media.render(); }

  async function saveGoals(mutate, message) {
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return false; }
    const before = state.goals;
    state.goals = mutate(JSON.parse(JSON.stringify(state.goals || [])));
    refreshGoals();
    try {
      state.goals = await save('goals', (list) => mutate(Array.isArray(list) ? list : []), message);
      refreshGoals();
      return true;
    } catch (err) { state.goals = before; refreshGoals(); toast(err.message, 'error'); return false; }
  }
  const upsertYear = (list, year) => { let r = list.find((x) => x.year === year); if (!r) { r = { year }; list.push(r); } return r; };
  const GOAL_LABEL = { games: 'giochi', manga: 'fumetti', books: 'libri', movies: 'film', series: 'serie' };

  // --- finestra per modificare gli obiettivi di una sezione e di un anno
  function openGoalDialog(section, year) {
    const info = GOAL_INFO[section];
    year = year || state.goalYear[section] || new Date().getFullYear();
    if (!state.goalDraft || state.goalDraft.section !== section || state.goalDraft.year !== year) {
      state.goalDraft = { section, year, number: goalNumber(section, year), items: goalList(section, year).map((x) => ({ ...x })) };
    }
    const dr = state.goalDraft;
    const ctx = state.goalCtx[section] || { candidates: [], isDone: () => false, count: () => 0 };
    const inList = new Set(dr.items.map((x) => goalNorm(x.title)));
    const cands = ctx.candidates.filter((c, i, arr) => !inList.has(goalNorm(c.title)) && arr.findIndex((o) => goalNorm(o.title) === goalNorm(c.title)) === i);
    const now = new Date().getFullYear();
    const years = [...new Set([...goalYears(section), year])].sort((a, b) => a - b);
    const d = $('#goal-dialog');
    d.innerHTML = `<form id="goal-form" class="form" method="dialog">
      <div class="dialog-head"><h2>Obiettivi · ${esc({ games: 'Giochi', manga: 'Fumetti', books: 'Libri', movies: 'Film', series: 'Serie TV' }[section])}</h2><button type="button" class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
      <div class="form-grid">
        <label>Anno<select name="year">${years.map((y) => `<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}<option value="${Math.max(...years) + 1}">${Math.max(...years) + 1}</option></select></label>
        <label>Quanti in tutto <span class="muted">(facoltativo)</span><input name="number" type="number" min="1" max="9999" inputmode="numeric" value="${dr.number ?? ''}" placeholder="${info.unit}"></label>
      </div>
      <h3>La tua lista per il ${year} <span class="muted">· ${dr.items.length}</span></h3>
      <ul class="goal-edit-list">${dr.items.map((it, i) => `<li>${coverHTML(it.cover, it.title, 'xs')}<span class="goal-item-t">${esc(it.title)}</span>
        ${ctx.isDone(it.title, year) || it.done ? `<span class="goal-done-tag">${info.doneWord}</span>` : ''}<button type="button" class="icon-btn" data-goal-del="${i}" aria-label="Togli ${esc(it.title)} dalla lista">✕</button></li>`).join('')
        || `<li class="muted small">Nessun titolo: aggiungine qualcuno qui sotto${section === 'games' ? ', per esempio dal backlog' : ''}.</li>`}</ul>
      ${cands.length ? `<h3>${info.from} <span class="muted">· ${cands.length}</span></h3>
      ${cands.length > 8 ? '<input type="search" class="goal-cand-search" placeholder="Cerca tra i suggerimenti" aria-label="Cerca tra i suggerimenti" autocomplete="off">' : ''}
      <div class="goal-cands">${cands.map((c) => `<button type="button" class="goal-cand" data-goal-add="${esc(c.title)}" data-cover="${esc(c.cover || '')}" data-q="${esc(goalNorm(c.title))}">
        ${coverHTML(c.cover, c.title, 'xs')}<span class="goal-item-t">${esc(c.title)}<span class="muted small">${esc(c.sub || '')}</span></span><span class="goal-plus" aria-hidden="true">+</span></button>`).join('')}</div>` : ''}
      <h3>Aggiungi un altro titolo</h3>
      <div class="goal-new"><input name="newTitle" maxlength="200" autocomplete="off" placeholder="Scrivi un titolo e premi Aggiungi" aria-label="Nuovo titolo"><button type="button" class="btn" data-goal-new>Aggiungi</button></div>
      <div class="form-actions">${dr.number || dr.items.length ? '<button type="button" class="btn danger" data-goal-clear>Svuota</button>' : ''}<span class="spacer"></span>
        <button type="button" class="btn ghost" data-close>Annulla</button><button type="submit" class="btn primary">Salva</button></div></form>`;
    if (!d.open) d.showModal();
  }
  function goalDraftFromForm() {
    const f = $('#goal-form')?.elements; if (!f || !state.goalDraft) return;
    const n = parseInt(f.number.value, 10);
    state.goalDraft.number = Number.isFinite(n) && n > 0 ? Math.min(9999, n) : null;
  }
  async function submitGoalDialog(e) {
    e.preventDefault();
    goalDraftFromForm();
    const dr = state.goalDraft; if (!dr) return;
    const ok = await saveGoals((list) => {
      const r = upsertYear(list, dr.year);
      if (dr.number) r[dr.section] = dr.number; else delete r[dr.section];
      r.lists = r.lists || {};
      if (dr.items.length) r.lists[dr.section] = dr.items; else delete r.lists[dr.section];
      return list;
    }, `Obiettivi ${dr.year} (${GOAL_LABEL[dr.section]}): ${[dr.number ? `${dr.number}` : '', dr.items.length ? `lista di ${dr.items.length}` : ''].filter(Boolean).join(', ') || 'tolti'}`);
    if (ok) { state.goalYear[dr.section] = dr.year; state.goalDraft = null; $('#goal-dialog').close(); refreshGoals(); toast(`Obiettivi ${dr.year} salvati ✔`); }
  }
  function goalToggle(section, idx) {
    const year = state.goalYear[section] || new Date().getFullYear();
    const it = goalList(section, year)[idx]; if (!it) return;
    saveGoals((list) => { const r = upsertYear(list, year); const arr = r.lists?.[section]; if (arr?.[idx]) { if (arr[idx].done) delete arr[idx].done; else arr[idx].done = true; } return list; },
      `Obiettivi ${year} (${GOAL_LABEL[section]}): ${it.done ? 'tolta la spunta a' : 'fatto'} ${it.title}`);
  }

  function yearCounts() {
    const counts = new Map();
    const hours = new Map();
    rankedPool().forEach((x) => {
      if (!x.playedYear) return;
      counts.set(x.playedYear, (counts.get(x.playedYear) || 0) + 1);
      hours.set(x.playedYear, (hours.get(x.playedYear) || 0) + (Number(x.hours) || 0));
    });
    if (!counts.size) return [];
    const years = [...counts.keys()];
    const min = Math.min(...years);
    const max = Math.max(...years);
    const out = [];
    for (let y = min; y <= max; y++) out.push({ year: y, count: counts.get(y) || 0, hours: Math.round(hours.get(y) || 0) });
    return out;
  }

  function niceMax(v) {
    if (v <= 5) return Math.max(1, v);
    const step = v <= 10 ? 2 : v <= 25 ? 5 : v <= 50 ? 10 : 20;
    return Math.ceil(v / step) * step;
  }

  // massimo "tondo" per l'asse delle ore (divisibile in 4 tacche pulite)
  function niceHours(v) {
    if (v <= 0) return 1;
    const mag = 10 ** Math.floor(Math.log10(v));
    const n = v / mag;
    return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find((k) => n <= k) * mag;
  }

  // grafico della Home: barre = giochi (in corso e finiti) per anno, linea = ore di quei giochi
  const CHART_SPAN = 6;
  function renderChart() {
    const all = yearCounts();
    const el = $('#chart');
    const tableEl = $('#chart-table');
    const spanEl = $('#chart-span');
    const recEl = $('#chart-records');
    const sqEl = $('#chart-squares');
    const sq = state.chartView === 'squares';
    $$('[data-chart-view]').forEach((b) => b.setAttribute('aria-selected', String((b.dataset.chartView === 'squares') === sq)));
    $('#chart-sub-bars').hidden = sq || state.chartTable;
    $('#chart-sub-squares').hidden = !sq || state.chartTable;
    el.hidden = sq || state.chartTable;
    sqEl.hidden = !sq || state.chartTable;
    tableEl.hidden = !state.chartTable;
    $('#chart-toggle').textContent = state.chartTable ? 'Mostra grafico' : 'Mostra tabella';
    if (!all.length) {
      el.innerHTML = '<p class="empty">Aggiungi dei giochi per vedere il grafico.</p>';
      sqEl.innerHTML = el.innerHTML;
      tableEl.innerHTML = '';
      recEl.innerHTML = '';
      spanEl.hidden = true;
      return;
    }
    renderSquares(all);
    const canCut = all.length > CHART_SPAN;
    if (state.chartSpan == null) state.chartSpan = window.matchMedia('(max-width: 640px)').matches ? 'short' : 'all';
    const short = canCut && state.chartSpan === 'short';
    spanEl.hidden = !canCut;
    $$('[data-chart-span]', spanEl).forEach((b) => b.setAttribute('aria-selected', String((b.dataset.chartSpan === '6') === short)));
    const data = short ? all.slice(-CHART_SPAN) : all;

    const W = Math.max(280, Math.round(el.clientWidth || 600));
    const H = W < 480 ? 230 : 260, padL = 28, padR = 34, padT = 26, padB = 26;
    const iw = W - padL - padR, ih = H - padT - padB;
    const maxC = Math.max(...data.map((d) => d.count));
    const maxH = Math.max(...data.map((d) => d.hours));
    const yMax = niceMax(maxC);
    const hMax = niceHours(maxH * 1.08);
    const ticks = yMax <= 5 ? yMax : 4;
    const band = iw / data.length;
    const bw = Math.max(4, Math.min(44, band * 0.5));
    const r = Math.min(6, bw / 2);
    const labelEvery = Math.ceil(data.length / Math.floor(iw / 36));
    const few = data.length <= 8;
    const maxIdx = data.findIndex((d) => d.count === maxC);
    const maxHIdx = data.findIndex((d) => d.hours === maxH);
    const fmtH = (v) => (v >= 1000 ? `${fmt1.format(v / 1000)}k` : fmtInt.format(v));

    let svg = `<svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Giochi e ore per anno">`;
    for (let i = 0; i <= ticks; i++) {
      const v = (yMax / ticks) * i;
      const y = padT + ih - (v / yMax) * ih;
      svg += `<line class="grid" x1="${padL}" x2="${W - padR}" y1="${y}" y2="${y}"/>`;
      svg += `<text class="axis" x="${padL - 6}" y="${y + 4}" text-anchor="end">${fmtInt.format(v)}</text>`;
      svg += `<text class="axis axis-h" x="${W - padR + 6}" y="${y + 4}">${fmtH((hMax / ticks) * i)}</text>`;
    }
    const pts = [];
    data.forEach((d, i) => {
      const cx = padL + band * i + band / 2;
      const h = (d.count / yMax) * ih;
      const x = cx - bw / 2;
      const y = padT + ih - h;
      if (d.count > 0) {
        const rr = Math.min(r, h);
        svg += `<path class="bar" d="M${x},${y + h} V${y + rr} Q${x},${y} ${x + rr},${y} H${x + bw - rr} Q${x + bw},${y} ${x + bw},${y + rr} V${y + h} Z"/>`;
      }
      if (d.count > 0 && (few || i === maxIdx)) {
        // il numero sta alla base della barra se c'è spazio (lontano dalla linea delle ore), altrimenti sopra
        const inside = h >= 22 && bw >= 18;
        svg += `<text class="bar-label${inside ? ' in' : ''}" x="${cx}" y="${inside ? padT + ih - 7 : y - 5}" text-anchor="middle">${d.count}</text>`;
      }
      if ((data.length - 1 - i) % labelEvery === 0) { // contando dall'ultimo anno, che resta sempre visibile
        svg += `<text class="axis" x="${cx}" y="${H - 7}" text-anchor="middle">${d.year}</text>`;
      }
      pts.push([cx, padT + ih - (d.hours / hMax) * ih, d]);
    });
    svg += `<line class="baseline" x1="${padL}" x2="${W - padR}" y1="${padT + ih}" y2="${padT + ih}"/>`;
    svg += `<path class="hours-line" d="${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')}"/>`;
    pts.forEach(([x, y, d], i) => {
      svg += `<circle class="hours-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4"/>`;
      if (d.hours > 0 && (few || i === maxHIdx)) svg += `<text class="hours-label" x="${x.toFixed(1)}" y="${(y - 9).toFixed(1)}" text-anchor="middle">${fmtInt.format(d.hours)} h</text>`;
    });
    data.forEach((d, i) => {
      svg += `<rect class="hit" x="${padL + band * i}" y="${padT}" width="${band}" height="${ih}" data-year="${d.year}" data-count="${d.count}" data-hours="${d.hours}"/>`;
    });
    svg += '</svg>';
    el.innerHTML = svg;

    // record di sempre (su tutti gli anni, non solo quelli mostrati)
    const topC = all.reduce((a, d) => (d.count > a.count ? d : a), all[0]);
    const topH = all.reduce((a, d) => (d.hours > a.hours ? d : a), all[0]);
    recEl.innerHTML = all.length > 1 ? `
      <div class="rec rec-games"><strong>${topC.year}</strong><span>l'anno con più giochi, ${topC.count}</span></div>
      ${topH.hours ? `<div class="rec rec-hours"><strong>${topH.year}</strong><span>l'anno con più ore, ${fmtInt.format(topH.hours)}</span></div>` : ''}` : '';

    tableEl.innerHTML = `<table class="simple"><thead><tr><th>Anno</th><th class="num">Giochi</th><th class="num">Ore</th></tr></thead><tbody>${
      all.slice().reverse().map((d) => `<tr><td>${d.year}</td><td class="num">${d.count}</td><td class="num">${fmtInt.format(d.hours)}</td></tr>`).join('')
    }</tbody></table>`;
  }

  // vista "Quadrati": un quadrato per gioco, colorato in base al voto, una riga per anno (dal più recente)
  const sqTone = (s) => (s == null ? 'sq-n' : s >= 95 ? 'sq-s' : s >= 90 ? 'sq-a' : s >= 75 ? 'sq-b' : 'sq-c');
  function renderSquares(all) {
    const byYear = new Map();
    rankedPool().forEach((g) => { if (g.playedYear) (byYear.get(g.playedYear) || byYear.set(g.playedYear, []).get(g.playedYear)).push(g); });
    $('#chart-squares').innerHTML = all.slice().reverse().map(({ year }) => {
      const games = (byYear.get(year) || []).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || collator.compare(a.title, b.title));
      return `<div class="sq-row">
        <span class="sq-year">${year}</span>
        <div class="sq-cells" role="img" aria-label="${year}: ${games.length} ${games.length === 1 ? 'gioco' : 'giochi'}">${games.map((g) => `<i class="${sqTone(g.score)}" title="${esc(`${g.title} · ${g.score ?? '–'}`)}"></i>`).join('')}</div>
        <span class="sq-count">${games.length || '–'}</span>
      </div>`;
    }).join('');
  }

  function setupChartHover() {
    const tip = $('#tooltip');
    const chart = $('#chart');
    const show = (e) => {
      const t = e.target.closest('.hit');
      $$('.hit.on', chart).forEach((h) => h.classList.remove('on'));
      if (!t) { tip.hidden = true; return; }
      t.classList.add('on');
      const c = Number(t.dataset.count);
      const hh = Number(t.dataset.hours);
      tip.innerHTML = `<strong>${t.dataset.year}</strong><br>${c} ${c === 1 ? 'gioco' : 'giochi'}${hh ? ` · ${fmtInt.format(hh)} h` : ''}`;
      tip.hidden = false;
      const pt = e.touches ? e.touches[0] : e;
      const x = Math.min(window.innerWidth - tip.offsetWidth - 8, pt.clientX + 12);
      tip.style.left = `${Math.max(8, x)}px`;
      tip.style.top = `${pt.clientY - tip.offsetHeight - 12}px`;
    };
    let lastTouch = 0;
    const fromTouch = () => Date.now() - lastTouch < 1000; // eventi "mouse" finti generati dal tocco
    chart.addEventListener('mousemove', (e) => { if (!fromTouch()) show(e); });
    chart.addEventListener('touchstart', (e) => {
      lastTouch = Date.now();
      show(e);
      clearTimeout(setupChartHover.t);
      setupChartHover.t = setTimeout(() => { tip.hidden = true; $$('.hit.on', chart).forEach((h) => h.classList.remove('on')); }, 2500);
    }, { passive: true });
    let rw;
    let lastW = chart.clientWidth;
    window.addEventListener('resize', () => {
      clearTimeout(rw);
      rw = setTimeout(() => { if (chart.clientWidth !== lastW) { lastW = chart.clientWidth; renderChart(); } }, 150);
    });
    chart.addEventListener('mouseleave', () => { if (fromTouch()) return; tip.hidden = true; $$('.hit.on', chart).forEach((h) => h.classList.remove('on')); });
    $('#chart-toggle').addEventListener('click', () => { state.chartTable = !state.chartTable; renderChart(); });
    $$('[data-chart-view]').forEach((b) => b.addEventListener('click', () => {
      state.chartView = b.dataset.chartView;
      state.chartTable = false;
      try { localStorage.setItem('tgl-chart-view', state.chartView); } catch { /* ignore */ }
      renderChart();
    }));
    $('#chart-span').addEventListener('click', (e) => {
      const b = e.target.closest('[data-chart-span]');
      if (!b) return;
      state.chartSpan = b.dataset.chartSpan === '6' ? 'short' : 'all';
      renderChart();
    });
  }

  function renderHomeLists() {
    const top = rankedGames().slice(0, 5);
    $('#home-top').innerHTML = top.length
      ? top.map(({ g, rank }) => `
        <li class="mini-item clickable" data-id="${esc(g.id)}">
          <span class="mini-rank">${rank}</span>
          ${coverHTML(g.cover, g.title, 'xs')}
          <span class="mini-main"><span class="mini-title">${g.favorite ? '<span class="fav-mark" title="Preferito">★</span> ' : ''}${esc(g.title)}</span><span class="mini-sub">${esc(g.console || '')}${g.playedYear ? ' · ' + g.playedYear : ''}</span></span>
          <span class="score ${scoreClass(g.score)}">${g.score ?? '–'}</span>
        </li>`).join('')
      : '<li class="empty">Nessun gioco ancora. Premi “+ Aggiungi gioco”.</li>';

    renderWeek();
    renderRecapPromo();
    const up = sortedUpcoming().filter((u) => !isReleased(u)).slice(0, 5);
    $('#home-upcoming').innerHTML = up.length
      ? up.map((u) => `
        <li class="mini-item">
          ${coverHTML(u.cover, u.title, 'xs')}
          <span class="mini-main"><span class="mini-title">${esc(u.title)}</span><span class="mini-sub">${esc(u.console || '')}</span></span>
          <span class="mini-date">${relChange(u) ? '<i class="chg-dot" title="Data cambiata su IGDB"></i>' : ''}${esc(releaseLabel(u, true))}</span>
        </li>`).join('')
      : '<li class="empty">Nessuna uscita in programma.</li>';
    const nChg = state.upcoming.filter(relChange).length;
    $('#home-chg').hidden = !nChg;
    $('#home-chg').textContent = nChg === 1 ? '1 data cambiata' : `${nChg} date cambiate`;

    const bl = sortedBacklog('recent').slice(0, 4);
    $('#home-backlog').innerHTML = bl.length
      ? bl.map((b) => `
        <li class="mini-item">
          ${coverHTML(b.cover, b.title, 'xs')}
          <span class="mini-main"><span class="mini-title">${esc(b.title)}</span><span class="mini-sub">${esc(b.console || '')}</span></span>
          <span class="mini-date">${b.started ? '🕹️ Iniziato' : b.time?.main ? `⏱ ${fmtHours(b.time.main)}` : ''}</span>
        </li>`).join('')
      : '<li class="empty">Il backlog è vuoto.</li>';
  }

  // ---------- CLASSIFICA ----------
  // posizione in classifica sempre basata sul voto (a pari voto, stessa posizione)
  function rankedGames() {
    const sorted = rankedPool().sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || collator.compare(a.title, b.title));
    let lastScore = null, lastRank = 0;
    return sorted.map((g, i) => {
      if (g.score !== lastScore) { lastRank = i + 1; lastScore = g.score; }
      return { g, rank: lastRank };
    });
  }

  function compareBy(key) {
    switch (key) {
      case 'title': case 'console':
        return (a, b) => collator.compare(a[key] || '', b[key] || '');
      case 'status':
        return (a, b) => STATUSES.indexOf(a.status) - STATUSES.indexOf(b.status);
      default: // numerici: score, hours, playedYear, releaseYear
        return (a, b) => (a[key] ?? -Infinity) - (b[key] ?? -Infinity);
    }
  }

  function renderUnrated() {
    const q = state.search.trim().toLowerCase();
    const list = state.games.filter(isUnrated)
      .filter((g) => !q || [g.title, g.developer, g.franchise, g.genre, g.console].some((f) => (f || '').toLowerCase().includes(q)))
      .sort((a, b) => (b.hours || 0) - (a.hours || 0) || collator.compare(a.title, b.title));
    $('#unrated-card').hidden = list.length === 0;
    const hours = list.reduce((a, g) => a + (g.hours || 0), 0);
    $('#unrated-meta').textContent = `${list.length} ${list.length === 1 ? 'gioco' : 'giochi'}${hours ? ` · ${fmtInt.format(Math.round(hours))} h` : ''}`;
    $('#unrated-list').innerHTML = list.map((g) => `
      <li class="mini-item clickable" data-id="${esc(g.id)}">
        ${coverHTML(g.cover, g.title, 'xs')}
        <span class="mini-main"><span class="mini-title">${esc(g.title)}</span><span class="mini-sub">${esc([g.console, g.playedYear].filter(Boolean).join(' · '))}</span></span>
        <span class="mini-date">${g.hours ? `${fmt1.format(g.hours)} h` : '–'}</span>
      </li>`).join('');
  }

  // fasce di voto della vista "Fasce" (sotto il 75 le fasce sono unite: pochi giochi)
  const RANK_BANDS = [
    { min: 100, name: 'Capolavori', range: '100' },
    { min: 95, name: 'Imperdibili', range: '95–99' },
    { min: 90, name: 'Ottimi', range: '90–94' },
    { min: 85, name: 'Molto buoni', range: '85–89' },
    { min: 80, name: 'Buoni', range: '80–84' },
    { min: 75, name: 'Discreti', range: '75–79' },
    { min: 60, name: 'Così così', range: '60–74' },
    { min: -Infinity, name: 'Bocciati', range: 'sotto 60' },
  ];
  const BAND_PREVIEW = 11; // giochi mostrati in una fascia chiusa (+ il riquadro "altri")

  function renderBands(list, filtered) {
    const groups = RANK_BANDS.map((b) => ({ ...b, games: [] }));
    const none = { name: 'Senza voto', range: '–', games: [] };
    list.forEach((g) => {
      if (g.score == null) { none.games.push(g); return; }
      groups.find((b) => g.score >= b.min).games.push(g);
    });
    const all = [...groups, none].filter((b) => b.games.length);
    $('#ranking-bands').innerHTML = all.map((b) => {
      const open = filtered || state.bandsOpen.has(b.name) || b.games.length <= BAND_PREVIEW + 1;
      const shown = open ? b.games : b.games.slice(0, BAND_PREVIEW);
      const more = b.games.length - shown.length;
      const tone = b.min == null ? 'score-none' : scoreClass(Math.max(0, b.min));
      return `<section class="band">
        <header class="band-head">
          <span class="band-range score ${tone}">${b.range}</span>
          <h2>${b.name}</h2>
          <span class="band-count">${b.games.length} ${b.games.length === 1 ? 'gioco' : 'giochi'}</span>
          ${!filtered && state.bandsOpen.has(b.name) && b.games.length > BAND_PREVIEW + 1 ? `<button type="button" class="link band-less" data-band="${esc(b.name)}">Mostra meno</button>` : ''}
        </header>
        <div class="band-grid">
          ${shown.map((g) => `<div class="band-tile clickable" data-id="${esc(g.id)}" role="button" tabindex="0" aria-label="${esc(`${g.title}, voto ${g.score ?? 'nessuno'}${g.favorite ? ', preferito' : ''}`)}">
            ${coverHTML(g.cover, g.title, 'fill')}
            <span class="band-score">${g.score ?? '–'}</span>
            ${g.favorite ? '<span class="band-fav" aria-hidden="true">★</span>' : ''}
            <span class="band-title" aria-hidden="true">${esc(g.title)}</span>
          </div>`).join('')}
          ${more ? `<button type="button" class="band-more" data-band="${esc(b.name)}" aria-label="Mostra altri ${more} giochi: ${esc(b.name)}">+${more}</button>` : ''}
        </div>
      </section>`;
    }).join('');
  }

  function renderRanking() {
    // vista Tier: le tier list personali (js/tiers.js), senza ricerca, filtri e voti
    const tier = state.rankView === 'tier';
    $('#view-classifica').classList.toggle('tier-mode', tier);
    document.body.classList.toggle('tier-on', tier);
    $('#tier-view').hidden = !tier;
    $$('[data-rank-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.rankView === state.rankView)));
    if (tier) { Tiers.render($('#tier-view')); return; }
    Tiers.hide();
    const ranks = new Map(rankedGames().map(({ g, rank }) => [g.id, rank]));
    const q = state.search.trim().toLowerCase();
    renderUnrated();
    let list = rankedPool().filter((g) => {
      if (state.statusFilter && g.status !== state.statusFilter) return false;
      if (state.favOnly && !g.favorite) return false;
      if (!q) return true;
      return [g.title, g.developer, g.franchise, g.genre, g.console].some((f) => (f || '').toLowerCase().includes(q));
    });
    const cmp = compareBy(state.sortKey);
    const dir = state.sortDir === 'asc' ? 1 : -1;
    list.sort((a, b) => dir * cmp(a, b) || (b.score ?? -1) - (a.score ?? -1) || collator.compare(a.title, b.title));

    $('#ranking-body').innerHTML = list.map((g) => `
      <tr class="clickable" data-id="${esc(g.id)}">
        <td class="c-rank">${ranks.get(g.id)}</td>
        <td class="c-title"><div class="title-cell">${coverHTML(g.cover, g.title, 'sm')}<div class="title-text"><span class="t">${esc(g.title)}${starButton(g)}</span><span class="sub">${esc([g.developer, g.genre].filter(Boolean).join(' · '))}</span>
          <span class="sub-m"><i class="st-dot ${STATUS_DOT[g.status] || ''}" title="${esc(g.status || '')}"></i><span class="sr-only">${esc(g.status ? g.status + ", " : "")}</span>${esc([g.console, g.hours != null ? fmt1.format(g.hours) + ' h' : '', g.playedYear].filter(Boolean).join(' · '))}</span></div></div></td>
        <td class="c-star">${starButton(g)}</td>
        <td data-label="Console">${esc(g.console || '—')}</td>
        <td data-label="Stato">${statusChip(g.status)}</td>
        <td class="num" data-label="Ore">${g.hours != null ? fmt1.format(g.hours) : '—'}</td>
        <td class="num" data-label="Giocato">${g.playedYear ?? '—'}</td>
        <td class="num c-score"><span class="score ${scoreClass(g.score)}">${g.score ?? '–'}</span></td>
        <td class="c-meta">${statusChip(g.status)}<span>${esc([g.console, g.hours != null ? fmt1.format(g.hours) + ' h' : '', g.playedYear].filter(Boolean).join(' · '))}</span></td>
      </tr>`).join('');

    const bands = state.rankView === 'bands';
    $('#view-classifica').classList.toggle('bands-mode', bands);
    $$('[data-rank-view]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.rankView === state.rankView)));
    $('#ranking-bands').hidden = !bands || list.length === 0;
    if (bands) {
      // nelle fasce l'ordine è sempre per voto, poi per titolo
      const byScore = list.slice().sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || collator.compare(a.title, b.title));
      renderBands(byScore, Boolean(q || state.statusFilter || state.favOnly));
    }

    const empty = $('#ranking-empty');
    empty.hidden = list.length > 0;
    empty.textContent = !rankedPool().length ? 'La classifica è vuota. Aggiungi il tuo primo gioco!'
      : state.favOnly && !state.games.some((g) => g.favorite) ? 'Nessun preferito ancora: tocca la stella ☆ accanto a un gioco.'
        : 'Nessun gioco corrisponde alla ricerca.';
    $('#fav-filter').setAttribute('aria-pressed', String(state.favOnly));
    $('#fav-filter').classList.toggle('on', state.favOnly);
    $('.ranking').hidden = list.length === 0;

    $$('.ranking th[data-sort]').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.sort === state.sortKey);
      th.dataset.dir = th.dataset.sort === state.sortKey ? state.sortDir : '';
    });
    $('#sort-key').value = state.sortKey;
    $('#sort-dir').textContent = state.sortDir === 'asc' ? '↑' : '↓';
    // filtri a pillole: ordinamento (un secondo tocco inverte), preferiti e stato
    const arrow = state.sortDir === 'asc' ? '↑' : '↓';
    const pool = rankedPool();
    $('#rank-chips').innerHTML = `<div class="chip-row rank-sort" role="group" aria-label="Ordina per">${SORT_CHIPS.map(([k, l]) => `<button type="button" class="chip-btn" data-rank-sort="${k}" aria-pressed="${state.sortKey === k}">${l}${state.sortKey === k ? ` ${arrow}` : ''}</button>`).join('')}</div>
      <div class="chip-row rank-filter" role="group" aria-label="Filtra">
        <button type="button" class="chip-btn fav-chip" data-rank-fav aria-pressed="${state.favOnly}">★ Preferiti</button>
        <button type="button" class="chip-btn" data-rank-status="" aria-pressed="${!state.statusFilter}">Tutti <span>${pool.length}</span></button>
        ${STATUSES.map((s) => { const n = pool.filter((g) => g.status === s).length; return n ? `<button type="button" class="chip-btn" data-rank-status="${s}" aria-pressed="${state.statusFilter === s}"><i class="st-dot ${STATUS_DOT[s]}" aria-hidden="true"></i>${STATUS_PLURAL[s]} <span>${n}</span></button>` : ''; }).join('')}
      </div>`;
  }
  const SORT_CHIPS = [['score', 'Voto'], ['title', 'Titolo'], ['hours', 'Ore'], ['playedYear', 'Anno giocato'], ['releaseYear', 'Uscita'], ['console', 'Console'], ['status', 'Stato']];
  const STATUS_DOT = { Platinato: 'd-plat', Completato: 'd-done', Giocato: 'd-played', Abbandonato: 'd-drop', [PLAYING]: 'd-playing', [UNRATED]: 'd-unrated' };
  const STATUS_PLURAL = { Platinato: 'Platinati', Completato: 'Completati', Giocato: 'Giocati', Abbandonato: 'Abbandonati' };

  function defaultDir(key) {
    return ['title', 'console', 'status'].includes(key) ? 'asc' : 'desc';
  }

  function setSort(key, toggleIfSame = true) {
    if (toggleIfSame && state.sortKey === key) state.sortDir = state.sortDir === 'asc' ? 'desc' : 'asc';
    else { state.sortKey = key; state.sortDir = defaultDir(key); }
    try { localStorage.setItem('tgl-sort', JSON.stringify({ k: state.sortKey, d: state.sortDir })); } catch { /* ignore */ }
    renderRanking();
  }

  // ---------- IN USCITA ----------
  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  // modulo uscite: data esatta / solo anno / TBA
  function setReleaseMode(mode) {
    const f = $('#upcoming-form').elements;
    $$('input[name="releaseMode"]', $('#upcoming-form')).forEach((r) => { r.checked = r.value === mode; });
    $('#release-date-row').hidden = mode !== 'date';
    $('#release-year-row').hidden = mode !== 'year';
    $('#release-tba-note').hidden = mode !== 'tba';
    f.releaseDate.required = mode === 'date';
    f.releaseYear.required = mode === 'year';
  }

  function isReleased(u) {
    if (u.releaseDate) return u.releaseDate <= todayISO();
    return u.releaseYear && u.releaseYear < new Date().getFullYear();
  }
  function sortedUpcoming() {
    // ordine: per data; i giochi con solo l'anno vanno in fondo al loro anno
    const key = (u) => u.releaseDate || `${u.releaseYear || 9999}-99-99`;
    return state.upcoming.slice().sort((a, b) => key(a).localeCompare(key(b)) || collator.compare(a.title, b.title));
  }
  function daysUntil(iso) {
    const [y, m, d] = iso.split('-').map(Number);
    const target = new Date(y, m - 1, d);
    const now = new Date(); now.setHours(0, 0, 0, 0);
    return Math.round((target - now) / 86400000);
  }
  function releaseLabel(u, short = false) {
    if (u.releaseDate) {
      const [y, m, d] = u.releaseDate.split('-').map(Number);
      const date = new Date(y, m - 1, d);
      return short ? date.toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' }) : fmtDate.format(date);
    }
    if (short) return u.releaseYear ? String(u.releaseYear) : 'TBA';
    return u.releaseYear ? `${u.releaseYear} · data da annunciare` : 'TBA · data da annunciare';
  }
  function countdown(u) {
    if (!u.releaseDate) return '';
    const n = daysUntil(u.releaseDate);
    if (n > 1) return `tra ${n} giorni`;
    if (n === 1) return 'domani';
    if (n === 0) return 'esce oggi!';
    return 'uscito';
  }

  function renderUpcoming() {
    const list = sortedUpcoming();
    const changed = new Set(renderRelChanges().map((c) => c.u.id));
    let lastYear = null;
    $('#upcoming-list').innerHTML = list.map((u) => {
      const year = u.releaseDate ? Number(u.releaseDate.slice(0, 4)) : u.releaseYear;
      const header = year !== lastYear ? `<li class="year-sep">${esc(year || 'Da annunciare')}</li>` : '';
      lastYear = year;
      const released = isReleased(u);
      return `${header}
        <li class="upcoming-item row-edit ${released ? 'released' : ''}" data-row-edit="upcoming" data-id="${esc(u.id)}" tabindex="0" title="Tocca per modificare">
          ${u.cover ? coverHTML(u.cover, u.title, 'md') : `<div class="up-date">
            ${u.releaseDate
              ? `<span class="d">${Number(u.releaseDate.slice(8, 10))}</span><span class="m">${new Date(u.releaseDate + 'T00:00').toLocaleDateString('it-IT', { month: 'short' })}</span>`
              : u.releaseYear ? `<span class="d d-year">${u.releaseYear}</span>` : '<span class="m">TBA</span>'}
          </div>`}
          <div class="up-main">
            <div class="up-title">${esc(u.title)}</div>
            <div class="up-sub">${esc([u.console, releaseLabel(u)].filter(Boolean).join(' · '))}</div>
            <div class="buy-row">${ownedBadge(u, 'upcoming')}${changed.has(u.id) ? '<span class="chg-chip">Data cambiata su IGDB</span>' : ''}</div>
            ${u.notes ? `<div class="up-notes">${esc(u.notes)}</div>` : ''}
          </div>
          <div class="up-side">
            ${countdown(u) ? `<span class="countdown ${released ? 'done' : ''}">${esc(countdown(u))}</span>` : ''}
            <div class="up-actions">
              ${released ? `<button class="btn small" data-action="promote" data-id="${esc(u.id)}" title="Sposta nella libreria">+ Libreria</button>` : ''}
            </div>
          </div>
        </li>`;
    }).join('');
    $('#upcoming-empty').hidden = list.length > 0;
  }

  function renderDatalists() {
    const fill = (id, field, extra = []) => {
      const vals = [...new Set([...extra, ...state.games.map((g) => g[field]), ...(field === 'console' ? [...state.upcoming, ...state.collection].map((u) => u.console) : [])].filter(Boolean))]
        .sort(collator.compare);
      $(`#dl-${id}`).innerHTML = vals.map((v) => `<option value="${esc(v)}">`).join('');
    };
    fill('developer', 'developer');
    fill('genre', 'genre', ['Action', 'Avventura', 'GDR', 'Sparatutto', 'Platform', 'Picchiaduro', 'Sportivo', 'Corse', 'Strategia', 'Horror', 'Puzzle', 'Simulazione', 'Metroidvania', 'Roguelike', 'Soulslike', 'Open world']);
    fill('franchise', 'franchise');
    fill('console', 'console', KNOWN_CONSOLES);
  }

  // ---------- DIALOG: gioco ----------
  function openGameForm(game = null, prefill = null) {
    state.editingGameId = game ? game.id : null;
    const f = $('#game-form');
    f.reset();
    $('#game-form-title').textContent = game ? 'Modifica gioco' : 'Aggiungi gioco';
    const src = game || prefill || { playedYear: new Date().getFullYear(), status: 'Completato' };
    ['title', 'cover', 'developer', 'genre', 'franchise', 'console', 'score', 'hours', 'status', 'releaseYear', 'playedYear', 'review']
      .forEach((k) => { if (f.elements[k]) f.elements[k].value = src[k] ?? ''; });
    if (!f.elements.status.value) f.elements.status.value = 'Completato';
    updateScoreRequired();
    resetLookup('game');
    $('#game-dialog').showModal();
    // per un gioco nuovo con titolo già noto (es. da "In uscita"), cerca subito i dati
    if (!game && src.title) runLookup('game');
  }

  function updateScoreRequired() {
    const f = $('#game-form').elements;
    const playing = f.status.value === PLAYING || f.status.value === UNRATED;
    f.score.required = !playing;
    f.score.placeholder = f.status.value === UNRATED ? 'non serve: resta fuori classifica' : playing ? 'lo darai quando lo finisci' : '';
    $('#score-label-text').textContent = playing ? 'Voto (0–100)' : 'Voto (0–100) *';
  }

  function readGameForm() {
    const f = $('#game-form').elements;
    const s = (k) => f[k].value.trim();
    return {
      title: s('title'),
      cover: s('cover'),
      developer: s('developer'),
      genre: s('genre'),
      franchise: s('franchise'),
      console: s('console'),
      score: num(f.score.value) == null ? null : Math.max(0, Math.min(100, Math.round(num(f.score.value)))),
      hours: num(f.hours.value) == null ? null : Math.max(0, num(f.hours.value)),
      status: f.status.value,
      releaseYear: num(f.releaseYear.value),
      playedYear: num(f.playedYear.value),
      review: f.review.value.trim(),
    };
  }

  // il diario (js/diary.js) riconosce questi messaggi: iniziato, finito, aggiunto in classifica
  function gameMessage(data, prev) {
    const vote = data.score != null ? ` (voto ${data.score})` : '';
    if (data.status === PLAYING && prev?.status !== PLAYING) return `Iniziato: ${data.title}`;
    if (prev?.status === PLAYING && data.status !== PLAYING && data.status !== UNRATED) return `${{ Platinato: 'Platinato', Abbandonato: 'Abbandonato' }[data.status] || 'Finito'}${vote}: ${data.title}`;
    if (prev) return `Modificato gioco: ${data.title}`;
    return `Aggiunto gioco${data.status === UNRATED ? '' : vote}: ${data.title}`;
  }

  async function submitGame(e) {
    e.preventDefault();
    if (state.busy) return;
    const data = readGameForm();
    const now = new Date().toISOString();
    const editingId = state.editingGameId;
    const removeUpcomingId = state.pendingUpcomingToRemove;
    const removeBacklogId = state.pendingBacklogToRemove;
    if (data.status === PLAYING) data.startedAt = state.games.find((g) => g.id === editingId)?.startedAt || todayISO();
    setBusy(true, 'Salvataggio in corso…');
    try {
      if (editingId) {
        state.games = await save('games', (list) => {
          const i = list.findIndex((g) => g.id === editingId);
          if (i === -1) throw new Error('Il gioco non esiste più (forse è stato eliminato da un altro dispositivo).');
          list[i] = { ...list[i], ...data, updatedAt: now };
          return list;
        }, gameMessage(data, state.games.find((g) => g.id === editingId)));
      } else {
        const game = { id: uid(), ...data, createdAt: now, updatedAt: now };
        state.games = await save('games', (list) => { list.push(game); return list; }, gameMessage(data, null));
        state.editingGameId = game.id; // se il passaggio dopo non riesce, premere di nuovo Salva non lo aggiunge due volte
      }
      if (removeUpcomingId) {
        state.upcoming = await save('upcoming', (list) => list.filter((u) => u.id !== removeUpcomingId), `Spostato in libreria: ${data.title}`);
      }
      if (removeBacklogId) {
        state.backlog = await save('backlog', (list) => list.filter((b) => b.id !== removeBacklogId), `Dal backlog alla libreria: ${data.title}`);
      }
      state.pendingUpcomingToRemove = null;
      state.pendingBacklogToRemove = null;
      $('#game-dialog').close();
      renderAll();
      toast(editingId ? 'Modifiche salvate ✔' : `“${data.title}” aggiunto alla libreria ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- DIALOG: dettaglio ----------
  function openDetail(id) {
    const g = state.games.find((x) => x.id === id);
    if (!g) return;
    state.detailId = id;
    const rank = rankedGames().find((r) => r.g.id === id)?.rank;
    $('#detail-title').textContent = g.title;
    const playing = isPlaying(g);
    const row = (label, value) => (value != null && value !== '' ? `<div class="kv"><span>${label}</span><strong>${value}</strong></div>` : '');
    const since = g.startedAt ? fmtDate.format(new Date(g.startedAt + 'T00:00')).replace(/ \d{4}$/, (y) => (y.trim() === String(new Date().getFullYear()) ? '' : y)) : '';
    const where = playing ? (since ? `In corso dal ${since}` : 'In corso') : isUnrated(g) ? 'Fuori classifica (senza voto)' : `${g.status} · ${rank}° in classifica`;
    const coll = state.collection.find((it) => it.gameId === g.id) || state.collection.find((it) => sameGameKey(it.title) === sameGameKey(g.title));
    const fav = Boolean(g.favorite);
    const qa = (act, icon, label, on = null) => `<button type="button" class="qa-btn${on ? ' on' : ''}" data-detail-act="${act}"${on != null ? ` aria-pressed="${on}"` : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg><span>${label}</span></button>`;
    const I = {
      hours: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l3 2M9 2h6"/>',
      done: '<path d="M5 12l5 5 9-10"/>',
      star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
      back: '<path d="M9 14L4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3"/>',
    };
    $('#detail-body').innerHTML = `
      <div class="detail-hero">
        <div class="detail-hero-bg" aria-hidden="true">${coverOf(g) ? `<img src="${esc(coverOf(g))}" alt="" referrerpolicy="no-referrer">` : ''}</div>
        <button type="button" class="icon-btn detail-close" data-close aria-label="Chiudi">✕</button>
        <div class="detail-hero-main">
          ${coverHTML(g.cover, g.title, 'lg')}
          <div class="detail-hero-text">
            <h2>${esc(g.title)}</h2>
            <span class="detail-where"><i class="st-dot ${STATUS_DOT[g.status] || ''}" aria-hidden="true"></i>${esc(where)}</span>
          </div>
        </div>
      </div>
      <div class="detail-qa">
        ${qa('hours', I.hours, 'Ore')}
        ${playing ? qa('finish', I.done, 'Finito') : ''}
        ${qa('fav', I.star, 'Preferito', fav)}
        ${playing ? qa('backlog', I.back, 'Backlog') : ''}
      </div>
      <div class="kv-grid">
        ${row('Voto', playing ? '<em class="kv-note">Lo dai quando lo finisci</em>' : g.score != null ? `<b class="score ${scoreClass(g.score)}">${g.score}</b>` : '<em class="kv-note">Senza voto</em>')}
        ${row('Console', esc(g.console))}
        ${row('Ore giocate', g.hours != null ? fmt1.format(g.hours) : '')}
        ${row('Anno giocato', playing ? '' : g.playedYear)}
        ${row('Anno di uscita', g.releaseYear)}
        ${row('Sviluppatore', esc(g.developer))}
        ${row('Genere', esc(g.genre))}
        ${row('Franchise', esc(g.franchise))}
      </div>
      ${coll ? `<button type="button" class="detail-coll" data-detail-act="coll" data-coll="${esc(coll.id)}"><span><span class="muted small">Nella collezione</span><strong>${esc([coll.console, (FORMATS[coll.format] || FORMATS.physical).label.toLowerCase()].filter(Boolean).join(' · '))}</strong></span><span aria-hidden="true">›</span></button>` : ''}
      ${g.review ? `<h3>Recensione</h3><p class="review">${esc(g.review)}</p>` : ''}`;
    if (!$('#detail-dialog').open) $('#detail-dialog').showModal();
  }

  // azioni rapide della scheda di un gioco
  function detailAction(act) {
    const id = state.detailId;
    if (act === 'fav') { toggleFavorite(id); return; }
    if (act === 'coll') {
      const cid = $('#detail-body [data-coll]')?.dataset.coll;
      $('#detail-dialog').close();
      if (cid) openCollDetail(cid);
      return;
    }
    $('#detail-dialog').close();
    if (act === 'hours') updatePlayingHours(id);
    if (act === 'finish') finishPlaying(id);
    if (act === 'backlog') backToBacklog(id);
  }

  async function deleteGame() {
    const g = state.games.find((x) => x.id === state.detailId);
    if (!g || state.busy) return;
    if (!confirm(`Eliminare definitivamente “${g.title}”?`)) return;
    setBusy(true, 'Eliminazione in corso…');
    try {
      state.games = await save('games', (list) => list.filter((x) => x.id !== g.id), `Eliminato gioco: ${g.title}`);
      $('#detail-dialog').close();
      renderAll();
      toast(`“${g.title}” eliminato`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- DIALOG: uscita ----------
  function openUpcomingForm(u = null) {
    state.editingUpcomingId = u ? u.id : null;
    state.upcomingIgdbId = null;
    const f = $('#upcoming-form');
    f.reset();
    $('#upcoming-form-title').textContent = u ? 'Modifica uscita' : 'Aggiungi uscita';
    $('#upcoming-delete').hidden = !u;
    const src = u || {};
    ['title', 'cover', 'console', 'releaseDate', 'notes'].forEach((k) => { f.elements[k].value = src[k] ?? ''; });
    setOwnedRadio(f, u ? u.owned : 'no');
    f.elements.releaseYear.value = u && !u.releaseDate && u.releaseYear ? u.releaseYear : '';
    setReleaseMode(!u || u.releaseDate ? 'date' : u.releaseYear ? 'year' : 'tba');
    resetLookup('upcoming');
    $('#upcoming-dialog').showModal();
  }

  async function submitUpcoming(e) {
    e.preventDefault();
    if (state.busy) return;
    const f = $('#upcoming-form').elements;
    const mode = f.releaseMode.value || 'date';
    const releaseDate = mode === 'date' ? f.releaseDate.value || '' : '';
    const yearOnly = mode === 'year' ? num(f.releaseYear.value) : null;
    const data = {
      title: f.title.value.trim(),
      cover: f.cover.value.trim(),
      console: f.console.value.trim(),
      releaseDate,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : yearOnly,
      notes: f.notes.value.trim(),
      owned: f.owned.value || undefined,
    };
    const editingId = state.editingUpcomingId;
    if (!editingId && state.upcomingIgdbId) data.igdbId = state.upcomingIgdbId;
    const prevOwned = editingId ? state.upcoming.find((x) => x.id === editingId)?.owned : undefined;
    setBusy(true, 'Salvataggio in corso…');
    try {
      state.upcoming = await save('upcoming', (list) => {
        if (editingId) {
          const i = list.findIndex((x) => x.id === editingId);
          if (i === -1) throw new Error('Questa uscita non esiste più.');
          list[i] = { ...list[i], ...data };
        } else {
          list.push({ id: uid(), ...data, createdAt: new Date().toISOString() });
        }
        return list;
      }, `${editingId ? 'Modificata' : 'Aggiunta'} uscita: ${data.title}`);
      $('#upcoming-dialog').close();
      renderAll();
      toast('Uscita salvata ✔');
      if (data.owned === 'yes' && prevOwned !== 'yes') setTimeout(() => offerCollection(data), 0);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteUpcoming() {
    const u = state.upcoming.find((x) => x.id === state.editingUpcomingId);
    if (!u || state.busy) return;
    if (!confirm(`Eliminare “${u.title}” dalle uscite?`)) return;
    setBusy(true, 'Eliminazione in corso…');
    try {
      state.upcoming = await save('upcoming', (list) => list.filter((x) => x.id !== u.id), `Eliminata uscita: ${u.title}`);
      $('#upcoming-dialog').close();
      renderAll();
      toast('Uscita eliminata');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- BACKLOG ----------
  const fmtHours = (h) => `${fmt1.format(h)} h`;
  const hltbUrl = (title) => `https://howlongtobeat.com/?q=${encodeURIComponent(title || '')}`;

  function sortedBacklog(mode = state.backlogSort) {
    const list = state.backlog.slice();
    const t = (b) => b.time?.main ?? null;
    if (mode === 'title') return list.sort((a, b) => collator.compare(a.title, b.title));
    if (mode === 'short' || mode === 'long') {
      const dir = mode === 'short' ? 1 : -1;
      return list.sort((a, b) => {
        if (t(a) == null && t(b) == null) return collator.compare(a.title, b.title);
        if (t(a) == null) return 1; // senza tempo in fondo
        if (t(b) == null) return -1;
        return dir * (t(a) - t(b));
      });
    }
    return list.sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
  }

  function timeChips(b) {
    const t = b.time || {};
    const chips = [['main', 'Storia'], ['extra', 'Storia + extra'], ['complete', 'Completista']]
      .filter(([k]) => t[k] != null)
      .map(([k, label]) => `<span class="time-chip ${k}"><strong>${fmtHours(t[k])}</strong> ${label}</span>`);
    return chips.join('');
  }

  function renderBacklog() {
    const all = sortedBacklog();
    const list = state.backlogOwned ? all.filter((b) => (b.owned || 'unset') === state.backlogOwned) : all;
    $('#backlog-list').innerHTML = list.map((b) => {
      const chips = timeChips(b);
      return `
        <li class="backlog-item row-edit" data-row-edit="backlog" data-id="${esc(b.id)}" tabindex="0" title="Tocca per modificare">
          ${coverHTML(b.cover, b.title, 'md')}
          <div class="up-main">
            <div class="up-title">${esc(b.title)}</div>
            ${b.console ? `<div class="up-sub">${esc(b.console)}</div>` : ''}
            <div class="time-chips">${startedBadge(b)}${ownedBadge(b, 'backlog')}${chips || '<span class="muted small">Tempo non ancora inserito</span>'}</div>
            ${b.notes ? `<div class="up-notes">${esc(b.notes)}</div>` : ''}
          </div>
          <div class="up-side">
            <a class="hltb-link" href="${hltbUrl(b.title)}" target="_blank" rel="noopener" title="Apri su HowLongToBeat">⏱ HLTB ↗</a>
            <div class="up-actions">
              <button class="btn small primary" data-action="play-backlog" data-id="${esc(b.id)}" title="${b.started ? 'Riprendi a giocarlo' : 'Inizia a giocarlo'}: va tra i giochi in corso">▶ ${b.started ? 'Riprendi' : 'Inizia'}</button>
              <button class="btn small" data-action="start-backlog" data-id="${esc(b.id)}" title="L'hai già finito? Spostalo nella libreria">✔ Giocato</button>
            </div>
          </div>
        </li>`;
    }).join('');
    $('#backlog-empty').hidden = list.length > 0;
    $('#backlog-toolbar').hidden = all.length < 2;
    if (!list.length && all.length) {
      $('#backlog-empty').hidden = false;
      $('#backlog-empty').textContent = { no: 'Hai già comprato tutto il backlog 🎉', yes: 'Nessun gioco comprato nel backlog.', unset: 'Hai indicato l\'acquisto per tutti i giochi ✔' }[state.backlogOwned];
    } else {
      $('#backlog-empty').textContent = 'Il backlog è vuoto. Aggiungi i giochi che vuoi giocare!';
    }
    const toBuy = all.filter((b) => b.owned === 'no').length;
    const withTime = list.filter((b) => b.time?.main != null);
    const total = withTime.reduce((a, b) => a + b.time.main, 0);
    const missing = list.length - withTime.length;
    $('#backlog-summary').textContent = list.length
      ? `${list.length} ${list.length === 1 ? 'gioco' : 'giochi'}`
        + (withTime.length ? ` · circa ${fmtHours(Math.round(total))} per finire le storie principali` : '')
        + (missing ? ` · ${missing} senza tempo` : '')
        + (toBuy ? ` · ${toBuy} da comprare` : '')
      : '';
  }

  function updateHltbLink() {
    const f = $('#backlog-form').elements;
    $('#backlog-hltb').href = hltbUrl(f.title.value.trim());
  }

  function openBacklogForm(b = null) {
    state.editingBacklogId = b ? b.id : null;
    const f = $('#backlog-form');
    f.reset();
    $('#backlog-form-title').textContent = b ? 'Modifica backlog' : 'Aggiungi al backlog';
    $('#backlog-delete').hidden = !b;
    const src = b || {};
    ['title', 'cover', 'console', 'notes'].forEach((k) => { f.elements[k].value = src[k] ?? ''; });
    setOwnedRadio(f, b ? b.owned : 'no');
    ['main', 'extra', 'complete'].forEach((k) => { f.elements[`time_${k}`].value = src.time?.[k] ?? ''; });
    resetLookup('backlog');
    updateHltbLink();
    $('#backlog-dialog').showModal();
  }

  async function submitBacklog(e) {
    e.preventDefault();
    if (state.busy) return;
    const f = $('#backlog-form').elements;
    const hours = (k) => { const n = num(f[`time_${k}`].value); return n == null ? null : Math.max(0, n); };
    const time = { main: hours('main'), extra: hours('extra'), complete: hours('complete') };
    const data = {
      title: f.title.value.trim(),
      cover: f.cover.value.trim(),
      console: f.console.value.trim(),
      notes: f.notes.value.trim(),
      owned: f.owned.value || undefined,
      time: Object.values(time).some((v) => v != null) ? time : null,
    };
    const editingId = state.editingBacklogId;
    const prevOwned = editingId ? state.backlog.find((x) => x.id === editingId)?.owned : undefined;
    setBusy(true, 'Salvataggio in corso…');
    try {
      state.backlog = await save('backlog', (list) => {
        if (editingId) {
          const i = list.findIndex((x) => x.id === editingId);
          if (i === -1) throw new Error('Questo gioco non è più nel backlog.');
          list[i] = { ...list[i], ...data };
        } else {
          list.push({ id: uid(), ...data, addedAt: new Date().toISOString() });
        }
        return list;
      }, `${editingId ? 'Modificato backlog' : 'Aggiunto al backlog'}: ${data.title}`);
      $('#backlog-dialog').close();
      renderAll();
      toast(editingId ? 'Backlog aggiornato ✔' : `“${data.title}” aggiunto al backlog ✔`);
      if (data.owned === 'yes' && prevOwned !== 'yes') setTimeout(() => offerCollection(data), 0);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteBacklog() {
    const b = state.backlog.find((x) => x.id === state.editingBacklogId);
    if (!b || state.busy) return;
    if (!confirm(`Togliere “${b.title}” dal backlog?`)) return;
    setBusy(true, 'Eliminazione in corso…');
    try {
      state.backlog = await save('backlog', (list) => list.filter((x) => x.id !== b.id), `Tolto dal backlog: ${b.title}`);
      $('#backlog-dialog').close();
      renderAll();
      toast('Tolto dal backlog');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function startedBadge(b) {
    if (!b.started) return '';
    const bits = [b.startedAt ? `dal ${fmtDate.format(new Date(b.startedAt + 'T00:00'))}` : '', b.hours ? `${fmt1.format(b.hours)} h` : ''].filter(Boolean);
    return `<span class="started-chip" title="Gioco già iniziato e messo in pausa${bits.length ? ' (' + bits.join(', ') + ')' : ''}">🕹️ Iniziato${b.hours ? ` · ${fmt1.format(b.hours)} h` : ''}</span>`;
  }

  // ---------- ACQUISTO (uscite e backlog) ----------
  function ownedBadge(item, kind) {
    const o = OWNED[item.owned];
    const next = OWNED[OWNED_CYCLE[kind][(OWNED_CYCLE[kind].indexOf(item.owned) + 1) % OWNED_CYCLE[kind].length]];
    const title = `Tocca per cambiare in “${next.label}”`;
    return o
      ? `<button type="button" class="buy-chip ${o.cls}" data-action="cycle-owned" data-kind="${kind}" data-id="${esc(item.id)}" title="${title}">${o.icon} ${o.label}</button>`
      : `<button type="button" class="buy-chip buy-unset" data-action="cycle-owned" data-kind="${kind}" data-id="${esc(item.id)}" title="Indica se l'hai comprato">🛒 Comprato?</button>`;
  }

  function setOwnedRadio(form, value) {
    $$('input[name="owned"]', form).forEach((r) => { r.checked = r.value === value; });
  }

  async function cycleOwned(kind, id) {
    const list = kind === 'upcoming' ? state.upcoming : state.backlog;
    const item = list.find((x) => x.id === id);
    if (!item) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const cycle = OWNED_CYCLE[kind];
    const value = cycle[(cycle.indexOf(item.owned) + 1) % cycle.length];
    const prev = item.owned;
    const apply = (v) => {
      const upd = (arr) => arr.map((x) => (x.id === id ? { ...x, owned: v } : x));
      if (kind === 'upcoming') state.upcoming = upd(state.upcoming); else state.backlog = upd(state.backlog);
      renderAll();
    };
    apply(value); // il badge cambia subito, il salvataggio avviene in background
    try {
      const saved = await save(kind, (arr) => arr.map((x) => (x.id === id ? { ...x, owned: value } : x)), `${OWNED[value].label}: ${item.title}`);
      if (kind === 'upcoming') state.upcoming = saved; else state.backlog = saved;
      renderAll();
      if (value === 'yes') offerCollection(item);
    } catch (err) {
      apply(prev);
      toast(err.message, 'error');
    }
  }

  // ---------- COLLEZIONE ----------
  const ICON_DISC = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/></svg>';
  const ICON_DIGI = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>';
  const FORMATS = {
    physical: { label: 'Fisico', plural: 'fisici', icon: ICON_DISC, cls: 'fmt-physical' },
    digital: { label: 'Digitale', plural: 'digitali', icon: ICON_DIGI, cls: 'fmt-digital' },
  };
  const NO_CONSOLE = 'Senza console';
  const consoleOf = (c) => (c.console || '').trim() || NO_CONSOLE;
  // "PS5" e "Ps5" sono la stessa console: si raggruppa senza maiuscole e si mostra la grafia più usata
  const consoleKey = (c) => consoleOf(c).toLowerCase();
  function consoleDisplayNames(list) {
    const variants = new Map();
    list.forEach((x) => {
      const name = consoleOf(x);
      const k = name.toLowerCase();
      if (!variants.has(k)) variants.set(k, new Map());
      variants.get(k).set(name, (variants.get(k).get(name) || 0) + 1);
    });
    const out = new Map();
    const canon = new Map(KNOWN_CONSOLES.map((c) => [c.toLowerCase(), c]));
    variants.forEach((m, k) => {
      if (canon.has(k)) { out.set(k, canon.get(k)); return; }
      const upper = (t) => (t.match(/[A-Z]/g) || []).length;
      out.set(k, [...m.entries()].sort((a, b) => b[1] - a[1] || upper(b[0]) - upper(a[0]))[0][0]);
    });
    return out;
  }
  const consoleHash = (name) => `#collezione/${encodeURIComponent(name)}`;
  // ---------- VALORI dei giochi fisici ("#collezione/valori"): stima a mano con la data (valueAt) ----------
  const VALUES = 'valori';
  const isPhysical = (x) => x.format !== 'digital';
  const STALE_DAYS = 183;
  function valueStatus(x) {
    if (!hasValue(x)) return 'none';
    if (!x.valueAt) return 'nodate';
    return (Date.now() - new Date(x.valueAt + 'T00:00')) / 864e5 > STALE_DAYS ? 'old' : 'ok';
  }
  const valueDateLabel = (x) => (x.valueAt ? new Date(x.valueAt + 'T00:00').toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }) : '');
  function valueTag(x) {
    const st = valueStatus(x);
    if (st === 'ok') return `<span class="vtag v-ok">${esc(valueDateLabel(x))}</span>`;
    return { none: '<span class="vtag v-none">Senza valore</span>', nodate: '<span class="vtag v-old">Data non indicata</span>', old: `<span class="vtag v-old">Stima di ${esc(valueDateLabel(x))}</span>` }[st];
  }
  function renderValues() {
    const phys = state.collection.filter(isPhysical);
    const withV = phys.filter(hasValue);
    const todo = phys.filter((x) => valueStatus(x) !== 'ok');
    const f = state.valuesFilter || 'todo';
    const shown = (f === 'todo' ? todo : f === 'none' ? phys.filter((x) => !hasValue(x)) : phys).slice()
      .sort(f === 'all' ? (a, b) => (hasValue(b) ? b.value : -1) - (hasValue(a) ? a.value : -1) || collator.compare(a.title, b.title) : (a, b) => collator.compare(a.title, b.title));
    $('#coll-values').innerHTML = `
      <div class="coll-console-head">
        <a href="#collezione" class="icon-link" aria-label="Torna alla collezione"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></a>
        <div class="coll-console-title"><h1>Valori</h1><p class="muted">Giochi fisici · stime vostre, da rifare ogni ${Math.round(STALE_DAYS / 30)} mesi</p></div>
      </div>
      <div class="stats values-stats">
        <div class="stat"><div class="stat-label">Valore stimato</div><div class="stat-value">${fmtEuro.format(withV.reduce((a, x) => a + x.value, 0))}</div><div class="stat-sub">giochi fisici</div></div>
        <div class="stat"><div class="stat-label">Con valore</div><div class="stat-value">${withV.length}/${phys.length}</div><div class="stat-sub">${phys.length - withV.length} senza</div></div>
        <div class="stat"><div class="stat-label">Da aggiornare</div><div class="stat-value">${todo.length}</div><div class="stat-sub">senza data o vecchi</div></div>
      </div>
      ${todo.length ? `<button type="button" class="values-cta" data-values-queue><span><strong>Aggiorna in fila</strong><span>${todo.length} giochi uno dopo l'altro: scrivi la stima e passa al prossimo</span></span><span aria-hidden="true">›</span></button>`
        : '<div class="values-cta done"><span><strong>Tutto aggiornato</strong><span>Ogni gioco ha una stima degli ultimi 6 mesi</span></span></div>'}
      <div class="m-filters values-filters">${[['todo', `Da aggiornare · ${todo.length}`], ['none', 'Senza valore'], ['all', 'Tutti per valore']].map(([k, l]) => `<button type="button" class="chip m-chip${f === k ? ' on' : ''}" data-values-filter="${k}">${l}</button>`).join('')}</div>
      <ul class="m-list">${shown.map((x) => `<li class="m-item m-click" data-value-id="${esc(x.id)}">${coverHTML(x.cover, x.title, 'md')}
        <div class="m-main"><span class="m-title">${esc(x.title)}</span><span class="m-sub">${esc([consoleOf(x), x.edition].filter(Boolean).join(' · '))}</span></div>
        <div class="value-side"><strong>${hasValue(x) ? fmtEuro.format(x.value) : '–'}</strong>${valueTag(x)}</div></li>`).join('') || '<li class="empty">Nessun gioco da aggiornare 🎉</li>'}</ul>`;
  }
  function openValue(id) {
    const x = state.collection.find((c) => c.id === id); if (!x) return;
    state.valueId = id;
    const q = state.valueQueue; const pos = q ? q.indexOf(id) : -1;
    const d = $('#value-dialog');
    d.innerHTML = `<form id="value-form" class="form" method="dialog">
      <div class="dialog-head"><h2>${q ? `In fila · ${pos + 1} di ${q.length}` : 'Valore'}</h2><button type="button" class="icon-btn" data-close aria-label="Chiudi">✕</button></div>
      <div class="value-head">${coverHTML(x.cover, x.title, 'md')}<div><strong>${esc(x.title)}</strong><span class="muted small">${esc([consoleOf(x), x.edition].filter(Boolean).join(' · '))}</span>
        <span>${hasValue(x) ? `<b>${fmtEuro.format(x.value)}</b> · ` : ''}${valueTag(x)}</span></div></div>
      <div class="copy-box"><span class="copy-label">Per cercarlo su eBay</span><span class="copy-text" id="copy-text">${esc([x.title, consoleOf(x) === NO_CONSOLE ? '' : consoleOf(x)].filter(Boolean).join(' '))}</span>
        <button type="button" class="btn small" data-copy-title>Copia</button></div>
      <label>La tua stima in euro
        <input name="worth" type="text" inputmode="decimal" autocomplete="off" placeholder="Es. 25" value="${hasValue(x) ? String(x.value).replace('.', ',') : ''}"></label>
      <p class="muted small">Il valore resta una stima personale. Accanto viene salvata la data di oggi, così fra ${Math.round(STALE_DAYS / 30)} mesi il gioco torna tra quelli da aggiornare.</p>
      <div class="form-actions">${q ? '<button type="button" class="btn ghost" data-value-skip>Salta</button>' : '<button type="button" class="btn ghost" data-close>Annulla</button>'}
        <span class="spacer"></span><button type="submit" class="btn primary">${q ? 'Salva e avanti' : 'Salva'}</button></div></form>`;
    if (!d.open) d.showModal();
    setTimeout(() => d.querySelector('input[name=worth]')?.focus(), 50);
  }
  function nextValue() {
    const q = state.valueQueue; if (!q) { $('#value-dialog').close(); return; }
    const rest = q.slice(q.indexOf(state.valueId) + 1);
    if (rest.length) openValue(rest[0]);
    else { state.valueQueue = null; $('#value-dialog').close(); toast('Fila finita ✔'); }
  }
  async function submitValue(e) {
    e.preventDefault();
    const x = state.collection.find((c) => c.id === state.valueId); if (!x) return;
    const text = e.target.elements.worth.value.trim();
    const value = parseEuro(text);
    if (text && value == null) { toast('Scrivi un valore in euro, per esempio 25 o 19,90.', 'error'); return; }
    if (value == null) { nextValue(); return; }
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const valueAt = todayISO();
    const apply = (list) => list.map((c) => (c.id === x.id ? { ...c, value, valueAt } : c));
    const before = state.collection;
    state.collection = apply(state.collection);
    renderCollection();
    nextValue();
    try {
      state.collection = await save('collection', apply, `Valore aggiornato: ${x.title} (${fmtEuro.format(value)})`);
      renderCollection();
    } catch (err) {
      state.collection = before.map((c) => state.collection.find((n) => n.id === c.id && n.id !== x.id) || c);
      renderCollection();
      toast(`${x.title}: valore non salvato. ${err.message}`, 'error');
    }
  }

  // "#collezione/scaffale": tutti i giochi di tutte le console, come su uno scaffale
  const SHELF = 'scaffale';
  const SHELF_PAL = [['#ff7eb3', '#3b2a6b'], ['#5aa0e0', '#1d2f5a'], ['#e0b85a', '#5a4320'], ['#c94a3a', '#3a1410'], ['#6b7f5a', '#2b2f22'],
    ['#9a6ad6', '#2c1a4a'], ['#4fb0a0', '#123a34'], ['#ff9a4d', '#5a2a10'], ['#7fd36a', '#1f4a1a'], ['#5ad0e0', '#12404a']];
  function shelfCell(it, showConsole) {
    const f = FORMATS[it.format] || FORMATS.physical;
    let h = 0; for (const ch of it.title || '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const [a, b] = SHELF_PAL[h % SHELF_PAL.length];
    const cover = coverOf(it)
      ? `<img class="shelf-cover" src="${esc(coverOf(it))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-shelf-title="${esc(it.title)}" style="--a:${a};--b:${b}">`
      : `<span class="shelf-cover ph" style="--a:${a};--b:${b}">${esc(it.title)}</span>`;
    return `<button type="button" class="shelf-cell" data-coll-id="${esc(it.id)}" title="${esc(it.title)}" aria-label="${esc(it.title)} (${esc(consoleOf(it))}, ${f.label})">
      ${cover}<span class="shelf-dot ${f.cls}" aria-hidden="true"></span>${showConsole ? `<span class="shelf-console">${esc(consoleOf(it))}</span>` : ''}</button>`;
  }
  const countFormats = (list) => ({
    total: list.length,
    physical: list.filter((x) => x.format === 'physical').length,
    digital: list.filter((x) => x.format === 'digital').length,
  });
  const formatMeta = (c) => `${c.total} ${c.total === 1 ? 'gioco' : 'giochi'} · ${c.physical} fisici · ${c.digital} digitali`;
  const EURO_INT = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 });
  const EURO_DEC = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
  // 120 -> "120 €", 39.9 -> "39,90 €"
  const fmtEuro = { format: (v) => (Number.isInteger(Math.round(v * 100) / 100) ? EURO_INT : EURO_DEC).format(v) };
  const hasValue = (x) => typeof x.value === 'number' && Number.isFinite(x.value);
  const totalValue = (list) => list.filter(hasValue).reduce((a, x) => a + x.value, 0);
  // "· 320 €" (solo se almeno un gioco ha un valore)
  const valueMeta = (list) => (list.some(hasValue) ? ` · ${fmtEuro.format(totalValue(list))}` : '');
  function groupByConsole(list) {
    const names = consoleDisplayNames([...state.collection, ...state.games]);
    const m = new Map();
    list.forEach((it) => {
      const k = consoleKey(it);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(it);
    });
    return [...m.entries()].map(([k, items]) => ({ name: names.get(k) || consoleOf(items[0]), items }))
      .sort((a, b) => (a.name === NO_CONSOLE) - (b.name === NO_CONSOLE) || b.items.length - a.items.length || collator.compare(a.name, b.name));
  }

  // legame con classifica e backlog (per id se importato, altrimenti per titolo)
  function linkedGame(it) {
    return state.games.find((g) => g.id === it.gameId) || state.games.find((g) => sameGameKey(g.title) === sameGameKey(it.title));
  }
  const inBacklog = (it) => state.backlog.find((b) => sameGameKey(b.title) === sameGameKey(it.title));

  function playTag(it) {
    const g = linkedGame(it);
    if (g && !isPlaying(g) && g.score != null) return `<span class="score ${scoreClass(g.score)}" title="Voto in classifica">${g.score}</span>`;
    if (g && isPlaying(g)) return '<span class="play-tag playing">In corso</span>';
    if (g) return '<span class="play-tag">Giocato</span>';
    if (inBacklog(it)) return '<span class="play-tag backlog">Nel backlog</span>';
    return '<span class="play-tag none">Non giocato</span>';
  }

  function collTile(it) {
    const f = FORMATS[it.format] || FORMATS.physical;
    return `<button type="button" class="coll-tile" data-coll-id="${esc(it.id)}" aria-label="${esc(it.title)} (${f.label})">
      ${coverHTML(it.cover, it.title, 'fill')}
      <span class="fmt-badge ${f.cls}" aria-hidden="true">${f.icon}</span>
    </button>`;
  }

  function collRow(it) {
    const f = FORMATS[it.format] || FORMATS.physical;
    return `<button type="button" class="coll-row" data-coll-id="${esc(it.id)}">
      ${coverHTML(it.cover, it.title, 'sm')}
      <span class="coll-row-main">
        <span class="coll-row-title">${esc(it.title)}</span>
        <span class="coll-row-sub"><span class="fmt-text ${f.cls}">${f.label}</span>${it.edition ? ` · ${esc(it.edition)}` : ''}${hasValue(it) ? ` · <span class="coll-value">${fmtEuro.format(it.value)}</span>` : ''}</span>
      </span>
      ${playTag(it)}
    </button>`;
  }

  function formatTabs(counts) {
    const tab = (val, label) => `<button type="button" role="tab" data-coll-format="${val}" aria-selected="${state.collFormat === val}">${label}</button>`;
    return tab('', `Tutti ${counts.total}`) + tab('physical', `${ICON_DISC} Fisici ${counts.physical}`) + tab('digital', `${ICON_DIGI} Digitali ${counts.digital}`);
  }

  function renderCollection() {
    if (!$('#view-collezione')) return;
    const all = state.collection;
    const byFormat = state.collFormat ? all.filter((x) => x.format === state.collFormat) : all;
    const inValues = state.collConsole === VALUES;
    const inConsole = state.collConsole != null && !inValues;
    $('#coll-overview').hidden = inConsole || inValues;
    $('#coll-console').hidden = !inConsole;
    $('#coll-values').hidden = !inValues;
    if (inValues) { renderValues(); return; }

    if (!inConsole) {
      const hwMode = state.collSection === 'hardware';
      $$('[data-coll-section]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.collSection === state.collSection)));
      $('#coll-games-pane').hidden = hwMode;
      $('#coll-hw-pane').hidden = !hwMode;
      if (hwMode) { renderHardware(); return; }
      $('#coll-summary').textContent = all.length ? formatMeta(countFormats(all)) : '';
      // il valore totale è già nel riquadro "Valori": niente riga ripetuta qui
      $('#coll-value').hidden = true;
      $('#coll-overview .coll-format').innerHTML = formatTabs(countFormats(all));
      $('#coll-empty').hidden = all.length > 0;
      $('#coll-overview .coll-format').hidden = all.length === 0;
      const groups = groupByConsole(byFormat);
      const phys = all.filter(isPhysical);
      const toDo = phys.filter((x) => valueStatus(x) !== 'ok').length;
      $('#coll-values-link').hidden = phys.length === 0;
      $('#coll-values-link').innerHTML = `<span class="cvl-k">Valori</span><strong>${fmtEuro.format(phys.reduce((a, x) => a + (hasValue(x) ? x.value : 0), 0))}</strong>
        <span class="cvl-sub">${toDo ? `${toDo} da aggiornare` : 'Tutti aggiornati'}</span>`;
      const withCover = all.filter(coverOf).slice(-5).reverse();
      $('#coll-shelf-link').hidden = all.length === 0;
      $('#coll-shelf-link').innerHTML = `<span class="csl-covers" aria-hidden="true">${withCover.map((x) => `<img src="${esc(coverOf(x))}" alt="" loading="lazy" referrerpolicy="no-referrer">`).join('')}</span>
        <span class="csl-text"><strong>Tutta la collezione</strong><span>${all.length} giochi sullo scaffale</span></span><span class="csl-go" aria-hidden="true">›</span>`;
      $('#coll-consoles').innerHTML = all.length ? groups.map((gr) => `<a class="chip-link" href="${consoleHash(gr.name)}">${esc(gr.name)} <span>${gr.items.length}</span></a>`).join('') : '';
      $('#coll-sections').innerHTML = groups.length
        ? groups.map((gr) => {
          const items = gr.items.slice().sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
          return `<section class="coll-section">
            <div class="coll-section-head">
              <h2>${esc(gr.name)}</h2>
              <span class="muted small">${formatMeta(countFormats(gr.items))}${valueMeta(gr.items)}</span>
              <a class="link" href="${consoleHash(gr.name)}">Vedi tutti</a>
            </div>
            <div class="coll-grid">${items.slice(0, 8).map(collTile).join('')}</div>
          </section>`;
        }).join('')
        : (all.length ? `<p class="empty">Nessun gioco ${FORMATS[state.collFormat]?.plural || ''} in collezione.</p>` : '');
      return;
    }

    // pagina di una console, oppure lo scaffale con tutta la collezione
    const shelf = state.collConsole === SHELF;
    const key = state.collConsole.toLowerCase();
    const consoleItems = shelf ? all : all.filter((x) => consoleKey(x) === key);
    $('#coll-console').classList.toggle('shelf-mode', shelf);
    $('#coll-sort-console').hidden = !shelf;
    if (!shelf && state.collSort === 'console') state.collSort = 'title';
    const sortKey = shelf ? (state.shelfSort || 'console') : state.collSort;
    $('#coll-console-name').textContent = shelf ? 'Tutta la collezione' : (consoleDisplayNames([...all, ...state.games]).get(key) || state.collConsole);
    $('#coll-console-meta').textContent = formatMeta(countFormats(consoleItems)) + valueMeta(consoleItems);
    $('#coll-console-format').innerHTML = formatTabs(countFormats(consoleItems));
    $('#coll-view-grid').setAttribute('aria-pressed', String(state.collView === 'grid'));
    $('#coll-view-list').setAttribute('aria-pressed', String(state.collView === 'list'));
    $('#coll-sort').value = sortKey;
    const q = state.collSearch.trim().toLowerCase();
    const items = consoleItems
      .filter((x) => !state.collFormat || x.format === state.collFormat)
      .filter((x) => !q || [x.title, x.edition, x.notes].some((v) => (v || '').toLowerCase().includes(q)))
      .sort({
        recent: (a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''),
        value: (a, b) => (hasValue(b) ? b.value : -1) - (hasValue(a) ? a.value : -1) || collator.compare(a.title, b.title),
      }[sortKey] || ((a, b) => collator.compare(a.title, b.title)));
    if (shelf) {
      $('#coll-items').className = 'coll-shelves';
      if (sortKey === 'console') {
        const names = consoleDisplayNames(all);
        const groups = new Map();
        items.slice().sort((a, b) => collator.compare(a.title, b.title)).forEach((x) => { const k = consoleKey(x); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); });
        $('#coll-items').innerHTML = [...groups.entries()].sort((a, b) => b[1].length - a[1].length)
          .map(([k, list]) => `<section class="shelf-group"><h2>${esc(names.get(k) || consoleOf(list[0]))} <span class="muted">${list.length}</span></h2><div class="coll-shelf">${list.map((x) => shelfCell(x, false)).join('')}</div></section>`).join('');
      } else {
        $('#coll-items').innerHTML = `<div class="coll-shelf">${items.map((x) => shelfCell(x, true)).join('')}</div>`;
      }
    } else {
      $('#coll-items').className = state.collView === 'grid' ? 'coll-grid' : 'coll-list';
      $('#coll-items').innerHTML = items.map(state.collView === 'grid' ? collTile : collRow).join('');
    }
    $('#coll-items-empty').hidden = items.length > 0;
    $('#coll-items-empty').textContent = consoleItems.length ? 'Nessun gioco corrisponde alla ricerca.' : 'Nessun gioco per questa console.';
  }

  // ----- scheda -----
  function openCollDetail(id) {
    const it = state.collection.find((x) => x.id === id);
    if (!it) return;
    state.collDetailId = id;
    const f = FORMATS[it.format] || FORMATS.physical;
    const other = it.format === 'digital' ? 'physical' : 'digital';
    const g = linkedGame(it);
    const b = !g && inBacklog(it);
    const rank = g && !isPlaying(g) ? rankedGames().find((r) => r.g.id === g.id)?.rank : null;
    const added = it.addedAt ? new Date(it.addedAt).toLocaleDateString('it-IT', { month: 'short', year: 'numeric' }) : '';
    $('#coll-detail-title').textContent = it.title;
    $('#coll-detail-body').innerHTML = `
      <div class="detail-top">
        ${coverHTML(it.cover, it.title, 'lg')}
        <div class="coll-detail-chips">
          <span class="chip">${esc(consoleOf(it))}</span>
          <span class="chip ${f.cls}">${f.icon} ${f.label}</span>
        </div>
      </div>
      <div class="kv-grid">
        ${it.edition ? `<div class="kv"><span>Edizione</span><strong>${esc(it.edition)}</strong></div>` : ''}
        ${hasValue(it) ? `<div class="kv"><span>Valore attuale</span><strong>${fmtEuro.format(it.value)}${it.valueAt ? ` <span class="muted small">· ${esc(valueDateLabel(it))}</span>` : ''}</strong></div>` : ''}
        ${added ? `<div class="kv"><span>In collezione dal</span><strong>${esc(added)}</strong></div>` : ''}
      </div>
      ${g ? `<button type="button" class="link-card" id="coll-open-game">
          <span class="score ${scoreClass(g.score)}">${g.score ?? '–'}</span>
          <span class="link-card-text"><strong>${rank ? `Nella tua classifica: #${rank}` : 'Nella tua libreria'}</strong>
            <span class="muted small">${esc([g.status, g.hours ? `${fmt1.format(g.hours)} h` : '', g.playedYear ? `giocato nel ${g.playedYear}` : ''].filter(Boolean).join(' · '))}</span></span>
          <span aria-hidden="true">›</span>
        </button>`
        : b ? `<a class="link-card" href="#uscite" data-scroll="backlog"><span class="play-tag backlog">Backlog</span><span class="link-card-text"><strong>È nel tuo backlog</strong><span class="muted small">Non l'hai ancora giocato</span></span><span aria-hidden="true">›</span></a>`
          : `<div class="coll-not-played"><p class="muted">Non l'hai ancora giocato.</p>
              <button type="button" class="btn small primary" id="coll-to-backlog">+ Manda nel backlog</button></div>`}
      ${!g || isUnrated(g) ? `<button type="button" class="btn small" id="coll-hours">⏱ ${g?.hours != null ? `Ore di gioco: ${fmt1.format(g.hours)} h · Modifica` : 'Segna le ore di gioco'}</button>
        <p class="muted small coll-hours-note">${g ? 'Gioco fuori classifica: le ore contano nelle statistiche.' : 'Il gioco entra nella libreria come “Giocato (senza voto)”: le ore contano nelle statistiche, ma resta fuori classifica.'}</p>` : ''}
      ${it.notes ? `<h3>Note</h3><p class="review">${esc(it.notes)}</p>` : ''}
      <button type="button" class="btn ghost small" id="coll-add-copy">+ Ce l'hai anche ${other === 'digital' ? 'in digitale' : 'fisico'}? Aggiungi un'altra copia</button>`;
    $('#coll-open-game')?.addEventListener('click', () => { $('#coll-detail-dialog').close(); openDetail(g.id); });
    $('#coll-hours')?.addEventListener('click', () => setCollectionHours(it.id));
    $('#coll-to-backlog')?.addEventListener('click', () => collectionToBacklog(it.id));
    $('#coll-add-copy').addEventListener('click', () => {
      $('#coll-detail-dialog').close();
      openCollectionForm(null, { title: it.title, cover: it.cover, console: it.console, format: other, gameId: it.gameId });
    });
    if (!$('#coll-detail-dialog').open) $('#coll-detail-dialog').showModal();
  }

  // dalla collezione al backlog (il gioco resta in collezione)
  async function collectionToBacklog(id) {
    const it = state.collection.find((x) => x.id === id);
    if (!it || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    if (inBacklog(it)) { toast(`“${it.title}” è già nel backlog.`); return; }
    setBusy(true, 'Lo aggiungo al backlog…');
    try {
      const item = { id: uid(), title: it.title, cover: it.cover || '', console: it.console || '', notes: '', owned: 'yes', time: null, addedAt: new Date().toISOString() };
      state.backlog = await save('backlog', (list) => {
        if (list.some((b) => sameGameKey(b.title) === sameGameKey(it.title))) return list;
        list.push(item); return list;
      }, `Dalla collezione al backlog: ${it.title}`);
      renderAll();
      if ($('#coll-detail-dialog').open) openCollDetail(id);
      toast(`“${it.title}” è nel backlog ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ore di gioco dalla collezione, per i giochi non in classifica
  async function setCollectionHours(id) {
    const it = state.collection.find((x) => x.id === id);
    if (!it || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const g = linkedGame(it);
    if (g && !isUnrated(g)) return;
    const answer = prompt(`Quante ore hai giocato a “${it.title}”?`, g?.hours ?? '');
    if (answer == null || !String(answer).trim()) return;
    const hours = num(String(answer).replace(',', '.'));
    if (hours == null || hours < 0) { toast('Scrivi un numero di ore valido.', 'error'); return; }
    setBusy(true, 'Salvo le ore…');
    try {
      const now = new Date().toISOString();
      if (g) {
        state.games = await save('games', (list) => list.map((x) => (x.id === g.id ? { ...x, hours, updatedAt: now } : x)), `Ore aggiornate: ${g.title}`);
        if (it.gameId !== g.id) state.collection = await save('collection', (list) => list.map((x) => (x.id === id ? { ...x, gameId: g.id } : x)), `Collegato alla libreria: ${it.title}`);
      } else {
        const game = {
          id: uid(), title: it.title, cover: it.cover || '', developer: '', genre: '', franchise: '', console: it.console || '',
          score: null, hours, status: UNRATED, releaseYear: null, playedYear: new Date().getFullYear(),
          review: '', createdAt: now, updatedAt: now,
        };
        state.games = await save('games', (list) => { list.push(game); return list; }, `Giocato senza voto (dalla collezione): ${it.title}`);
        state.collection = await save('collection', (list) => list.map((x) => (x.id === id ? { ...x, gameId: game.id } : x)), `Collegato alla libreria: ${it.title}`);
      }
      renderAll();
      if ($('#coll-detail-dialog').open) openCollDetail(id);
      toast(`${fmt1.format(hours)} h su “${it.title}” ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ----- aggiungi / modifica -----
  function openCollectionForm(item = null, prefill = null, tab = 'new') {
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    state.editingCollId = item ? item.id : null;
    state.collPrefillGameId = prefill?.gameId || null;
    const f = $('#collection-form');
    f.reset();
    const src = item || prefill || {};
    ['title', 'cover', 'console', 'edition', 'notes'].forEach((k) => { f.elements[k].value = src[k] ?? ''; });
    f.elements.worth.value = item && hasValue(item) ? (Number.isInteger(item.value) ? String(item.value) : item.value.toFixed(2).replace('.', ',')) : '';
    $$('input[name="format"]', f).forEach((r) => { r.checked = r.value === (src.format || ''); });
    $('#collection-dialog-title').textContent = item ? 'Modifica' : 'Aggiungi alla collezione';
    $('#coll-tabs').hidden = Boolean(item || prefill);
    $('#collection-delete').hidden = !item;
    $('#coll-also-backlog-row').hidden = Boolean(item);
    resetLookup('collection');
    renderConsoleChips();
    state.importSel = new Map();
    state.importSearch = '';
    $('#import-search').value = '';
    setCollTab(item || prefill ? 'new' : tab);
    $('#collection-dialog').showModal();
  }

  function knownConsoles() {
    const all = [...state.collection, ...state.games].filter((x) => (x.console || '').trim());
    const names = consoleDisplayNames(all);
    const count = new Map();
    all.forEach((x) => count.set(consoleKey(x), (count.get(consoleKey(x)) || 0) + 1));
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => names.get(k));
  }

  // "39,90" o "39.90" -> 39.9; vuoto -> null
  function parseEuro(text) {
    const t = String(text || '').trim().replace(/\s|€/g, '').replace(',', '.');
    if (!t) return null;
    const n = Number(t);
    return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) / 100 : null;
  }

  function renderConsoleChips() {
    const cur = $('#collection-form').elements.console.value.trim().toLowerCase();
    $('#coll-console-chips').innerHTML = knownConsoles().slice(0, 6)
      .map((c) => `<button type="button" class="chip-btn" data-pick-console="${esc(c)}" aria-pressed="${c.toLowerCase() === cur}">${esc(c)}</button>`).join('');
  }

  function setCollTab(tab) {
    state.collTab = tab;
    $$('[data-coll-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.collTab === tab)));
    $('#collection-form').hidden = tab !== 'new';
    $('#coll-import').hidden = tab !== 'import';
    if (tab === 'import') renderImport();
  }

  const sameCopy = (a, b) => sameGameKey(a.title) === sameGameKey(b.title)
    && consoleOf(a).toLowerCase() === consoleOf(b).toLowerCase() && a.format === b.format;

  async function submitCollection(e) {
    e.preventDefault();
    if (state.busy) return;
    const f = $('#collection-form').elements;
    const data = {
      title: f.title.value.trim(),
      cover: f.cover.value.trim(),
      console: f.console.value.trim(),
      format: f.format.value,
      edition: f.edition.value.trim(),
      value: parseEuro(f.worth.value),
      notes: f.notes.value.trim(),
    };
    const editingId = state.editingCollId;
    const alsoBacklog = !editingId && f.alsoBacklog.checked;
    if (!editingId && state.collection.some((x) => sameCopy(x, data))
      && !confirm(`Hai già “${data.title}” ${FORMATS[data.format].label.toLowerCase()} per ${data.console}. Aggiungere un'altra copia?`)) return;
    setBusy(true, 'Salvataggio in corso…');
    try {
      const game = state.games.find((g) => g.id === state.collPrefillGameId) || state.games.find((g) => sameGameKey(g.title) === sameGameKey(data.title));
      state.collection = await save('collection', (list) => {
        if (editingId) {
          const i = list.findIndex((x) => x.id === editingId);
          if (i === -1) throw new Error('Questo gioco non è più in collezione.');
          const valueAt = data.value == null ? undefined : (data.value === list[i].value ? list[i].valueAt : todayISO());
          list[i] = { ...list[i], ...data, valueAt };
        } else {
          list.push({ id: uid(), ...data, valueAt: data.value == null ? undefined : todayISO(), gameId: game?.id || undefined, addedAt: new Date().toISOString() });
        }
        return list;
      }, `${editingId ? 'Modificato in collezione' : 'Aggiunto alla collezione'}: ${data.title}`);
      if (alsoBacklog && !inBacklog(data)) {
        state.backlog = await save('backlog', (list) => {
          list.push({ id: uid(), title: data.title, cover: data.cover, console: data.console, notes: '', owned: 'yes', time: null, addedAt: new Date().toISOString() });
          return list;
        }, `Aggiunto al backlog: ${data.title}`);
      }
      $('#collection-dialog').close();
      renderAll();
      toast(editingId ? 'Collezione aggiornata ✔' : `“${data.title}” aggiunto alla collezione ✔${alsoBacklog ? ' (e al backlog)' : ''}`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteCollectionItem(id, dialogSel) {
    const it = state.collection.find((x) => x.id === id);
    if (!it || state.busy) return;
    if (!confirm(`Togliere “${it.title}” (${FORMATS[it.format]?.label || ''}, ${consoleOf(it)}) dalla collezione?`)) return;
    setBusy(true, 'Eliminazione in corso…');
    try {
      state.collection = await save('collection', (list) => list.filter((x) => x.id !== id), `Tolto dalla collezione: ${it.title}`);
      $(dialogSel).close();
      renderAll();
      toast('Tolto dalla collezione');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ----- importa dalla classifica -----
  function importCandidates() {
    const q = state.importSearch.trim().toLowerCase();
    return state.games
      .filter((g) => !state.importConsole || consoleKey(g) === state.importConsole.toLowerCase())
      .filter((g) => !q || (g.title || '').toLowerCase().includes(q))
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || collator.compare(a.title, b.title))
      .map((g) => ({
        g,
        already: state.collection.some((c) => c.gameId === g.id
          || (sameGameKey(c.title) === sameGameKey(g.title) && consoleOf(c).toLowerCase() === consoleOf(g).toLowerCase())),
      }));
  }

  function renderImport() {
    const consoles = knownConsoles().filter((c) => state.games.some((g) => consoleKey(g) === c.toLowerCase()));
    $('#import-consoles').innerHTML = [['', 'Tutte'], ...consoles.map((c) => [c, c])]
      .map(([v, l]) => `<button type="button" class="chip-btn" data-import-console="${esc(v)}" aria-pressed="${state.importConsole.toLowerCase() === v.toLowerCase()}">${esc(l)}</button>`).join('');
    const list = importCandidates();
    $('#import-list').innerHTML = list.map(({ g, already }) => {
      const fmt = state.importSel.get(g.id);
      const on = Boolean(fmt) && !already;
      return `<li class="import-row${on ? ' on' : ''}${already ? ' done' : ''}">
        <label class="import-check">
          <input type="checkbox" data-import-check="${esc(g.id)}" ${on ? 'checked' : ''} ${already ? 'disabled' : ''}>
          ${coverHTML(g.cover, g.title, 'xs')}
          <span class="import-text"><span class="import-title">${esc(g.title)}</span>
            <span class="muted small">${esc([g.console, g.score != null ? `voto ${g.score}` : '', g.status].filter(Boolean).join(' · '))}</span></span>
        </label>
        ${already ? '<span class="import-done">Già presente</span>' : on ? `<span class="fmt-toggle" role="group" aria-label="Formato di ${esc(g.title)}">
          <button type="button" class="fmt-physical" data-import-id="${esc(g.id)}" data-import-fmt="physical" aria-pressed="${fmt === 'physical'}" aria-label="Fisico">${ICON_DISC}</button>
          <button type="button" class="fmt-digital" data-import-id="${esc(g.id)}" data-import-fmt="digital" aria-pressed="${fmt === 'digital'}" aria-label="Digitale">${ICON_DIGI}</button>
        </span>` : ''}
      </li>`;
    }).join('');
    $('#import-empty').hidden = list.length > 0;
    const sel = [...state.importSel.values()];
    const phys = sel.filter((v) => v === 'physical').length;
    $('#import-count').textContent = sel.length ? `${sel.length} selezionati · ${phys} fisici, ${sel.length - phys} digitali` : 'Tocca i giochi da importare';
    $('#import-submit').disabled = sel.length === 0;
    $('#import-submit').textContent = sel.length ? `Importa ${sel.length} ${sel.length === 1 ? 'gioco' : 'giochi'}` : 'Importa';
  }

  async function submitImport() {
    if (state.busy || !state.importSel.size) return;
    const now = new Date().toISOString();
    const items = [...state.importSel.entries()].map(([id, format]) => {
      const g = state.games.find((x) => x.id === id);
      return g && { id: uid(), title: g.title, cover: g.cover || '', console: g.console || '', format, edition: '', notes: '', gameId: g.id, addedAt: now };
    }).filter(Boolean);
    setBusy(true, 'Importazione in corso…');
    try {
      state.collection = await save('collection', (list) => list.concat(items.filter((it) => !list.some((c) => c.gameId === it.gameId && c.format === it.format))),
        `Importati in collezione: ${items.length} giochi`);
      state.importSel = new Map();
      $('#collection-dialog').close();
      renderAll();
      toast(`${items.length} ${items.length === 1 ? 'gioco importato' : 'giochi importati'} nella collezione ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ----- "Comprato" nel backlog o nelle uscite: proponi di aggiungerlo alla collezione -----
  function askFormat(item) {
    return new Promise((resolve) => {
      const d = $('#format-dialog');
      d.dataset.choice = '';
      $('#format-dialog-text').textContent = `Hai comprato “${item.title}”${item.console ? ` per ${item.console}` : ''}. In che formato?`;
      d.addEventListener('close', () => resolve(d.dataset.choice || null), { once: true });
      d.showModal();
    });
  }

  async function offerCollection(item) {
    if (!Storage.canWrite() || !item?.title) return;
    const already = state.collection.some((c) => sameGameKey(c.title) === sameGameKey(item.title)
      && (!item.console || consoleOf(c).toLowerCase() === item.console.trim().toLowerCase()));
    if (already) return;
    const format = await askFormat(item);
    if (!format) return;
    try {
      const entry = { id: uid(), title: item.title, cover: item.cover || '', console: item.console || '', format, edition: '', notes: '', addedAt: new Date().toISOString() };
      state.collection = await save('collection', (list) => { list.push(entry); return list; }, `Aggiunto alla collezione: ${item.title}`);
      renderAll();
      toast(`“${item.title}” aggiunto alla collezione (${FORMATS[format].label.toLowerCase()}) ✔`);
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  // ---------- COLLEZIONE: CONSOLE ----------
  const CONSOLE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="7" width="20" height="11" rx="4"/><path d="M7 11v3M5.5 12.5h3M15.5 12h.01M18 13.5h.01"/></svg>';
  const HW_NAMES = ['PlayStation 5', 'PlayStation 5 Pro', 'PlayStation 4', 'PlayStation 4 Pro', 'PlayStation 3', 'PlayStation 2',
    'PlayStation', 'PlayStation Portal', 'PS Vita', 'PSP', 'Nintendo Switch 2', 'Nintendo Switch', 'Nintendo Switch OLED',
    'Nintendo Switch Lite', 'Wii U', 'Wii', 'GameCube', 'Nintendo 64', 'Super Nintendo', 'NES', 'Nintendo 3DS', 'Nintendo DS',
    'Game Boy Advance', 'Game Boy Color', 'Game Boy', 'Xbox Series X', 'Xbox Series S', 'Xbox One', 'Xbox 360', 'Xbox',
    'Steam Deck', 'Sega Mega Drive', 'Sega Dreamcast', 'Meta Quest 3', 'PlayStation VR2'];

  const hwImg = (it, cls = '') => (it.image
    ? `<img class="hw-img ${cls}" src="${esc(it.image)}" alt="" loading="lazy" referrerpolicy="no-referrer">`
    : `<span class="hw-img ph ${cls}" aria-hidden="true">${CONSOLE_ICON}</span>`);

  function renderHardware() {
    const list = state.hardware.slice().sort((a, b) => (b.addedAt || '').localeCompare(a.addedAt || ''));
    const games = state.collection;
    $('#coll-summary').textContent = list.length ? `${list.length} ${list.length === 1 ? 'console' : 'console'}` : '';
    const hwVal = totalValue(list);
    $('#coll-value').hidden = !list.some(hasValue);
    $('#coll-value').textContent = list.some(hasValue)
      ? `Valore: ${fmtEuro.format(hwVal)}` + (games.some(hasValue) ? ` · con i videogiochi: ${fmtEuro.format(hwVal + totalValue(games))}` : '')
        + (list.length - list.filter(hasValue).length ? ` · ${list.length - list.filter(hasValue).length} senza valore` : '')
      : '';
    $('#hw-empty').hidden = list.length > 0;
    $('#hw-grid').innerHTML = list.map((it) => `
      <button type="button" class="hw-card" data-hw-id="${esc(it.id)}">
        ${hwImg(it)}
        <span class="hw-card-text">
          <span class="hw-name">${esc(it.name)}</span>
          ${it.model ? `<span class="hw-model">${esc(it.model)}</span>` : ''}
          ${hasValue(it) ? `<span class="hw-value">${fmtEuro.format(it.value)}</span>` : ''}
        </span>
      </button>`).join('');
  }

  function openHwDetail(id) {
    const it = state.hardware.find((x) => x.id === id);
    if (!it) return;
    state.hwDetailId = id;
    const added = it.addedAt ? new Date(it.addedAt).toLocaleDateString('it-IT', { month: 'short', year: 'numeric' }) : '';
    $('#hw-detail-title').textContent = it.name;
    $('#hw-detail-body').innerHTML = `
      <div class="hw-detail-img">${hwImg(it, 'big')}</div>
      <div class="kv-grid">
        ${it.model ? `<div class="kv"><span>Modello / edizione</span><strong>${esc(it.model)}</strong></div>` : ''}
        ${hasValue(it) ? `<div class="kv"><span>Valore attuale</span><strong>${fmtEuro.format(it.value)}</strong></div>` : ''}
        ${added ? `<div class="kv"><span>In collezione dal</span><strong>${esc(added)}</strong></div>` : ''}
      </div>
      ${it.notes ? `<h3>Note</h3><p class="review">${esc(it.notes)}</p>` : ''}`;
    $('#hw-detail-dialog').showModal();
  }

  function renderHwPreview(url) {
    $('#hw-preview').innerHTML = hwImg({ image: url });
    $('#hw-image-remove').hidden = !url;
  }

  function setHwImage(url) {
    state.hwPhoto = null;
    $('#hw-form').elements.image.value = url;
    renderHwPreview(url);
  }

  function openHwForm(item = null) {
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    state.editingHwId = item ? item.id : null;
    state.hwPhoto = null;
    const f = $('#hw-form');
    f.reset();
    $('#hw-form-title').textContent = item ? 'Modifica console' : 'Aggiungi console';
    $('#hw-delete').hidden = !item;
    f.elements.name.value = item?.name || '';
    f.elements.model.value = item?.model || '';
    f.elements.notes.value = item?.notes || '';
    f.elements.worth.value = item && hasValue(item) ? (Number.isInteger(item.value) ? String(item.value) : item.value.toFixed(2).replace('.', ',')) : '';
    $('#dl-hw').innerHTML = HW_NAMES.map((n) => `<option value="${esc(n)}">`).join('');
    $('#hw-image-results').hidden = true;
    setHwImage(item?.image || '');
    $('#hw-dialog').showModal();
  }

  // foto dal telefono: ridotta a max 1000 px e salvata come JPEG
  function shrinkImage(file, max = 1000) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * k);
        c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Immagine non leggibile')); };
      img.src = url;
    });
  }

  async function onHwPhoto(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await shrinkImage(file);
      state.hwPhoto = dataUrl;
      $('#hw-form').elements.image.value = '';
      renderHwPreview(dataUrl);
      toast('Foto pronta: verrà caricata quando premi Salva', 'info');
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function searchHwImages() {
    const f = $('#hw-form').elements;
    const q = [f.name.value.trim(), f.model.value.trim()].filter(Boolean).join(' ');
    const box = $('#hw-image-results');
    if (!q) { toast('Scrivi prima il nome della console', 'error'); return; }
    box.hidden = false;
    box.innerHTML = '<p class="muted small">Cerco immagini…</p>';
    try {
      const res = await Lookup.searchImages(`${q} console`);
      box.innerHTML = res.length
        ? res.map((r) => `<button type="button" class="hw-pick" data-hw-pick="${esc(r.image)}" title="${esc(r.title)}"><img src="${esc(r.image)}" alt="${esc(r.title)}" loading="lazy" referrerpolicy="no-referrer"></button>`).join('')
        : '<p class="muted small">Nessuna immagine trovata. Prova con una foto o un link.</p>';
    } catch (err) {
      box.innerHTML = `<p class="muted small">⚠️ Ricerca non disponibile: ${esc(err.message)}</p>`;
    }
  }

  async function submitHw(e) {
    e.preventDefault();
    if (state.busy) return;
    const f = $('#hw-form').elements;
    const editingId = state.editingHwId;
    const id = editingId || uid();
    const data = {
      name: f.name.value.trim(),
      model: f.model.value.trim(),
      image: f.image.value.trim(),
      value: parseEuro(f.worth.value),
      notes: f.notes.value.trim(),
    };
    setBusy(true, 'Salvataggio in corso…');
    try {
      if (state.hwPhoto) {
        const path = `${state.profile.dir}/images/console-${id.slice(0, 8)}-${Date.now()}.jpg`;
        data.image = await Storage.uploadFile(path, state.hwPhoto.split(',')[1], `Foto console: ${data.name} [${state.profile.name}]`);
        state.hwPhoto = null;
      }
      state.hardware = await save('consoles', (list) => {
        if (editingId) {
          const i = list.findIndex((x) => x.id === editingId);
          if (i === -1) throw new Error('Questa console non è più in collezione.');
          list[i] = { ...list[i], ...data };
        } else {
          list.push({ id, ...data, addedAt: new Date().toISOString() });
        }
        return list;
      }, `${editingId ? 'Modificata console' : 'Aggiunta console'}: ${data.name}`);
      $('#hw-dialog').close();
      renderAll();
      toast(editingId ? 'Console aggiornata ✔' : `“${data.name}” aggiunta alla collezione ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteHw(id, dialogSel) {
    const it = state.hardware.find((x) => x.id === id);
    if (!it || state.busy) return;
    if (!confirm(`Togliere “${it.name}” dalla collezione?`)) return;
    setBusy(true, 'Eliminazione in corso…');
    try {
      state.hardware = await save('consoles', (list) => list.filter((x) => x.id !== id), `Tolta console: ${it.name}`);
      $(dialogSel).close();
      renderAll();
      toast('Console tolta dalla collezione');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- IN CORSO ----------
  async function startPlayingFromBacklog(id) {
    const b = state.backlog.find((x) => x.id === id);
    if (!b || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    setBusy(true, 'Lo sposto tra i giochi in corso…');
    try {
      const now = new Date().toISOString();
      const game = {
        id: uid(), title: b.title, cover: b.cover || '', developer: b.developer || '', genre: b.genre || '', franchise: b.franchise || '', console: b.console || '',
        score: null, hours: b.hours ?? null, status: PLAYING, releaseYear: b.releaseYear ?? null, playedYear: new Date().getFullYear(),
        review: (b.started && b.notes) || '', startedAt: (b.started && b.startedAt) || todayISO(), createdAt: now, updatedAt: now,
      };
      state.games = await save('games', (list) => { list.push(game); return list; }, `${b.started ? 'Ripreso' : 'Iniziato'}: ${b.title}`);
      state.backlog = await save('backlog', (list) => list.filter((x) => x.id !== id), `Dal backlog a in corso: ${b.title}`);
      renderAll();
      toast(`“${b.title}” è tra i giochi in corso. Buon divertimento! 🎮`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function finishPlaying(id) {
    const g = state.games.find((x) => x.id === id);
    if (!g) return;
    openGameForm(g);
    const f = $('#game-form').elements;
    $('#game-form-title').textContent = `Hai finito ${g.title}?`;
    f.status.value = 'Completato';
    f.playedYear.value = new Date().getFullYear();
    updateScoreRequired();
    setTimeout(() => f.score.focus(), 50);
  }

  async function backToBacklog(id) {
    const g = state.games.find((x) => x.id === id);
    if (!g || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    if (!confirm(`Rimettere “${g.title}” nel backlog? Il gioco esce dai giochi in corso.`)) return;
    setBusy(true, 'Lo rimetto nel backlog…');
    try {
      const item = {
        id: uid(), title: g.title, cover: g.cover || '', console: g.console || '', notes: g.review || '', owned: 'yes', time: null,
        started: true, startedAt: g.startedAt || null, hours: g.hours ?? null,
        developer: g.developer || '', genre: g.genre || '', franchise: g.franchise || '', releaseYear: g.releaseYear ?? null,
        addedAt: new Date().toISOString(),
      };
      state.backlog = await save('backlog', (list) => { list.push(item); return list; }, `Dai giochi in corso al backlog: ${g.title}`);
      state.games = await save('games', (list) => list.filter((x) => x.id !== id), `Tolto dai giochi in corso: ${g.title}`);
      renderAll();
      toast(`“${g.title}” è tornato nel backlog, segnato come iniziato ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function updatePlayingHours(id) {
    const g = state.games.find((x) => x.id === id);
    if (!g || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const answer = prompt(`Quante ore hai giocato finora a “${g.title}”?`, g.hours ?? '');
    if (answer == null) return;
    const hours = num(String(answer).replace(',', '.'));
    if (hours == null || hours < 0) { toast('Scrivi un numero di ore valido.', 'error'); return; }
    setBusy(true);
    try {
      state.games = await save('games', (list) => list.map((x) => (x.id === id ? { ...x, hours, updatedAt: new Date().toISOString() } : x)), `Ore aggiornate: ${g.title}`);
      renderAll();
      toast(`${fmt1.format(hours)} h su “${g.title}” ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- STATISTICHE: helper ----------
  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12, xiii: 13, xiv: 14, xv: 15, xvi: 16 };
  // chiave per riconoscere lo stesso gioco in due profili: "The Last of Us Parte 1" = "The Last Of Us Part I"
  const sameGameKey = (t) => {
    const base = Lookup.baseTitle(t || '') || t || '';
    const words = base.toLowerCase().replace(/[’']/g, '').split(/[^\p{L}\p{N}]+/u).filter(Boolean)
      .map((w) => (w === 'parte' ? 'part' : ROMAN[w] ? String(ROMAN[w]) : w));
    return Lookup.norm(words.join(' '));
  };
  const sum = (arr, f) => arr.reduce((a, x) => a + (f(x) || 0), 0);
  const avgScore = (arr) => {
    const sc = arr.filter((g) => g.score != null);
    return sc.length ? sum(sc, (g) => g.score) / sc.length : null;
  };
  function topBy(arr, field) {
    const m = new Map();
    arr.forEach((g) => {
      const k = (g[field] || '').trim();
      if (!k) return;
      const e = m.get(k.toLowerCase()) || { name: k, count: 0, hours: 0 };
      e.count += 1; e.hours += g.hours || 0;
      m.set(k.toLowerCase(), e);
    });
    return [...m.values()].sort((a, b) => b.count - a.count || b.hours - a.hours)[0] || null;
  }
  function hbar(label, value, max, extra = '') {
    const pct = max ? Math.max(value ? 4 : 0, Math.round((value / max) * 100)) : 0;
    return `<div class="hbar"><span class="hbar-label">${label}</span><span class="hbar-track"><span class="hbar-fill" style="width:${pct}%"></span></span><span class="hbar-value">${value}${extra}</span></div>`;
  }

  function renderStatsView() {
    $$('[data-stats-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.statsTab === state.statsTab)));
    $('#stats-anno').hidden = state.statsTab !== 'anno';
    $('#stats-confronto').hidden = state.statsTab !== 'confronto';
    if (state.statsTab === 'anno') renderRecap(); else renderCompare();
  }

  // ---------- RIEPILOGO DELL'ANNO ----------
  function recapYears() {
    // riepilogo dell'anno: solo giochi finiti (i "senza voto" dalla collezione non contano)
    const ys = new Set(rankedPool().map((g) => g.playedYear).filter(Boolean));
    ys.add(new Date().getFullYear());
    return [...ys].sort((a, b) => b - a);
  }

  function renderRecap() {
    const years = recapYears();
    if (!state.recapYear || !years.includes(state.recapYear)) {
      const cur = new Date().getFullYear();
      state.recapYear = rankedPool().some((g) => g.playedYear === cur) ? cur : (years.find((y) => rankedPool().some((g) => g.playedYear === y)) || cur);
    }
    const Y = state.recapYear;
    $('#recap-year').innerHTML = years.map((y) => `<option value="${y}" ${y === Y ? 'selected' : ''}>${y}</option>`).join('');
    $('#year-prev').disabled = years.indexOf(Y) === years.length - 1;
    $('#year-next').disabled = years.indexOf(Y) === 0;

    const games = rankedPool().filter((g) => g.playedYear === Y);
    const prev = rankedPool().filter((g) => g.playedYear === Y - 1);
    const el = $('#recap');
    if (!games.length) {
      el.innerHTML = `<div class="card empty-state"><div class="big-emoji">🎮</div><p>Nessun gioco finito nel ${Y}.</p>
        <p class="muted">I giochi contano nell'anno in cui li hai giocati (campo “Anno in cui l'hai giocato”).</p></div>`;
      return;
    }
    const hours = sum(games, (g) => g.hours);
    const avg = avgScore(games);
    const plat = games.filter((g) => g.status === 'Platinato').length;
    const dropped = games.filter((g) => g.status === 'Abbandonato').length;
    const delta = games.length - prev.length;
    const deltaTxt = prev.length ? (delta === 0 ? `come nel ${Y - 1}` : `${delta > 0 ? '▲' : '▼'} ${Math.abs(delta)} rispetto al ${Y - 1}`) : '';
    const ranked = games.filter((g) => !isUnrated(g)).sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0) || (b.hours || 0) - (a.hours || 0));
    const goty = ranked[0];
    const longest = games.filter((g) => g.hours).sort((a, b) => b.hours - a.hours)[0];
    // "la delusione" solo se il voto è davvero basso
    const worst = ranked.filter((g) => g.score != null && g.score < 60 && g.id !== goty?.id).slice(-1)[0] || null;
    const cons = topBy(games, 'console');
    const genre = topBy(games, 'genre');
    const dev = topBy(games, 'developer');
    const buckets = [['90–100', 90, 100], ['75–89', 75, 89], ['60–74', 60, 74], ['40–59', 40, 59], ['0–39', 0, 39]]
      .map(([label, lo, hi]) => ({ label, n: games.filter((g) => g.score != null && g.score >= lo && g.score <= hi).length }));
    const maxB = Math.max(...buckets.map((b) => b.n));

    const fact = (icon, label, value, sub = '') => (value ? `
      <div class="fact"><span class="fact-icon" aria-hidden="true">${icon}</span>
        <span class="fact-text"><span class="fact-label">${label}</span><strong>${value}</strong>${sub ? `<span class="fact-sub">${sub}</span>` : ''}</span></div>` : '');

    el.innerHTML = `
      <div class="recap-hero">
        <img src="${avatarUrl(state.profile.avatar)}" alt="" class="recap-avatar">
        <div><div class="muted small">Il ${Y} di ${esc(state.profile.name)}</div><div class="recap-headline">${games.length} ${games.length === 1 ? 'gioco finito' : 'giochi finiti'}</div>${deltaTxt ? `<div class="muted small">${deltaTxt}</div>` : ''}</div>
        <button type="button" class="btn primary recap-play" data-recap-year="${Y}">▶ Guarda il tuo ${Y}</button>
      </div>

      <div class="recap-tiles">
        <div class="stat"><div class="stat-label">Ore</div><div class="stat-value">${fmtInt.format(Math.round(hours))}</div><div class="stat-sub">≈ ${fmt1.format(hours / 24)} giorni</div></div>
        <div class="stat"><div class="stat-label">Voto medio</div><div class="stat-value">${avg == null ? '–' : fmt1.format(avg)}</div><div class="stat-sub">su 100</div></div>
        <div class="stat"><div class="stat-label">Platinati</div><div class="stat-value">${plat}</div><div class="stat-sub">${dropped ? `${dropped} abbandonati` : 'trofei 🏆'}</div></div>
      </div>

      ${goty ? `      <div class="card goty clickable" data-id="${esc(goty.id)}">
        ${coverHTML(goty.cover, goty.title, 'lg')}
        <div class="goty-text">
          <div class="goty-label">🏆 Il tuo gioco dell'anno</div>
          <div class="goty-title">${esc(goty.title)}</div>
          <div class="muted small">${esc([goty.console, goty.hours ? `${fmt1.format(goty.hours)} h` : ''].filter(Boolean).join(' · '))}</div>
          <span class="score ${scoreClass(goty.score)}">${goty.score ?? '–'}</span>
        </div>
      </div>
` : ''}

      <div class="card">
        <h2>I numeri del ${Y}</h2>
        <div class="facts">
          ${fact('⏳', 'Il più lungo', longest ? esc(longest.title) : '', longest ? `${fmt1.format(longest.hours)} h` : '')}
          ${fact('🎮', 'Console più usata', cons ? esc(cons.name) : '', cons ? `${cons.count} ${cons.count === 1 ? 'gioco' : 'giochi'}${cons.hours ? ` · ${fmtInt.format(Math.round(cons.hours))} h` : ''}` : '')}
          ${fact('🧭', 'Genere preferito', genre ? esc(genre.name) : '', genre ? `${genre.count} ${genre.count === 1 ? 'gioco' : 'giochi'}` : '')}
          ${fact('🏢', 'Sviluppatore più giocato', dev && dev.count > 1 ? esc(dev.name) : '', dev ? `${dev.count} giochi` : '')}
          ${fact('😬', 'La delusione', worst ? esc(worst.title) : '', worst ? `voto ${worst.score}` : '')}
        </div>
      </div>

      <div class="card">
        <h2>Come hai votato</h2>
        <div class="hbars">${buckets.map((b) => hbar(b.label, b.n, maxB)).join('')}</div>
      </div>

      <div class="card">
        <h2>Classifica del ${Y}</h2>
        <ol class="mini-list">${ranked.slice(0, 10).map((g, i) => `
          <li class="mini-item clickable" data-id="${esc(g.id)}">
            <span class="mini-rank">${i + 1}</span>
            ${coverHTML(g.cover, g.title, 'xs')}
            <span class="mini-main"><span class="mini-title">${g.favorite ? '<span class="fav-mark">★</span> ' : ''}${esc(g.title)}</span><span class="mini-sub">${esc([g.console, g.status].filter(Boolean).join(' · '))}</span></span>
            <span class="score ${scoreClass(g.score)}">${g.score ?? '–'}</span>
          </li>`).join('')}</ol>
      </div>`;
  }

  // ---------- CONFRONTO TRA PROFILI ----------
  async function loadProfileGames(user) {
    const c = state.compareCache[user.id];
    if (c && Date.now() - c.at < 60000) return c.games;
    const r = await Storage.load(`${user.dir}/games.json`);
    const games = fixConsoles('games', r.data).filter((g) => !isPlaying(g));
    state.compareCache[user.id] = { games, at: Date.now() };
    return games;
  }

  async function renderCompare() {
    const el = $('#compare');
    const others = visibleUsers().filter((u) => u.id !== state.profile.id);
    $('.compare-pick').hidden = others.length === 0;
    if (!others.length) {
      el.innerHTML = `<div class="card empty-state"><div class="big-emoji">👥</div><p>Serve almeno un altro profilo per fare un confronto.</p>
        <p class="muted">Aggiungilo dalla schermata dei profili (tocca il tuo avatar in alto).</p></div>`;
      return;
    }
    if (!others.some((u) => u.id === state.compareWith)) state.compareWith = others[0].id;
    $('#compare-with').innerHTML = others.map((u) => `<option value="${esc(u.id)}" ${u.id === state.compareWith ? 'selected' : ''}>${esc(u.name)}</option>`).join('');
    const other = others.find((u) => u.id === state.compareWith);
    el.innerHTML = '<p class="muted">Caricamento…</p>';
    let theirs;
    try { theirs = await loadProfileGames(other); } catch (err) { el.innerHTML = `<p class="muted">⚠️ ${esc(err.message)}</p>`; return; }
    if (state.statsTab !== 'confronto' || state.compareWith !== other.id) return; // nel frattempo è cambiato qualcosa

    const mine = finishedGames();
    const me = state.profile;
    const theirMap = new Map(theirs.map((g) => [sameGameKey(g.title), g]));
    const common = mine.map((g) => ({ a: g, b: theirMap.get(sameGameKey(g.title)) })).filter((x) => x.b);
    const scored = common.filter((x) => x.a.score != null && x.b.score != null);
    const affinity = scored.length ? Math.max(0, Math.round(100 - sum(scored, (x) => Math.abs(x.a.score - x.b.score)) / scored.length)) : null;
    const affinityTxt = affinity == null ? 'Nessun gioco in comune con un voto, per ora.'
      : affinity >= 90 ? 'Gusti quasi identici 🤝' : affinity >= 80 ? 'Andate molto d\'accordo' : affinity >= 65 ? 'Spesso d\'accordo, a volte no' : 'Gusti piuttosto diversi ⚔️';

    const mineKeys = new Set([...state.games, ...state.backlog].map((g) => sameGameKey(g.title)));
    const tips = theirs.filter((g) => (g.score ?? 0) >= 80 && !mineKeys.has(sameGameKey(g.title)))
      .sort((a, b) => b.score - a.score).slice(0, 8);
    state.compareTips = tips;

    const rows = [
      ['Giochi giocati', mine.length, theirs.length, (v) => fmtInt.format(v)],
      ['Ore totali', sum(mine, (g) => g.hours), sum(theirs, (g) => g.hours), (v) => fmtInt.format(Math.round(v))],
      ['Voto medio', avgScore(mine), avgScore(theirs), (v) => (v == null ? '–' : fmt1.format(v))],
      ['Platinati', mine.filter((g) => g.status === 'Platinato').length, theirs.filter((g) => g.status === 'Platinato').length, (v) => fmtInt.format(v)],
      ['Preferiti ★', mine.filter((g) => g.favorite).length, theirs.filter((g) => g.favorite).length, (v) => fmtInt.format(v)],
    ];
    const vsRow = ([label, a, b, f]) => {
      const total = (a || 0) + (b || 0);
      const pa = total ? Math.round(((a || 0) / total) * 100) : 50;
      return `<div class="vs-row">
        <div class="vs-values"><strong class="${(a || 0) > (b || 0) ? 'win' : ''}">${f(a)}</strong><span class="vs-label">${label}</span><strong class="${(b || 0) > (a || 0) ? 'win' : ''}">${f(b)}</strong></div>
        <div class="vs-bar"><span class="vs-a" style="width:${pa}%"></span><span class="vs-b" style="width:${100 - pa}%"></span></div>
      </div>`;
    };
    common.sort((x, y) => ((y.a.score ?? 0) + (y.b.score ?? 0)) - ((x.a.score ?? 0) + (x.b.score ?? 0)));

    el.innerHTML = `
      <div class="card vs-head">
        <div class="vs-player a"><img src="${avatarUrl(me.avatar)}" alt=""><span>${esc(me.name)}</span></div>
        <div class="vs-affinity">
          <div class="vs-pct">${affinity == null ? '–' : `${affinity}%`}</div>
          <div class="muted small">affinità</div>
        </div>
        <div class="vs-player b"><img src="${avatarUrl(other.avatar)}" alt=""><span>${esc(other.name)}</span></div>
        <div class="vs-caption">${affinityTxt}${scored.length ? `<span class="muted small"> · su ${scored.length} ${scored.length === 1 ? 'gioco' : 'giochi'} in comune</span>` : ''}</div>
      </div>

      <div class="card">${rows.map(vsRow).join('')}</div>

      <div class="card">
        <h2>Giochi in comune <span class="muted">(${common.length})</span></h2>
        ${common.length ? `<div class="common-head"><span></span><span>${esc(me.name)}</span><span>${esc(other.name)}</span></div>
        <ol class="mini-list">${common.map(({ a, b }) => {
          const d = a.score != null && b.score != null ? a.score - b.score : null;
          return `<li class="mini-item common-item">
            ${coverHTML(a.cover || b.cover, a.title, 'xs')}
            <span class="mini-main"><span class="mini-title">${esc(a.title)}</span>${d != null && Math.abs(d) >= 15 ? `<span class="mini-sub disagree">${Math.abs(d)} punti di differenza</span>` : ''}</span>
            <span class="score ${scoreClass(a.score)}">${a.score ?? '–'}</span>
            <span class="score ${scoreClass(b.score)}">${b.score ?? '–'}</span>
          </li>`;
        }).join('')}</ol>` : '<p class="muted">Nessun gioco in comune, per ora.</p>'}
      </div>

      <div class="card">
        <h2>Consigliati da ${esc(other.name)}</h2>
        <p class="muted small">I giochi che ha votato almeno 80 e che non hai né in libreria né nel backlog.</p>
        ${tips.length ? `<ol class="mini-list">${tips.map((g, i) => `
          <li class="mini-item">
            ${coverHTML(g.cover, g.title, 'xs')}
            <span class="mini-main"><span class="mini-title">${esc(g.title)}</span><span class="mini-sub">${esc([g.console, g.genre].filter(Boolean).join(' · '))}</span></span>
            <span class="score ${scoreClass(g.score)}">${g.score}</span>
            <button type="button" class="btn small" data-action="compare-to-backlog" data-id="${i}" title="Aggiungi al tuo backlog">+ Backlog</button>
          </li>`).join('')}</ol>` : '<p class="muted">Nessun consiglio: hai già tutti i suoi giochi migliori!</p>'}
      </div>`;
  }

  async function addToBacklogFromCompare(i) {
    const g = (state.compareTips || [])[Number(i)];
    if (!g || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    setBusy(true);
    try {
      state.backlog = await save('backlog', (list) => {
        list.push({ id: uid(), title: g.title, cover: g.cover || '', console: g.console || '', notes: '', time: null, addedAt: new Date().toISOString() });
        return list;
      }, `Aggiunto al backlog: ${g.title}`);
      renderAll();
      renderCompare();
      toast(`“${g.title}” aggiunto al tuo backlog ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- RICERCA DATI (Wikidata / Wikipedia) ----------
  const lookupState = {
    game: { seq: 0, results: [], timer: null },
    upcoming: { seq: 0, results: [], timer: null },
    backlog: { seq: 0, results: [], timer: null },
    collection: { seq: 0, results: [], timer: null },
  };
  const formOf = (kind) => $(`#${kind}-form`);

  function resetLookup(kind) {
    const st = lookupState[kind];
    st.seq++;
    st.results = [];
    clearTimeout(st.timer);
    const box = $(`#${kind}-lookup`);
    box.hidden = true;
    box.innerHTML = '';
    updateCoverPreview(kind);
  }

  function updateCoverPreview(kind) {
    const f = formOf(kind);
    $(`#${kind}-cover-preview`).innerHTML = coverHTML(f.elements.cover.value.trim(), f.elements.title.value, 'md');
  }

  async function runLookup(kind) {
    const f = formOf(kind);
    const q = f.elements.title.value.trim();
    const box = $(`#${kind}-lookup`);
    const st = lookupState[kind];
    if (q.length < 2) { box.hidden = true; return; }
    const seq = ++st.seq;
    box.hidden = false;
    box.innerHTML = '<div class="lookup-msg">Cerco “' + esc(q) + '”…</div>';
    try {
      const results = await Lookup.search(q);
      if (seq !== st.seq) return; // nel frattempo è partita un'altra ricerca
      st.results = results;
      box.innerHTML = results.length
        ? `<div class="lookup-msg">Scegli il gioco giusto per compilare i dati in automatico:</div>${results.map((r, i) => `
          <button type="button" class="lookup-item" data-pick="${i}" data-kind="${kind}">
            ${coverHTML(r.cover, r.title, 'sm')}
            <span class="lookup-main">
              <span class="lookup-title">${esc(r.title)}</span>
              <span class="lookup-sub">${esc([r.releaseDate ? releaseLabel({ releaseDate: r.releaseDate }, true) : r.releaseYear, r.developer].filter(Boolean).join(' · '))}</span>
              <span class="lookup-sub">${esc([r.franchise, r.genre, r.platforms.slice(0, 4).join(', ')].filter(Boolean).join(' · '))}</span>
            </span>
          </button>`).join('')}<button type="button" class="btn ghost small" data-lookup-close="${kind}">Nessuno di questi</button>`
        : `<div class="lookup-msg">Nessun risultato per “${esc(q)}”. Prova col titolo inglese o compila a mano.</div>`;
    } catch (err) {
      if (seq !== st.seq) return;
      box.innerHTML = `<div class="lookup-msg">⚠️ Ricerca non disponibile: ${esc(err.message)}. Puoi compilare a mano.</div>`;
    }
  }

  function applyLookup(kind, i) {
    const r = lookupState[kind].results[i];
    if (!r) return;
    const f = formOf(kind).elements;
    const fillEmpty = (name, value) => { if (f[name] && value && !f[name].value.trim()) f[name].value = value; };
    f.title.value = r.title;
    if (r.cover) f.cover.value = r.cover;
    if (r.platforms.length === 1) fillEmpty('console', r.platforms[0]);
    if (kind === 'game') {
      fillEmpty('developer', r.developer);
      fillEmpty('franchise', r.franchise);
      fillEmpty('genre', r.genre);
      fillEmpty('releaseYear', r.releaseYear);
    } else if (kind === 'upcoming' && r.releaseDate) {
      f.releaseDate.value = r.releaseDate;
      setReleaseMode('date');
    } else if (kind === 'upcoming' && r.releaseYear && r.releaseYear >= new Date().getFullYear()) {
      f.releaseYear.value = r.releaseYear;
      setReleaseMode('year');
    }
    if (kind === 'backlog') updateHltbLink();
    // le piattaforme del gioco diventano i primi suggerimenti per la console
    if (r.platforms.length) {
      const dl = $('#dl-console');
      const existing = $$('option', dl).map((o) => o.value).filter((v) => !r.platforms.includes(v));
      dl.innerHTML = [...r.platforms, ...existing].map((v) => `<option value="${esc(v)}">`).join('');
    }
    lookupState[kind].seq++;
    $(`#${kind}-lookup`).hidden = true;
    updateCoverPreview(kind);
    toast('Dati compilati: controllali e premi Salva', 'info');
  }

  function scheduleLookup(kind) {
    const st = lookupState[kind];
    clearTimeout(st.timer);
    // ricerca automatica solo quando si aggiunge (non quando si modifica)
    const editing = { game: state.editingGameId, upcoming: state.editingUpcomingId, backlog: state.editingBacklogId, collection: state.editingCollId }[kind];
    if (editing) return;
    st.timer = setTimeout(() => runLookup(kind), 700);
  }

  async function fillMissingCovers() {
    const btn = $('#fill-covers-btn');
    const status = $('#fill-covers-status');
    const todo = state.games.filter((g) => !g.cover);
    const todoUp = state.upcoming.filter((u) => !u.cover);
    if (!todo.length && !todoUp.length) { status.textContent = 'Tutti i giochi hanno già una copertina ✔'; return; }
    if (!Storage.canWrite()) { status.textContent = 'Serve il token GitHub per salvare.'; return; }
    btn.disabled = true;
    const found = {}; const foundUp = {};
    const all = [...todo.map((g) => [g, found]), ...todoUp.map((u) => [u, foundUp])];
    for (let i = 0; i < all.length; i++) {
      const [item, bucket] = all[i];
      status.textContent = `Cerco ${i + 1}/${all.length}: ${item.title}…`;
      try {
        const res = await Lookup.search(item.title, 3);
        const hit = res.find((r) => r.cover);
        if (hit) bucket[item.id] = hit.cover;
      } catch { /* salta questo gioco */ }
    }
    const n = Object.keys(found).length + Object.keys(foundUp).length;
    try {
      if (Object.keys(found).length) {
        state.games = await save('games', (list) => list.map((g) => (found[g.id] && !g.cover ? { ...g, cover: found[g.id] } : g)), `Aggiunte copertine (${Object.keys(found).length})`);
      }
      if (Object.keys(foundUp).length) {
        state.upcoming = await save('upcoming', (list) => list.map((u) => (foundUp[u.id] && !u.cover ? { ...u, cover: foundUp[u.id] } : u)), `Aggiunte copertine uscite (${Object.keys(foundUp).length})`);
      }
      renderAll();
      status.textContent = `Trovate ${n} copertine su ${all.length}.` + (n < all.length ? ' Per le altre usa “Cerca dati” nella modifica del gioco.' : ' ✔');
    } catch (err) {
      status.textContent = `❌ ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- PROFILI ----------
  const visibleUsers = () => state.users.filter((u) => !u.deleted);

  async function loadUsers() {
    const r = await Storage.load(USERS_FILE);
    state.users = r.data;
    state.usersLoaded = true;
    if (r.warning && r.source !== 'github') updateBanner(r.warning, r.source);
    else updateBanner(null, 'github');
  }

  // ---------- frase della schermata iniziale (stile "splash") ----------
  const SPLASHES = [
    'Ora anche con i fumetti!', '100% senza microtransazioni', 'Il backlog non giudica. Quasi.', 'Un altro capitolo e smetto',
    'Ancora un episodio, giuro', 'Salvataggio automatico attivo', 'Premi START per continuare', 'Ordinato per voto, non per affetto',
    'Fatto a mano, pixel per pixel', 'Il platino non si fa da solo', 'Hai salvato prima del boss?', 'Ancora una partita!',
    'Il backlog cresce mentre dormi', 'Caricamento… 99%', 'Questa volta lo finisco davvero', 'Volume 1 di 108',
    'Il prossimo volume esce… quando esce', 'Profumo di carta nuova', 'Saga in corso, pazienza infinita',
    'Riprendi da dove avevi lasciato?', 'Nel prossimo episodio…', 'Popcorn non inclusi', 'Stagione 2 confermata!',
  ];
  const splash = { last: '', facts: null, loading: false };
  function seasonalSplashes(d = new Date()) {
    const m = d.getMonth() + 1; const day = d.getDate(); const out = [];
    if (m === 12 && day >= 20 && day <= 26) out.push('Buon Natale, giocatore! 🎄');
    if (m === 12) out.push('Ho, ho, ho… backlog!', 'Un gioco sotto l\'albero?', 'Neve fuori, divano dentro ❄️', 'Il regalo migliore? Tempo per giocare', 'Cioccolata calda e un altro episodio');
    if ((m === 12 && day === 31) || (m === 1 && day === 1)) out.push('Buon anno! Nuovo backlog 🎆');
    if (m === 10 && day >= 25) out.push('Bu! 🎃');
    if (d.getDay() === 5 && d.getHours() >= 17) out.push('Weekend = backlog');
    if (d.getDay() === 1) out.push('Lunedì: si gioca lo stesso');
    return out;
  }
  // frasi con i numeri di tutti i profili (giochi e backlog), calcolate una volta in sottofondo
  async function loadSplashFacts() {
    if (splash.facts || splash.loading) return;
    splash.loading = true;
    try {
      const facts = []; let games = 0; const year = new Date().getFullYear();
      for (const u of visibleUsers()) {
        const [g, b] = await Promise.all([Storage.load(`${u.dir}/games.json`), Storage.load(`${u.dir}/backlog.json`)]);
        const gl = Array.isArray(g.data) ? g.data : []; const bl = Array.isArray(b.data) ? b.data : [];
        games += gl.length;
        if (bl.length > 5) facts.push(`${u.name} ha ${bl.length} giochi nel backlog. Coraggio!`);
        const done = gl.filter((x) => x.playedYear === year && x.status !== PLAYING && x.status !== UNRATED).length;
        if (done > 1) facts.push(`${u.name}: già ${done} giochi finiti quest'anno`);
        const top = gl.filter((x) => x.score != null).sort((a, b2) => b2.score - a.score)[0];
        if (top) facts.push(`${u.name} ha dato ${top.score} a ${top.title}`);
      }
      if (games) facts.push(`In questa libreria ci sono ${games} giochi`);
      splash.facts = facts;
    } catch { splash.facts = []; } finally { splash.loading = false; }
  }
  function pickSplash() {
    if (Math.random() < 0.01) return 'Hai trovato la frase segreta ✨';
    const seasonal = seasonalSplashes();
    if (seasonal.length && Math.random() < 0.5) return seasonal[Math.floor(Math.random() * seasonal.length)];
    const pool = [...SPLASHES, ...seasonal, ...(splash.facts || []), ...(splash.facts || [])].filter((s) => s !== splash.last);
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function showSplash() {
    const el = $('#splash');
    if (!el) return;
    splash.last = pickSplash();
    el.textContent = splash.last;
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  }

  function renderProfiles() {
    if (!state.usersLoaded) {
      $('#profile-grid').innerHTML = '';
      $('#profiles-hint').textContent = 'Caricamento…';
      $('#manage-profiles').hidden = true;
      return;
    }
    const users = visibleUsers();
    const tiles = users.map((u) => `
      <button type="button" class="profile-tile" data-profile="${esc(u.id)}">
        <span class="profile-avatar"><img src="${avatarUrl(u.avatar)}" alt=""><span class="profile-edit" aria-hidden="true">✎</span></span>
        <span class="profile-name">${esc(u.name)}</span>
      </button>`).join('');
    $('#profile-grid').innerHTML = tiles + `
      <button type="button" class="profile-tile add" data-action="add-profile">
        <span class="profile-avatar"><span class="plus">+</span></span>
        <span class="profile-name">Aggiungi profilo</span>
      </button>`;
    $('#view-profili').classList.toggle('managing', state.manageProfiles);
    $('#profiles-title').textContent = state.manageProfiles ? 'Gestisci profili' : (users.length ? 'Chi gioca?' : 'Benvenuto!');
    $('#profiles-hint').textContent = users.length
      ? (state.manageProfiles ? 'Tocca un profilo per cambiare nome o avatar.' : '')
      : 'Crea il primo profilo per iniziare. I giochi già presenti nella libreria verranno assegnati a questo profilo.';
    $('#manage-profiles').hidden = users.length === 0;
    $('#manage-profiles').textContent = state.manageProfiles ? 'Fatto' : 'Gestisci profili';
    if (!splash.last || !state.manageProfiles) showSplash();
    if (!splash.facts) loadSplashFacts();
  }

  function updateProfileChip() {
    const chip = $('#profile-chip');
    // con un profilo scelto le impostazioni sono nel menu dell'avatar
    $$('.settings-link, .tabs [data-view="impostazioni"]').forEach((a) => { a.hidden = Boolean(state.profile); });
    if (!state.profile) { chip.hidden = true; closeAvatarMenu(); return; }
    chip.hidden = false;
    $('#am-avatar').src = avatarUrl(state.profile.avatar);
    $('#am-name').textContent = state.profile.name;
    $('img', chip).src = avatarUrl(state.profile.avatar);
    $('.chip-name', chip).textContent = state.profile.name;
    $('#home-title').textContent = `Libreria di ${state.profile.name}`;
  }

  async function selectProfile(id) {
    if (state.profile && state.profile.id !== id && pendingSaves.size) {
      if (state.switching) return;
      state.switching = true;
      toast('Finisco di salvare…', 'info');
      try { await savesDone(); } finally { state.switching = false; }
      if (document.body.dataset.view !== 'profili') return; // nel frattempo sei andato altrove
    }
    const user = visibleUsers().find((u) => u.id === id);
    if (!user) return;
    const changed = !state.profile || state.profile.id !== user.id;
    state.profile = user;
    try { sessionStorage.setItem('tgl-profile', user.id); } catch { /* ignore */ }
    try { localStorage.setItem('tgl-last-profile', user.id); } catch { /* ignore */ }
    updateProfileChip();
    if (changed) {
      state.games = [];
      state.upcoming = [];
      state.backlog = [];
      state.collection = [];
      state.hardware = [];
      state.goals = [];
      state.goalYear = {};
      state.goalDraft = null;
      state.importSel = new Map();
      state.search = '';
      state.statusFilter = '';
      $('#search').value = '';
      $('#filter-status').value = '';
      state.favOnly = false;
      state.recapYear = null;
      state.compareWith = null;
      state.collSearch = '';
      $('#coll-search').value = '';
      state.collFormat = '';
      state.backlogOwned = '';
      $('#backlog-owned').value = '';
      state.valuesFilter = null;
      state.rel.filter = null; // "Le mie console" dipende dal profilo
      Media.reset();
      renderAll();
      loadAll();
    }
    const target = state.afterProfile && state.afterProfile !== 'profili' ? state.afterProfile : 'home';
    state.afterProfile = 'home';
    if (location.hash === `#${target}`) route(); else location.hash = target;
  }

  function openProfileForm(user = null) {
    if (!Storage.canWrite()) {
      toast('Per creare o modificare i profili serve il token GitHub (⚙ Impostazioni).', 'error');
      return;
    }
    state.editingProfileId = user ? user.id : null;
    const f = $('#profile-form');
    f.reset();
    $('#profile-form-title').textContent = user ? 'Modifica profilo' : 'Nuovo profilo';
    $('#profile-delete').hidden = !user;
    f.elements.name.value = user ? user.name : '';
    const used = new Set(visibleUsers().map((u) => u.avatar));
    const current = user ? user.avatar : (AVATARS.find((a) => !used.has(a)) || AVATARS[0]);
    $('#avatar-grid').innerHTML = AVATARS.map((a) => `
      <label class="avatar-option" title="${esc(a)}">
        <input type="radio" name="avatar" value="${a}" ${a === current ? 'checked' : ''}>
        <img src="${avatarUrl(a)}" alt="${esc(a)}">
      </label>`).join('');
    updateProfilePreview();
    $('#profile-dialog').showModal();
  }

  function updateProfilePreview() {
    const f = $('#profile-form').elements;
    $('#profile-preview').src = avatarUrl(f.avatar.value);
  }

  async function submitProfile(e) {
    e.preventDefault();
    if (state.busy) return;
    const f = e.target.elements;
    const name = f.name.value.trim();
    const avatar = f.avatar.value;
    const editingId = state.editingProfileId;
    if (visibleUsers().some((u) => u.id !== editingId && u.name.toLowerCase() === name.toLowerCase())) {
      toast('Esiste già un profilo con questo nome.', 'error');
      return;
    }
    setBusy(true, 'Salvataggio profilo…');
    try {
      let createdId = null;
      state.users = await Storage.update(USERS_FILE, (list) => {
        if (editingId) {
          const i = list.findIndex((u) => u.id === editingId);
          if (i === -1) throw new Error('Questo profilo non esiste più.');
          list[i] = { ...list[i], name, avatar };
        } else {
          const id = uid().replace(/-/g, '').slice(0, 10);
          // il primo profilo in assoluto usa i file già esistenti (data/games.json, data/upcoming.json)
          const dir = list.length === 0 ? 'data' : `data/users/${id}`;
          list.push({ id, name, avatar, dir, createdAt: new Date().toISOString() });
          createdId = id;
        }
        return list;
      }, editingId ? `Modificato profilo: ${name}` : `Nuovo profilo: ${name}`);
      $('#profile-dialog').close();
      if (state.profile && state.profile.id === editingId) {
        state.profile = state.users.find((u) => u.id === editingId);
        updateProfileChip();
      }
      if (createdId && !state.manageProfiles) {
        toast(`Profilo “${name}” creato ✔`);
        selectProfile(createdId);
      } else {
        renderProfiles();
        toast('Profilo salvato ✔');
      }
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteProfile() {
    const user = visibleUsers().find((u) => u.id === state.editingProfileId);
    if (!user || state.busy) return;
    if (!confirm(`Eliminare il profilo “${user.name}”?\n\nIl profilo sparirà dal sito. I suoi giochi restano salvati nella repository GitHub e si possono recuperare.`)) return;
    setBusy(true, 'Eliminazione profilo…');
    try {
      // il profilo viene solo nascosto: i suoi file restano nella repository
      state.users = await Storage.update(USERS_FILE, (list) => list.map((u) => (u.id === user.id ? { ...u, deleted: true, deletedAt: new Date().toISOString() } : u)), `Eliminato profilo: ${user.name}`);
      $('#profile-dialog').close();
      if (state.profile && state.profile.id === user.id) {
        state.profile = null;
        try { sessionStorage.removeItem('tgl-profile'); } catch { /* ignore */ }
        updateProfileChip();
      }
      renderProfiles();
      toast(`Profilo “${user.name}” eliminato`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- IMPOSTAZIONI ----------
  function openLegal() {
    // segnalazioni: le "issue" della repository del sito (nessun indirizzo personale)
    const cfg = Storage.getConfig();
    const report = $('#legal-report');
    if (cfg.owner && cfg.repo) report.href = `https://github.com/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/issues/new`;
    else report.removeAttribute('href');
    $$('#legal-dialog details').forEach((d) => { d.open = false; });
    $('#legal-dialog').showModal();
  }

  // Il backup totale è visibile solo nel profilo Lukeson76 (controllo di interfaccia, non di sicurezza)
  const isBackupAdmin = () => Boolean(state.profile) && state.profile.name.trim().toLowerCase() === 'lukeson76';

  async function exportFullBackup() {
    if (state.busy) return;
    if (!isBackupAdmin()) return;
    const btn = $('#full-backup-btn');
    const status = $('#full-backup-status');
    btn.disabled = true;
    const warnings = [];
    try {
      const users = state.users.slice();
      const profiles = [];
      for (const u of users) {
        if (u.deleted) { profiles.push({ ...u, data: null }); continue; }
        const data = {};
        for (const k of ['games', 'upcoming', 'backlog', 'collection', 'consoles', 'goals', 'manga', 'books', 'books-wishlist',
          'movies', 'movies-watchlist', 'movies-owned', 'series', 'series-watchlist', 'tiers']) {
          status.textContent = `Leggo ${u.name}: ${k}…`;
          const r = await Storage.load(`${u.dir}/${k}.json`);
          if (r.source !== 'github') warnings.push(`${u.name}/${k}: letto dal sito, non da GitHub`);
          if (r.warning) warnings.push(`${u.name}/${k}: ${r.warning}`);
          data[k] = r.data;
        }
        profiles.push({ ...u, data });
      }
      const backup = {
        type: 'game-library-full-backup',
        exportedAt: new Date().toISOString(),
        exportedBy: state.profile.name,
        repository: (() => { const c = Storage.getConfig(); return `${c.owner}/${c.repo}@${c.branch}`; })(),
        profiles,
        likes: (await Storage.load('data/likes.json')).data,
      };
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `game-library-backup-totale-${todayISO()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      const games = profiles.reduce((n, p) => n + (p.data?.games.length || 0), 0);
      status.textContent = `Backup pronto: ${profiles.filter((p) => !p.deleted).length} profili, ${games} giochi.`
        + (warnings.length ? ` Attenzione: ${warnings.join('; ')}` : '');
    } catch (err) {
      status.textContent = `❌ ${err.message}`;
    } finally {
      btn.disabled = false;
    }
  }

  // ---------- SEZIONI ----------
  // icona della sezione, chiara e scura: css/style.css mostra quella del tema attivo
  const sectionIcon = (k, w) => ['', '-dark'].map((v) => `<img class="ic${v || '-light'}" src="assets/sections/${k}${v}.svg" alt="" width="${w}" height="${w}">`).join('');
  function renderSectionBar() {
    const bar = $('#section-bar');
    const enabled = state.profile ? enabledSections() : [];
    bar.hidden = enabled.length < 2 || document.body.dataset.view === 'profili';
    bar.style.setProperty('--n', enabled.length);
    bar.innerHTML = enabled.map((k) => `<a href="#${SECTION_INFO[k].hash}" class="sec${state.section === k ? ' active' : ''}" ${state.section === k ? 'aria-current="page"' : ''} title="${SECTION_INFO[k].label}">
      ${sectionIcon(k, 26)}<span>${SECTION_INFO[k].short}</span></a>`).join('');
  }

  function renderSectionsList() {
    const enabled = enabledSections();
    $('#sections-list').innerHTML = ALL_SECTIONS.map((k) => {
      const on = enabled.includes(k);
      const last = on && enabled.length === 1;
      return `<div class="section-row">
        ${sectionIcon(k, 34)}
        <div class="section-row-main"><strong>${SECTION_INFO[k].label}</strong><span class="muted small">${SECTION_INFO[k].desc}</span></div>
        <button type="button" class="switch" role="switch" aria-checked="${on}" data-section-toggle="${k}" aria-label="${SECTION_INFO[k].label}"
          ${last ? 'disabled title="Serve almeno una sezione accesa"' : ''}></button></div>`;
    }).join('');
  }

  async function toggleSection(key) {
    if (!state.profile || state.busy) return;
    if (!Storage.canWrite()) { toast('Per cambiare le sezioni serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    const enabled = enabledSections();
    const on = enabled.includes(key);
    if (on && enabled.length === 1) { toast('Serve almeno una sezione accesa.', 'error'); return; }
    const next = on ? enabled.filter((x) => x !== key) : ALL_SECTIONS.filter((x) => x === key || enabled.includes(x));
    const label = SECTION_INFO[key].label;
    setBusy(true);
    try {
      state.users = await Storage.update(USERS_FILE, (list) => list.map((u) => (u.id === state.profile.id ? { ...u, sections: next } : u)),
        `${on ? 'Sezione nascosta' : 'Sezione attivata'}: ${label} [${state.profile.name}]`);
      state.profile = state.users.find((u) => u.id === state.profile.id) || { ...state.profile, sections: next };
      if (!enabledSections().includes(state.section)) state.section = enabledSections()[0];
      renderSectionsList();
      route();
      toast(on ? `“${label}” nascosta: i dati restano salvati e tornano quando la riaccendi.` : `“${label}” attivata: la trovi nella barra in alto ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function fillSettings() {
    renderSectionsList();
    $('#full-backup-card').hidden = !isBackupAdmin();
    Backup.show();
    const cfg = Storage.getConfig();
    const f = $('#settings-form').elements;
    f.owner.value = cfg.owner || '';
    f.repo.value = cfg.repo || '';
    f.branch.value = cfg.branch || 'main';
    f.token.value = '';
    f.token.placeholder = cfg.token ? '•••••••• (token salvato — lascia vuoto per mantenerlo)' : 'github_pat_…';
  }

  async function saveSettings(e) {
    e.preventDefault();
    const f = e.target.elements;
    const old = Storage.getConfig();
    const cfg = {
      owner: f.owner.value.trim(),
      repo: f.repo.value.trim(),
      branch: f.branch.value.trim() || 'main',
      token: f.token.value.trim() || old.token || '',
    };
    const status = $('#settings-status');
    status.textContent = 'Verifica del collegamento…';
    try {
      const r = await Storage.testConnection(cfg);
      Storage.setConfig(cfg);
      status.textContent = r.note;
      await loadAll();
      fillSettings();
      toast('Impostazioni salvate ✔');
    } catch (err) {
      status.textContent = `❌ ${err.message}`;
    }
  }

  function exportBackup() {
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), games: state.games, upcoming: state.upcoming }, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const slug = (state.profile?.name || 'profilo').toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    a.download = `game-library-${slug}-${todayISO()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  async function importBackup(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      const games = Array.isArray(data) ? data : data.games;
      const upcoming = Array.isArray(data) ? null : data.upcoming;
      if (!Array.isArray(games)) throw new Error('File di backup non valido.');
      if (!confirm(`Il backup contiene ${games.length} giochi${upcoming ? ` e ${upcoming.length} uscite` : ''}. Sostituire i dati del profilo “${state.profile.name}”?`)) return;
      setBusy(true, 'Ripristino in corso…');
      const normalized = games.map((g) => ({ id: g.id || uid(), ...g }));
      state.games = await save('games', () => normalized, 'Ripristino backup giochi');
      if (Array.isArray(upcoming)) {
        const nu = upcoming.map((u) => ({ id: u.id || uid(), ...u }));
        state.upcoming = await save('upcoming', () => nu, 'Ripristino backup uscite');
      }
      renderAll();
      toast('Backup ripristinato ✔');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  // ---------- eventi ----------
  function bind() {
    window.addEventListener('hashchange', route);

    // opzioni stato
    const statusOpts = STATUSES.map((s) => `<option value="${s}">${STATUS_HINT[s]}</option>`).join('');
    $('#game-form').elements.status.innerHTML = `<option value="${PLAYING}">${STATUS_HINT[PLAYING]}</option>` + statusOpts
      + `<option value="${UNRATED}">${STATUS_HINT[UNRATED]}</option>`;
    $('#game-form').elements.status.addEventListener('change', updateScoreRequired);
    $$('[data-stats-tab]').forEach((b) => b.addEventListener('click', () => {
      state.statsTab = b.dataset.statsTab;
      try { localStorage.setItem('tgl-stats-tab', state.statsTab); } catch { /* ignore */ }
      renderStatsView();
    }));
    $('#recap-year').addEventListener('change', (e) => { state.recapYear = Number(e.target.value); renderRecap(); });
    const stepYear = (dir) => {
      const ys = recapYears(); const i = ys.indexOf(state.recapYear);
      const next = ys[i - dir];
      if (next) { state.recapYear = next; renderRecap(); }
    };
    $('#year-prev').addEventListener('click', () => stepYear(-1));
    $('#year-next').addEventListener('click', () => stepYear(1));
    $('#compare-with').addEventListener('change', (e) => { state.compareWith = e.target.value; renderCompare(); });
    $('#filter-status').insertAdjacentHTML('beforeend', STATUSES.map((s) => `<option value="${s}">${s}</option>`).join(''));

    document.addEventListener('click', (e) => {
      const goalEdit = e.target.closest('[data-goal-edit]');
      if (goalEdit) { state.goalDraft = null; openGoalDialog(goalEdit.dataset.goalEdit); return; }
      const goalYearBtn = e.target.closest('[data-goal-year]');
      if (goalYearBtn) { const [sec, y] = goalYearBtn.dataset.goalYear.split(':'); state.goalYear[sec] = +y; refreshGoals(); return; }
      const goalTog = e.target.closest('[data-goal-toggle]');
      if (goalTog) { const [sec, i] = goalTog.dataset.goalToggle.split(':'); goalToggle(sec, +i); return; }
      const goalMore = e.target.closest('[data-goal-more]');
      if (goalMore) { state.goalOpen = { ...(state.goalOpen || {}), [goalMore.dataset.goalMore]: !state.goalOpen?.[goalMore.dataset.goalMore] }; refreshGoals(); return; }
      if (state.goalDraft && e.target.closest('#goal-dialog')) {
        const dr = state.goalDraft;
        const add = e.target.closest('[data-goal-add]');
        if (add) { goalDraftFromForm(); dr.items.push({ title: add.dataset.goalAdd, cover: add.dataset.cover || '' }); openGoalDialog(dr.section, dr.year); return; }
        const del = e.target.closest('[data-goal-del]');
        if (del) { goalDraftFromForm(); dr.items.splice(+del.dataset.goalDel, 1); openGoalDialog(dr.section, dr.year); return; }
        if (e.target.closest('[data-goal-new]')) {
          const inp = $('#goal-form').elements.newTitle; const t = inp.value.trim();
          if (!t) { inp.focus(); return; }
          goalDraftFromForm();
          if (!dr.items.some((x) => goalNorm(x.title) === goalNorm(t))) dr.items.push({ title: t, cover: '' });
          openGoalDialog(dr.section, dr.year); setTimeout(() => $('#goal-form').elements.newTitle.focus(), 30); return;
        }
        if (e.target.closest('[data-goal-clear]')) { goalDraftFromForm(); dr.number = null; dr.items = []; openGoalDialog(dr.section, dr.year); return; }
      }
      const secToggle = e.target.closest('[data-section-toggle]');
      if (secToggle) { toggleSection(secToggle.dataset.sectionToggle); return; }
      const act = e.target.closest('[data-action]');
      if (act) {
        const { action, id } = act.dataset;
        if (action === 'add-profile') openProfileForm();
        if (action === 'open-legal') openLegal();
        if (action === 'add-game') openGameForm();
        if (action === 'add-upcoming') { closeFabMenu(); openUpcomingForm(); }
        if (action === 'add-backlog') { closeFabMenu(); openBacklogForm(); }
        if (action === 'edit-backlog') openBacklogForm(state.backlog.find((b) => b.id === id));
        if (action === 'play-backlog') startPlayingFromBacklog(id);
        if (action === 'finish-playing') finishPlaying(id);
        if (action === 'pick-game') openPickGames();
        if (action === 'back-to-backlog') backToBacklog(id);
        if (action === 'hours-playing') updatePlayingHours(id);
        if (action === 'compare-to-backlog') addToBacklogFromCompare(id);
        if (action === 'cycle-owned') cycleOwned(act.dataset.kind, id);
        if (action === 'add-collection') { if (state.collSection === 'hardware') openHwForm(); else openCollectionForm(); }
        if (action === 'start-backlog') {
          const b = state.backlog.find((x) => x.id === id);
          state.pendingBacklogToRemove = id;
          openGameForm(null, { title: b.title, cover: b.cover, console: b.console, developer: b.developer, genre: b.genre, franchise: b.franchise,
            releaseYear: b.releaseYear, hours: b.hours, review: b.started ? b.notes : '', playedYear: new Date().getFullYear(), status: 'Completato' });
        }
        if (action === 'edit-upcoming') openUpcomingForm(state.upcoming.find((u) => u.id === id));
        if (action === 'promote') {
          const u = state.upcoming.find((x) => x.id === id);
          state.pendingUpcomingToRemove = id;
          openGameForm(null, { title: u.title, cover: u.cover, console: u.console, releaseYear: u.releaseYear, playedYear: new Date().getFullYear(), status: 'Completato' });
        }
        if (action === 'rel-apply') applyRelChange(id);
        if (action === 'rel-skip') applyRelChange(id, true);
        if (action === 'week-play') upcomingOut(id, true);
        if (action === 'week-backlog') upcomingOut(id, false);
        return;
      }
      const sc = e.target.closest('[data-scroll]');
      if (sc) state.scrollTo = sc.dataset.scroll;
      const pick = e.target.closest('[data-pick]');
      if (pick) { applyLookup(pick.dataset.kind, Number(pick.dataset.pick)); return; }
      const lk = e.target.closest('[data-lookup]');
      if (lk) { runLookup(lk.dataset.lookup); return; }
      const lkClose = e.target.closest('[data-lookup-close]');
      if (lkClose) { lookupState[lkClose.dataset.lookupClose].seq++; $(`#${lkClose.dataset.lookupClose}-lookup`).hidden = true; return; }
      const hwItem = e.target.closest('[data-hw-id]');
      if (hwItem) { openHwDetail(hwItem.dataset.hwId); return; }
      const hwPick = e.target.closest('[data-hw-pick]');
      if (hwPick) { setHwImage(hwPick.dataset.hwPick); $('#hw-image-results').hidden = true; return; }
      const secTab = e.target.closest('[data-coll-section]');
      if (secTab) {
        state.collSection = secTab.dataset.collSection;
        try { localStorage.setItem('tgl-coll-section', state.collSection); } catch { /* ignore */ }
        renderCollection();
        return;
      }
      const collItem = e.target.closest('[data-coll-id]');
      if (collItem) { openCollDetail(collItem.dataset.collId); return; }
      const valItem = e.target.closest('[data-value-id]');
      if (valItem) { state.valueQueue = null; openValue(valItem.dataset.valueId); return; }
      const valFilter = e.target.closest('[data-values-filter]');
      if (valFilter) { state.valuesFilter = valFilter.dataset.valuesFilter; renderValues(); return; }
      if (e.target.closest('[data-values-queue]')) {
        const todo = state.collection.filter((x) => isPhysical(x) && valueStatus(x) !== 'ok')
          .sort((a, b) => (hasValue(a) - hasValue(b)) || collator.compare(a.title, b.title));
        state.valueQueue = todo.map((x) => x.id);
        if (todo.length) openValue(todo[0].id);
        return;
      }
      if (e.target.closest('[data-value-skip]')) { nextValue(); return; }
      const copyBtn = e.target.closest('[data-copy-title]');
      if (copyBtn) {
        const text = $('#copy-text').textContent;
        const done = () => { copyBtn.textContent = 'Copiato ✓'; setTimeout(() => { copyBtn.textContent = 'Copia'; }, 1600); };
        const fallback = () => { const r = document.createRange(); r.selectNodeContents($('#copy-text')); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); try { document.execCommand('copy'); done(); } catch { toast('Tieni premuto sul nome per copiarlo', 'info'); } };
        if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
        return;
      }
      const fmtTab = e.target.closest('[data-coll-format]');
      if (fmtTab) { state.collFormat = fmtTab.dataset.collFormat; renderCollection(); return; }
      const collTab = e.target.closest('[data-coll-tab]');
      if (collTab) { setCollTab(collTab.dataset.collTab); return; }
      const pickConsole = e.target.closest('[data-pick-console]');
      if (pickConsole) { $('#collection-form').elements.console.value = pickConsole.dataset.pickConsole; renderConsoleChips(); return; }
      const impFmt = e.target.closest('[data-import-fmt]');
      if (impFmt) { state.importSel.set(impFmt.dataset.importId, impFmt.dataset.importFmt); renderImport(); return; }
      const impCons = e.target.closest('[data-import-console]');
      if (impCons) { state.importConsole = impCons.dataset.importConsole; renderImport(); return; }
      const relAdd = e.target.closest('[data-rel-add]');
      if (relAdd) { addRelease(Number(relAdd.dataset.relAdd)); return; }
      const relFilter = e.target.closest('[data-rel-filter]');
      if (relFilter) { state.rel.filter = relFilter.dataset.relFilter; renderReleases(); return; }
      if (e.target.closest('[data-rel-retry]')) { state.rel.error = null; loadReleases(true); renderReleases(); return; }
      const relOpen = e.target.closest('[data-rel]');
      if (relOpen) { openRelease(Number(relOpen.dataset.rel)); return; }
      const rankSort = e.target.closest('[data-rank-sort]');
      if (rankSort) { setSort(rankSort.dataset.rankSort, true); return; }
      const rankStatus = e.target.closest('[data-rank-status]');
      if (rankStatus) { state.statusFilter = rankStatus.dataset.rankStatus; $('#filter-status').value = state.statusFilter; renderRanking(); return; }
      if (e.target.closest('[data-rank-fav]')) { state.favOnly = !state.favOnly; renderRanking(); return; }
      const rankView = e.target.closest('[data-rank-view]');
      if (rankView) {
        state.rankView = rankView.dataset.rankView;
        try { localStorage.setItem('tgl-rank-view', state.rankView); } catch { /* ignore */ }
        renderRanking();
        return;
      }
      const bandBtn = e.target.closest('.band-more[data-band], .band-less[data-band]');
      if (bandBtn) {
        const n = bandBtn.dataset.band;
        if (state.bandsOpen.has(n)) state.bandsOpen.delete(n); else state.bandsOpen.add(n);
        renderRanking();
        return;
      }
      const quick = e.target.closest('[data-detail-act]');
      if (quick) { detailAction(quick.dataset.detailAct); return; }
      const favBtn = e.target.closest('[data-fav]');
      if (favBtn) { toggleFavorite(favBtn.dataset.fav); return; }
      const row = e.target.closest('.clickable[data-id]');
      if (row) openDetail(row.dataset.id);
      if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
    });

    // chiudi cliccando fuori dal dialog
    // (solo se anche la pressione è iniziata fuori: selezionando un testo col mouse si può finire fuori senza volerlo)
    let pressed = null;
    document.addEventListener('pointerdown', (e) => { pressed = e.target; }, true);
    $$('dialog').forEach((d) => {
      d.addEventListener('click', (e) => { if (e.target === d && pressed === d) d.close(); });
    });
    $('#game-dialog').addEventListener('close', () => {
      if (!state.busy) { state.pendingUpcomingToRemove = null; state.pendingBacklogToRemove = null; }
    });

    ['game', 'upcoming', 'backlog', 'collection'].forEach((kind) => {
      const f = formOf(kind);
      f.elements.title.addEventListener('input', () => scheduleLookup(kind));
      f.elements.title.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') { e.preventDefault(); clearTimeout(lookupState[kind].timer); runLookup(kind); }
      });
      f.elements.cover.addEventListener('input', () => updateCoverPreview(kind));
    });
    // immagine non raggiungibile -> riquadro con le iniziali
    document.addEventListener('error', (e) => {
      const img = e.target;
      if (img.tagName === 'IMG' && img.classList.contains('hw-img')) {
        const span = document.createElement('span');
        span.className = img.className + ' ph';
        span.innerHTML = CONSOLE_ICON;
        img.replaceWith(span);
        return;
      }
      if (img.tagName === 'IMG' && img.classList.contains('shelf-cover')) {
        const span = document.createElement('span');
        span.className = 'shelf-cover ph';
        span.style.cssText = img.style.cssText;
        span.textContent = img.dataset.shelfTitle || '';
        img.replaceWith(span);
        return;
      }
      if (img.tagName === 'IMG' && img.closest('.csl-covers')) { img.remove(); return; }
      if (img.tagName === 'IMG' && img.classList.contains('cover')) {
        const span = document.createElement('span');
        const t = img.dataset.t || '';
        span.className = `${img.className} ph ph-${phTone(t)}`;
        span.dataset.cover = `${img.className}|${img.getAttribute('src')}`; // ridisegnando la pagina si riusa (Media), senza riprovare ogni volta
        if (t) span.innerHTML = phInner(t); else span.textContent = img.dataset.ph || '?';
        img.replaceWith(span);
      }
    }, true);
    $('#fill-covers-btn').addEventListener('click', fillMissingCovers);
    $('#profile-grid').addEventListener('click', (e) => {
      const tile = e.target.closest('[data-profile]');
      if (!tile) return;
      if (state.manageProfiles) openProfileForm(visibleUsers().find((u) => u.id === tile.dataset.profile));
      else selectProfile(tile.dataset.profile);
    });
    $('#splash').addEventListener('click', showSplash);
    $('#value-dialog').addEventListener('submit', submitValue);
    $('#value-dialog').addEventListener('close', () => { state.valueQueue = null; });
    $('#goal-dialog').addEventListener('submit', submitGoalDialog);
    $('#goal-dialog').addEventListener('change', (e) => {
      if (e.target.name !== 'year' || !state.goalDraft) return;
      goalDraftFromForm();
      const dr = state.goalDraft;
      const stored = JSON.stringify({ n: goalNumber(dr.section, dr.year), l: goalList(dr.section, dr.year) });
      if (JSON.stringify({ n: dr.number, l: dr.items }) !== stored
        && !confirm(`Le modifiche agli obiettivi del ${dr.year} non sono salvate. Cambiare anno e perderle?`)) { e.target.value = String(dr.year); return; }
      const sec = dr.section; state.goalDraft = null; openGoalDialog(sec, +e.target.value);
    });
    $('#goal-dialog').addEventListener('input', (e) => {
      if (!e.target.classList.contains('goal-cand-search')) return;
      const q = goalNorm(e.target.value);
      $$('#goal-dialog .goal-cand').forEach((b) => { b.hidden = Boolean(q) && !b.dataset.q.includes(q); });
    });
    $('#goal-dialog').addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.name === 'newTitle') { e.preventDefault(); $('[data-goal-new]')?.click(); } });
    $('#goal-dialog').addEventListener('close', () => { state.goalDraft = null; });
    $('#manage-profiles').addEventListener('click', () => { state.manageProfiles = !state.manageProfiles; renderProfiles(); });
    $('#profile-form').addEventListener('submit', submitProfile);
    $('#profile-form').addEventListener('change', (e) => { if (e.target.name === 'avatar') updateProfilePreview(); });
    $('#profile-delete').addEventListener('click', deleteProfile);
    $('#fab').addEventListener('click', (e) => {
      e.stopPropagation();
      if (document.body.dataset.view === 'media') { Media.openAdd(); return; }
      if (document.body.dataset.view === 'uscite') { $('#fab-menu').hidden = !$('#fab-menu').hidden; return; }
      if (document.body.dataset.view === 'collezione') { if (state.collSection === 'hardware' && !state.collConsole) openHwForm(); else openCollectionForm(); return; }
      openGameForm();
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#fab-menu')) closeFabMenu(); });
    $$('input[name="releaseMode"]').forEach((r) => r.addEventListener('change', () => {
      setReleaseMode(r.value);
      const f = $('#upcoming-form').elements;
      if (r.value === 'year' && !f.releaseYear.value) f.releaseYear.value = f.releaseDate.value ? f.releaseDate.value.slice(0, 4) : new Date().getFullYear() + 1;
    }));
    $('#backlog-form').addEventListener('submit', submitBacklog);
    $('#collection-form').addEventListener('submit', submitCollection);
    $('#hw-form').addEventListener('submit', submitHw);
    $('#hw-delete').addEventListener('click', () => deleteHw(state.editingHwId, '#hw-dialog'));
    $('#hw-detail-delete').addEventListener('click', () => deleteHw(state.hwDetailId, '#hw-detail-dialog'));
    $('#hw-detail-edit').addEventListener('click', () => {
      const it = state.hardware.find((x) => x.id === state.hwDetailId);
      $('#hw-detail-dialog').close();
      if (it) openHwForm(it);
    });
    $('#hw-photo').addEventListener('change', onHwPhoto);
    $('#hw-image-search').addEventListener('click', searchHwImages);
    $('#hw-image-remove').addEventListener('click', () => setHwImage(''));
    $('#hw-form').elements.image.addEventListener('input', (e) => { state.hwPhoto = null; renderHwPreview(e.target.value.trim()); });
    ['game', 'upcoming', 'backlog', 'collection', 'hw'].forEach((id) => {
      const field = $(`#${id}-form`).elements[id === 'hw' ? 'name' : 'console'];
      field.addEventListener('change', () => { field.value = fixConsole(field.value); });
    });
    $('#collection-form').elements.console.addEventListener('input', renderConsoleChips);
    $('#collection-delete').addEventListener('click', () => deleteCollectionItem(state.editingCollId, '#collection-dialog'));
    $('#coll-detail-delete').addEventListener('click', () => deleteCollectionItem(state.collDetailId, '#coll-detail-dialog'));
    $('#coll-detail-edit').addEventListener('click', () => {
      const it = state.collection.find((x) => x.id === state.collDetailId);
      $('#coll-detail-dialog').close();
      if (it) openCollectionForm(it);
    });
    $('#coll-search').addEventListener('input', (e) => { state.collSearch = e.target.value; renderCollection(); });
    $('#coll-sort').addEventListener('change', (e) => {
      if (state.collConsole === SHELF) state.shelfSort = e.target.value; else state.collSort = e.target.value;
      renderCollection();
    });
    $('#coll-view-grid').addEventListener('click', () => { state.collView = 'grid'; saveCollView(); renderCollection(); });
    $('#coll-view-list').addEventListener('click', () => { state.collView = 'list'; saveCollView(); renderCollection(); });
    $('#import-search').addEventListener('input', (e) => { state.importSearch = e.target.value; renderImport(); });
    $('#import-list').addEventListener('change', (e) => {
      const cb = e.target.closest('[data-import-check]');
      if (!cb) return;
      if (cb.checked) state.importSel.set(cb.dataset.importCheck, 'physical'); else state.importSel.delete(cb.dataset.importCheck);
      renderImport();
    });
    $('#import-all').addEventListener('click', () => {
      importCandidates().filter((x) => !x.already).forEach((x) => { if (!state.importSel.has(x.g.id)) state.importSel.set(x.g.id, 'physical'); });
      renderImport();
    });
    $('#import-submit').addEventListener('click', submitImport);
    $$('#format-dialog [data-format]').forEach((b) => b.addEventListener('click', () => {
      $('#format-dialog').dataset.choice = b.dataset.format;
      $('#format-dialog').close();
    }));
    $('#backlog-delete').addEventListener('click', deleteBacklog);
    $('#backlog-form').elements.title.addEventListener('input', updateHltbLink);
    $('#backlog-owned').addEventListener('change', (e) => { state.backlogOwned = e.target.value; renderBacklog(); });
    $('#backlog-sort').addEventListener('change', (e) => {
      state.backlogSort = e.target.value;
      try { localStorage.setItem('tgl-backlog-sort', state.backlogSort); } catch { /* ignore */ }
      renderBacklog();
    });
    // quando riapri l'app dal telefono, ricarica i dati (magari li hai cambiati dal PC)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') checkForUpdate();
      if (document.visibilityState === 'visible' && Date.now() - lastLoad > 30000
        && !state.busy && !pendingSaves.size && !document.querySelector('dialog[open]')) { loadAll(); Media.refresh(); Tiers.refresh(); Diary.home(); }
    });

    $('#game-form').addEventListener('submit', submitGame);
    $('#upcoming-form').addEventListener('submit', submitUpcoming);
    $('#upcoming-delete').addEventListener('click', deleteUpcoming);
    $('#detail-delete').addEventListener('click', deleteGame);
    $('#detail-edit').addEventListener('click', () => {
      const g = state.games.find((x) => x.id === state.detailId);
      $('#detail-dialog').close();
      openGameForm(g);
    });

    $('#search').addEventListener('input', (e) => { state.search = e.target.value; renderRanking(); });
    $('#filter-status').addEventListener('change', (e) => { state.statusFilter = e.target.value; renderRanking(); });
    $('#fav-filter').addEventListener('click', () => { state.favOnly = !state.favOnly; renderRanking(); });
    $('#sort-key').addEventListener('change', (e) => setSort(e.target.value, false));
    $('#sort-dir').addEventListener('click', () => setSort(state.sortKey, true));
    $$('.ranking th[data-sort]').forEach((th) => th.addEventListener('click', () => setSort(th.dataset.sort)));

    $('#settings-form').addEventListener('submit', saveSettings);
    $('#settings-clear-token').addEventListener('click', () => {
      Storage.clearToken();
      fillSettings();
      updateBanner(null, 'github');
      $('#settings-status').textContent = 'Token rimosso da questo browser.';
    });
    Backup.bind();
    $('#export-btn').addEventListener('click', exportBackup);
    $('#full-backup-btn').addEventListener('click', exportFullBackup);
    $('#import-file').addEventListener('change', importBackup);

    setupChartHover();
  }

  function closeFabMenu() { $('#fab-menu').hidden = true; }
  function saveCollView() { try { localStorage.setItem('tgl-coll-view', state.collView); } catch { /* ignore */ } }

  // ---------- aggiornamenti del sito ----------
  // Se su GitHub è stata pubblicata una versione nuova, ricarica la pagina per scaricare i file nuovi
  // (i browser tengono in memoria i file del sito e altrimenti continuerebbero a usare quelli vecchi).
  const APP_VERSION = document.querySelector('meta[name="app-version"]')?.content || 'dev';
  async function checkForUpdate() {
    if (APP_VERSION === 'dev') return;
    try {
      const res = await fetch(`version.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const { version } = await res.json();
      if (!version || version === APP_VERSION) return;
      let already = null;
      try { already = sessionStorage.getItem('tgl-reloaded-for'); } catch { /* ignore */ }
      if (already === version) return; // evita ricaricamenti a ripetizione
      if (state.busy || pendingSaves.size || document.querySelector('dialog[open]')) return; // non interrompere un salvataggio o un modulo aperto
      try { sessionStorage.setItem('tgl-reloaded-for', version); } catch { /* ignore */ }
      location.reload();
    } catch { /* offline: riprova più tardi */ }
  }

  // ---------- X per cancellare il testo nei campi ----------
  const CLEARABLE = 'input:not([type]), input[type="text"], input[type="search"], input[type="url"], input[type="number"], textarea';
  function setupClearButtons(root = document) {
    $$(CLEARABLE, root).forEach((el) => {
      if (el.closest('.clear-wrap')) return;
      // il pulsante si nasconde da solo quando il campo è vuoto (:placeholder-shown), anche se il valore cambia via codice
      if (!el.hasAttribute('placeholder')) el.setAttribute('placeholder', ' ');
      const wrap = document.createElement('span');
      wrap.className = `clear-wrap${el.tagName === 'TEXTAREA' ? ' is-area' : ''}`;
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'clear-btn';
      btn.tabIndex = -1;
      btn.setAttribute('aria-label', 'Cancella il testo');
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
      // pointerdown senza perdere il focus: su iPhone la tastiera resta aperta
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        el.value = '';
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.focus();
      });
      wrap.appendChild(btn);
    });
  }


  // ---------- USCITE DA IGDB ----------
  // Il file igdb-data/releases.json è scritto ogni notte da .github/workflows/igdb-releases.yml (tools/igdb_releases.py).
  // Si legge da raw.githubusercontent.com: nessuna chiave nel sito. Fonte sempre indicata, ogni gioco rimanda a IGDB.
  const REL_PLATFORMS = ['PS5', 'PC', 'Xbox Series', 'Switch 2', 'Switch', 'PS4', 'Xbox One'];
  state.rel = { data: null, error: null, loading: false, filter: null, at: 0, q: '' };
  const relNorm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[’']/g, '');
  const relCover = (id, size) => (id ? `https://images.igdb.com/igdb/image/upload/t_${size}/${encodeURIComponent(id)}.jpg` : '');
  const relDate = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmtMonth = new Intl.DateTimeFormat('it-IT', { month: 'long', year: 'numeric' });
  const fmtWeekday = new Intl.DateTimeFormat('it-IT', { weekday: 'short' });
  const fmtShort = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
  const fmtK = (n) => (n >= 1000 ? `${fmt1.format(n / 1000)}k` : String(n));

  // console del profilo (dai giochi e dalla collezione) con i nomi di IGDB
  function platformOf(name) {
    const n = (name || '').toLowerCase();
    if (/ps5|playstation ?5/.test(n)) return 'PS5';
    if (/ps4|playstation ?4/.test(n)) return 'PS4';
    if (/xbox series|series [xs]/.test(n)) return 'Xbox Series';
    if (/xbox one/.test(n)) return 'Xbox One';
    if (/switch ?2/.test(n)) return 'Switch 2';
    if (/switch/.test(n)) return 'Switch';
    if (/\bpc\b|steam|windows|epic/.test(n)) return 'PC';
    return null;
  }
  function myPlatforms() {
    const set = new Set([...state.games, ...state.collection].map((x) => platformOf(x.console)).filter(Boolean));
    return REL_PLATFORMS.filter((p) => set.has(p));
  }
  // Date non precise: per "Jan 2027", "Q2 2027" o "2027" IGDB mette comunque un giorno (il primo del mese o l'ultimo del periodo).
  // Qui quel giorno finto si toglie: restano y (anno), mo (mese, se si sa), w (testo) e ph (il giorno finto, per riconoscerlo nelle uscite già salvate).
  const REL_QUARTERS = ['gen–mar', 'apr–giu', 'lug–set', 'ott–dic'];
  function relFuzzy(iso, h) {
    const y = Number(iso.slice(0, 4)); const mo = Number(iso.slice(5, 7));
    if (/^Q[1-4] \d{4}$/.test(h)) return { d: null, y, mo: null, q: Number(h[1]), w: `${REL_QUARTERS[h[1] - 1]} ${y}`, ph: iso };
    if (/^[A-Za-z]{3,} \d{4}$/.test(h)) return { d: null, y, mo, q: null, w: fmtMonth.format(relDate(iso)), ph: iso };
    return { d: null, y, mo: null, q: null, w: String(y), ph: iso };
  }
  const relExact = (h) => /^[A-Za-z]{3,} \d{1,2}, \d{4}$/.test(h);
  function relClean(g) {
    const today = todayISO(); const thisYear = new Date().getFullYear();
    const dates = g.dates.map((x) => ({ ...x, ...(x.d && !relExact(x.h) ? relFuzzy(x.d, x.h) : { y: x.d ? Number(x.d.slice(0, 4)) : null }) }));
    let when = { d: g.d, y: g.d ? Number(g.d.slice(0, 4)) : null, mo: null, q: null, w: '', ph: null };
    if (g.d) {
      const raw = g.dates.filter((x) => x.d === g.d);
      if (raw.length) { if (!raw.some((x) => relExact(x.h))) when = relFuzzy(g.d, raw[0].h); }
      else if (/-12-31$/.test(g.d)) when = relFuzzy(g.d, '');
      else if (/-(03-31|06-30|09-30)$/.test(g.d)) when = relFuzzy(g.d, `Q${Number(g.d.slice(5, 7)) / 3} ${g.d.slice(0, 4)}`);
    } else {
      // IGDB non ha la data generale: la prima delle console, se non è passata
      const next = dates.filter((x) => (x.d ? x.d >= today : x.y >= thisYear)).sort((a, b) => (a.d || a.ph).localeCompare(b.d || b.ph))[0];
      if (next) when = { d: next.d, y: next.y, mo: next.mo ?? null, q: next.q ?? null, w: next.w || '', ph: next.ph || null };
      else if (g.y >= thisYear) when = { ...when, y: g.y, w: String(g.y) };
    }
    // date già passate di un gioco che deve ancora uscire (prove, accesso anticipato): vale la data generale
    return { ...g, ...when, dates: dates.map((x) => (x.d && x.d < today && !(g.d && g.d < today) ? { p: x.p, h: '', ...when } : x)) };
  }
  // chiave per l'ordine: i giochi con solo il mese in fondo al mese, quelli con trimestre o anno in fondo all'anno
  const relKey = (g) => g.d || (g.mo ? `${g.y}-${String(g.mo).padStart(2, '0')}-99` : g.y ? `${g.y}-99-${g.q || 9}` : '9999');

  const relInMine = (g) => state.upcoming.some((u) => u.igdbId === g.id || sameGameKey(u.title) === sameGameKey(g.t));

  async function loadReleases(force = false) {
    if (state.rel.loading || (!force && state.rel.data && Date.now() - state.rel.at < 30 * 60000)) return;
    const cfg = Storage.getConfig();
    if (!cfg.owner || !cfg.repo) { state.rel.error = 'config'; renderReleases(); return; }
    state.rel.loading = true;
    try {
      const url = `https://raw.githubusercontent.com/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/igdb-data/releases.json`;
      const res = await fetch(`${url}?t=${Math.floor(Date.now() / 600000)}`);
      if (res.status === 404) throw Object.assign(new Error('missing'), { code: 'missing' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!Array.isArray(data.games)) throw new Error('formato');
      data.games = data.games.map(relClean);
      state.rel.data = data; state.rel.error = null; state.rel.at = Date.now();
    } catch (err) {
      state.rel.error = err.code === 'missing' ? 'missing' : 'network';
    } finally {
      state.rel.loading = false;
      renderReleases();
      // le date di IGDB servono anche alle tue uscite e alla Home
      renderUpcoming();
      renderHomeLists();
    }
  }

  async function loadCovers() {
    const cfg = Storage.getConfig();
    if (!cfg.owner || !cfg.repo) return;
    try {
      const url = `https://raw.githubusercontent.com/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/igdb-data/covers.json`;
      const res = await fetch(`${url}?t=${Math.floor(Date.now() / 600000)}`);
      if (!res.ok) return;
      const data = await res.json();
      if (!data || typeof data.covers !== 'object' || !data.covers) return;
      state.igdbCovers = data.covers;
      if (Object.keys(data.covers).length) renderAll();
    } catch { /* senza covers.json restano le iniziali */ }
  }

  // ---------- LE MIE USCITE CONFRONTATE CON IGDB ----------
  // un'uscita salvata si ritrova su IGDB per id (se aggiunta dalla pagina Uscite) o per titolo
  function relFind(u) {
    const games = state.rel.data?.games;
    if (!games) return null;
    if (u.igdbId) { const g = games.find((x) => x.id === u.igdbId); if (g) return g; }
    const k = sameGameKey(u.title);
    return games.find((x) => sameGameKey(x.t) === k) || null;
  }
  // data su IGDB per la console dell'uscita (se IGDB non ha quella console, la prima uscita)
  function relWhen(g, u) {
    const plat = platformOf(u.console);
    const pd = plat && g.dates.find((x) => x.p === plat);
    const x = pd || g;
    return { date: x.d || '', year: x.y || null, ph: x.ph || null };
  }
  const upKey = (x) => x.releaseDate || `${x.releaseYear || 9999}-99-99`;
  // cambio di data rispetto a IGDB, o null. Con il solo anno su IGDB conta solo un rinvio all'anno dopo.
  function relChange(u) {
    if (isReleased(u)) return null;
    const g = relFind(u);
    if (!g) return null;
    const w = relWhen(g, u);
    let changed = false;
    if (w.date) changed = w.date !== u.releaseDate;
    else if (w.ph && w.ph === u.releaseDate) changed = true; // salvata con il giorno finto di IGDB: si sa solo l'anno
    else if (w.year) changed = u.releaseDate ? Number(u.releaseDate.slice(0, 4)) < w.year : u.releaseYear !== w.year;
    if (!changed) return null;
    const sig = w.date || String(w.year);
    if (u.igdbSkip === sig) return null;
    const next = { releaseDate: w.date, releaseYear: w.year };
    const kind = !w.date && u.releaseDate === w.ph ? 'Giorno da annunciare' : !u.releaseDate && (!u.releaseYear || (w.date && w.year === u.releaseYear)) ? 'Data annunciata' : upKey(next) > upKey(u) ? 'Rinviato' : 'Anticipato';
    return { u, g, ...w, sig, kind, next };
  }

  async function applyRelChange(id, skip = false) {
    const u = state.upcoming.find((x) => x.id === id);
    const c = u && relChange(u);
    if (!c || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    setBusy(true, skip ? 'Salvataggio in corso…' : 'Aggiorno la data…');
    try {
      const patch = skip ? { igdbId: c.g.id, igdbSkip: c.sig } : { releaseDate: c.date, releaseYear: c.year, igdbId: c.g.id, igdbSkip: undefined };
      state.upcoming = await save('upcoming', (list) => list.map((x) => (x.id === id ? { ...x, ...patch } : x)),
        `${skip ? 'Ignorata la nuova data' : 'Data aggiornata da IGDB'}: ${u.title}`);
      renderAll();
      toast(skip ? 'Ok, tengo la tua data' : `Nuova data per “${u.title}”: ${releaseLabel(c.next, true)} ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function renderRelChanges() {
    const box = $('#upcoming-changes');
    if (!box) return [];
    const changes = sortedUpcoming().map(relChange).filter(Boolean);
    box.innerHTML = changes.length ? `<div class="card rel-changes">
      <div class="card-head"><h2>${changes.length === 1 ? 'Una data è cambiata' : `${changes.length} date sono cambiate`}</h2></div>
      <ul class="rc-list">${changes.map((c) => `<li class="rc-row">
        ${coverHTML(c.u.cover, c.u.title, 'sm')}
        <span class="rc-main"><span class="rc-kind">${esc(c.kind)}</span><span class="rc-t">${esc(c.u.title)}</span>
          <span class="rc-when">${c.u.releaseDate || c.u.releaseYear ? `<s>${esc(releaseLabel(c.u, true))}</s> → ` : ''}<strong>${esc(releaseLabel(c.next, true))}</strong>${platformOf(c.u.console) ? ` <span class="muted">su ${esc(platformOf(c.u.console))}</span>` : ''}</span></span>
        <span class="rc-act"><button type="button" class="btn small primary" data-action="rel-apply" data-id="${esc(c.u.id)}">Aggiorna</button>
          <button type="button" class="btn ghost small" data-action="rel-skip" data-id="${esc(c.u.id)}">Ignora</button></span>
      </li>`).join('')}</ul>
      <p class="muted small rc-src">Date da <a href="https://www.igdb.com" target="_blank" rel="noopener">IGDB.com</a>, controllate ogni notte.</p>
    </div>` : '';
    return changes;
  }

  // ---------- HOME: "Il tuo anno è pronto" a dicembre (anno in corso) e a gennaio (anno appena finito) ----------
  function renderRecapPromo() {
    const card = $('#recap-promo');
    if (!card) return;
    const now = new Date();
    const forced = new URLSearchParams(location.search).has('riepilogo');
    const Y = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
    card.hidden = !state.profile || !(forced || now.getMonth() === 11 || now.getMonth() === 0);
    if (card.hidden) return;
    card.dataset.recapYear = Y;
    $('#recap-promo-title').textContent = `Il tuo ${Y} è pronto`;
    const n = rankedPool().filter((g) => g.playedYear === Y).length + state.games.filter((g) => isPlaying(g) && g.playedYear === Y).length;
    $('#recap-promo-sub').textContent = n ? `${n} ${n === 1 ? 'gioco' : 'giochi'} e tutte le tue sezioni, in poche schermate.` : 'Tutte le tue sezioni, in poche schermate.';
  }

  // ---------- HOME: esce questa settimana / appena uscito ----------
  const fmtWeekLong = new Intl.DateTimeFormat('it-IT', { weekday: 'long', day: 'numeric', month: 'short' });
  function renderWeek() {
    const card = $('#week-card');
    if (!card) return;
    const items = sortedUpcoming().filter((u) => u.releaseDate && daysUntil(u.releaseDate) <= 7 && daysUntil(u.releaseDate) >= -14);
    card.hidden = items.length === 0;
    if (!items.length) return;
    const out = items.filter((u) => daysUntil(u.releaseDate) <= 0).length;
    $('#week-title').textContent = out === 0 ? 'Esce questa settimana' : out === items.length ? (out === 1 ? 'Appena uscito' : 'Appena usciti') : 'Uscite di questi giorni';
    $('#week-list').innerHTML = items.map((u) => {
      const n = daysUntil(u.releaseDate);
      const when = n > 1 ? `${cap(fmtWeekLong.format(relDate(u.releaseDate)))} · tra ${n} giorni` : n === 1 ? 'Domani' : n === 0 ? 'Esce oggi' : n === -1 ? 'Uscito ieri' : `Uscito ${-n} giorni fa`;
      return `<div class="week-row${n <= 0 ? ' out' : ''}">
        <button type="button" class="week-cov" data-action="edit-upcoming" data-id="${esc(u.id)}" aria-label="Modifica ${esc(u.title)}">${coverHTML(u.cover, u.title, 'md')}</button>
        <div class="week-main"><span class="week-when">${esc(when)}</span><span class="week-t">${esc(u.title)}</span>
          ${u.console ? `<span class="week-s">${esc(u.console)}</span>` : ''}
          <div class="week-act">${n <= 0
            ? `<button type="button" class="btn small primary" data-action="week-play" data-id="${esc(u.id)}">▶ Inizia a giocarlo</button><button type="button" class="btn small" data-action="week-backlog" data-id="${esc(u.id)}">Mettilo nel backlog</button>`
            : ownedBadge(u, 'upcoming')}</div></div>
      </div>`;
    }).join('');
  }

  // un gioco uscito lascia le uscite e va tra i giochi in corso o nel backlog
  async function upcomingOut(id, play) {
    const u = state.upcoming.find((x) => x.id === id);
    if (!u || state.busy) return;
    if (!Storage.canWrite()) { toast('Per salvare serve il token GitHub (⚙ Impostazioni).', 'error'); return; }
    setBusy(true, play ? 'Lo metto tra i giochi in corso…' : 'Lo metto nel backlog…');
    try {
      const now = new Date().toISOString();
      if (play) {
        const game = {
          id: uid(), title: u.title, cover: u.cover || '', developer: '', genre: '', franchise: '', console: u.console || '',
          score: null, hours: null, status: PLAYING, releaseYear: u.releaseYear ?? null, playedYear: new Date().getFullYear(),
          review: '', startedAt: todayISO(), createdAt: now, updatedAt: now,
        };
        state.games = await save('games', (list) => { list.push(game); return list; }, `Iniziato: ${u.title}`);
      } else {
        const item = {
          id: uid(), title: u.title, cover: u.cover || '', console: u.console || '', notes: u.notes || '',
          owned: !u.owned || u.owned === 'no' ? 'no' : 'yes', time: null, releaseYear: u.releaseYear ?? null, addedAt: now,
        };
        state.backlog = await save('backlog', (list) => { list.push(item); return list; }, `Dalle uscite al backlog: ${u.title}`);
      }
      state.upcoming = await save('upcoming', (list) => list.filter((x) => x.id !== id), `Uscito: ${u.title}`);
      renderAll();
      toast(play ? `“${u.title}” è tra i giochi in corso. Buon divertimento! 🎮` : `“${u.title}” è nel backlog ✔`);
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function relRow(g, mine) {
    const d = g.d ? relDate(g.d) : null;
    const days = d ? Math.round((d - new Date(new Date().toDateString())) / 86400000) : null;
    const added = relInMine(g);
    return `<div class="rel-row clickable-rel" data-rel="${g.id}" role="button" tabindex="0" aria-label="${esc(g.t)}">
      <span class="rel-day">${d ? `<b>${d.getDate()}</b><small>${esc(fmtWeekday.format(d))}</small>` : g.y ? `<b class="yr">${g.mo ? esc(cap(fmtMonth.format(relDate(g.ph)).slice(0, 3))) : g.y}</b><small>${g.mo ? g.y : g.q ? REL_QUARTERS[g.q - 1] : 'anno'}</small>` : '<b>?</b><small>data</small>'}</span>
      ${g.cover ? `<img class="cover sm" src="${esc(relCover(g.cover, 'cover_small'))}" alt="" loading="lazy" referrerpolicy="no-referrer" data-ph="${esc(initials(g.t))}">` : coverHTML('', g.t, 'sm')}
      <span class="rel-main"><span class="rel-t">${esc(g.t)}</span>
        <span class="rel-s">${esc([g.dev[0], g.genres[0], days != null ? (days === 0 ? 'oggi' : days === 1 ? 'domani' : `tra ${days} giorni`) : ''].filter(Boolean).join(' · '))}</span>
        <span class="rel-plat">${g.p.map((p) => `<i class="${mine.includes(p) ? 'my' : ''}">${esc(p)}</i>`).join('')}</span></span>
      <button type="button" class="btn small rel-add${added ? ' done' : ''}" data-rel-add="${g.id}" ${added ? 'disabled' : ''}>${added ? '✓ Nelle tue uscite' : '+ Le mie uscite'}</button>
    </div>`;
  }

  function renderReleases() {
    const body = $('#rel-body');
    if (!body || $('#view-calendario').hidden) return;
    const r = state.rel;
    if (!r.data) {
      $('#rel-sub').textContent = 'I giochi in arrivo nei prossimi mesi.';
      body.innerHTML = r.loading || (!r.error) ? '<p class="empty">Caricamento delle uscite…</p>'
        : r.error === 'missing' ? `<div class="card empty-state"><p><strong>Le uscite non sono ancora pronte.</strong></p>
            <p class="muted">Arrivano dopo il primo aggiornamento notturno da IGDB. Se non compaiono, controlla che nella repository siano impostati i segreti TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET (vedi README).</p></div>`
          : r.error === 'config' ? '<p class="empty">Imposta la repository in ⚙ Impostazioni per vedere le uscite.</p>'
            : '<div class="card empty-state"><p>Non riesco a caricare le uscite.</p><button type="button" class="btn" data-rel-retry>Riprova</button></div>';
      if (!r.loading && !r.error) loadReleases();
      return;
    }
    const mine = myPlatforms();
    if (r.filter == null) r.filter = mine.length ? 'mine' : 'all';
    const games = r.data.games;
    const upd = new Date(r.data.updatedAt);
    $('#rel-sub').textContent = `${games.length} giochi in arrivo · aggiornato ${Number.isNaN(upd) ? '' : `il ${fmtDate.format(upd)}`}`;
    const hype = games.slice().sort((a, b) => b.hypes - a.hypes).slice(0, 10);
    // ricerca: titolo, sviluppatore, genere (senza accenti e maiuscole)
    const q = relNorm(r.q).trim();
    const matchQ = (g) => !q || [g.t, ...g.dev, ...g.genres].some((f) => relNorm(f).includes(q));
    const ok = (g) => r.filter === 'all' || (r.filter === 'mine' ? g.p.some((p) => mine.includes(p)) : r.filter === 'added' ? relInMine(g) : g.p.includes(r.filter));
    const list = games.filter(ok).filter(matchQ).sort((a, b) => relKey(a).localeCompare(relKey(b)) || b.hypes - a.hypes);
    const groups = new Map();
    list.forEach((g) => { const k = g.d || g.mo ? cap(fmtMonth.format(relDate(g.d || g.ph))) : g.y ? `Nel ${g.y}, data da annunciare` : 'Data da annunciare'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(g); });
    const present = REL_PLATFORMS.filter((p) => games.some((g) => g.p.includes(p)));
    const chip = (v, label, cls = '') => `<button type="button" class="chip-btn ${cls}" data-rel-filter="${esc(v)}" aria-pressed="${r.filter === v}">${label}</button>`;
    const addedCount = games.filter(relInMine).length;
    const allHits = q ? games.filter(matchQ).length : 0;
    const emptyMsg = q
      ? (allHits && r.filter !== 'all'
        ? `<div class="card empty-state"><p>Nessun risultato per “${esc(r.q.trim())}” con questo filtro.</p><button type="button" class="btn" data-rel-filter="all">Cerca in tutte le console (${allHits})</button></div>`
        : `<p class="empty">Nessuna uscita trovata per “${esc(r.q.trim())}”. Qui ci sono solo i giochi in arrivo fino alla fine del ${new Date().getFullYear() + 2} (e i più attesi senza data).</p>`)
      : r.filter === 'added' ? 'Non hai ancora aggiunto nessuna uscita: tocca “+ Le mie uscite” su un gioco.' : 'Nessuna uscita per questa console nei prossimi mesi.';
    body.innerHTML = `${q ? '' : `
      <h2 class="rel-h">Più attesi</h2>
      <div class="rel-hype">${hype.map((g) => `<button type="button" class="rel-hc" data-rel="${g.id}">
        <span class="rel-hc-cov">${g.cover ? `<img src="${esc(relCover(g.cover, 'cover_big'))}" alt="" loading="lazy" referrerpolicy="no-referrer">` : `<span class="rel-ph">${esc(g.t)}</span>`}<span class="rel-badge">♥ ${fmtK(g.hypes)}</span></span>
        <span class="rel-hc-when">${esc(g.d ? fmtShort.format(relDate(g.d)) : g.w ? cap(g.w) : 'Data da annunciare')}</span>
        <span class="rel-hc-t">${esc(g.t)}</span></button>`).join('')}</div>`}
      <h2 class="rel-h">${q ? `${list.length} ${list.length === 1 ? 'risultato' : 'risultati'}` : 'Calendario'}</h2>
      <div class="chip-row rel-chips">${mine.length ? chip('mine', `Le mie console (${esc(mine.join(', '))})`, 'fav-chip') : ''}${chip('all', 'Tutte')}${present.map((p) => chip(p, esc(p))).join('')}${chip('added', `Nelle mie uscite <span>${addedCount}</span>`)}</div>
      ${list.length ? [...groups].map(([m, items]) => `<div class="rel-month"><h3>${esc(m)}</h3><span class="muted small">${items.length} ${items.length === 1 ? 'gioco' : 'giochi'}</span></div>${items.map((g) => relRow(g, mine)).join('')}`).join('')
        : q ? emptyMsg : `<p class="empty">${emptyMsg}</p>`}`;
  }

  function openRelease(id) {
    const g = state.rel.data?.games.find((x) => x.id === id);
    if (!g) return;
    const added = relInMine(g);
    $('#rel-title').textContent = g.t;
    $('#rel-detail').innerHTML = `
      <div class="rel-top">${g.cover ? `<img class="cover lg" src="${esc(relCover(g.cover, 'cover_big'))}" alt="" referrerpolicy="no-referrer" data-ph="${esc(initials(g.t))}">` : coverHTML('', g.t, 'lg')}
        <div><div class="muted">${esc([g.dev.join(', '), g.genres.join(', ')].filter(Boolean).join(' · '))}</div>
        ${g.hypes ? `<div class="muted small">♥ ${fmtK(g.hypes)} persone lo aspettano su IGDB</div>` : ''}</div></div>
      ${g.sum ? `<p class="review">${esc(g.sum)}</p><p class="muted small">Descrizione da IGDB, in inglese.</p>` : ''}
      <div class="kv-grid">${(g.dates.length ? g.dates : g.p.map((p) => ({ p, d: g.d, w: g.w }))).map((x) => `<div class="kv"><span>${esc(x.p)}</span><strong>${esc(x.d ? fmtDate.format(relDate(x.d)) : x.w ? `${cap(x.w)} · giorno da annunciare` : 'Data da annunciare')}</strong></div>`).join('')}</div>
      <div class="form-actions">
        <a class="btn" href="${esc(g.url || 'https://www.igdb.com')}" target="_blank" rel="noopener">Apri su IGDB</a>
        <button type="button" class="btn primary" data-rel-add="${g.id}" ${added ? 'disabled' : ''}>${added ? '✓ Nelle tue uscite' : '+ Le mie uscite'}</button>
      </div>`;
    if (!$('#release-dialog').open) $('#release-dialog').showModal();
  }

  // "+ Le mie uscite": apre il modulo delle uscite già compilato (si sceglie la console e si salva come sempre)
  function addRelease(id) {
    const g = state.rel.data?.games.find((x) => x.id === id);
    if (!g) return;
    const mine = myPlatforms();
    const plat = g.p.find((p) => mine.includes(p)) || g.p[0] || '';
    const { date, year } = relWhen(g, { console: plat });
    if ($('#release-dialog').open) $('#release-dialog').close();
    openUpcomingForm();
    state.upcomingIgdbId = g.id;
    const f = $('#upcoming-form').elements;
    f.title.value = g.t;
    f.cover.value = relCover(g.cover, 'cover_big');
    f.console.value = plat;
    if (date) { f.releaseDate.value = date; setReleaseMode('date'); }
    else if (year) { f.releaseYear.value = year; setReleaseMode('year'); }
    else setReleaseMode('tba');
    updateCoverPreview('upcoming');
  }

  // ---------- menu dell'avatar: cambia profilo, impostazioni, note legali ----------
  function openAvatarMenu() {
    const m = $('#avatar-menu');
    m.hidden = false;
    $('#profile-chip').setAttribute('aria-expanded', 'true');
    $('[role="menuitem"]', m).focus();
  }
  function closeAvatarMenu() {
    const m = $('#avatar-menu');
    if (!m || m.hidden) return;
    m.hidden = true;
    $('#profile-chip').setAttribute('aria-expanded', 'false');
  }
  function setupAvatarMenu() {
    $('#profile-chip').addEventListener('click', (e) => {
      e.preventDefault();
      if ($('#avatar-menu').hidden) openAvatarMenu(); else closeAvatarMenu();
    });
    $('#avatar-menu').addEventListener('click', (e) => {
      const th = e.target.closest('[data-theme-set]');
      if (th) { Theme.set(th.dataset.themeSet); return; } // il menu resta aperto: si vede subito l'effetto
      const it = e.target.closest('[role="menuitem"]');
      if (!it) return;
      closeAvatarMenu();
      if (it.dataset.am === 'legal') openLegal();
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('#avatar-menu, #profile-chip')) closeAvatarMenu(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('#avatar-menu').hidden) { closeAvatarMenu(); $('#profile-chip').focus(); }
    });
    window.addEventListener('hashchange', closeAvatarMenu);
  }

  // Da giocare: toccando una riga (fuori dai pulsanti) si apre la modifica
  function setupRowEdit() {
    const open = (row) => {
      const id = row.dataset.id;
      if (row.dataset.rowEdit === 'upcoming') openUpcomingForm(state.upcoming.find((u) => u.id === id));
      else openBacklogForm(state.backlog.find((b) => b.id === id));
    };
    $('#view-uscite').addEventListener('click', (e) => {
      const row = e.target.closest('[data-row-edit]');
      if (!row || e.target.closest('button, a, input, select, label')) return;
      open(row);
    });
    $('#view-uscite').addEventListener('keydown', (e) => {
      const row = e.target.closest?.('[data-row-edit]');
      if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); open(row); }
    });
    // classifica a fasce: i riquadri si aprono anche da tastiera
    $('#view-classifica').addEventListener('keydown', (e) => {
      const tile = e.target.closest?.('.band-tile[data-id]');
      if (tile && e.target === tile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(tile.dataset.id); }
    });
  }

  // ---------- lente in alto: porta alla ricerca della sezione ----------
  const SEARCH_TAB = { manga: 'libreria', books: 'libreria', movies: 'classifica', series: 'classifica' };
  function openSearch() {
    if (!state.profile) return;
    if (document.body.dataset.view === 'calendario') { const i = $('#rel-search'); i.focus(); i.select(); return; }
    const games = state.section === 'games';
    const target = games ? '#classifica' : `#${SECTION_INFO[state.section].hash}/${SEARCH_TAB[state.section]}`;
    if (location.hash !== target) { location.hash = target; route(); }
    // il campo si attiva subito, dentro il tocco: così su iPhone si apre anche la tastiera
    const input = games ? $('#search') : $('#view-media [data-m-search]');
    if (input) { input.focus(); input.select?.(); }
  }

  // ---------- il + si nasconde mentre scorri verso il basso e torna quando risali ----------
  function setupFabScroll() {
    let last = window.scrollY;
    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 8) return;
      $('#fab').classList.toggle('fab-away', y > last && y > 120);
      last = y;
    }, { passive: true });
    window.addEventListener('hashchange', () => $('#fab').classList.remove('fab-away'));
  }

  // ---------- tocco in cima: torna all'inizio della pagina ----------
  function setupScrollToTop() {
    const interactive = 'a, button, input, select, textarea, label';
    $('.topbar').addEventListener('click', (e) => {
      if (e.target.closest(interactive)) return;
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    // nelle finestre (a schermo intero sul telefono) lo fa il titolo in alto
    $$('dialog .dialog-head').forEach((head) => head.addEventListener('click', (e) => {
      if (e.target.closest(interactive)) return;
      head.closest('dialog').scrollTo({ top: 0, behavior: 'smooth' });
    }));
  }

  // funzioni condivise con media.js (manga, libri, film, serie)
  window.App = {
    profile: () => state.profile,
    load: async (kind) => { const r = await Storage.load(fileFor(kind)); return { ...r, data: fixConsoles(kind, r.data) }; },
    save,
    normalize: fixConsoles,
    reload: () => loadAll(),
    busy: (on, label) => setBusy(on, label),
    toast,
    esc,
    uid,
    coverHTML: (url, title, cls) => coverHTML(url, title, cls, false),
    scoreClass,
    goalCard: goalCardHTML,
    canWrite: () => Storage.canWrite(),
    games: () => state.games,
    backlog: () => state.backlog,
    gameCover: (url, title, cls) => coverHTML(url, title, cls), // con il ripiego delle copertine IGDB
    goals: () => state.goals,
    avatarUrl,
    sections: () => enabledSections(),
    // una lista salvata da un altro modulo (il diario): lo schermo si riallinea
    saved: (kind, list) => { if (kind === 'backlog') { state.backlog = list; renderAll(); } else Media.refresh(); },
  };

  // ---------- NATALE: a dicembre il sito si decora da solo (per provarlo: ?natale nell'indirizzo) ----------
  function setupChristmas() {
    const params = new URLSearchParams(location.search);
    const on = params.has('natale') || (new Date().getMonth() === 11 && !params.has('nonatale'));
    document.body.classList.toggle('xmas', on);
    if (!on) return;
    // conto alla rovescia nella Home dei giochi
    const today = new Date(); const xmasDay = new Date(today.getFullYear(), 11, 25);
    const days = Math.ceil((xmasDay - new Date(today.getFullYear(), today.getMonth(), today.getDate())) / 86400000);
    $('#xmas-year').textContent = `Natale ${today.getFullYear()}`;
    $('#xmas-days').textContent = days > 1 ? `Mancano ${days} giorni` : days === 1 ? 'Domani è Natale!' : days === 0 ? 'Buon Natale!' : 'Buone feste!';
    // calendario dell'avvento: una casella per ogni giorno fino al 25, quelle passate piene, oggi evidenziata
    const dayNum = today.getDate();
    $('#xmas-advent').innerHTML = Array.from({ length: 25 }, (_, i) => {
      const d = i + 1;
      return `<i class="${d < dayNum ? 'past' : d === dayNum ? 'today' : ''}${d === 25 ? ' gift' : ''}"></i>`;
    }).join('');
    // lucine appese sotto la barra in alto
    const cols = ['#ff4d5e', '#ffd34d', '#3fd38a', '#5b8cff', '#ff7ac8', '#ff9a3d'];
    const step = 42; const n = 60; let wire = 'M0 5'; let bulbs = '';
    for (let i = 0; i < n; i++) {
      const x = i * step + step / 2; const c = cols[i % cols.length]; const d = ((i * 0.37) % 2.4).toFixed(2);
      wire += ` Q${x} 14 ${x + step / 2} 5`;
      bulbs += `<g class="sw" style="animation-delay:-${(i % 3) * 0.6}s"><circle class="halo" cx="${x}" cy="21" r="10" fill="${c}" style="animation-delay:-${d}s"/>`
        + `<rect x="${x - 2.5}" y="8.5" width="5" height="4.5" rx="1.2" fill="#2d5a3a"/>`
        + `<path class="bulb" d="M${x} 12.5c4.2 0 5.6 4.2 5.6 7.2 0 3.6-2.6 6.6-5.6 6.6s-5.6-3-5.6-6.6c0-3 1.4-7.2 5.6-7.2z" fill="${c}" style="animation-delay:-${d}s"/></g>`;
    }
    const lights = document.createElement('div');
    lights.className = 'xmas-lights';
    lights.setAttribute('aria-hidden', 'true');
    lights.innerHTML = `<svg width="${n * step}" viewBox="0 0 ${n * step} 30"><path d="${wire}" fill="none" stroke="#2d5a3a" stroke-width="1.8" stroke-linecap="round"/>${bulbs}</svg>`;
    $('.topbar').appendChild(lights);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const snow = $('#snow');
    const flakes = innerWidth < 640 ? 22 : 40;
    snow.innerHTML = Array.from({ length: flakes }, () => {
      const flake = Math.random() < 0.3;
      const size = flake ? 9 + Math.random() * 6 : 3 + Math.random() * 5;
      return `<i class="${flake ? 'f' : ''}" style="left:${(Math.random() * 100).toFixed(1)}%;width:${size.toFixed(1)}px;height:${size.toFixed(1)}px;`
        + `animation-duration:${(8 + Math.random() * 10).toFixed(1)}s,${(3 + Math.random() * 3).toFixed(1)}s;`
        + `animation-delay:-${(Math.random() * 18).toFixed(1)}s,-${(Math.random() * 3).toFixed(1)}s;opacity:${(0.35 + Math.random() * 0.5).toFixed(2)}"></i>`;
    }).join('');
    snow.hidden = false;
  }

  function init() {
    try {
      const sec = localStorage.getItem('tgl-coll-section');
      if (sec === 'games' || sec === 'hardware') state.collSection = sec;
    } catch { /* ignore */ }
    setupClearButtons();
    setupChristmas();
    setupScrollToTop();
    setupFabScroll();
    setupAvatarMenu();
    setupRowEdit();
    Recap.bind();
    // uscite: Invio o spazio su una riga aprono il gioco
    document.addEventListener('keydown', (e) => {
      const row = e.target.closest?.('.rel-row[data-rel]');
      if (row && e.target === row && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openRelease(Number(row.dataset.rel)); }
    });
    $('#search-btn').addEventListener('click', openSearch);
    $('#rel-search').addEventListener('input', (e) => { state.rel.q = e.target.value; renderReleases(); });
    try {
      const cv = localStorage.getItem('tgl-coll-view');
      if (cv === 'grid' || cv === 'list') state.collView = cv;
    } catch { /* ignore */ }
    try {
      const t = localStorage.getItem('tgl-stats-tab');
      if (t === 'anno' || t === 'confronto') state.statsTab = t;
    } catch { /* ignore */ }
    try {
      const bs = localStorage.getItem('tgl-backlog-sort');
      if (bs) { state.backlogSort = bs; $('#backlog-sort').value = bs; }
    } catch { /* ignore */ }
    try {
      const cv = localStorage.getItem('tgl-chart-view');
      if (cv === 'bars' || cv === 'squares') state.chartView = cv;
    } catch { /* ignore */ }
    try {
      const rv = localStorage.getItem('tgl-rank-view');
      if (rv === 'bands' || rv === 'list' || rv === 'tier') state.rankView = rv;
    } catch { /* ignore */ }
    try {
      const s = JSON.parse(localStorage.getItem('tgl-sort') || 'null');
      if (s && s.k) { state.sortKey = s.k; state.sortDir = s.d === 'asc' ? 'asc' : 'desc'; }
    } catch { /* ignore */ }
    checkForUpdate();
    bind();
    Media.bind();
    Tiers.bind(visibleUsers);
    Diary.bind(visibleUsers);
    updateProfileChip();
    route();
    loadUsers().then(() => {
      // nella stessa sessione resta il profilo scelto; a ogni nuova apertura si sceglie chi gioca
      let id = null;
      try { id = sessionStorage.getItem('tgl-profile'); } catch { /* ignore */ }
      if (id && visibleUsers().some((u) => u.id === id)) selectProfile(id);
      else route();
    });
  }

  init();
})();
