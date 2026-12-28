#!/usr/bin/env python3
"""Scarica da IGDB le uscite fino alla fine dell'anno dopo il prossimo e le salva in un file JSON.

Lo usa l'azione .github/workflows/igdb-releases.yml ogni notte: il file finisce nel branch
`igdb-data` (sempre con un solo commit, sovrascritto) e la pagina "Uscite" del sito lo legge.

Servono le variabili d'ambiente TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET (segreti della repository).
Uso: python3 tools/igdb_releases.py percorso/releases.json

Regole di IGDB/Twitch rispettate qui: chiave mai nel sito, al massimo 4 richieste al secondo,
dati aggiornati ogni giorno (le copie vecchie vengono sostituite), fonte indicata con link a IGDB.
"""
import json
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone

API = 'https://api.igdb.com/v4'
# piattaforme IGDB -> nome usato nel sito (in quest'ordine)
PLATFORMS = {167: 'PS5', 6: 'PC', 169: 'Xbox Series', 508: 'Switch 2', 130: 'Switch', 48: 'PS4', 49: 'Xbox One'}
ORDER = list(PLATFORMS.values())
DAY = 86400
# date che non sono l'uscita: accesso anticipato di chi compra un'edizione speciale ("Advanced Access"), prove, chiusure
NOT_RELEASE = {'advanced access', 'alpha', 'beta', 'offline', 'cancelled', 'canceled'}


def post(url, body, headers):
    req = urllib.request.Request(url, data=body.encode(), headers=headers, method='POST')
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode())


def token(cid, secret):
    q = urllib.parse.urlencode({'client_id': cid, 'client_secret': secret, 'grant_type': 'client_credentials'})
    return post(f'https://id.twitch.tv/oauth2/token?{q}', '', {})['access_token']


class Igdb:
    def __init__(self, cid, tok):
        self.h = {'Client-ID': cid, 'Authorization': f'Bearer {tok}', 'Accept': 'application/json'}
        self.last = 0.0

    def query(self, endpoint, body):
        wait = 0.3 - (time.time() - self.last)  # sotto il limite di 4 richieste al secondo
        if wait > 0:
            time.sleep(wait)
        self.last = time.time()
        return post(f'{API}/{endpoint}', body, self.h)


FIELDS = ('fields name,url,first_release_date,hypes,summary,cover.image_id,genres.name,platforms,'
          'involved_companies.developer,involved_companies.company.name,'
          'release_dates.date,release_dates.y,release_dates.platform,release_dates.human,release_dates.status.name;')


def fetch(igdb, where, sort, limit, pages):
    """Prova prima con game_type (campo attuale); se IGDB non lo accetta usa category (vecchio)."""
    plats = ','.join(str(p) for p in PLATFORMS)
    out = []
    for kind_field in ('game_type', 'category'):
        try:
            out = []
            for page in range(pages):
                body = (f'{FIELDS} where {where} & platforms = ({plats}) & {kind_field} = (0,8,9,10,11) & version_parent = null; '
                        f'sort {sort}; limit {limit}; offset {page * limit};')
                chunk = igdb.query('games', body)
                out += chunk
                if len(chunk) < limit:
                    break
            return out
        except urllib.error.HTTPError as e:
            if e.code != 400 or kind_field == 'category':
                raise
            print(f'IGDB non accetta {kind_field}, riprovo con category', file=sys.stderr)
    return out


def iso(ts):
    return datetime.fromtimestamp(ts, tz=timezone.utc).strftime('%Y-%m-%d') if ts else None


def simplify(g):
    plats = sorted({PLATFORMS[p] for p in g.get('platforms', []) if p in PLATFORMS}, key=ORDER.index)
    dates = {}
    year = None
    first = iso(g.get('first_release_date'))
    today = iso(time.time())
    for rd in g.get('release_dates', []) or []:
        name = PLATFORMS.get(rd.get('platform'))
        if not name:
            continue
        status = ((rd.get('status') or {}).get('name') or '').strip().lower()
        if status in NOT_RELEASE:
            continue
        d = iso(rd.get('date'))
        year = year or rd.get('y')
        # per ogni piattaforma: prima le date ancora da venire, poi le uscite complete rispetto all'"Early Access",
        # poi quella che IGDB mostra come data del gioco, infine la più vicina
        rank = (0 if d and d >= today else 1 if d else 2, status == 'early access', d != first, d or '')
        if name not in dates or rank < dates[name]['rank']:
            dates[name] = {'p': name, 'd': d, 'h': rd.get('human') or '', 'rank': rank}
    for x in dates.values():
        del x['rank']
    devs = [ic['company']['name'] for ic in g.get('involved_companies', []) or [] if ic.get('developer') and ic.get('company')]
    summary = (g.get('summary') or '').strip()
    if len(summary) > 300:
        summary = summary[:297].rsplit(' ', 1)[0] + '…'
    return {
        'id': g['id'], 't': g.get('name', ''), 'url': g.get('url', ''),
        'd': first, 'y': int(first[:4]) if first else year,
        'p': plats, 'dates': sorted(dates.values(), key=lambda x: ORDER.index(x['p'])),
        'cover': (g.get('cover') or {}).get('image_id'), 'hypes': g.get('hypes') or 0,
        'genres': [x['name'] for x in g.get('genres', []) or []][:2], 'dev': devs[:2], 'sum': summary,
    }


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else 'releases.json'
    cid, secret = os.environ.get('TWITCH_CLIENT_ID'), os.environ.get('TWITCH_CLIENT_SECRET')
    if not cid or not secret:
        sys.exit('Mancano TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET (segreti della repository).')
    igdb = Igdb(cid, token(cid, secret))
    now = int(time.time()) // DAY * DAY
    # fino a fine anno, non a 12 mesi esatti: per "2027" IGDB mette il 31 dicembre 2027
    end = int(datetime(datetime.now(timezone.utc).year + 3, 1, 1, tzinfo=timezone.utc).timestamp())
    dated = fetch(igdb, f'first_release_date >= {now} & first_release_date < {end} & hypes >= 2',
                  'first_release_date asc', 500, 4)
    undated = fetch(igdb, 'first_release_date = null & hypes >= 10', 'hypes desc', 200, 1)
    seen, games = set(), []
    for g in dated + undated:
        if g['id'] in seen:
            continue
        seen.add(g['id'])
        s = simplify(g)
        if s['p']:
            games.append(s)
    data = {'source': 'IGDB.com', 'sourceUrl': 'https://www.igdb.com',
            'updatedAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'games': games}
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(games)} giochi salvati in {out_path}')


if __name__ == '__main__':
    main()
