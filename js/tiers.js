/* Tier list personali dei giochi (Classifica → vista "Tier").
 *
 * File nella cartella del profilo: tiers.json
 *   [{ id, name, rows: [{ id, label, color }], items: [{ id, gameId?, title, cover, row }], createdAt, updatedAt }]
 *   - row = id della fila, null = "Da sistemare"
 *   - l'ordine dentro una fila è l'ordine di `items` (il primo è il preferito)
 *   - gameId collega un gioco della classifica o dei Da giocare: titolo e copertina si prendono da lì;
 *     i giochi aggiunti "come nuovi" vivono solo nella tier list
 * Condivise: `shared: true` (e `sharedAt`) = gli altri profili la vedono, in sola lettura, in "Dagli altri" e nel diario;
 *   indirizzo diretto #classifica/tier/<id profilo>/<id lista>
 * Il voto della classifica qui non conta: l'ordine è solo quello scelto a mano.
 */
const Tiers = (() => {
  const A = () => window.App;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => A().esc(s ?? '');
  const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });

  const COLORS = ['#ff8fab', '#ffd166', '#4fd18b', '#4fd1c5', '#8e9bf0', '#ff6b6b', '#b9a6ff', '#c9c7c0'];
  const PRESETS = {
    letters: { label: 'S · A · B · C · D', rows: ['S', 'A', 'B', 'C', 'D'] },
    names: { label: 'Con i nomi', rows: ['Capolavori', 'Ottimi', 'Belli', 'Così così', 'No'] },
    empty: { label: 'Vuota', rows: ['Prima fila'] },
  };
  const presetRows = (key) => PRESETS[key].rows.map((label, i) => ({ id: A().uid(), label, color: COLORS[i % COLORS.length] }));

  const st = { pid: null, profile: null, lists: null, loading: null, error: null, openId: null, sel: null, el: null, timers: {}, dirty: new Set(), work: null, drag: null,
    users: () => [], others: null, othersAt: 0, othersLoading: null, see: null, theirs: new Map(), sharing: false };
  const dlg = () => $('#tier-dialog');
  const lists = () => st.lists || [];
  const cur = () => lists().find((l) => l.id === st.openId) || null;
  const now = () => new Date().toISOString();
  const SHARE = '<svg class="tier-share-i" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V4M8 7.5l4-4 4 4M5 12v7a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-7"/></svg>';

  // ---------- dati ----------
  function checkProfile() {
    const pid = A().profile()?.id || null;
    if (pid === st.pid) return;
    flushAll(); // con st.profile: le modifiche in sospeso restano del profilo di prima
    st.dirty.clear();
    Object.assign(st, { pid, profile: A().profile(), lists: null, loading: null, error: null, openId: null, sel: null, see: null, others: null, othersAt: 0, othersLoading: null });
    st.theirs.clear();
  }
  function load() {
    if (st.lists || st.loading) return;
    const pid = st.pid;
    st.loading = A().load('tiers').then((r) => {
      if (st.pid !== pid) return;
      st.lists = Array.isArray(r.data) ? r.data : [];
      st.error = r.source === 'empty' ? r.warning || 'errore di lettura' : null;
      st.loading = null; render();
    }).catch((e) => { if (st.pid !== pid) return; st.loading = null; st.lists = []; st.error = e.message; render(); });
  }
  const canWrite = () => {
    if (A().canWrite()) return true;
    A().toast('Per modificare serve il token GitHub (⚙ Impostazioni).', 'error');
    return false;
  };
  // salva una lista poco dopo l'ultima modifica (gli spostamenti in fila diventano un solo salvataggio)
  function touch(list, delay = 1200) {
    list.updatedAt = now();
    st.dirty.add(list.id);
    clearTimeout(st.timers[list.id]);
    st.timers[list.id] = setTimeout(() => flush(list.id), delay);
  }
  function flush(id) {
    clearTimeout(st.timers[id]); delete st.timers[id];
    if (!st.dirty.has(id)) return Promise.resolve();
    st.dirty.delete(id);
    const list = lists().find((l) => l.id === id); if (!list) return Promise.resolve();
    const copy = structuredClone(list); const { pid, profile } = st;
    return A().save('tiers', (all) => {
      const arr = Array.isArray(all) ? all : [];
      const i = arr.findIndex((l) => l.id === id);
      // condivisa o no lo decide solo setShared: un dispositivo rimasto indietro non deve toglierla
      if (i >= 0) { const { shared, sharedAt } = arr[i]; arr[i] = { ...copy, shared, sharedAt }; } else arr.push(copy);
      return arr;
    }, `Tier list: ${copy.name}`, profile).catch((e) => {
      A().toast(`Salvataggio non riuscito: ${e.message}`, 'error');
      if (st.pid !== pid || st.timers[id]) return;
      st.dirty.add(id); st.timers[id] = setTimeout(() => flush(id), 20000); // riprova da solo
    });
  }
  function flushAll() { [...st.dirty].forEach((id) => flush(id)); }
  async function removeList(id) {
    const list = lists().find((l) => l.id === id); if (!list) return;
    const { profile } = st;
    clearTimeout(st.timers[id]); delete st.timers[id]; st.dirty.delete(id);
    st.lists = lists().filter((l) => l.id !== id);
    st.openId = null; st.sel = null; render();
    try { await A().save('tiers', (all) => (Array.isArray(all) ? all : []).filter((l) => l.id !== id), `Tier list eliminata: ${list.name}`); A().toast(`“${list.name}” eliminata`); }
    catch (e) {
      A().toast(`Eliminazione non riuscita: ${e.message}`, 'error');
      if (st.profile === profile && !lists().some((l) => l.id === id)) { st.lists = [...lists(), list]; render(); } // è ancora salvata: torna visibile
    }
  }

  // ---------- condivise ----------
  // le tier list che gli altri profili hanno condiviso: [{ u, l }]
  function loadOthers(force) {
    if (st.othersLoading || (!force && Date.now() - st.othersAt < 60000)) return st.othersLoading || Promise.resolve();
    const { pid } = st;
    const p = Promise.all(st.users().filter((u) => u.id !== pid).map(async (u) => {
      const r = await Storage.load(`${u.dir}/tiers.json`);
      return (Array.isArray(r.data) ? r.data : []).filter((l) => l?.shared && Array.isArray(l.rows) && Array.isArray(l.items)).map((l) => ({ u, l }));
    })).then((all) => {
      if (st.pid !== pid) return;
      const next = all.flat().sort((a, b) => (b.l.sharedAt || '').localeCompare(a.l.sharedAt || ''));
      const changed = JSON.stringify(next.map((x) => x.l)) !== JSON.stringify((st.others || []).map((x) => x.l)) || !st.others;
      st.others = next; st.othersAt = Date.now(); st.othersLoading = null;
      if ((changed || st.see) && !cur()) render();
    }).catch(() => { if (st.pid === pid) { st.others = st.others || []; st.othersAt = Date.now(); st.othersLoading = null; if (!cur()) render(); } });
    st.othersLoading = p;
    return p;
  }
  // titoli e copertine di adesso dei giochi collegati, dalle liste di chi ha condiviso
  async function loadTheirs(u) {
    if (st.theirs.has(u.id)) return;
    const { pid } = st; st.theirs.set(u.id, new Map());
    const files = await Promise.all(['games', 'backlog'].map((k) => Storage.load(`${u.dir}/${k}.json`).then((r) => (Array.isArray(r.data) ? r.data : [])).catch(() => [])));
    if (st.pid !== pid) return;
    st.theirs.set(u.id, new Map(files.flat().map((g) => [g.id, g])));
    if (st.see?.pid === u.id) render();
  }
  // apre una tier list dal suo indirizzo (anche una mia)
  function open(pid, id) {
    try { pid = decodeURIComponent(pid); id = decodeURIComponent(id); } catch { /* link scritto male: "non disponibile" */ }
    checkProfile(); st.sel = null;
    if (pid === st.pid) { st.see = null; st.openId = id; } else { st.openId = null; st.see = { pid, id }; loadOthers(true); }
  }
  const linkOf = (l) => `${location.origin}${location.pathname}#classifica/tier/${encodeURIComponent(st.pid)}/${encodeURIComponent(l.id)}`;
  function openShare() {
    const l = cur(); if (!l) return;
    st.work = { type: 'share', id: l.id };
    const link = linkOf(l);
    openDialog('Condividi', l.shared ? `
      <p class="tier-share-on"><strong>“${esc(l.name)}” è condivisa</strong><span>Gli altri profili la trovano in Classifica → Tier e nel diario. Possono solo guardarla; se la cambi vedono la versione nuova.</span></p>
      <label class="tier-name">Indirizzo<input id="tier-link" readonly value="${esc(link)}"></label>
      <div class="tier-share-b"><button type="button" class="btn primary" data-tier="copy">Copia il link</button>${navigator.share ? '<button type="button" class="btn" data-tier="send">Invia…</button>' : ''}</div>`
      : `<p>“${esc(l.name)}” comparirà agli altri profili in Classifica → Tier e nel diario. Potranno solo guardarla.</p>
      <p class="muted small">Avrai anche un link da mandare a chi vuoi. Puoi smettere di condividerla in qualsiasi momento.</p>`,
    l.shared ? '<button type="button" class="btn danger" data-tier="unshare">Smetti di condividere</button><span class="spacer"></span><button type="button" class="btn ghost" data-tier="close">Fatto</button>'
      : '<span class="spacer"></span><button type="button" class="btn ghost" data-tier="close">Annulla</button><button type="button" class="btn primary" data-tier="share-on">Condividi</button>');
  }
  async function setShared(on) {
    const l = cur(); if (!l || st.sharing || !canWrite()) return;
    if (on && !l.items.some((i) => l.rows.some((r) => r.id === i.row))) { A().toast('Metti prima almeno un gioco in una fila.', 'error'); return; }
    const { pid, profile } = st; const before = { shared: l.shared, sharedAt: l.sharedAt };
    const put = (v) => { if (v.shared) Object.assign(l, v); else { delete l.shared; delete l.sharedAt; } };
    st.sharing = true;
    $$('[data-tier="share-on"], [data-tier="unshare"]', dlg()).forEach((b) => { b.disabled = true; });
    // il salvataggio porta con sé anche gli spostamenti ancora in sospeso
    clearTimeout(st.timers[l.id]); delete st.timers[l.id]; st.dirty.delete(l.id);
    put(on ? { shared: true, sharedAt: now() } : {});
    const copy = structuredClone(l);
    try {
      await A().save('tiers', (all) => { const arr = Array.isArray(all) ? all : []; const i = arr.findIndex((x) => x.id === copy.id); if (i >= 0) arr[i] = copy; else arr.push(copy); return arr; },
        `${on ? 'Tier list condivisa' : 'Tier list non più condivisa'}: ${copy.name}`, profile);
      A().toast(on ? `“${copy.name}” è condivisa ✔` : `“${copy.name}” ora la vedi solo tu`);
    } catch (e) {
      put(before); if (st.pid === pid) touch(l, 20000); // gli spostamenti in sospeso si riprovano, la condivisione no
      A().toast(e.message, 'error');
    } finally { st.sharing = false; }
    if (st.pid !== pid) return;
    if (st.work?.type === 'share' && st.work.id === l.id) { if (on || l.shared) openShare(); else closeDialog(); }
    render();
  }
  async function copyLink() {
    const l = cur(); if (!l) return;
    try { await navigator.clipboard.writeText(linkOf(l)); A().toast('Link copiato ✔'); } catch { const i = $('#tier-link'); i?.focus(); i?.select(); A().toast('Tieni premuto sull\'indirizzo per copiarlo.', 'info'); }
  }

  // giochi del profilo (classifica + Da giocare) da cui scegliere
  function myGames() {
    const out = []; const seen = new Set();
    const add = (g, where) => { if (!g?.id || seen.has(g.id)) return; seen.add(g.id); out.push({ id: g.id, title: g.title || '', cover: g.cover || '', where }); };
    (A().games() || []).forEach((g) => add(g, g.score != null ? 'Nella tua classifica' : 'Tra i tuoi giochi'));
    (A().backlog?.() || []).forEach((g) => add(g, 'Nei tuoi Da giocare'));
    return out;
  }
  // titolo e copertina aggiornati se il gioco è collegato
  function live(it) {
    if (it.gameId) { const g = myGames().find((x) => x.id === it.gameId); if (g) return { ...it, title: g.title, cover: g.cover || it.cover }; }
    return it;
  }
  const cover = (it, cls = '') => A().gameCover(live(it).cover, live(it).title, cls);

  // ---------- vista ----------
  function render(el = st.el) {
    if (el) st.el = el;
    if (!st.el) return;
    checkProfile(); load();
    if (!st.lists) { st.el.innerHTML = '<p class="empty">Carico le tier list…</p>'; return; }
    const list = cur();
    st.el.innerHTML = list ? listView(list) : st.see ? seeView() : overview();
    selBar();
  }

  function overview() {
    const ls = lists().slice().sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    loadOthers();
    const card = (l, u) => {
      const rows = l.rows.map((r) => ({ r, its: l.items.filter((i) => i.row === r.id) })).filter((x) => x.its.length).slice(0, 3);
      const todo = l.items.filter((i) => !l.rows.some((r) => r.id === i.row)).length;
      const mini = rows.length ? rows.map(({ r, its }) => `<div class="tier-mini-row"><span class="tier-mini-l" style="background:${r.color}">${esc(r.label.slice(0, 2))}</span>${its.slice(0, 4).map((i) => cover(i)).join('')}</div>`).join('')
        : '<div class="tier-mini-empty">vuota</div>';
      const n = l.items.length;
      return `<li><button type="button" class="tier-card" data-tier-open="${esc(l.id)}"${u ? ` data-tier-of="${esc(u.id)}"` : ''}>
        <span class="tier-mini">${mini}</span>
        <span class="tier-card-main"><span class="tier-card-t">${esc(l.name)}</span><span class="tier-card-s">${u ? `<span class="tier-by"><img src="${esc(A().avatarUrl(u.avatar))}" alt="" width="20" height="20">${esc(u.name)}</span>` : ''}${n} ${n === 1 ? 'gioco' : 'giochi'}${!u && todo ? ` · ${todo} da sistemare` : ''}${!u && l.shared ? ' · condivisa' : ''}</span></span>
        <span class="tier-chev" aria-hidden="true">›</span></button></li>`;
    };
    const cards = ls.map((l) => card(l)).join('');
    const others = st.others || [];
    return `<div class="tier-head"><h2>Le mie tier list</h2><span class="muted small">${ls.length} ${ls.length === 1 ? 'lista' : 'liste'}</span></div>
      <p class="muted small tier-note">Il tuo ordine personale: qui il voto della classifica non conta.</p>
      ${st.error ? `<p class="muted small">Non sono riuscito a leggere le tier list: ${esc(st.error)}</p>` : ''}
      <ul class="tier-cards">${cards}<li><button type="button" class="tier-new" data-tier="new">+ Nuova tier list</button></li></ul>
      ${others.length ? `<div class="tier-head tier-others"><h2>Dagli altri</h2><span class="muted small">${others.length} ${others.length === 1 ? 'lista' : 'liste'}</span></div>
      <ul class="tier-cards">${others.map(({ u, l }) => card(l, u)).join('')}</ul>` : ''}`;
  }

  // tier list condivisa da un altro profilo: si guarda soltanto
  function seeView() {
    const back = '<button type="button" class="icon-btn tier-back" data-tier="back" aria-label="Torna alle tier list">‹</button>';
    const x = (st.others || []).find(({ u, l }) => u.id === st.see.pid && l.id === st.see.id);
    if (!x) {
      const wait = !st.others || st.othersLoading;
      return `<div class="tier-top">${back}<h2 class="tier-title">${wait ? 'Tier list' : 'Tier list non disponibile'}</h2></div><p class="empty">${wait ? 'Carico la tier list…' : 'Chi l\'ha fatta non la condivide più, oppure il link non è completo.'}</p>`;
    }
    const { u, l } = x; loadTheirs(u);
    const games = st.theirs.get(u.id);
    const item = (i) => { const g = games?.get(i.gameId); const t = g?.title || i.title; return `<button type="button" class="tier-item" data-tier-name="${esc(t)}" title="${esc(t)}" aria-label="${esc(t)}">${A().gameCover(g?.cover || i.cover, t)}</button>`; };
    const n = l.items.filter((i) => l.rows.some((r) => r.id === i.row)).length; const todo = l.items.length - n;
    return `<div class="tier-top">${back}<h2 class="tier-title">${esc(l.name)}</h2></div>
      <p class="muted small tier-note tier-by"><img src="${esc(A().avatarUrl(u.avatar))}" alt="" width="20" height="20"><span>Di ${esc(u.name)}, ${n} ${n === 1 ? 'gioco' : 'giochi'}${todo ? ` (altri ${todo} ancora da sistemare)` : ''}. Tocca una copertina per il titolo.</span></p>
      <div class="tier-rows">${l.rows.map((r) => `<div class="tier-row"><div class="tier-label${String(r.label).length > 2 ? ' long' : ''}" style="background:${esc(r.color)}">${esc(r.label)}</div>
        <div class="tier-items">${l.items.filter((i) => i.row === r.id).map(item).join('')}</div></div>`).join('')}</div>`;
  }

  function listView(l) {
    const todo = l.items.filter((i) => !l.rows.some((r) => r.id === i.row));
    const item = (i) => `<button type="button" class="tier-item${st.sel === i.id ? ' sel' : ''}" data-tier-item="${esc(i.id)}" draggable="true" title="${esc(live(i).title)}" aria-label="${esc(live(i).title)}${st.sel === i.id ? ' (selezionato)' : ''}">${cover(i)}</button>`;
    const rows = l.rows.map((r) => {
      const its = l.items.filter((i) => i.row === r.id);
      return `<div class="tier-row${st.sel ? ' target' : ''}" data-tier-row="${esc(r.id)}">
        <div class="tier-label${r.label.length > 2 ? ' long' : ''}" style="background:${r.color}">${esc(r.label)}</div>
        <div class="tier-items">${its.map(item).join('')}</div></div>`;
    }).join('');
    const n = l.items.length;
    return `<div class="tier-top"><button type="button" class="icon-btn tier-back" data-tier="back" aria-label="Torna alle tier list">‹</button>
        <h2 class="tier-title">${esc(l.name)}</h2><button type="button" class="btn small" data-tier="edit">✎ Modifica</button></div>
      <div class="tier-sub"><p class="muted small">${n} ${n === 1 ? 'gioco' : 'giochi'} · ${n ? 'tocca un gioco, poi la fila dove metterlo' : 'aggiungi i giochi da mettere in ordine'}</p>
        <button type="button" class="btn small tier-share${l.shared ? ' on' : ''}" data-tier="share">${SHARE}${l.shared ? 'Condivisa' : 'Condividi'}</button></div>
      <div class="tier-rows">${rows || '<p class="empty">Nessuna fila: aggiungine una da Modifica.</p>'}</div>
      <div class="tier-tray${st.sel ? ' target' : ''}" data-tier-row="">
        <div class="tier-tray-head"><strong>Da sistemare · ${todo.length}</strong><button type="button" class="link-btn" data-tier="add">+ Aggiungi giochi</button></div>
        <div class="tier-items">${todo.map(item).join('') || '<span class="muted small">Qui finiscono i giochi appena aggiunti.</span>'}</div></div>`;
  }

  // barra in basso col gioco selezionato
  function selBar() {
    let bar = $('#tier-selbar');
    const l = cur(); const it = l && l.items.find((i) => i.id === st.sel);
    if (!it) { if (bar) bar.remove(); st.sel = null; return; }
    if (!bar) { bar = document.createElement('div'); bar.id = 'tier-selbar'; bar.className = 'tier-selbar'; document.body.appendChild(bar); }
    bar.innerHTML = `${cover(it)}<div class="tier-selbar-main"><strong>${esc(live(it).title)}</strong><span>Tocca una fila per metterlo lì</span></div>
      <button type="button" class="btn small" data-tier="menu">Opzioni</button><button type="button" class="btn small ghost" data-tier="unsel">Annulla</button>`;
  }

  // ---------- azioni ----------
  function moveTo(itemId, rowId, beforeId = null) {
    const l = cur(); if (!l || !canWrite()) return;
    const i = l.items.findIndex((x) => x.id === itemId); if (i < 0) return;
    const [it] = l.items.splice(i, 1);
    it.row = rowId || null;
    let at = -1;
    if (beforeId) at = l.items.findIndex((x) => x.id === beforeId);
    if (at < 0) { // in fondo alla fila
      const last = l.items.map((x, k) => (x.row === it.row ? k : -1)).filter((k) => k >= 0).pop();
      at = last == null ? l.items.length : last + 1;
    }
    l.items.splice(at, 0, it);
    touch(l);
  }
  function shift(itemId, dir) {
    const l = cur(); if (!l || !canWrite()) return;
    const it = l.items.find((x) => x.id === itemId); if (!it) return;
    const same = l.items.filter((x) => x.row === it.row);
    const k = same.indexOf(it); const other = same[k + dir]; if (!other) return;
    const a = l.items.indexOf(it); const b = l.items.indexOf(other);
    [l.items[a], l.items[b]] = [l.items[b], l.items[a]];
    touch(l);
  }

  function openDialog(title, body, actions) {
    const d = dlg();
    d.innerHTML = `<div class="dialog-head"><h2>${title}</h2><button type="button" class="icon-btn" data-tier="close" aria-label="Chiudi">✕</button></div>
      <div class="tier-dlg-body">${body}</div>${actions ? `<div class="form-actions">${actions}</div>` : ''}`;
    if (!d.open) d.showModal();
  }
  const closeDialog = () => { const w = st.work; st.work = null; if (dlg().open) dlg().close(); if (w?.type === 'menu' && st.sel) { st.sel = null; render(); } };

  // menu del gioco: fila, ordine, togli
  function openMenu(id) {
    const l = cur(); const it = l?.items.find((i) => i.id === id); if (!it) return;
    const row = l.rows.find((r) => r.id === it.row);
    const same = l.items.filter((x) => x.row === it.row); const k = same.indexOf(it);
    st.work = { type: 'menu', id };
    openDialog(esc(live(it).title), `
      <div class="tier-menu-top">${cover(it)}<span class="muted small">${row ? `Fila ${esc(row.label)} · ${k + 1}° su ${same.length}` : 'Da sistemare'}</span></div>
      <span class="m-label">Sposta nella fila</span>
      <div class="tier-menu-rows">${l.rows.map((r) => `<button type="button" class="tier-menu-row${r.id === it.row ? ' on' : ''}" style="background:${r.color}" data-tier-to="${esc(r.id)}">${esc(r.label)}</button>`).join('')}
        <button type="button" class="tier-menu-row todo${!row ? ' on' : ''}" data-tier-to="">Da sistemare</button></div>
      <span class="m-label">Ordine nella fila</span>
      <div class="tier-menu-2"><button type="button" class="btn" data-tier="up" ${k <= 0 ? 'disabled' : ''}>← Più su</button><button type="button" class="btn" data-tier="down" ${k >= same.length - 1 ? 'disabled' : ''}>Più giù →</button></div>`,
    '<button type="button" class="btn danger" data-tier="drop">Togli dalla lista</button><span class="spacer"></span><button type="button" class="btn primary" data-tier="close">Fatto</button>');
  }

  // nuova tier list o modifica (nome e file)
  function openEdit(isNew) {
    const l = isNew ? null : cur();
    st.work = { type: 'edit', isNew, preset: 'letters', rows: isNew ? presetRows('letters') : structuredClone(l.rows), name: l?.name || '' };
    drawEdit();
  }
  function drawEdit() {
    const w = st.work;
    const rows = w.rows.map((r, i) => `<div class="tier-edit-row" data-i="${i}">
        <button type="button" class="tier-swatch" style="background:${r.color}" data-tier="color" data-i="${i}" title="Cambia colore" aria-label="Cambia colore della fila"></button>
        <input data-tier-label="${i}" value="${esc(r.label)}" maxlength="30" aria-label="Nome della fila ${i + 1}">
        <button type="button" class="icon-btn" data-tier="row-up" data-i="${i}" ${i === 0 ? 'disabled' : ''} aria-label="Fila più su">↑</button>
        <button type="button" class="icon-btn" data-tier="row-down" data-i="${i}" ${i === w.rows.length - 1 ? 'disabled' : ''} aria-label="Fila più giù">↓</button>
        <button type="button" class="icon-btn" data-tier="row-del" data-i="${i}" aria-label="Togli la fila">✕</button></div>`).join('');
    openDialog(w.isNew ? 'Nuova tier list' : 'Modifica tier list', `
      <label class="tier-name">Nome<input id="tier-name" value="${esc(w.name)}" maxlength="60" placeholder="Es. Souls e soulslike" autocomplete="off"></label>
      <span class="m-label">File</span>
      ${w.isNew ? `<div class="m-filters">${Object.entries(PRESETS).map(([k, p]) => `<button type="button" class="chip m-chip${w.preset === k ? ' on' : ''}" data-tier="preset" data-k="${k}">${p.label}</button>`).join('')}</div>` : ''}
      <div class="tier-edit-rows">${rows}</div>
      <button type="button" class="link-btn" data-tier="row-add">+ Aggiungi una fila</button>
      <p class="muted small">Tocca il colore per cambiarlo. ${w.isNew ? '' : 'I giochi di una fila tolta tornano in “Da sistemare”.'}</p>`,
    `${w.isNew ? '' : '<button type="button" class="btn danger" data-tier="delete">Elimina</button>'}<span class="spacer"></span>
      <button type="button" class="btn ghost" data-tier="close">Annulla</button><button type="button" class="btn primary" data-tier="save-edit">${w.isNew ? 'Crea e aggiungi giochi' : 'Salva'}</button>`);
  }
  const readEdit = () => {
    const w = st.work; if (!w) return;
    const n = $('#tier-name'); if (n) w.name = n.value;
    $$('[data-tier-label]', dlg()).forEach((inp) => { const r = w.rows[+inp.dataset.tierLabel]; if (r) r.label = inp.value; });
  };
  function saveEdit() {
    readEdit();
    const w = st.work; const name = w.name.trim();
    if (!name) { $('#tier-name')?.focus(); A().toast('Dai un nome alla tier list.', 'error'); return; }
    if (!canWrite()) return;
    const rows = w.rows.map((r, i) => ({ ...r, label: r.label.trim() || `Fila ${i + 1}` }));
    if (w.isNew) {
      const l = { id: A().uid(), name, rows, items: [], createdAt: now(), updatedAt: now() };
      st.lists = [...lists(), l]; st.openId = l.id;
      touch(l, 0);
      render(); openAdd();
    } else {
      const l = cur(); if (!l) return;
      l.name = name; l.rows = rows;
      l.items.forEach((i) => { if (i.row && !rows.some((r) => r.id === i.row)) i.row = null; });
      touch(l, 0); closeDialog(); render();
    }
  }

  // aggiungi giochi: dai tuoi giochi o nuovi
  function openAdd() {
    if (!cur()) return;
    st.work = { type: 'add', q: '', picked: new Set(), extra: [] };
    openDialog('Aggiungi giochi', `<input type="search" id="tier-q" placeholder="Cerca tra i tuoi giochi…" autocomplete="off" aria-label="Cerca un gioco">
      <div id="tier-add-list"></div>`,
    '<span class="spacer"></span><button type="button" class="btn ghost" data-tier="close">Annulla</button><button type="button" class="btn primary" data-tier="add-save" id="tier-add-save">Aggiungi</button>');
    drawAdd();
    setTimeout(() => $('#tier-q')?.focus(), 50);
  }
  function drawAdd() {
    const w = st.work; const l = cur(); if (!w || w.type !== 'add' || !l) return;
    const inList = new Set(l.items.map((i) => i.gameId).filter(Boolean));
    const inTitles = new Set(l.items.map((i) => norm(live(i).title)));
    const q = norm(w.q);
    const all = myGames().filter((g) => !q || norm(g.title).includes(q)).sort((a, b) => collator.compare(a.title, b.title));
    const shown = all.slice(0, 60);
    const row = (g) => {
      const has = inList.has(g.id); const on = w.picked.has(g.id);
      return `<button type="button" class="tier-pick${on ? ' on' : ''}" data-tier-pick="${esc(g.id)}" ${has ? 'disabled' : ''}>
        ${A().gameCover(g.cover, g.title)}<span class="tier-pick-main"><strong>${esc(g.title)}</strong><span class="muted small">${has ? 'Già in questa tier list' : esc(g.where)}</span></span>
        <span class="tier-box" aria-hidden="true">${on || has ? '✓' : ''}</span></button>`;
    };
    const exact = q && (all.some((g) => norm(g.title) === q) || inTitles.has(q) || w.extra.some((x) => norm(x) === q));
    $('#tier-add-list').innerHTML = `
      ${w.extra.length ? `<span class="m-label">Nuovi, solo in questa tier list</span>${w.extra.map((t, k) => `<div class="tier-pick on">${A().gameCover('', t)}<span class="tier-pick-main"><strong>${esc(t)}</strong><span class="muted small">Nuovo</span></span><button type="button" class="icon-btn" data-tier="extra-del" data-i="${k}" aria-label="Togli">✕</button></div>`).join('')}` : ''}
      <span class="m-label">Dai tuoi giochi</span>
      ${shown.map(row).join('') || `<p class="muted small">${q ? 'Nessuno dei tuoi giochi con questo nome.' : 'Non hai ancora giochi in classifica o in Da giocare.'}</p>`}
      ${all.length > shown.length ? `<p class="muted small">Altri ${all.length - shown.length}: scrivi per cercarli.</p>` : ''}
      ${q && !exact ? `<span class="m-label">Non è tra i tuoi giochi?</span><button type="button" class="tier-new-game" data-tier="extra-add"><span class="tier-plus">+</span><span class="tier-pick-main"><strong>Aggiungi «${esc(w.q.trim())}» come nuovo</strong><span class="muted small">Solo in questa tier list</span></span></button>` : ''}`;
    const n = w.picked.size + w.extra.length;
    const b = $('#tier-add-save'); if (b) { b.textContent = n ? `Aggiungi ${n} ${n === 1 ? 'gioco' : 'giochi'}` : 'Aggiungi'; b.disabled = !n; }
  }
  async function saveAdd() {
    const w = st.work; const l = cur(); if (!w || !l || !canWrite()) return;
    const games = myGames();
    const add = [...w.picked].map((id) => games.find((g) => g.id === id)).filter(Boolean).map((g) => ({ id: A().uid(), gameId: g.id, title: g.title, cover: g.cover || '', row: null }));
    const extra = w.extra.map((t) => ({ id: A().uid(), title: t, cover: '', row: null }));
    l.items.push(...add, ...extra);
    touch(l, 0); closeDialog(); render();
    A().toast(`${add.length + extra.length} ${add.length + extra.length === 1 ? 'gioco aggiunto' : 'giochi aggiunti'} in “Da sistemare”`);
    // copertina dei giochi nuovi: la cerco da sola (se la trovo la salvo)
    if (extra.length) {
      for (const it of extra) {
        try {
          const r = await Lookup.search(it.title, 3);
          const c = r.find((x) => x.cover)?.cover;
          if (c && l.items.includes(it)) { it.cover = c; touch(l); render(); }
        } catch { /* niente copertina */ }
      }
    }
  }

  // ---------- eventi ----------
  function onClick(e) {
    const t = e.target;
    const open = t.closest('[data-tier-open]');
    if (open) {
      if (open.dataset.tierOf) { st.see = { pid: open.dataset.tierOf, id: open.dataset.tierOpen }; st.openId = null; } else { st.see = null; st.openId = open.dataset.tierOpen; }
      st.sel = null; render(); window.scrollTo({ top: 0 }); return;
    }
    const name = t.closest('[data-tier-name]');
    if (name) { A().toast(name.dataset.tierName, 'info'); return; }
    const item = t.closest('[data-tier-item]');
    if (item && st.el?.contains(item)) {
      const id = item.dataset.tierItem;
      st.sel = st.sel === id ? null : id; // secondo tocco: deseleziona
      render(); return;
    }
    const row = t.closest('[data-tier-row]');
    if (row && st.sel && st.el?.contains(row)) { const id = st.sel; st.sel = null; moveTo(id, row.dataset.tierRow); render(); return; }
    const pick = t.closest('[data-tier-pick]');
    if (pick && st.work?.type === 'add') { const id = pick.dataset.tierPick; if (st.work.picked.has(id)) st.work.picked.delete(id); else st.work.picked.add(id); drawAdd(); return; }
    const to = t.closest('[data-tier-to]');
    if (to && st.work?.type === 'menu') { moveTo(st.work.id, to.dataset.tierTo); render(); openMenu(st.work.id); return; }
    const a = t.closest('[data-tier]'); if (!a) return;
    const act = a.dataset.tier; const i = Number(a.dataset.i);
    const w = st.work;
    if (act === 'new') { if (canWrite()) openEdit(true); }
    if (act === 'back') { if (cur()) flush(cur().id); st.openId = null; st.see = null; st.sel = null; if (/^#classifica\/tier\//.test(location.hash)) history.replaceState(null, '', '#classifica'); render(); window.scrollTo({ top: 0 }); }
    if (act === 'share') { if (canWrite()) openShare(); }
    if (act === 'share-on') setShared(true);
    if (act === 'unshare') setShared(false);
    if (act === 'copy') copyLink();
    if (act === 'send') { const l = cur(); if (l) navigator.share({ title: l.name, text: `La mia tier list: ${l.name}`, url: linkOf(l) }).catch(() => {}); }
    if (act === 'edit') openEdit(false);
    if (act === 'add') { if (canWrite()) openAdd(); }
    if (act === 'close') closeDialog();
    if (act === 'unsel') { st.sel = null; render(); }
    if (act === 'menu' && st.sel) openMenu(st.sel);
    if (act === 'up' || act === 'down') { shift(w.id, act === 'up' ? -1 : 1); render(); openMenu(w.id); }
    if (act === 'drop' && w?.type === 'menu') {
      const l = cur(); if (!l || !canWrite()) return;
      l.items = l.items.filter((x) => x.id !== w.id); if (st.sel === w.id) st.sel = null;
      touch(l); closeDialog(); render();
    }
    if (w?.type === 'edit') {
      readEdit();
      if (act === 'preset') { w.preset = a.dataset.k; w.rows = presetRows(w.preset); drawEdit(); }
      if (act === 'color') { const r = w.rows[i]; r.color = COLORS[(COLORS.indexOf(r.color) + 1) % COLORS.length]; drawEdit(); }
      if (act === 'row-up' && i > 0) { [w.rows[i - 1], w.rows[i]] = [w.rows[i], w.rows[i - 1]]; drawEdit(); }
      if (act === 'row-down' && i < w.rows.length - 1) { [w.rows[i + 1], w.rows[i]] = [w.rows[i], w.rows[i + 1]]; drawEdit(); }
      if (act === 'row-del') { w.rows.splice(i, 1); drawEdit(); }
      if (act === 'row-add') { if (w.rows.length >= 12) { A().toast('Al massimo 12 file.', 'error'); return; } w.rows.push({ id: A().uid(), label: '', color: COLORS[w.rows.length % COLORS.length] }); drawEdit(); $$('[data-tier-label]', dlg()).pop()?.focus(); }
      if (act === 'save-edit') saveEdit();
      if (act === 'delete') { const l = cur(); if (l && canWrite() && confirm(`Eliminare la tier list “${l.name}”? I giochi restano nella tua classifica.`)) { closeDialog(); removeList(l.id); } }
    }
    if (w?.type === 'add') {
      if (act === 'extra-add') { const q = (w.q || '').trim().slice(0, 120); if (q) { w.extra.push(q); w.q = ''; $('#tier-q').value = ''; drawAdd(); $('#tier-q').focus(); } }
      if (act === 'extra-del') { w.extra.splice(i, 1); drawAdd(); }
      if (act === 'add-save') saveAdd();
    }
  }

  // trascinare (computer): su una fila va in fondo, su un gioco va prima di lui
  function onDragStart(e) { const it = e.target.closest?.('[data-tier-item]'); if (!it) return; st.drag = it.dataset.tierItem; e.dataTransfer.effectAllowed = 'move'; try { e.dataTransfer.setData('text/plain', st.drag); } catch { /* ignore */ } }
  function onDragOver(e) { if (st.drag && e.target.closest?.('[data-tier-row]')) { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; } }
  function onDrop(e) {
    const row = e.target.closest?.('[data-tier-row]'); if (!row || !st.drag) return;
    e.preventDefault();
    const over = e.target.closest('[data-tier-item]');
    const id = st.drag; st.drag = null; st.sel = null;
    moveTo(id, row.dataset.tierRow, over && over.dataset.tierItem !== id ? over.dataset.tierItem : null);
    render();
  }

  function bind(users) {
    st.users = users;
    document.addEventListener('click', (e) => {
      if (e.target.closest('#tier-view, #tier-dialog, #tier-selbar')) onClick(e);
    });
    document.addEventListener('dragstart', (e) => { if (e.target.closest?.('#tier-view')) onDragStart(e); });
    document.addEventListener('dragover', (e) => { if (e.target.closest?.('#tier-view')) onDragOver(e); });
    document.addEventListener('drop', (e) => { if (e.target.closest?.('#tier-view')) onDrop(e); });
    document.addEventListener('dragend', () => { st.drag = null; });
    document.addEventListener('input', (e) => {
      if (e.target.id === 'tier-q' && st.work?.type === 'add') { st.work.q = e.target.value; drawAdd(); }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && e.target.id === 'tier-q' && st.work?.type === 'add') { e.preventDefault(); $('[data-tier="extra-add"]')?.click(); }
      if (e.key === 'Escape' && st.sel && !dlg()?.open) { st.sel = null; render(); }
    });
    // chiuso il menu del gioco, il gioco non resta selezionato
    dlg()?.addEventListener('close', () => { const w = st.work; st.work = null; if (w?.type === 'menu' && st.sel) { st.sel = null; render(); } });
    window.addEventListener('pagehide', flushAll);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushAll(); });
  }

  // uscendo dalla vista Tier (altra pagina o altra vista della classifica) la barra di selezione sparisce
  function hide() { st.sel = null; $('#tier-selbar')?.remove(); flushAll(); }

  // riaprendo il sito: rilegge le liste (magari cambiate da un altro dispositivo) se qui non c'è niente in sospeso
  async function refresh() {
    if (st.others && st.el && !st.el.hidden && !st.sel && !cur()) loadOthers(true);
    if (!st.lists || st.loading || st.dirty.size || st.sel || st.pid !== A().profile()?.id) return;
    const { pid } = st; const before = JSON.stringify(st.lists);
    const r = await A().load('tiers');
    if (st.pid !== pid || r.source === 'empty' || st.dirty.size || st.sel || dlg().open || JSON.stringify(st.lists) !== before || !Array.isArray(r.data)) return;
    if (JSON.stringify(r.data) !== before) { st.lists = r.data; if (st.el && !st.el.hidden) render(); }
  }

  return { render, bind, open, hide, flushAll, refresh };
})();
