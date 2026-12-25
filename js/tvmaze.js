/*
 * Serie TV da TVmaze (https://www.tvmaze.com/api): API pubblica senza chiave, dati sotto licenza CC BY-SA.
 * Il sito chiama l'API direttamente dal browser (CORS aperto), una richiesta alla volta per stare
 * sotto il limite di TVmaze (20 richieste ogni 10 secondi), e tiene in memoria i risultati:
 * 12 ore per le serie ancora in onda, 7 giorni per quelle concluse.
 */
const TVmaze = (() => {
  'use strict';

  const API = 'https://api.tvmaze.com';
  const STORE = 'tgl-tvmaze';
  const TTL_RUNNING = 12 * 3600e3;
  const TTL_ENDED = 7 * 24 * 3600e3;
  const GAP = 550; // ms tra una richiesta e l'altra
  const MAX_SEASON = 60; // le serie numerate per anno (stagione 2014…) non si aggiornano

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const norm = (t) => (t || '').toLowerCase().replace(/[’']/g, '').replace(/&/g, 'and').replace(/[^\p{L}\p{N}]+/gu, '');

  let mem = {};
  try { mem = JSON.parse(localStorage.getItem(STORE) || '{}') || {}; } catch { mem = {}; }
  const persist = () => { try { localStorage.setItem(STORE, JSON.stringify(mem)); } catch { /* memoria piena o non disponibile */ } };

  // coda: una richiesta alla volta, con una pausa tra l'una e l'altra
  let chain = Promise.resolve();
  let last = 0;
  function get(path, now = false) { // now: subito, senza aspettare la coda (una richiesta chiesta da chi usa il sito)
    const run = async () => {
      for (let attempt = 0; attempt < 3; attempt++) {
        const wait = last + GAP - Date.now();
        if (wait > 0) await sleep(wait);
        last = Date.now();
        const r = await fetch(API + path);
        if (r.status === 429) { await sleep(2500 * (attempt + 1)); continue; }
        if (r.status === 404) return null;
        if (!r.ok) throw new Error(`TVmaze ha risposto ${r.status}`);
        return r.json();
      }
      throw new Error('TVmaze è occupato, riprova tra poco');
    };
    if (now) return run();
    const p = chain.then(run, run);
    chain = p.catch(() => {});
    return p;
  }

  const aired = (e, now) => (e.airstamp ? Date.parse(e.airstamp) <= now : !!e.airdate && e.airdate <= new Date(now).toISOString().slice(0, 10));
  const regular = (eps) => (eps || []).filter((e) => e.number != null && e.season >= 1 && e.season <= MAX_SEASON);

  // episodi per stagione, come in series.json: [10, 8, …]
  function countSeasons(eps) {
    const counts = [];
    eps.forEach((e) => { counts[e.season - 1] = (counts[e.season - 1] || 0) + 1; });
    return Array.from(counts, (n) => n || 0);
  }

  function summarize(show, now = Date.now()) {
    const eps = regular(show._embedded?.episodes);
    const byYear = (show._embedded?.episodes || []).some((e) => e.season > MAX_SEASON);
    const upcoming = eps.filter((e) => !aired(e, now)).sort((a, b) => (a.airstamp || a.airdate || '9').localeCompare(b.airstamp || b.airdate || '9'));
    const nx = upcoming.find((e) => e.airstamp || e.airdate);
    return {
      at: now,
      id: show.id,
      name: show.name,
      url: show.url,
      status: show.status, // Running, Ended, To Be Determined, In Development
      byYear,
      seasons: byYear ? [] : countSeasons(eps.filter((e) => aired(e, now))),
      announced: byYear ? [] : countSeasons(eps),
      next: nx ? { s: nx.season, e: nx.number, date: nx.airstamp || nx.airdate, name: nx.name || '' } : null,
    };
  }

  const fresh = (c) => c && Date.now() - c.at < (c.status === 'Ended' ? TTL_ENDED : TTL_RUNNING);

  /** Stagioni ed episodi di una serie (dalla memoria se recenti). */
  async function show(id, { force = false } = {}) {
    id = Number(id);
    if (!id) return null;
    if (!force && fresh(mem[id])) return mem[id];
    const data = await get(`/shows/${id}?embed=episodes`);
    if (!data) { delete mem[id]; persist(); return null; }
    mem[id] = summarize(data);
    persist();
    return mem[id];
  }

  /** Titoli degli episodi già usciti, per stagione: [["Pilot", …], …] (solo finché la pagina è aperta). */
  const names = {};
  async function episodes(id) {
    id = Number(id);
    if (!id) return null;
    if (!names[id]) {
      names[id] = get(`/shows/${id}/episodes`, true).then((eps) => {
        const out = [];
        regular(eps).filter((e) => aired(e, Date.now())).forEach((e) => { (out[e.season - 1] = out[e.season - 1] || [])[e.number - 1] = e.name || ''; });
        return Array.from(out, (x) => Array.from(x || [], (n) => n || ''));
      });
      names[id].catch(() => { delete names[id]; });
    }
    return names[id];
  }

  /** Ricerca per titolo: [{ tvmazeId, title, year, cover, network, status, url }] */
  async function search(q) {
    const res = (await get(`/search/shows?q=${encodeURIComponent(q)}`)) || [];
    return res.slice(0, 8).map(({ show: s }) => ({
      tvmazeId: s.id,
      title: s.name,
      year: s.premiered ? Number(s.premiered.slice(0, 4)) : null,
      cover: s.image?.original || s.image?.medium || '',
      network: s.network?.name || s.webChannel?.name || '',
      status: s.status,
      url: s.url,
    }));
  }

  /** Abbinamento automatico per titolo e anno: { best, sure, results }.
   *  Se il titolo intero non dà risultati prova le sue parti ("Scrubs - Medici ai primi ferri" → "Scrubs"). */
  async function match(title, year) {
    const tries = [title];
    const strip = title.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
    if (strip && strip !== title) tries.push(strip);
    title.split(/\s+[-–—:]\s+/).map((t) => t.trim()).filter((t) => t.length > 2).forEach((t) => { if (!tries.includes(t)) tries.push(t); });
    for (const q of tries) {
      const results = await search(q);
      if (!results.length) continue;
      const near = (r) => year && r.year && Math.abs(r.year - year) <= 1;
      const same = results.filter((r) => norm(r.title) === norm(q) || norm(r.title) === norm(title));
      // sicuro: stesso titolo e anno vicino, oppure primo risultato (anche col titolo in un'altra lingua) uscito nello stesso anno
      const best = same.find(near) || (year && results[0].year === year ? results[0] : null)
        || (same.length === 1 && (!year || !same[0].year) ? same[0] : null);
      return { best: best || same[0] || results[0], sure: !!best, results };
    }
    return { best: null, sure: false, results: [] };
  }

  return {
    show, search, match, episodes,
    cached: (id) => mem[Number(id)] || null,
    url: (id) => `https://www.tvmaze.com/shows/${Number(id)}`,
    _summarize: summarize,
  };
})();
