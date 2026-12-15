/* The Library — "Il tuo anno": riepilogo a storie di tutte le sezioni del profilo.
 * Si apre dalla Home (dicembre e gennaio) e dalle Statistiche. I numeri seguono le stesse regole degli obiettivi:
 * giochi playedYear, manga readYears, libri readYear, film watchedYear (o addedAt), serie finishedYear (o updatedAt).
 * L'ultima schermata si salva come immagine (disegnata su canvas, senza copertine esterne).
 */
const Recap = (() => {
  'use strict';
  const A = () => window.App;
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => A().esc(String(s ?? ''));
  const yearOf = (iso) => (iso ? Number(String(iso).slice(0, 4)) : null);
  const norm = (t) => (t || '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const fmt1 = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
  const fmtInt = new Intl.NumberFormat('it-IT');
  const plural = (n, one, many) => `${fmtInt.format(n)} ${n === 1 ? one : many}`;
  const consoleName = (c) => (c || '').trim().replace(/^nintendo\s+/i, '').replace(/^playstation\s*/i, 'PS').toUpperCase().replace('XBOX SERIES X|S', 'XBOX SERIES');

  // ---------- dati ----------
  async function load(kind) {
    try { const r = await A().load(kind); return Array.isArray(r.data) ? r.data : []; } catch { return []; }
  }

  async function gather(Y) {
    const p = A().profile();
    const secs = p.sections?.length ? p.sections : ['games'];
    const has = (s) => secs.includes(s);
    const [manga, books, movies, series] = await Promise.all(['manga', 'books', 'movies', 'series'].map((k) => (has(k) ? load(k) : [])));
    const d = { Y, name: p.name, secs };

    if (has('games')) {
      // contano solo i giochi in corso e quelli finiti: i "Giocato senza voto" (ore messe dalla collezione) no
      const games = A().games().filter((g) => g.playedYear === Y && g.status !== 'Giocato senza voto');
      const playing = games.filter((g) => g.status === 'In corso');
      const scored = games.filter((g) => g.score != null && g.status !== 'In corso').sort((a, b) => b.score - a.score || (b.hours || 0) - (a.hours || 0));
      const hours = games.reduce((a, g) => a + (g.hours || 0), 0);
      const byConsole = new Map();
      games.forEach((g) => { const c = consoleName(g.console); if (c) byConsole.set(c, (byConsole.get(c) || 0) + 1); });
      const byGenre = new Map();
      games.forEach((g) => { const k = (g.genre || '').trim(); if (k) byGenre.set(k, (byGenre.get(k) || 0) + 1); });
      d.games = {
        list: games, n: games.length, done: games.length - playing.length, playing, hours,
        avg: scored.length ? scored.reduce((a, g) => a + g.score, 0) / scored.length : null,
        top: scored.slice(0, 3), longest: games.slice().sort((a, b) => (b.hours || 0) - (a.hours || 0)).filter((g) => g.hours).slice(0, 3),
        plat: games.filter((g) => g.status === 'Platinato').length,
        consoles: [...byConsole].sort((a, b) => b[1] - a[1]).slice(0, 4),
        genre: [...byGenre].sort((a, b) => b[1] - a[1])[0] || null,
      };
    }
    if (has('manga')) {
      const per = manga.map((m) => ({ m, n: Object.entries(m.readYears || {}).filter(([v, y]) => y === Y && m.vols?.[v] === 'read').length })).filter((x) => x.n);
      per.sort((a, b) => b.n - a.n);
      d.manga = { n: per.reduce((a, x) => a + x.n, 0), sagas: per.length, top: per.slice(0, 3).map((x) => [x.m.title, x.n]) };
    }
    if (has('books')) {
      const read = books.filter((b) => b.read && b.readYear === Y);
      d.books = { n: read.length, list: read.slice().sort((a, b) => (b.favorite ? 1 : 0) - (a.favorite ? 1 : 0)).slice(0, 3).map((b) => [b.title, b.author || '']) };
    }
    if (has('movies')) {
      const seen = movies.filter((m) => m.score != null && (m.watchedYear ?? yearOf(m.addedAt)) === Y).sort((a, b) => b.score - a.score);
      d.movies = { n: seen.length, top: seen.slice(0, 3).map((m) => [m.title, m.score]) };
    }
    if (has('series')) {
      const fin = series.filter((x) => x.status === 'Completata' && (x.finishedYear ?? yearOf(x.updatedAt || x.addedAt)) === Y);
      d.series = { n: fin.length, eps: fin.reduce((a, x) => a + (x.seasons || []).reduce((s, e) => s + (e || 0), 0), 0),
        top: fin.filter((x) => x.score != null).sort((a, b) => b.score - a.score).slice(0, 3).map((x) => [x.title, x.score]) };
    }

    // obiettivi dell'anno: numeri e liste (un titolo è fatto se spuntato a mano o finito nella sezione)
    const rec = (A().goals() || []).find((r) => r.year === Y);
    if (rec) {
      const doneIn = {
        games: (t) => A().games().some((g) => norm(g.title) === norm(t) && g.status !== 'In corso' && (g.playedYear == null || g.playedYear >= Y)),
        manga: (t) => manga.some((m) => norm(m.title) === norm(t) && m.total > 0 && Array.from({ length: m.total }, (_, i) => m.vols?.[i + 1] === 'read').every(Boolean)),
        books: (t) => books.some((b) => norm(b.title) === norm(t) && b.read),
        movies: (t) => movies.some((m) => norm(m.title) === norm(t) && m.score != null),
        series: (t) => series.some((x) => norm(x.title) === norm(t) && x.status === 'Completata'),
      };
      const playingNow = (t) => A().games().some((g) => norm(g.title) === norm(t) && g.status === 'In corso');
      const count = { games: d.games?.n ? d.games.done : 0, manga: d.manga?.n || 0, books: d.books?.n || 0, movies: d.movies?.n || 0, series: d.series?.n || 0 };
      const UNIT = { games: 'giochi finiti', manga: 'volumi letti', books: 'libri letti', movies: 'film visti', series: 'serie finite' };
      const targets = secs.filter((s) => rec[s] != null).map((s) => ({ s, goal: rec[s], have: count[s], unit: UNIT[s] }));
      const items = secs.flatMap((s) => (rec.lists?.[s] || []).map((it) => ({ title: it.title, done: Boolean(it.done) || doneIn[s](it.title), playing: s === 'games' && playingNow(it.title) })));
      if (targets.length || items.length) d.goals = { targets, items };
    }
    return d;
  }

  // ---------- schermate ----------
  const r = (x, y, w, h, f, o = 1, rx = 10, rot = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${f}" opacity="${o}" transform="rotate(${rot} ${x + w / 2} ${y + h / 2})"/>`;
  const c = (x, y, rr, f, o = 1) => `<circle cx="${x}" cy="${y}" r="${rr}" fill="${f}" opacity="${o}"/>`;
  const star = (x, y, s, f, o) => `<path d="M${x} ${y - s}l${s * 0.3} ${s * 0.7} ${s * 0.7} ${s * 0.3}-${s * 0.7} ${s * 0.3}-${s * 0.3} ${s * 0.7}-${s * 0.3}-${s * 0.7}-${s * 0.7}-${s * 0.3} ${s * 0.7}-${s * 0.3}z" fill="${f}" opacity="${o}"/>`;
  const THEME = {
    cover: { bg: 'radial-gradient(120% 60% at 100% 0%,#2b2b52 0%,transparent 60%),radial-gradient(90% 50% at 0% 100%,#3a2333 0%,transparent 60%),#16161a',
      deco: r(250, 40, 90, 90, '#5b6ee8', 0.95, 22, 12) + r(330, 130, 60, 60, '#ffd166', 0.95, 16, -8) + r(280, 170, 40, 40, '#ff8fab', 0.9, 10, 20) + r(-20, 600, 80, 80, '#4fd18b', 0.9, 20, -14) + r(50, 670, 46, 46, '#4fd1c5', 0.9, 12, 10) },
    games: { bg: 'linear-gradient(160deg,#6d7ff0 0%,#5b6ee8 45%,#4b4fd1 100%)', deco: c(360, 90, 130, '#fff', 0.08) + c(330, 110, 70, '#fff', 0.08) + c(20, 700, 110, '#2f3bb0', 0.35) },
    hours: { bg: 'linear-gradient(170deg,#ffe08f 0%,#ffd166 50%,#ffb547 100%)', dark: 1,
      deco: '<g opacity=".18" stroke="#16161a" stroke-width="10" stroke-linecap="round" fill="none"><circle cx="330" cy="110" r="100"/><path d="M330 110V50M330 110l42 26"/></g>' + c(40, 710, 90, '#fff', 0.25) },
    goty: { bg: 'radial-gradient(80% 45% at 30% 38%,rgba(79,209,139,.38) 0%,transparent 70%),linear-gradient(180deg,#1d1d24,#111114)',
      deco: [[330, 90, 26, '#ffd166', 0.9], [285, 140, 12, '#fff', 0.6], [360, 170, 9, '#4fd18b', 0.8], [50, 680, 16, '#ffd166', 0.5], [330, 700, 11, '#fff', 0.4]].map((a) => star(...a)).join('') },
    console: { bg: 'linear-gradient(160deg,#7be3a9 0%,#4fd18b 55%,#2fb874 100%)', dark: 1,
      deco: Array.from({ length: 16 }, (_, k) => r(250 + (k % 4) * 38, 60 + Math.floor(k / 4) * 38, 30, 30, '#16161a', 0.07 + 0.03 * ((k + Math.floor(k / 4)) % 3), 8)).join('') + r(-30, 650, 120, 120, '#fff', 0.18, 28, 18) },
    series: { bg: 'linear-gradient(165deg,#7fe2d9 0%,#4fd1c5 55%,#2bb5b3 100%)', dark: 1,
      deco: `<g opacity=".12" stroke="#16161a" stroke-width="3">${Array.from({ length: 14 }, (_, k) => `<path d="M0 ${580 + k * 14}H400"/>`).join('')}</g>` + r(240, 60, 130, 90, '#16161a', 0.12, 16) + r(270, 150, 70, 10, '#16161a', 0.12, 5) },
    manga: { bg: 'linear-gradient(165deg,#ffb3c6 0%,#ff8fab 55%,#f56f93 100%)', dark: 1,
      deco: Array.from({ length: 13 }, (_, k) => r(14 + k * 30, 620 - ((k * 37) % 60), 24, 220, ['#fff', '#16161a', '#ffd166'][k % 3], [0.35, 0.1, 0.35][k % 3], 5)).join('') + c(350, 100, 70, '#fff', 0.2) },
    books: { bg: 'linear-gradient(165deg,#ffd9a8 0%,#ffbe76 55%,#f7a24f 100%)', dark: 1,
      deco: r(250, 60, 120, 150, '#16161a', 0.1, 10, -8) + r(268, 78, 84, 8, '#16161a', 0.12, 4, -8) + r(268, 96, 70, 8, '#16161a', 0.12, 4, -8) + c(40, 700, 100, '#fff', 0.25) },
    movies: { bg: 'radial-gradient(70% 40% at 80% 10%,rgba(255,143,171,.35) 0%,transparent 70%),linear-gradient(180deg,#24182b,#141218)',
      deco: `<g fill="#fff" opacity=".12">${Array.from({ length: 9 }, (_, k) => `<rect x="${12 + k * 44}" y="660" width="26" height="18" rx="4"/><rect x="${12 + k * 44}" y="720" width="26" height="18" rx="4"/>`).join('')}</g>` + c(340, 100, 60, '#ff8fab', 0.25) },
    goals: { bg: 'radial-gradient(70% 40% at 85% 85%,rgba(255,209,102,.22) 0%,transparent 70%),linear-gradient(180deg,#1f1b2e,#141218)',
      deco: `<g fill="none" stroke="#ffd166" stroke-width="10">${[[150, 0.08], [105, 0.12], [60, 0.18]].map(([rr, o]) => `<circle cx="340" cy="690" r="${rr}" opacity="${o}"/>`).join('')}</g>` + c(340, 690, 20, '#ffd166', 0.35) },
    end: { bg: 'radial-gradient(60% 35% at 0% 0%,rgba(91,110,232,.45),transparent 70%),radial-gradient(60% 35% at 100% 100%,rgba(255,143,171,.4),transparent 70%),#16161a',
      deco: [[40, 90, '#ffd166', 20], [320, 80, '#ff8fab', -30], [360, 160, '#4fd18b', 45], [70, 720, '#5b6ee8', -15], [330, 730, '#4fd1c5', 30], [200, 60, '#4fd18b', -60], [20, 400, '#ff8fab', 70], [370, 440, '#ffd166', -40]].map(([x, y, f, rot]) => r(x, y, 14, 8, f, 0.85, 2, rot)).join('') },
  };

  const bar = (label, value, pct) => `<div class="st-row"><span class="st-t">${esc(label)}</span><span>${esc(value)}</span><span class="st-bar"><b style="width:${Math.max(4, Math.min(100, pct)).toFixed(1)}%"></b></span></div>`;
  const kick = (t) => `<div class="st-kick">${esc(t)}</div>`;

  function slides(d) {
    const S = [];
    const add = (type, html) => S.push({ type, html });
    const g = d.games;
    const bits = [g?.n ? plural(g.n, 'gioco', 'giochi') : '', d.series?.n ? plural(d.series.n, 'serie', 'serie') : '', d.manga?.n ? plural(d.manga.n, 'volume', 'volumi') : '',
      d.books?.n ? plural(d.books.n, 'libro', 'libri') : '', d.movies?.n ? plural(d.movies.n, 'film', 'film') : ''].filter(Boolean);
    const now = new Date().getFullYear();
    add('cover', `${kick('The Library')}<div class="st-big">${d.Y}</div><div class="st-mid">Il tuo anno, ${esc(d.name)}</div>
      <div class="st-txt st-soft">${bits.length ? `${esc(bits.length > 1 ? `${bits.slice(0, -1).join(', ')} e ${bits[bits.length - 1]}` : bits[0])}. Vediamoli.` : `Nel ${d.Y} non hai ancora segnato niente: il riepilogo si riempie man mano.`}</div>`);
    if (g?.n) {
      add('games', `${kick('Videogiochi')}<div class="st-big">${g.n}</div><div class="st-mid">${g.n === 1 ? 'gioco giocato' : 'giochi giocati'}</div>
        <div class="st-units">${g.list.slice(0, 42).map((x) => `<i class="${x.status === 'In corso' ? 'p' : ''}"></i>`).join('')}</div>
        <div class="st-txt">${g.done} ${g.done === 1 ? 'finito' : 'finiti'}${g.playing.length ? ` e ${g.playing.length} ancora in corso${g.playing.length === 1 ? `: ${esc(g.playing[0].title)}` : ''}` : ''}.${g.avg != null ? ` Voto medio ${fmt1.format(g.avg)}.` : ''}${g.plat ? ` ${plural(g.plat, 'platino', 'platini')} 🏆` : ''}</div>`);
    }
    if (g?.hours) {
      const h = Math.round(g.hours);
      add('hours', `${kick('Tempo di gioco')}<div class="st-big">${fmtInt.format(h)}</div><div class="st-mid">ore</div>
        <div class="st-txt">${h >= 24 ? `Cioè ${Math.floor(h / 24)} ${Math.floor(h / 24) === 1 ? 'giorno' : 'giorni'} e ${h % 24} ore senza mai staccare.` : 'Poche ma buone.'}</div>
        <div class="st-rows">${g.longest.map((x) => bar(x.title, `${fmt1.format(x.hours)} h`, (x.hours / g.longest[0].hours) * 100)).join('')}</div>`);
    }
    if (g?.top.length) {
      const t = g.top[0];
      add('goty', `${kick("Il gioco dell'anno")}<div class="st-goty">${A().coverHTML(t.cover, t.title, 'lg')}<div><div class="st-score">${t.score}</div>
        <div class="st-mid">${esc(t.title)}</div><div class="st-txt st-soft">${esc([t.console, t.hours ? `${fmt1.format(t.hours)} ore` : ''].filter(Boolean).join(' · '))}</div></div></div>
        ${g.hours && t.hours ? `<div class="st-txt">Il voto più alto del ${d.Y}${t.hours / g.hours >= 0.15 ? `, e da solo ${Math.round((t.hours / g.hours) * 100)}% delle tue ore` : ''}.</div>` : ''}
        ${g.top.length > 1 ? `<div class="st-pod">${g.top.slice(1).map((x, i) => `<div><b>${i + 2}°</b>${esc(x.title)} · ${x.score}</div>`).join('')}</div>` : ''}`);
    }
    if (g?.consoles.length) {
      add('console', `${kick("La console dell'anno")}<div class="st-mid">${esc(g.consoles[0][0])}</div>
        <div class="st-rows">${g.consoles.map(([cn, n]) => `<div class="st-row"><span class="st-t">${esc(cn)}</span><span>${plural(n, 'gioco', 'giochi')}</span><span class="st-blocks">${'<i></i>'.repeat(Math.min(n, 30))}</span></div>`).join('')}</div>
        ${g.genre && g.genre[1] > 1 ? `<div class="st-txt">Il genere che non ti stanca: ${esc(g.genre[0])}, ${g.genre[1]} su ${g.n}.</div>` : ''}`);
    }
    if (d.series?.n) {
      const s = d.series;
      add('series', `${kick('Serie TV')}<div class="st-big">${s.n}</div><div class="st-mid">${s.n === 1 ? 'serie finita' : 'serie finite'}</div>
        <div class="st-txt">${s.eps ? `${fmtInt.format(s.eps)} episodi in tutto.` : ''}${s.top.length ? ' Le più amate:' : ''}</div>
        <div class="st-rows">${s.top.map(([t, v]) => bar(t, v, v)).join('')}</div>`);
    }
    if (d.manga?.n) {
      const m = d.manga;
      add('manga', `${kick('Fumetti')}<div class="st-big">${m.n}</div><div class="st-mid">${m.n === 1 ? 'volume letto' : 'volumi letti'}</div>
        <div class="st-txt">In ${plural(m.sagas, 'saga', 'saghe')}. Quelle che hai letto di più:</div>
        <div class="st-rows">${m.top.map(([t, n]) => bar(t, plural(n, 'vol.', 'vol.'), (n / m.top[0][1]) * 100)).join('')}</div>`);
    }
    if (d.books?.n) {
      const b = d.books;
      add('books', `${kick('Libri')}<div class="st-big">${b.n}</div><div class="st-mid">${b.n === 1 ? 'libro letto' : 'libri letti'}</div>
        <div class="st-list">${b.list.map(([t, a]) => `<div><b>${esc(t)}</b>${a ? `<small>${esc(a)}</small>` : ''}</div>`).join('')}</div>`);
    }
    if (d.movies?.n) {
      const mv = d.movies;
      add('movies', `${kick('Film')}<div class="st-big">${mv.n}</div><div class="st-mid">${mv.n === 1 ? 'film visto' : 'film visti'}</div>
        ${mv.top.length ? `<div class="st-txt">I tuoi voti più alti:</div><div class="st-rows st-light">${mv.top.map(([t, v]) => bar(t, v, v)).join('')}</div>` : ''}`);
    }
    if (d.goals) {
      const { targets, items } = d.goals;
      const left = d.Y === now ? Math.round((new Date(now, 11, 31) - new Date(new Date().toDateString())) / 864e5) : -1;
      const reached = targets.filter((t) => t.have >= t.goal).length + items.filter((i) => i.done).length;
      const total = targets.length + items.length;
      add('goals', `${kick(`Obiettivi ${d.Y}`)}<div class="st-mid">${left > 0 ? `Mancano ${left} giorni` : `${reached} su ${total} ${total === 1 ? 'raggiunto' : 'raggiunti'}`}</div>
        ${targets.map((t) => `<div class="st-goal"><span class="st-dot${t.have >= t.goal ? ' ok' : t.have ? ' half' : ''}"></span><span>${t.have}/${t.goal} ${esc(t.unit)}<small>${t.have >= t.goal ? 'Obiettivo raggiunto' : `Ne mancano ${t.goal - t.have}`}</small></span></div>`).join('')}
        ${items.slice(0, 5).map((i) => `<div class="st-goal"><span class="st-dot${i.done ? ' ok' : i.playing ? ' half' : ''}"></span><span>${esc(i.title)}<small>${i.done ? 'Fatto' : i.playing ? 'In corso' : 'Ancora da fare'}</small></span></div>`).join('')}
        ${left > 0 ? `<div class="st-txt st-soft">Per ora ${reached} su ${total}.</div>` : ''}`);
    }
    const tiles = [g?.n && ['blue', g.n, g.n === 1 ? 'gioco' : 'giochi'], g?.hours && ['yel', fmtInt.format(Math.round(g.hours)), 'ore'], d.series?.n && ['teal', d.series.n, 'serie'],
      d.manga?.n && ['pink', d.manga.n, 'volumi'], d.books?.n && ['orange', d.books.n, 'libri'], d.movies?.n && ['blue', d.movies.n, 'film']].filter(Boolean).slice(0, 4);
    if (tiles.length) {
      add('end', `${kick(`Il mio ${d.Y} in The Library`)}<div class="st-tiles">${tiles.map(([cl, v, l], k) => `<div class="t-${cl}${tiles.length % 2 && k === tiles.length - 1 ? ' w' : ''}"><b>${esc(v)}</b>${esc(l)}</div>`).join('')}
        ${g?.top.length ? `<div class="t-green w"><b>${esc(g.top[0].title)}</b>gioco dell'anno · ${g.top[0].score}</div>` : ''}</div>
        <button type="button" class="st-cta" data-st-save>Salva immagine</button>`);
    }
    state.tiles = tiles; state.data = d;
    return S;
  }

  // ---------- immagine dell'ultima schermata ----------
  const COL = { blue: ['#5b6ee8', '#fff'], yel: ['#ffd166', '#16161a'], teal: ['#4fd1c5', '#16161a'], pink: ['#ff8fab', '#16161a'], orange: ['#ffbe76', '#16161a'], green: ['#4fd18b', '#16161a'] };
  function rr(ctx, x, y, w, h, rad) { ctx.beginPath(); ctx.roundRect(x, y, w, h, rad); ctx.fill(); }
  function fitText(ctx, text, max, size, weight) {
    let s = size;
    do { ctx.font = `${weight} ${s}px Inter, system-ui, -apple-system, sans-serif`; s -= 4; } while (ctx.measureText(text).width > max && s > 30);
  }
  async function saveImage() {
    const d = state.data;
    const W = 1080, H = 1920;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#16161a'; ctx.fillRect(0, 0, W, H);
    const gr = ctx.createRadialGradient(0, 0, 0, 0, 0, 900); gr.addColorStop(0, 'rgba(91,110,232,.5)'); gr.addColorStop(1, 'rgba(91,110,232,0)');
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    const gr2 = ctx.createRadialGradient(W, H, 0, W, H, 900); gr2.addColorStop(0, 'rgba(255,143,171,.45)'); gr2.addColorStop(1, 'rgba(255,143,171,0)');
    ctx.fillStyle = gr2; ctx.fillRect(0, 0, W, H);
    [['#5b6ee8', 90, 130], ['#ffd166', 140, 130], ['#ff8fab', 90, 180], ['#4fd18b', 140, 180]].forEach(([f, x, y]) => { ctx.fillStyle = f; rr(ctx, x, y, 40, 40, 10); });
    ctx.fillStyle = '#fff'; ctx.font = '700 44px Inter, system-ui, sans-serif'; ctx.textBaseline = 'alphabetic';
    ctx.fillText('The Library', 210, 180);
    ctx.font = '800 64px Inter, system-ui, sans-serif'; ctx.fillText(`Il mio ${d.Y}`, 90, 400);
    ctx.fillStyle = '#b3b2bb'; ctx.font = '600 44px Inter, system-ui, sans-serif'; ctx.fillText(d.name, 90, 470);
    const gap = 30, tw = (W - 180 - gap) / 2, th = 280;
    state.tiles.forEach(([cl, v, l], k) => {
      const x = 90 + (k % 2) * (tw + gap), y = 560 + Math.floor(k / 2) * (th + gap);
      const wide = state.tiles.length % 2 && k === state.tiles.length - 1;
      ctx.fillStyle = COL[cl][0]; rr(ctx, x, y, wide ? W - 180 : tw, th, 44);
      ctx.fillStyle = COL[cl][1]; fitText(ctx, String(v), tw - 80, 130, 900); ctx.fillText(String(v), x + 40, y + 170);
      ctx.font = '700 44px Inter, system-ui, sans-serif'; ctx.fillText(l, x + 40, y + 235);
    });
    const top = d.games?.top[0];
    if (top) {
      const y = 560 + Math.ceil(state.tiles.length / 2) * (th + gap);
      ctx.fillStyle = COL.green[0]; rr(ctx, 90, y, W - 180, 260, 44);
      ctx.fillStyle = '#16161a'; fitText(ctx, top.title, W - 260, 84, 900); ctx.fillText(top.title, 130, y + 140);
      ctx.font = '700 44px Inter, system-ui, sans-serif'; ctx.fillText(`gioco dell'anno · ${top.score}`, 130, y + 210);
    }
    ctx.fillStyle = '#b3b2bb'; ctx.font = '600 36px Inter, system-ui, sans-serif'; ctx.fillText('Il riepilogo dell\'anno di The Library', 90, H - 110);
    const blob = await new Promise((res) => cv.toBlob(res, 'image/png'));
    if (!blob) { A().toast('Non riesco a creare l\'immagine.', 'error'); return; }
    const file = new File([blob], `il-mio-${d.Y}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: `Il mio ${d.Y}` }); return; }
    } catch (err) { if (err.name === 'AbortError') return; }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = file.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    A().toast('Immagine salvata ✔');
  }

  // ---------- lettore a storie ----------
  const DUR = 6500;
  const state = { S: [], i: 0, t0: 0, held: 0, paused: false, raf: 0, holding: false, lastHold: 0, pressT: 0, tiles: [], data: null };
  const reduce = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  function show(k) {
    const dlg = $('#story-dialog');
    state.i = Math.max(0, Math.min(state.S.length - 1, k));
    const s = state.S[state.i];
    const th = THEME[s.type];
    $('.st-slide', dlg).className = `st-slide${th.dark ? ' dark' : ''}`;
    $('.st-slide', dlg).style.background = th.bg;
    $('.st-slide', dlg).innerHTML = `<svg class="st-deco" viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${th.deco}</svg><div class="st-body">${s.html}</div>`;
    $('.st-frame', dlg).classList.toggle('dark', Boolean(th.dark));
    [...dlg.querySelectorAll('.st-bars i')].forEach((b, n) => { b.firstChild.style.width = n < state.i ? '100%' : '0'; });
    $('.st-pos', dlg).textContent = `${state.i + 1} di ${state.S.length}`;
    state.t0 = performance.now(); state.held = 0;
    if (state.paused && state.ended) { state.paused = false; state.ended = false; }
  }
  function tick(now) {
    const dlg = $('#story-dialog');
    if (!dlg.open) return;
    if (!state.paused && !reduce()) {
      const p = Math.min(1, (now - state.t0 + state.held) / DUR);
      const b = dlg.querySelectorAll('.st-bars i')[state.i];
      if (b) b.firstChild.style.width = `${p * 100}%`;
      if (p >= 1) { if (state.i < state.S.length - 1) show(state.i + 1); else { state.paused = true; state.ended = true; } }
    }
    state.raf = requestAnimationFrame(tick);
  }
  function pause(on) {
    const now = performance.now();
    if (on && !state.paused) { state.held += now - state.t0; state.paused = true; }
    else if (!on && state.paused) { state.t0 = now; state.paused = false; }
  }

  async function open(Y = new Date().getFullYear()) {
    const dlg = $('#story-dialog');
    if (!A().profile()) return;
    $('.st-slide', dlg).className = 'st-slide';
    $('.st-slide', dlg).style.background = THEME.cover.bg;
    $('.st-slide', dlg).innerHTML = `<div class="st-body"><div class="st-txt st-soft">Preparo il tuo ${Y}…</div></div>`;
    $('.st-bars', dlg).innerHTML = '';
    if (!dlg.open) dlg.showModal();
    const d = await gather(Y);
    state.S = slides(d);
    $('.st-bars', dlg).innerHTML = state.S.map(() => '<i><b></b></i>').join('');
    state.paused = false; state.ended = false;
    show(0);
    cancelAnimationFrame(state.raf);
    state.raf = requestAnimationFrame(tick);
  }

  function bind() {
    const dlg = $('#story-dialog');
    const recent = () => performance.now() - state.lastHold < 300;
    $('.st-next', dlg).addEventListener('click', () => { if (!recent()) show(state.i + 1); });
    $('.st-prev', dlg).addEventListener('click', () => { if (!recent()) show(state.i - 1); });
    $('.st-close', dlg).addEventListener('click', () => dlg.close());
    dlg.addEventListener('close', () => cancelAnimationFrame(state.raf));
    dlg.addEventListener('click', (e) => {
      if (e.target.closest('[data-st-save]')) saveImage();
      else if (e.target === dlg) dlg.close();
    });
    const frame = $('.st-frame', dlg);
    frame.addEventListener('pointerdown', (e) => {
      if (e.target.closest('[data-st-save], .st-close')) return;
      state.pressT = setTimeout(() => { if (!state.paused) { state.holding = true; pause(true); } }, 250);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => frame.addEventListener(ev, () => {
      clearTimeout(state.pressT);
      if (state.holding) { state.holding = false; pause(false); state.lastHold = performance.now(); }
    }));
    dlg.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); show(state.i + 1); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); show(state.i - 1); }
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-recap-year]');
      if (b) open(Number(b.dataset.recapYear));
    });
  }

  return { open, bind, gather };
})();
