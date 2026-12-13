/* "Cosa guardo / gioco / leggo stasera?": una finestra dal basso che pesca a caso
 * tra le cose in corso e ti dice dove sei arrivato. Solo consiglio: non salva niente.
 *
 * Pick.open({
 *   kicker: 'Stasera guarda…', noun: ['serie in corso', 'serie in corso'],
 *   pools: [{ key, label, items, on }],   // gruppi accendibili (es. In corso / Da giocare); basta un gruppo
 *   card: (item) => ({ cover | coverHTML, title, where, label, big, sub, bar: { n, done } | null, note }),
 *   ok: (item) => '▶ Ok, guardo questa',
 * })
 * Pick.cardHTML(text, sub, attrs)  → la scheda scura col dado da mettere in cima alla sezione
 */
(() => {
  const esc = (s) => window.App.esc(s);
  const st = { cfg: null, cur: null, seen: [] };

  function dlg() {
    let d = document.getElementById('pick-dialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'pick-dialog'; d.className = 'pick-sheet'; d.setAttribute('aria-labelledby', 'pick-title');
      document.body.appendChild(d);
      d.addEventListener('click', (e) => {
        if (e.target === d) { d.close(); return; } // tocco fuori dalla scheda
        const b = e.target.closest('[data-pick]'); if (!b) return;
        const a = b.dataset.pick;
        if (a === 'close') d.close();
        if (a === 'again') { roll(); draw(true); }
        if (a === 'pool') {
          const p = st.cfg.pools.find((x) => x.key === b.dataset.key); if (!p) return;
          p.on = !p.on; if (!pool().length) p.on = true;
          roll(); draw(true);
        }
      });
    }
    return d;
  }
  const pool = () => st.cfg.pools.filter((p) => p.on).flatMap((p) => p.items);

  // a caso, evitando di riproporre subito quelle appena uscite
  function roll() {
    const all = pool();
    if (!all.length) { st.cur = null; return; }
    const fresh = all.filter((x) => !st.seen.includes(x));
    const from = fresh.length ? fresh : all.filter((x) => x !== st.cur);
    const src = from.length ? from : all;
    st.cur = src[Math.floor(Math.random() * src.length)];
    st.seen = [st.cur, ...st.seen].slice(0, Math.max(0, all.length - 1));
  }

  function bar(n, done) {
    if (!n) return '';
    if (n > 40) return `<div class="pick-line" aria-hidden="true"><i style="width:${Math.min(100, (done / n) * 100)}%"></i></div>`;
    return `<div class="pick-bars" aria-hidden="true">${Array.from({ length: n }, (_, i) => `<i class="${i < done ? 'on' : i === done ? 'next' : ''}"></i>`).join('')}</div>`;
  }

  function draw(again = false) {
    const c = st.cfg; const all = pool(); const x = st.cur;
    const d = dlg();
    const k = x ? c.card(x) : null;
    d.innerHTML = `<div class="pick-in">
      <div class="pick-grab" aria-hidden="true"></div>
      <div class="pick-top"><span class="pick-kicker" id="pick-title">🎲 ${esc(c.kicker)}</span>
        <span class="pick-count">tra ${all.length} ${esc(all.length === 1 ? c.noun[0] : c.noun[1])}</span>
        <button type="button" class="icon-btn pick-x" data-pick="close" aria-label="Chiudi">✕</button></div>
      ${c.pools.length > 1 ? `<div class="pick-pools">${c.pools.map((p) => `<button type="button" class="pick-pool" data-pick="pool" data-key="${esc(p.key)}" aria-pressed="${p.on}"${!p.items.length ? ' disabled' : ''}>${esc(p.label)} · ${p.items.length}</button>`).join('')}</div>` : ''}
      ${k ? `<div class="pick-card${again ? ' pop' : ''}">
        <div class="pick-hero">${k.coverHTML || window.App.coverHTML(k.cover, k.title, 'pick-cover')}
          <div class="pick-hero-t"><div class="pick-title">${esc(k.title)}</div><div class="pick-where">${k.where}</div></div></div>
        <div class="pick-box"><div class="pick-label">${esc(k.label)}</div><div class="pick-big">${esc(k.big)}</div>
          ${k.sub ? `<div class="pick-sub">${esc(k.sub)}</div>` : ''}
          ${k.bar ? bar(k.bar.n, k.bar.done) : ''}
          ${k.note ? `<div class="pick-note">${esc(k.note)}</div>` : ''}</div>
      </div>
      <div class="pick-actions"><button type="button" class="btn primary" data-pick="close">${esc(c.ok(x))}</button>
        <button type="button" class="btn" data-pick="again"${all.length < 2 ? ' disabled' : ''}>🎲 Un'altra</button></div>`
      : `<p class="empty">${esc(c.empty || 'Niente da proporre.')}</p>`}
    </div>`;
    if (!d.open) d.showModal();
  }

  function open(cfg) {
    st.cfg = cfg; st.cur = null; st.seen = [];
    if (!pool().length) { const p = cfg.pools.find((x) => x.items.length); if (p) p.on = true; }
    roll(); draw();
  }

  const cardHTML = (text, sub, attrs) => `<button type="button" class="card pick-promo" ${attrs}>
    <span class="pick-die" aria-hidden="true">🎲</span>
    <span class="pick-promo-t"><strong>${esc(text)}</strong><span>${esc(sub)}</span></span><span class="pick-chev" aria-hidden="true">›</span></button>`;

  window.Pick = { open, cardHTML };
})();
