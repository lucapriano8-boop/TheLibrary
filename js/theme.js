/* Aspetto del sito: automatico (scuro di sera), sempre chiaro o sempre scuro.
 *
 * Caricato nell'<head>, prima che la pagina si disegni: così di sera non c'è un lampo bianco all'apertura.
 * La scelta resta sul dispositivo (localStorage "tgl-theme"); l'ora è quella del dispositivo.
 * Il tema scuro è la classe "dark" su <html>, i colori stanno in css/dark.css.
 */
const Theme = (() => {
  const FROM = 20, TO = 7; // scuro dalle 20:00 alle 7:00
  const KEY = 'tgl-theme';
  const BAR = { light: '#f3f2ee', dark: '#121214' };
  let timer = null, memo = null; // memo: la scelta vale comunque fino alla chiusura se il browser non fa salvare
  function mode() {
    let v = memo;
    try { v = localStorage.getItem(KEY) || memo; } catch { /* memoria del browser non disponibile */ }
    return v === 'light' || v === 'dark' ? v : 'auto';
  }
  const isNight = (d = new Date()) => d.getHours() >= FROM || d.getHours() < TO;
  function apply() {
    const m = mode(); const dark = m === 'dark' || (m === 'auto' && isNight());
    document.documentElement.classList.toggle('dark', dark);
    const bar = document.querySelector('meta[name="theme-color"]'); if (bar) bar.content = dark ? BAR.dark : BAR.light;
    document.querySelectorAll('[data-theme-set]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.themeSet === m)));
    // al prossimo cambio (20:00 o 7:00) si aggiorna da solo, senza ricaricare
    clearTimeout(timer);
    if (m === 'auto') {
      const now = new Date(); const next = new Date(now);
      next.setHours(isNight(now) ? TO : FROM, 0, 1, 0); if (next <= now) next.setDate(next.getDate() + 1);
      timer = setTimeout(apply, next - now);
    }
  }
  function set(m) {
    memo = m;
    try { localStorage.setItem(KEY, m); } catch { /* resta la scelta in memoria */ }
    apply();
  }
  apply();
  document.addEventListener('DOMContentLoaded', apply);
  // il telefono ferma i timer con l'app in secondo piano: si ricontrolla quando la riapri
  document.addEventListener('visibilitychange', () => { if (!document.hidden) apply(); });
  window.addEventListener('pageshow', apply);
  window.addEventListener('storage', (e) => { if (e.key === KEY) apply(); });
  return { mode, set, apply };
})();
