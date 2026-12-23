/* Saghe degli anime: come si chiama la parte di storia in cui sei arrivato (es. One Piece: "Paese di Wano").
 *
 * Chiave: id TVmaze della serie. Valore: "primo episodio:nome" separati da "|", con gli episodi contati dall'inizio
 * della serie (il totale), così vale sia per chi la segna in una stagione sola sia per chi la divide.
 * Nome vuoto = episodi fuori dalle saghe (riempitivi, storie singole) o non ancora usciti: non si mostra niente.
 * L'ultima saga senza una fine dopo di lei è quella in corso.
 */
const Arcs = (() => {
  const TABLE = {
    // One Piece
    1505: '1:Romance Dawn|4:Orange Town|9:Villaggio di Shirop|19:Baratie|31:Arlong Park|45:Rogue Town|54:Isola Gunkan|62:Reverse Mountain|64:Whisky Peak|68:Il diario di Kobi e Hermeppo|70:Little Garden|78:Isola di Drum|92:Alabasta|131:Dopo Alabasta|136:Isola di Zenny|139:Isola Ruluka|144:Jaya|153:Skypiea|196:Fortezza G-8|207:Davy Back Fight|220:Il ladro di ricordi|225:Davy Back Fight|229:Water Seven|264:Enies Lobby|313:Dopo Enies Lobby|326:Cacciatori di ghiaccio|336:|337:Thriller Bark|382:Spa Island|385:Arcipelago Sabaody|406:|408:Amazon Lily|422:Impel Down|426:Little East Blue|430:Impel Down|457:Marineford|490:Dopo la guerra|517:Ritorno a Sabaody|523:Isola degli Uomini-Pesce|575:L\'ambizione di Z|579:Punk Hazard|629:Dressrosa|747:Miniera d\'argento|751:Zou|780:Le reclute della Marina|783:Whole Cake Island|878:Reverie|890:Paese di Wano|1086:Egghead|1156:Elbaf',
    // Hunter × Hunter (2011)
    1536: '1:Esame per Hunter|22:Famiglia Zoldyck|27:Arena Celeste|37:York Shin City|59:Greed Island|76:Formichimere|137:Elezione del presidente|149:',
    // Jujutsu Kaisen
    48450: '1:Introduzione|4:Il feto maledetto|9:Contro Mahito|14:Scambio con la scuola di Kyoto|22:Pitture della morte|25:Inventario nascosto / Morte prematura|30:Festa serale|32:Incidente di Shibuya|48:Sterminio di Itadori|51:Preparazione perfetta|54:Culling Game',
    // Frieren
    69956: '1:Dopo la fine del viaggio|7:Aura la Ghigliottina|12:In viaggio verso Äußerst|18:Esame da mago di prima classe|29:Viaggio a nord|34:Revolte il Divino|37:Viaggio a nord|39:',
    // Beastars
    43426: '1:Club di teatro|6:Festival della Meteora|13:Il caso Tem|25:',
    // The Promised Neverland
    40147: '1:Introduzione|4:La fuga|13:Foresta promessa|15:Alla ricerca di Minerva|17:',
    // Re:ZERO
    14459: '1:Un giorno nella capitale|4:Villa Roswaal|12:Ritorno alla capitale|26:Il Santuario|51:Priestella, la città dell\'acqua|67:Torre delle Pleiadi|86:',
    // Naruto
    495: '1:Paese delle Onde|20:Esame dei Chunin|68:Attacco alla Foglia|81:Alla ricerca di Tsunade|101:|102:Paese del Tè|107:Recupero di Sasuke|136:Paese delle Risaie|142:La fuga di Mizuki|148:Il coleottero Bikochu|152:Famiglia Kurosuki|158:|159:Gosunkugi|161:|162:Il guerriero maledetto|168:|169:Paese del Mare|174:|178:Villaggio della Stella|184:|187:Paese delle Verdure|192:|197:Undici della Foglia|202:|203:Yakumo Kurama|208:|209:Gantetsu|213:Menma|216:Shukaku|220:',
    // Naruto Shippuden
    488: '1:Salvataggio del Kazekage|33:Ponte Tenchi|54:Dodici Ninja Guardiani|72:Hidan e Kakuzu|89:Tre Code|113:Caccia a Itachi|119:Kakashi Gaiden|121:Caccia a Itachi|127:Il racconto di Jiraiya|134:Itachi contro Sasuke|144:Sei Code|152:Assalto di Pain|176:Il passato della Foglia|197:Summit dei cinque Kage|223:Vita in mare|243:Verso la guerra|257:Quarta guerra ninja|290:Potere|296:Quarta guerra ninja|349:Kakashi Anbu|362:Quarta guerra ninja|394:Sulle orme di Naruto|414:Quarta guerra ninja|432:Il romanzo di Jiraiya|451:Il racconto di Itachi|459:Kaguya Otsutsuki|480:Infanzia|484:Il racconto di Sasuke|489:Il racconto di Shikamaru|494:Il matrimonio di Naruto|501:',
    // Boruto
    23796: '1:Ingresso all\'Accademia|16:|19:Sarada Uchiha|24:|25:Gita al Villaggio della Nebbia|33:|36:Esame di diploma|40:|43:Banda Byakuya|48:|50:Esame dei Chunin|67:|71:La scomparsa di Mitsuki|93:|98:Il segno maledetto di Jugo|104:|106:Pergamene del vapore|112:|120:Viaggio nel tempo|137:|141:Castello Hozuki|148:|157:Le tracce di Kara|181:Il contenitore|188:Kawaki|221:Esame dei Chunin (ripresa)|228:|233:Clan Funato|255:|261:Kawaki all\'Accademia|274:|282:La storia di Sasuke|287:L\'attacco di Code|294:',
    // Black Clover
    31396: '1:Esame per Cavalieri Magici|14:Esplorazione del dungeon|20:Assalto alla capitale|28:Occhio della Notte Bianca|40:Tempio sottomarino|52:Foresta delle Streghe|66:Cavalieri Reali|88:Reincarnazione degli Elfi|129:Regno di Heart|168:Assalto al Regno di Spade|184:',
    // Le bizzarre avventure di JoJo
    8287: '1:Phantom Blood|10:Battle Tendency|27:Stardust Crusaders|75:Diamond is Unbreakable|114:Vento Aureo|153:Stone Ocean|191:',
    // Bleach
    1905: '1:Shinigami sostituto|21:Soul Society: l\'infiltrazione|42:Soul Society: il salvataggio|64:I Bount|110:L\'arrivo degli Arrancar|132:|136:L\'arrivo degli Arrancar|144:Hueco Mundo|168:Il capitano Amagai|190:Hueco Mundo|204:|206:Il passato, 110 anni prima|213:|215:Battaglia di Karakura|227:|230:Rivolta delle Zanpakuto|266:Battaglia di Karakura|311:|317:Esercito invasore|343:Fullbringer|367:',
    // Oshi no Ko
    67635: '1:Infanzia|2:|5:Reality show|9:Primo concerto|12:Tokyo Blade|21:|36:',
    // Dr. Stone
    42372: '1:Il mondo di pietra|6:Villaggio di Ishigami|25:Stone Wars|36:Età dell\'esplorazione|41:Isola del Tesoro|58:America|70:Sud America|80:Verso la Luna|95:',
    // Haikyuu!!
    5193: '1:Nasce la nuova Karasuno|11:Amichevole con la Nekoma|15:Inter-High|26:Ritiro a Tokyo|37:Qualificazioni del torneo di primavera|51:Finale con la Shiratorizawa|61:Ritiri di allenamento|70:Torneo di primavera nazionale|86:',
    // Baki
    37673: '1:Condannati a morte|26:Grande torneo Raitai|35:Alì Jr.|40:',
    // Baki Hanma
    57991: '1:Prigione dell\'Arizona|13:Pickle|26:|28:Retsu sul ring|33:Padre contro figlio|40:',
    // Fairy Tail
    2069: '1:|5:Lullaby|11:Isola di Galuna|19:|21:Phantom Lord|30:|31:Loke|33:Torre del Paradiso|41:Battaglia di Fairy Tail|49:|52:Oración Seis|69:Daphne|76:Edolas|96:Isola Tenrou|123:Anno X791|125:|126:Chiave del cielo stellato|151:Grandi Giochi di Magia|203:|204:Eclissi degli Spiriti Stellari|219:|227:Sole di mezzanotte|234:Tartaros|266:Fairy Tail Zero|276:Avatar|284:Impero di Alvarez|329:',
    // Fairy Tail: 100 Years Quest
    75928: '1:Mercphobia|8:Aldoron|19:Selene|26:',
  };
  const parsed = {};
  function arcsOf(id) {
    if (!TABLE[id]) return null;
    if (!parsed[id]) {
      parsed[id] = TABLE[id].split('|').map((x) => { const i = x.indexOf(':'); return { from: Number(x.slice(0, i)), name: x.slice(i + 1) }; });
      parsed[id].forEach((a, i, l) => { a.to = l[i + 1] ? l[i + 1].from - 1 : null; });
    }
    return parsed[id];
  }
  // saga dell'episodio numero ep (contato dall'inizio): { name, from, to } (to null = ancora in corso), o null
  function at(id, ep) {
    const a = (arcsOf(id) || []).filter((x) => x.from <= ep).pop();
    return a && a.name ? a : null;
  }
  return { at, ids: () => Object.keys(TABLE).map(Number), list: arcsOf };
})();
