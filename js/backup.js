/*
 * Backup settimanale (⚙ Impostazioni). Ogni lunedì .github/workflows/backup.yml copia data/ nel branch `backup`
 * (tools/backup.py). Qui si sceglie una data, si vede cosa è cambiato da allora e si ripristinano le liste scelte
 * del profilo aperto. Il ripristino è un salvataggio normale e, finché la pagina resta aperta, si può annullare.
 */
const Backup = (() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const A = () => window.App;
  const LABELS = {
    games: 'Giochi', upcoming: 'Uscite', backlog: 'Da giocare', collection: 'Collezione', consoles: 'Console', goals: 'Obiettivi', tiers: 'Tier list',
    manga: 'Fumetti', books: 'Libri', 'books-wishlist': 'Libri da comprare', movies: 'Film visti', 'movies-watchlist': 'Film da vedere',
    'movies-owned': 'Film in possesso', series: 'Serie TV', 'series-watchlist': 'Serie da vedere',
  };
  const OLD_DAYS = 9; // oltre, l'azione settimanale probabilmente si è fermata

  // index = backup disponibili; rows = confronto con la data scelta; undo = liste com'erano prima dell'ultimo ripristino
  const st = { pid: null, index: null, error: '', sel: null, rows: null, picked: new Set(), undo: null, seq: 0, busy: false };
  const profile = () => A().profile();
  const day = (iso) => new Date(iso).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  function url(path) {
    const c = Storage.getConfig();
    if (!c.owner || !c.repo) throw new Error('Manca il collegamento a GitHub.');
    return `https://raw.githubusercontent.com/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/backup/${path}`;
  }
  async function getList(path) {
    const r = await fetch(url(path));
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`GitHub ha risposto ${r.status}`);
    const d = await r.json();
    if (!Array.isArray(d)) throw new Error('File del backup non valido.');
    return d;
  }

  // cosa cambierebbe rispetto a ora ripristinando la lista
  const keyOf = (x) => String(x.id ?? x.year ?? JSON.stringify(x));
  function compare(cur, old) {
    const a = new Map(cur.map((x) => [keyOf(x), JSON.stringify(x)])); const b = new Map(old.map((x) => [keyOf(x), JSON.stringify(x)]));
    let back = 0; let gone = 0; let changed = 0;
    b.forEach((v, k) => { if (!a.has(k)) back++; else if (a.get(k) !== v) changed++; });
    a.forEach((v, k) => { if (!b.has(k)) gone++; });
    return { back, gone, changed, same: JSON.stringify(cur) === JSON.stringify(old) };
  }
  function describe(d) {
    const parts = [d.back && `${d.back} da recuperare`, d.changed && `${d.changed} ${d.changed === 1 ? 'diverso' : 'diversi'}`, d.gone && `${d.gone} aggiunt${d.gone === 1 ? 'o' : 'i'} dopo`].filter(Boolean);
    return parts.join(' · ') || 'ordine diverso';
  }

  async function show() {
    const pid = profile()?.id || null;
    if (st.pid !== pid) Object.assign(st, { pid, sel: null, rows: null, picked: new Set(), undo: null });
    const seq = ++st.seq; st.error = '';
    render();
    try {
      const list = await getList(`index.json?t=${Math.floor(Date.now() / 300e3)}`);
      if (seq !== st.seq) return;
      st.index = list || [];
    } catch (e) { if (seq !== st.seq) return; st.error = e.message; }
    render();
  }
  const mine = () => (st.index || []).filter((b) => b.profiles?.[st.pid] && Object.keys(b.profiles[st.pid]).length);

  async function choose(id) {
    if (st.busy) return;
    const b = mine().find((x) => x.id === id); const p = profile();
    Object.assign(st, { sel: b ? id : null, rows: null, picked: new Set(), error: '' });
    const seq = ++st.seq; render();
    if (!b) return;
    try {
      const rows = await Promise.all(Object.keys(LABELS).filter((k) => k in b.profiles[p.id]).map(async (kind) => {
        const [raw, now] = await Promise.all([getList(`${id}/${p.dir}/${kind}.json`), A().load(kind)]);
        if (!raw) throw new Error(`Nel backup manca “${LABELS[kind]}”.`);
        if (now.source !== 'github') throw new Error(now.warning || 'Non riesco a leggere i dati attuali.'); // con una copia vecchia il confronto sarebbe sbagliato
        const old = A().normalize(kind, raw);
        return { kind, old, n: old.length, now: now.data.length, diff: compare(now.data, old) };
      }));
      if (seq !== st.seq) return;
      st.rows = rows;
    } catch (e) { if (seq !== st.seq) return; st.error = e.message; }
    render();
  }

  // scrive le liste; restituisce com'era ognuna subito prima
  async function write(items, message) {
    const done = [];
    st.busy = true; A().busy(true, 'Ripristino in corso…');
    try {
      await Tiers.flushAll();
      for (const { kind, data } of items) {
        let prev = null;
        await A().save(kind, (l) => { prev = structuredClone(l); return structuredClone(data); }, `${message}: ${LABELS[kind]}`); // eslint-disable-line no-await-in-loop
        done.push({ kind, data: prev });
      }
      return { done };
    } catch (e) { return { done, error: e.message }; } finally {
      st.busy = false; A().busy(false);
      if (done.length) { Media.reset(); await A().reload(); await Tiers.refresh(); }
    }
  }
  async function restore() {
    if (st.busy || !st.rows || !st.picked.size) return;
    if (!A().canWrite()) { A().toast('Per ripristinare serve il token GitHub.', 'error'); return; }
    const b = mine().find((x) => x.id === st.sel); const rows = st.rows.filter((r) => st.picked.has(r.kind));
    const lose = rows.reduce((n, r) => n + r.diff.gone, 0);
    if (!confirm(`Riportare ${rows.map((r) => `“${LABELS[r.kind]}”`).join(', ')} del profilo ${profile().name} a ${day(b.at)}?${lose ? `\n\nSpariscono ${lose === 1 ? 'la voce aggiunta' : `le ${lose} voci aggiunte`} dopo quella data.` : ''}`)) return;
    const r = await write(rows.map((x) => ({ kind: x.kind, data: x.old })), `Ripristinato dal backup del ${b.at.slice(0, 10)}`);
    if (r.done.length) st.undo = r.done;
    A().toast(r.error ? `Ripristino incompleto: ${r.error}` : 'Backup ripristinato ✔', r.error ? 'error' : undefined);
    choose(st.sel);
  }
  async function undo() {
    if (st.busy || !st.undo) return;
    const r = await write(st.undo, 'Ripristino annullato');
    const did = new Set(r.done.map((x) => x.kind)); const left = st.undo.filter((x) => !did.has(x.kind));
    st.undo = left.length ? left : null;
    A().toast(r.error ? `Non tutto è tornato com'era: ${r.error}` : 'Ripristino annullato ✔', r.error ? 'error' : undefined);
    if (st.sel) choose(st.sel); else render();
  }

  function body() {
    const err = st.error ? `<p class="muted small">⚠️ ${A().esc(st.error)} <button type="button" class="btn small" data-bk="retry">Riprova</button></p>` : '';
    if (!st.index) return err || '<p class="muted small">Cerco i backup…</p>';
    const list = mine();
    if (!list.length) return `${err}<p class="muted small">Non c'è ancora nessun backup di questo profilo: il prossimo parte da solo lunedì.</p>`;
    const age = Math.floor((Date.now() - Date.parse(list[0].at)) / 864e5);
    const same = st.rows?.filter((r) => r.diff.same).length || 0;
    const rows = st.rows?.filter((r) => !r.diff.same).map((r) => `<li><label><input type="checkbox" data-bk-kind="${r.kind}" ${st.picked.has(r.kind) ? 'checked' : ''}>
        <span class="bk-main"><b>${LABELS[r.kind]}</b><span class="muted small">${describe(r.diff)}</span></span>
        <span class="muted small bk-n">${r.n === r.now ? r.n : `${r.n} · ora ${r.now}`}</span></label></li>`).join('');
    return `<p class="${age > OLD_DAYS ? '' : 'muted '}small">${age > OLD_DAYS ? `⚠️ L'ultimo backup è di ${age} giorni fa: controlla “Backup settimanale” nelle Actions di GitHub.` : `Ultimo backup: ${day(list[0].at)}.`}</p>
      <label class="bk-date">Torna a<select data-bk-date ${st.busy ? 'disabled' : ''}><option value="">Scegli una data…</option>${list.map((b) => `<option value="${A().esc(b.id)}" ${b.id === st.sel ? 'selected' : ''}>${day(b.at)}</option>`).join('')}</select></label>
      ${err}${st.sel && !st.rows && !st.error ? '<p class="muted small">Confronto con i dati di adesso…</p>' : ''}
      ${rows ? `<ul class="bk-list">${rows}</ul>${same ? `<p class="muted small">${same === 1 ? "L'altra lista è uguale" : `Le altre ${same} liste sono uguali`} a ora.</p>` : ''}` : ''}
      ${st.rows && !rows ? '<p class="muted small">Da allora non è cambiato niente.</p>' : ''}
      <div class="form-actions left">${rows ? `<button type="button" class="btn primary" data-bk="restore" ${st.picked.size ? '' : 'disabled'}>Ripristina le liste scelte</button>` : ''}
        ${st.undo ? '<button type="button" class="btn" data-bk="undo">↩ Annulla l\'ultimo ripristino</button>' : ''}</div>`;
  }
  function render() { const box = $('#backup-weekly'); if (box) box.innerHTML = body(); }

  function bind() {
    const box = $('#backup-weekly');
    box.addEventListener('change', (e) => {
      if (e.target.matches('[data-bk-date]')) choose(e.target.value);
      const k = e.target.dataset.bkKind;
      if (k) { if (e.target.checked) st.picked.add(k); else st.picked.delete(k); $('[data-bk="restore"]', box).disabled = !st.picked.size; }
    });
    box.addEventListener('click', (e) => {
      const a = e.target.closest('[data-bk]')?.dataset.bk;
      if (a === 'restore') restore();
      if (a === 'undo') undo();
      if (a === 'retry') { if (st.index && st.sel) choose(st.sel); else show(); }
    });
  }
  return { show, bind };
})();
