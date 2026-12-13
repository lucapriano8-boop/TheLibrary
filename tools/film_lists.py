"""Liste di film per la "raffica" (sezione Film): i film più conosciuti, per decennio e per tema.

Lo esegue ogni settimana .github/workflows/film-lists.yml e lo salva nel branch film-data (il sito lo legge da lì).
A mano (non serve nessuna chiave):
    python3 tools/film_lists.py [percorso di uscita, predefinito assets/films/lists.json]

Fonte: Wikidata (query.wikidata.org, CC0). "Conosciuto" = numero di voci Wikipedia in altre lingue (sitelinks).
Scrive lists.json: { updated, lists: [{ key, label, sub, ids: [qid...] }], films: { qid: [titolo, anno, regista, itwiki, enwiki] } }
Le locandine le prende il sito da Wikipedia (itwiki/enwiki) solo per le carte che mostra.
"""
import datetime
import json
import os
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'assets', 'films', 'lists.json')
UA = 'TheLibrary-film-lists/1.0 (https://github.com/lucapriano8-boop/TheLibrary)'

FILM = 'wd:Q11424'
ANIMATED = 'wd:Q202866'


# risposte già avute (per riprendere se Wikidata limita le richieste): FILM_CACHE=percorso.json
CACHE_PATH = os.environ.get('FILM_CACHE')
CACHE = json.load(open(CACHE_PATH)) if CACHE_PATH and os.path.exists(CACHE_PATH) else {}


def sparql(q, tries=10):
    if q in CACHE:
        return CACHE[q]
    url = 'https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': q, 'format': 'json'})
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Accept': 'application/sparql-results+json'})
            with urllib.request.urlopen(req, timeout=90) as r:
                rows = json.load(r)['results']['bindings']
            CACHE[q] = rows
            if CACHE_PATH:
                json.dump(CACHE, open(CACHE_PATH, 'w'))
            return rows
        except Exception as e:  # noqa: BLE001
            print('  riprovo:', e, flush=True)
            time.sleep(65 if '429' in str(e) else 10 * (i + 1))  # con il limite di 1 richiesta al minuto
    raise SystemExit('Wikidata non risponde')


def top(where, min_sl, limit, years=None):
    """qid ordinati per notorietà. where: condizioni su ?f (oltre a essere un film)."""
    yf = f'FILTER(?y >= {years[0]} && ?y < {years[1]})' if years else ''
    q = f'''SELECT ?f ?y ?sl WHERE {{
      {{ SELECT ?f (MIN(YEAR(?d)) AS ?y) ?sl WHERE {{
          ?f wdt:P31 {FILM}; wdt:P577 ?d; wikibase:sitelinks ?sl . {where}
          FILTER(?sl > {min_sl})
        }} GROUP BY ?f ?sl }}
      {yf}
    }} ORDER BY DESC(?sl) LIMIT {limit}'''
    rows = sparql(q)
    return [r['f']['value'].rsplit('/', 1)[1] for r in rows]


def details(ids):
    out = {}
    for i in range(0, len(ids), 150):
        chunk = ids[i:i + 150]
        q = f'''SELECT ?f (SAMPLE(?it) AS ?l) (SAMPLE(?en) AS ?le) (SAMPLE(?itw) AS ?iw) (SAMPLE(?enw) AS ?ew) (MIN(YEAR(?d)) AS ?y)
               (GROUP_CONCAT(DISTINCT STR(?dl); separator="|") AS ?dir) WHERE {{
          VALUES ?f {{ {' '.join('wd:' + x for x in chunk)} }}
          OPTIONAL {{ ?f wdt:P577 ?d }}
          OPTIONAL {{ ?f rdfs:label ?it FILTER(LANG(?it) = "it") }}
          OPTIONAL {{ ?f rdfs:label ?en FILTER(LANG(?en) IN ("en", "mul")) }}
          OPTIONAL {{ ?itp schema:about ?f; schema:isPartOf <https://it.wikipedia.org/>; schema:name ?itw }}
          OPTIONAL {{ ?enp schema:about ?f; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?enw }}
          OPTIONAL {{ ?f wdt:P57 ?di . ?di rdfs:label ?dl FILTER(LANG(?dl) IN ("en", "mul")) }}
        }} GROUP BY ?f'''
        for r in sparql(q):
            qid = r['f']['value'].rsplit('/', 1)[1]
            g = lambda k: r.get(k, {}).get('value', '')  # noqa: E731
            itw = g('iw')
            # titolo italiano: etichetta it, se no la voce di it.wikipedia senza "(film)", se no l'inglese
            title = g('l') or (itw.split(' (')[0] if itw else '') or g('le')
            year = int(g('y')) if g('y') else None
            dirs = ', '.join(list(dict.fromkeys(x for x in g('dir').split('|') if x))[:2])  # etichette en e mul uguali: una volta sola
            out[qid] = [title, year, dirs, itw, g('ew')]
        time.sleep(1)
    return out


LISTS = [
    # key, etichetta, sottotitolo, condizione, sitelinks minimi, quanti, anni
    ('top', 'I più conosciuti', 'I film più famosi di sempre', '', 60, 250, None),
    ('2020', 'Anni 2020', 'Dal 2020 a oggi', '', 25, 150, (2020, 2100)),
    ('2010', 'Anni 2010', '2010–2019', '', 35, 200, (2010, 2020)),
    ('2000', 'Anni 2000', '2000–2009', '', 35, 200, (2000, 2010)),
    ('1990', 'Anni 90', '1990–1999', '', 35, 180, (1990, 2000)),
    ('1980', 'Anni 80', '1980–1989', '', 35, 150, (1980, 1990)),
    ('classic', 'Classici', 'Prima del 1980', '', 45, 150, (1880, 1980)),
    ('anim', 'Animazione', 'Disney, Pixar, Ghibli e non solo', f'{{ ?f wdt:P31 {ANIMATED} }} UNION {{ ?f wdt:P136 {ANIMATED} }}', 20, 180, None),
    ('oscar', 'Oscar al miglior film', 'Tutti i vincitori', '?f wdt:P166 wd:Q102427 .', 0, 120, None),
    ('hero', 'Supereroi', 'Marvel, DC e dintorni', '?f wdt:P136 wd:Q1535153 .', 15, 120, None),
    ('horror', 'Horror', 'Per chi non ha paura', '?f wdt:P136 wd:Q200092 .', 25, 150, None),
    ('comedy', 'Commedie', 'Da ridere', '?f wdt:P136 wd:Q157443 .', 30, 150, None),
    ('italy', 'Cinema italiano', 'I film italiani più conosciuti', '?f wdt:P495 wd:Q38 .', 20, 180, None),
]


def main():
    lists = []
    all_ids = []
    for key, label, sub, where, min_sl, limit, years in LISTS:
        print('lista', key, flush=True)
        ids = top(where, min_sl, limit, years)
        print('  ', len(ids), 'film', flush=True)
        lists.append({'key': key, 'label': label, 'sub': sub, 'ids': ids})
        all_ids += [x for x in ids if x not in all_ids]
        time.sleep(2)
    films = details(all_ids)
    for li in lists:
        li['ids'] = [x for x in li['ids'] if x in films and films[x][0]]
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump({'updated': datetime.date.today().isoformat(), 'source': 'Wikidata (CC0)', 'lists': lists, 'films': films},
                  f, ensure_ascii=False, separators=(',', ':'))
    print('scritto', OUT, len(films), 'film', os.path.getsize(OUT) // 1024, 'KB')


if __name__ == '__main__':
    main()
