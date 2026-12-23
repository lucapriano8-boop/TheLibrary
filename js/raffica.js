/* Raffica dei film: per ricordarsi in fretta i film già visti.
 * Mostra un film alla volta (liste nel branch film-data, lists.json scritto ogni settimana da .github/workflows/film-lists.yml
 * con tools/film_lists.py; in ripiego assets/films/lists.json se c'è; oppure i film di un regista
 * o attore cercato al momento su Wikidata) e tu tocchi Visto / Non visto / Da vedere (o scorri la carta).
 * "Visto" lo mette tra i film visti senza voto (fuori classifica e fuori dai numeri dell'anno), "Da vedere" nella lista.
 * I "Non visto" restano solo in questo browser (localStorage) per non riproporli.
 *
 * Raffica.open(api) con api = { pid, movies(), watchlist(), save({ seen: [], todo: [] }) → quelli non salvati, remove(kind, id), canWrite(), done() }
 */
(() => {
  const esc = (s) => window.App.esc(s);
  const $ = (s, r = document) => r.querySelector(s);
  const norm = (t) => (t || '').toLowerCase().replace(/[’']/g, '').replace(/[^\p{L}\p{N}]+/gu, '');
  const SAVE_EVERY = 10;
  const st = { api: null, data: null, list: null, queue: [], i: 0, pending: { seen: [], todo: [] }, history: [], covers: {}, asked: new Set(), saving: null, people: [], seq: 0 };

  // ---------- dati ----------
  let loading = null;
  function loadLists() {
    if (!loading) {
      const cfg = (typeof Storage.getConfig === 'function' && Storage.getConfig()) || {};
      const urls = [
        cfg.owner && cfg.repo ? `https://raw.githubusercontent.com/${encodeURIComponent(cfg.owner)}/${encodeURIComponent(cfg.repo)}/film-data/lists.json?t=${Math.floor(Date.now() / 3600000)}` : null,
        `assets/films/lists.json?v=${document.querySelector('meta[name="app-version"]')?.content || ''}`,
      ].filter(Boolean);
      loading = (async () => {
        for (const u of urls) {
          try { const r = await fetch(u); if (r.ok) { const j = await r.json(); if (Array.isArray(j.lists)) return j; } } catch { /* prova il prossimo */ }
        }
        throw new Error('Le liste dei film non sono ancora pronte');
      })().catch((e) => { loading = null; throw e; });
    }
    return loading;
  }
  const noKey = () => `tgl-raffica-no:${st.api.pid}`;
  function noSet() { try { return new Set(JSON.parse(localStorage.getItem(noKey()) || '[]')); } catch { return new Set(); } }
  function saveNo(set) { try { localStorage.setItem(noKey(), JSON.stringify([...set])); } catch { /* facoltativo */ } }

  // film già in uno dei tuoi elenchi (per id Wikidata o per titolo e anno)
  function known() {
    const ids = new Set(); const titles = new Set();
    [...st.api.movies(), ...st.api.watchlist(), ...st.pending.seen, ...st.pending.todo].forEach((m) => {
      if (m.wikidataId) ids.add(m.wikidataId);
      titles.add(norm(m.title));
      if (m.year) titles.add(`${norm(m.title)}|${m.year}`);
    });
    return { ids, titles };
  }
  const film = (q, films) => { const f = films[q]; return f && { q, title: f[0], year: f[1], director: f[2], it: f[3], en: f[4] }; };
  function isKnown(f, k) {
    if (k.ids.has(f.q)) return true;
    const t = norm(f.title);
    // stesso titolo: se l'anno manca da una delle due parti basta il titolo
    return k.titles.has(`${t}|${f.year}`) || k.titles.has(`${t}|${f.year - 1}`) || k.titles.has(`${t}|${f.year + 1}`) || (k.titles.has(t) && ![...k.titles].some((x) => x.startsWith(`${t}|`)));
  }
  function remaining(ids, films) {
    const k = known(); const no = noSet();
    return ids.map((q) => film(q, films)).filter((f) => f && !no.has(f.q) && !isKnown(f, k));
  }

  // ---------- finestra ----------
  function dlg() {
    let d = document.getElementById('raffica-dialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'raffica-dialog'; d.className = 'dialog raffica'; d.setAttribute('aria-labelledby', 'rf-title');
      document.body.appendChild(d);
      d.addEventListener('click', onClick);
      d.addEventListener('input', onInput);
      d.addEventListener('close', () => { flush(); st.api?.done?.(); });
      document.addEventListener('keydown', onKey);
    }
    return d;
  }
  const head = (title, back) => `<div class="dialog-head"><h2 id="rf-title">${back ? '<button type="button" class="icon-btn rf-back" data-rf="lists" aria-label="Torna alle liste">‹</button>' : ''}${title}</h2>
    <button type="button" class="icon-btn" data-rf="close" aria-label="Chiudi">✕</button></div>`;

  async function open(api) {
    const same = st.api?.pid === api.pid; // stesso profilo: tiene quello che non si era riuscito a salvare
    st.api = api; st.list = null; st.history = [];
    if (!same) st.pending = { seen: [], todo: [] };
    const d = dlg();
    d.innerHTML = `${head('⚡ Raffica di film')}<p class="empty">Carico le liste…</p>`;
    if (!d.open) d.showModal();
    try { st.data = await loadLists(); } catch (e) { d.innerHTML = `${head('⚡ Raffica di film')}<p class="empty">${esc(e.message)}. Riprova più tardi.</p>`; return; }
    drawLists();
  }

  function drawLists() {
    st.list = null;
    const { lists, films } = st.data;
    const d = dlg();
    const tot = st.api.movies().length + st.pending.seen.length;
    d.innerHTML = `${head('⚡ Raffica di film')}
      <p class="rf-intro">Ti mostro i film uno alla volta: tocca <b>Visto</b> se l'hai già visto, <b>Non visto</b> se no. Servono pochi secondi a film.
        I visti entrano senza voto (glielo dai quando vuoi) e non contano negli obiettivi dell'anno.</p>
      <div class="rf-total"><strong>${tot}</strong> film tra i tuoi visti</div>
      <label class="rf-search"><span class="sr-only">Cerca un regista o un attore</span>
        <input type="search" data-rf-search placeholder="🔎 Cerca un regista o un attore…" autocomplete="off"></label>
      <div class="rf-people" id="rf-people"></div>
      <h3 class="rf-h">Liste</h3>
      <div class="rf-lists">${lists.map((l) => { const n = remaining(l.ids, films).length;
        return `<button type="button" class="rf-list${n ? '' : ' done'}" data-rf="list" data-key="${esc(l.key)}"><strong>${esc(l.label)}</strong><span>${esc(l.sub)}</span>
          <em>${n ? `${n} da passare` : '✓ Finita'}</em></button>`; }).join('')}</div>
      ${noSet().size ? `<p class="muted small rf-foot">${noSet().size} film segnati “non visto” non vengono riproposti. <button type="button" class="link" data-rf="reset-no">Riproponili</button></p>` : ''}
      <p class="muted small rf-foot">Dati e liste da <a href="https://www.wikidata.org" target="_blank" rel="noopener">Wikidata</a> (CC0), locandine da Wikipedia.</p>`;
  }

  function startList(label, ids, films) {
    st.list = { label, total: ids.length, films };
    st.queue = remaining(ids, films); st.i = 0;
    drawCard();
  }

  // locandine da Wikipedia per le prossime carte
  async function prefetch() {
    const next = st.queue.slice(st.i, st.i + 8).filter((f) => !st.asked.has(f.q));
    if (!next.length) return;
    next.forEach((f) => st.asked.add(f.q));
    try {
      Object.assign(st.covers, await Lookup.filmCovers(next));
      const img = $('.rf-card [data-cover-for]'); const cur = st.queue[st.i];
      if (img && cur && st.covers[cur.q] && img.dataset.coverFor === cur.q && !img.querySelector('img')) drawCard(false);
    } catch { /* le locandine sono facoltative */ }
  }
  function poster(f) {
    const url = st.covers[f.q];
    return `<div class="rf-poster" data-cover-for="${esc(f.q)}">${url ? `<img src="${esc(url)}" alt="" referrerpolicy="no-referrer">` : `<span class="rf-ph">${esc(f.title)}</span>`}</div>`;
  }

  function drawCard(anim = true) {
    const d = dlg(); const f = st.queue[st.i];
    const done = st.i; const left = st.queue.length - st.i;
    const seenNow = st.history.filter((h) => h.what === 'seen').length;
    const top = `${head(esc(st.list.label), true)}
      <div class="rf-progress"><span>${left ? `${done + 1} di ${st.queue.length}` : 'Finita'}</span><span>✔ ${seenNow} visti in questa raffica</span></div>
      <div class="rf-bar" aria-hidden="true"><i style="width:${st.queue.length ? (done / st.queue.length) * 100 : 100}%"></i></div>`;
    if (!f) {
      d.innerHTML = `${top}<div class="rf-end"><div class="rf-end-big">🎉</div><p><b>Lista finita!</b></p>
        <p class="muted">${seenNow ? `Hai segnato ${seenNow} film visti.` : 'Nessun film nuovo da segnare.'} Prova un'altra lista o cerca un regista.</p>
        <div class="form-actions"><button type="button" class="btn" data-rf="undo"${st.history.length ? '' : ' disabled'}>↶ Annulla l'ultimo</button><button type="button" class="btn primary" data-rf="lists">Altre liste</button></div></div>`;
      flush();
      return;
    }
    d.innerHTML = `${top}
      <div class="rf-stage">
        <div class="rf-card${anim ? ' in' : ''}" id="rf-card" tabindex="-1">
          ${poster(f)}
          <div class="rf-info"><div class="rf-title">${esc(f.title)}</div>
            <div class="rf-sub">${esc([f.year, f.director ? `regia di ${f.director}` : ''].filter(Boolean).join(' · '))}</div></div>
          <span class="rf-stamp seen" aria-hidden="true">VISTO</span><span class="rf-stamp no" aria-hidden="true">NO</span><span class="rf-stamp todo" aria-hidden="true">DA VEDERE</span>
        </div>
      </div>
      <div class="rf-actions">
        <button type="button" class="rf-btn no" data-rf="no" title="Non visto (←)"><span aria-hidden="true">✕</span>Non visto</button>
        <button type="button" class="rf-btn todo" data-rf="todo" title="Da vedere (↑)"><span aria-hidden="true">＋</span>Da vedere</button>
        <button type="button" class="rf-btn seen" data-rf="seen" title="Visto (→)"><span aria-hidden="true">✔</span>Visto</button>
      </div>
      <div class="rf-under"><button type="button" class="link" data-rf="undo"${st.history.length ? '' : ' disabled'}>↶ Annulla l'ultimo</button>
        <span class="muted small">Scorri la carta: → visto, ← non visto, ↑ da vedere</span></div>`;
    swipe($('#rf-card'));
    if (!d.contains(document.activeElement) || document.activeElement === d) $('#rf-card')?.focus({ preventScroll: true });
    prefetch();
  }

  // ---------- risposte ----------
  function answer(what) {
    const f = st.queue[st.i]; if (!f) return;
    if (what !== 'no' && !st.api.canWrite()) return;
    const now = new Date().toISOString();
    const base = { id: window.App.uid(), title: f.title, cover: st.covers[f.q] || '', year: f.year || null, director: f.director || '', wikidataId: f.q, addedAt: now };
    let item = null;
    if (what === 'seen') { item = { ...base, score: null, review: '', watchedYear: null, via: 'raffica' }; st.pending.seen.push(item); }
    if (what === 'todo') { item = { ...base, notes: '' }; st.pending.todo.push(item); }
    if (what === 'no') { const s = noSet(); s.add(f.q); saveNo(s); }
    st.history.push({ what, q: f.q, item, i: st.i });
    st.i += 1;
    if (st.pending.seen.length + st.pending.todo.length >= SAVE_EVERY) flush();
    drawCard();
  }
  async function undo() {
    const h = st.history.pop(); if (!h) return;
    if (h.what === 'no') { const s = noSet(); s.delete(h.q); saveNo(s); }
    else {
      const key = h.what === 'seen' ? 'seen' : 'todo';
      const k = st.pending[key].findIndex((x) => x.id === h.item.id);
      if (k >= 0) st.pending[key].splice(k, 1);
      else {
        if (st.saving) await st.saving;
        const j = st.pending[key].findIndex((x) => x.id === h.item.id); // non salvato: è tornato in sospeso
        if (j >= 0) st.pending[key].splice(j, 1);
        else await st.api.remove(h.what === 'seen' ? 'movies' : 'movies-watchlist', h.item.id);
      }
    }
    st.i = h.i;
    drawCard();
  }
  // salva quello che è in sospeso (un commit per file)
  function flush() {
    const batch = st.pending; if (!batch.seen.length && !batch.todo.length) return st.saving;
    st.pending = { seen: [], todo: [] };
    const prev = st.saving || Promise.resolve();
    // quello che non si riesce a salvare torna in sospeso e si riprova col prossimo salvataggio
    const job = prev.then(() => st.api.save(batch)).catch(() => batch).then((left) => {
      if (left) st.pending = { seen: [...left.seen, ...st.pending.seen], todo: [...left.todo, ...st.pending.todo] };
      if (st.saving === job) st.saving = null;
    });
    st.saving = job;
    return job;
  }

  // ---------- gesti ----------
  function swipe(card) {
    if (!card) return;
    let x0 = 0; let y0 = 0; let dx = 0; let dy = 0; let on = false;
    card.addEventListener('pointerdown', (e) => { on = true; x0 = e.clientX; y0 = e.clientY; dx = 0; dy = 0; card.setPointerCapture(e.pointerId); card.classList.add('drag'); });
    card.addEventListener('pointermove', (e) => {
      if (!on) return;
      dx = e.clientX - x0; dy = e.clientY - y0;
      card.style.transform = `translate(${dx}px, ${Math.min(dy, 40)}px) rotate(${dx / 18}deg)`;
      card.dataset.hint = dx > 60 ? 'seen' : dx < -60 ? 'no' : dy < -70 ? 'todo' : '';
    });
    const end = () => {
      if (!on) return; on = false; card.classList.remove('drag');
      const what = dx > 90 ? 'seen' : dx < -90 ? 'no' : dy < -100 ? 'todo' : null;
      if (!what) { card.style.transform = ''; card.dataset.hint = ''; return; }
      card.classList.add(`out-${what}`);
      const q = st.queue[st.i]?.q;
      setTimeout(() => { if (st.queue[st.i]?.q === q) answer(what); }, 160); // se nel frattempo hai già risposto coi pulsanti, basta quella
    };
    card.addEventListener('pointerup', end);
    card.addEventListener('pointercancel', end);
  }
  function onKey(e) {
    const d = document.getElementById('raffica-dialog');
    if (!d?.open || !st.list || e.target.matches?.('input, textarea')) return;
    const what = { ArrowRight: 'seen', ArrowLeft: 'no', ArrowUp: 'todo' }[e.key];
    if (what) { e.preventDefault(); answer(what); }
    if ((e.key === 'z' || e.key === 'Backspace') && st.history.length) { e.preventDefault(); undo(); }
  }

  // ---------- registi e attori ----------
  let timer = null;
  function onInput(e) {
    if (!e.target.matches('[data-rf-search]')) return;
    clearTimeout(timer);
    const q = e.target.value.trim(); const box = $('#rf-people');
    if (q.length < 2) { box.innerHTML = ''; return; }
    timer = setTimeout(async () => {
      const seq = ++st.seq;
      box.innerHTML = '<p class="muted small">Cerco…</p>';
      try {
        const people = await Lookup.searchPeople(q);
        if (seq !== st.seq) return;
        st.people = people;
        box.innerHTML = people.length ? people.map((p, i) => `<button type="button" class="rf-person" data-rf="person" data-i="${i}"><strong>${esc(p.name)}</strong><span>${esc(p.desc)}</span></button>`).join('')
          : '<p class="muted small">Nessun regista o attore con questo nome.</p>';
      } catch (err) { if (seq === st.seq) box.innerHTML = `<p class="muted small">Ricerca non disponibile: ${esc(err.message)}</p>`; }
    }, 400);
  }
  async function person(p) {
    const box = $('#rf-people'); box.innerHTML = `<p class="muted small">Cerco i film di ${esc(p.name)}…</p>`;
    try {
      const r = await Lookup.personFilms(p.id);
      if (!r.ids.length) { box.innerHTML = `<p class="muted small">Nessun film trovato per ${esc(p.name)}.</p>`; return; }
      startList(p.name, r.ids, r.films);
    } catch (err) { box.innerHTML = `<p class="muted small">Ricerca non disponibile: ${esc(err.message)}</p>`; }
  }

  function onClick(e) {
    const d = dlg();
    if (e.target === d) return; // niente chiusura col tocco fuori: si perde il filo
    const b = e.target.closest('[data-rf]'); if (!b || b.disabled) return;
    const a = b.dataset.rf;
    if (a === 'close') d.close();
    if (a === 'lists') { const saving = flush(); drawLists(); saving?.then(() => { if (!st.list && dlg().open) drawLists(); }); }
    if (a === 'list') { const l = st.data.lists.find((x) => x.key === b.dataset.key); if (l) startList(l.label, l.ids, st.data.films); }
    if (a === 'person') { const p = st.people[+b.dataset.i]; if (p) person(p); }
    if (a === 'seen' || a === 'no' || a === 'todo') answer(a);
    if (a === 'undo') undo();
    if (a === 'reset-no') { saveNo(new Set()); drawLists(); }
  }

  window.Raffica = { open };
})();
