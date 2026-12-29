# The Library (repository TheLibrary, prima TheGameLibrary)

Sito statico (HTML/CSS/JS, nessuna build) pubblicato con GitHub Pages dal branch `main`.
I dati stanno in `data/` e vengono scritti dal sito tramite la GitHub Contents API: non modificarli a mano
nelle modifiche al codice.

## Prima di ogni commit che modifica il codice
Esegui:

    python3 tools/bump_version.py

Aggiorna `version.json` e i `?v=` di CSS/JS in `index.html`. Il sito confronta la propria versione con
`version.json` e si ricarica da solo quando ne esce una nuova (evita che i browser usino file vecchi).
Non serve per i commit dei soli dati.

## Struttura
- `index.html`, `css/style.css`
- `js/storage.js` lettura/scrittura dei file JSON su GitHub
- `js/lookup.js` ricerca dati e copertine (Wikidata/Wikipedia)
- `js/app.js` interfaccia
- `data/users.json` profili; ogni profilo ha `dir` con `games.json`, `upcoming.json`, `backlog.json`, `collection.json`
  (collezione: `format` `physical`/`digital`, `value` valore attuale in € o null, `valueAt` data della stima `YYYY-MM-DD`, `gameId` facoltativo che collega un gioco della classifica)
  e `consoles.json` (console possedute: `name`, `model`, `image`, `value`, `notes`); le foto caricate stanno in `<dir>/images/`
- Nomi delle console: `fixConsole` in `app.js` li scrive sempre allo stesso modo ("Ps5" → "PS5", "Playstation 4" → "PlayStation 4") quando il sito
  legge, salva (`save`) e nei campi dei moduli; per una parola nuova basta aggiungerla a `CONSOLE_WORDS`
- Backup settimanale: `tools/backup.py` + `.github/workflows/backup.yml` ogni lunedì copiano `data/` nel branch `backup` (una cartella per data, `index.json`;
  ultimi 12 più il primo di ogni mese; mai push forzati). `js/backup.js` (Impostazioni) confronta una data con adesso e ripristina le liste scelte del profilo aperto,
  con annulla. Una lista nuova va aggiunta a `KINDS` (`backup.py`), a `LABELS` (`backup.js`) e al backup totale in `app.js`
- `js/recap.js` riepilogo dell'anno a storie ("Il tuo 2026"): si apre dalla Home a dicembre/gennaio (o con `?riepilogo`) e dalle Statistiche;
  usa le stesse regole degli obiettivi. I giochi "Giocato senza voto" (ore messe dalla collezione) non contano mai nei numeri dell'anno
  (riepilogo, Statistiche, grafico per anno, obiettivi): contano solo i giochi in corso e quelli finiti
- `js/media.js` sezioni Fumetti (prima "Manga": nel codice e nei dati resta la chiave `manga`, indirizzo `#fumetti`, `#manga` ci rimanda), Libri, Film e Serie TV (Home, liste, classifiche, moduli). Ogni profilo sceglie le sezioni in
  `users.json` → `sections` (assente = solo `games`). File nella cartella del profilo: `manga.json` (saghe: `total`, `pub` stato della pubblicazione `ongoing`/`ended`/vuoto, `vols` con
  `"own"`/`"read"`, i volumi assenti sono mancanti; `single: true` = volume unico autoconclusivo, `total` 1, stato in `vols["1"]`; `tags` = etichette libere tipo `["Batman", "DC"]`, in Libreria diventano gruppi a tendina con i totali; in Libreria solo i fumetti con almeno un volume in casa, gli altri stanno solo in Da comprare; `variants` = `{ "42": "plus" | "only" }` variant anche/solo, il volume conta una volta e chi ha solo la variant lo ha in `vols`), `books.json` (anche `saga`, `pub` e `readYear` anno di lettura; in Libreria la spunta tonda mostra lo stato letto/da leggere e si tocca per cambiarlo, con "Annulla" nel messaggio: `App.toast(testo, tipo, { label, run })`), `books-wishlist.json`, `movies.json`, `movies-watchlist.json`,
  `movies-owned.json`, `series.json` (`seasons` = episodi per stagione, `status`, `score` null se "In corso", `at` = ultimo episodio visto),
  `favEps` = episodi preferiti `[{ s, e, name?, at }]` (titolo preso da TVmaze quando si segna; salvarli non tocca `updatedAt`), si segnano nella finestra degli episodi
  ("★ Preferiti") e, per le serie finite, dall'etichetta "☆ Episodi" in Classifica; `epAbs: true` = episodi numerati dall'inizio della serie (S2 · E35 invece di S2 · E9), scelta per serie nella finestra degli episodi: cambia solo la scritta (`epLabel(at, s)`), `at`, `favEps` e i messaggi di salvataggio restano col numero della stagione; `series-watchlist.json`; le serie in corso si ordinano per "Recenti" o "Vicine alla fine" (meno episodi mancanti), scelta ricordata nel browser `tgl-series-sort`. Ovunque `favorite: true` segna i preferiti
- `js/tvmaze.js` serie TV da TVmaze (API pubblica senza chiave, dati CC BY-SA, fonte sempre visibile): le serie possono avere `tvmazeId`
  (collegamento; `tvmazeNo: true` = scollegata a mano) e `tvmazeSkip` (stagioni proposte e ignorate). Il sito controlla le serie collegate dal
  browser (memoria in `localStorage`, 12 ore / 7 giorni per le concluse) e propone con Aggiorna/Ignora gli episodi per stagione di TVmaze
  (stagione in corso: resta il tuo numero se è tra usciti e annunciati); se TVmaze divide le stagioni in modo diverso (es. anime in una sola stagione) non propone niente
- `js/arcs.js` saghe degli anime: tabella per id TVmaze (`primo episodio:nome`, episodi contati dall'inizio della serie, nome vuoto = nessuna saga);
  accanto al contatore delle serie in corso compare la saga del prossimo episodio, e nella finestra degli episodi ogni saga ha la sua parentesi
  (`epGrid` in `media.js`; quelle non iniziate sono nascoste finché non si tocca "Mostra saghe"). Per aggiungere una serie o una saga nuova basta una riga lì
- `js/pick.js` "Cosa guardo / gioco / leggo stasera?": finestra dal basso che consiglia a caso (solo consiglio, non salva niente).
  Serie in corso con il prossimo episodio già uscito; giochi in corso più, a scelta, Da giocare (accesa da sola se in corso ce n'è meno di 2);
  manga con il volume dopo l'ultimo letto già in casa. Scheda col dado in cima alla Home della sezione (giochi: "Da giocare") e 🎲 nell'intestazione delle liste in corso
- Film: `score: null` = visto senza voto (fuori classifica e fuori dai numeri dell'anno; filtro "Senza voto" in Classifica).
  `js/raffica.js` "Raffica di film": un film alla volta (Visto / Non visto / Da vedere, anche scorrendo la carta) per segnare in fretta
  i film già visti; i visti entrano con `score: null`, `watchedYear: null`, `via: "raffica"`, `wikidataId`. Liste in `film-data/lists.json`
  (branch scritto ogni settimana da `.github/workflows/film-lists.yml` con `tools/film_lists.py`, dati Wikidata; ripiego `assets/films/lists.json`),
  oppure i film di un regista o attore cercati al momento su Wikidata. I "Non visto" restano solo nel browser (`localStorage`)
- `goals.json` (cartella del profilo): obiettivi per anno `[{ year, games?, manga?, ... (numero facoltativo), lists: { games: [{ title, cover, done? }], ... } }]`;
  un titolo della lista conta come fatto se risulta finito nella sezione o se ha `done: true` (spunta a mano). Per contare i numeri:
  giochi `playedYear`, manga `readYears` (anno in cui ogni volume è stato segnato letto), libri `readYear`,
  film `watchedYear` (o anno di `addedAt`), serie `finishedYear` (o anno di `updatedAt`)
- Classifica giochi: vista "Fasce" (predefinita, `RANK_BANDS` in `app.js`: 100, 95–99, 90–94, 85–89, 80–84, 75–79, 60–74, sotto 60) o "Lista" (tabella) o "Tier" (`js/tiers.js`: tier list personali in `tiers.json` della cartella del profilo,
  `[{ id, name, rows: [{ id, label, color }], items: [{ id, gameId?, title, cover, row }] }]`, `row` null = "Da sistemare", ordine nella fila = ordine di `items`;
  il voto non conta; `gameId` collega un gioco della classifica o dei Da giocare, senza = gioco aggiunto solo nella tier list; `shared: true` + `sharedAt` = condivisa: gli altri profili la vedono in sola lettura in "Dagli altri" e nel diario, indirizzo `#classifica/tier/<id profilo>/<id lista>`);
  in Home "Giochi per anno": vista "Giochi e ore" (barre = giochi, linea = ore, predefinita) o "Quadrati" (un quadrato per gioco colorato per voto),
  stesse regole dei numeri dell'anno
- Diario (`#diario`, icona in alto col pallino rosso e riquadro "Novità dagli altri" in Home): `js/diary.js`, novità di tutti i profili a cartoline, un giorno alla volta;
  se oggi non c'è niente apre l'ultimo giorno con novità e le frecce saltano i giorni vuoti. Non salva niente: legge i messaggi dei commit su `data/` (`Storage.commits`, memoria
  nel browser `tgl-diary-<repo>`), quindi **i messaggi di salvataggio contano**: un messaggio nuovo o cambiato va aggiornato anche in `RULES` (chi non è riconosciuto non compare).
  "Mi piace" in `data/likes.json`, comune a tutti i profili: `[{ id: "<giorno>|<id profilo>|<novità>", by: [<id profilo>] }]`
- Grafica "Bento" (chiara e colorata): il blocco TEMA "BENTO" in fondo a `css/style.css` sostituisce i colori del tema scuro precedente
- Aspetto (menu dell'avatar): `js/theme.js` (caricato nell'`<head>`) mette la classe `dark` su `<html>`: automatico = scuro dalle 20:00 alle 7:00
  con l'ora del dispositivo, oppure sempre chiaro / sempre scuro; scelta nel browser `tgl-theme`. Colori scuri ("Grafite") in `css/dark.css`:
  ogni colore scritto a mano aggiunto in `style.css` va controllato anche lì (`--ink` resta scuro: è il testo sui riquadri colorati)
- `assets/sections/` icone delle sezioni (`<nome>.svg` e `<nome>-dark.svg` per il tema scuro) e `assets/logo.svg` / `assets/icon.svg` (logo a blocchi) generati da `tools/make_logos.py`;
  le icone PNG si ricavano da `assets/icon.svg`. `assets/xmas-hat.svg` è il cappello di Natale (dicembre)
- `assets/avatars/` avatar generati da `tools/make_avatars.py`
- "Tutte le uscite" (`#calendario`, scheda di "Da giocare" accanto a "La mia lista" `#uscite`; non è più nella barra): giochi in arrivo da IGDB. `tools/igdb_releases.py` + `.github/workflows/igdb-releases.yml` scrivono ogni notte
  `releases.json` nel branch `igdb-data` (un commit, sovrascritto); il sito lo legge da raw.githubusercontent.com. Uso non commerciale:
  chiave solo nei segreti `TWITCH_CLIENT_ID`/`TWITCH_CLIENT_SECRET`, fonte IGDB.com sempre visibile, link a IGDB per ogni gioco
- Stessa azione: `tools/igdb_covers.py` scrive `covers.json` (titolo → id immagine IGDB) per i giochi senza copertina; il sito le usa come
  ripiego in `coverHTML` (solo giochi). Le uscite in `upcoming.json` possono avere `igdbId` e `igdbSkip` (data IGDB ignorata a mano):
  il sito confronta le date con IGDB e avvisa se cambiano (`relClean` in `app.js` toglie il giorno finto che IGDB mette quando si sa solo
  mese, trimestre o anno: l'uscita si salva con `releaseDate` vuota e `releaseYear`); in Home il riquadro "Esce questa settimana"
