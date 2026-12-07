#!/usr/bin/env python3
"""Cerca su IGDB le copertine dei giochi che nel sito non ne hanno una.

Lo usa l'azione .github/workflows/igdb-releases.yml ogni notte, dopo le uscite. Legge i profili in
data/users.json e, per ogni profilo, games.json, backlog.json, collection.json e upcoming.json:
i titoli senza copertina vengono cercati su IGDB. Il risultato (solo l'identificativo dell'immagine,
che il sito mostra collegandosi a images.igdb.com) finisce in covers.json nel branch `igdb-data`.
I file in data/ non vengono toccati.

Uso: python3 tools/igdb_covers.py percorso/covers.json [covers_precedente.json]

Il file precedente serve da memoria: i titoli già trovati non si cercano di nuovo, quelli non trovati
si riprovano dopo due settimane. Al massimo MAX_QUERIES ricerche per notte.
"""
import difflib
import json
import os
import re
import sys
import unicodedata
from datetime import date, datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from igdb_releases import Igdb, token  # noqa: E402

FILES = ('games.json', 'backlog.json', 'collection.json', 'upcoming.json')
MAX_QUERIES = 150
RETRY_DAYS = 14
ROMAN = {'i': '1', 'ii': '2', 'iii': '3', 'iv': '4', 'v': '5', 'vi': '6', 'vii': '7', 'viii': '8', 'ix': '9', 'x': '10',
         'xi': '11', 'xii': '12', 'xiii': '13', 'xiv': '14', 'xv': '15', 'xvi': '16'}


def norm(t):
    t = unicodedata.normalize('NFD', t or '').encode('ascii', 'ignore').decode().lower()
    t = t.replace('&', ' and ').replace("'", '').replace('’', '')
    words = [ROMAN.get(w, w) for w in re.split(r'[^a-z0-9]+', t) if w]
    return ' '.join(words)


def missing_titles(root):
    users = json.load(open(os.path.join(root, 'data', 'users.json'), encoding='utf-8'))
    titles = set()
    for u in users:
        d = u.get('dir') or 'data'
        for name in FILES:
            path = os.path.join(root, d, name)
            if not os.path.exists(path):
                continue
            try:
                items = json.load(open(path, encoding='utf-8'))
            except ValueError:
                continue
            for x in items if isinstance(items, list) else []:
                t = (x.get('title') or '').strip()
                if t and not (x.get('cover') or '').strip():
                    titles.add(t)
    return sorted(titles)


def best(title, results):
    """Il risultato con il nome più simile al titolo cercato (o nessuno se troppo diverso)."""
    q = norm(title)
    scored = []
    for r in results:
        if not (r.get('cover') or {}).get('image_id'):
            continue
        n = norm(r.get('name', ''))
        s = 1.0 if n == q else difflib.SequenceMatcher(None, q, n).ratio()
        scored.append((s, r))
    scored.sort(key=lambda x: -x[0])
    if scored and scored[0][0] >= 0.82:
        return scored[0][1]['cover']['image_id']
    return None


def search(igdb, title):
    q = title.replace('"', ' ')
    return igdb.query('games', f'search "{q}"; fields name,cover.image_id; limit 10;')


def main():
    out_path = sys.argv[1] if len(sys.argv) > 1 else 'covers.json'
    prev_path = sys.argv[2] if len(sys.argv) > 2 else ''
    cid, secret = os.environ.get('TWITCH_CLIENT_ID'), os.environ.get('TWITCH_CLIENT_SECRET')
    if not cid or not secret:
        sys.exit('Mancano TWITCH_CLIENT_ID e TWITCH_CLIENT_SECRET (segreti della repository).')
    prev = {}
    if prev_path and os.path.exists(prev_path):
        try:
            prev = json.load(open(prev_path, encoding='utf-8'))
        except ValueError:
            prev = {}
    old_covers, old_misses = prev.get('covers', {}), prev.get('misses', {})
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    titles = missing_titles(root)
    today = date.today()
    covers, misses, todo = {}, {}, []
    for t in titles:
        if t in old_covers:
            covers[t] = old_covers[t]
        elif t in old_misses and today - date.fromisoformat(old_misses[t]) < timedelta(days=RETRY_DAYS):
            misses[t] = old_misses[t]
        else:
            todo.append(t)
    igdb = Igdb(cid, token(cid, secret)) if todo else None
    for t in todo[:MAX_QUERIES]:
        try:
            hit = best(t, search(igdb, t))
        except Exception as e:  # una ricerca andata male non ferma le altre
            print(f'Errore cercando {t!r}: {e}', file=sys.stderr)
            continue
        if hit:
            covers[t] = hit
        else:
            misses[t] = today.isoformat()
    data = {'source': 'IGDB.com', 'sourceUrl': 'https://www.igdb.com',
            'updatedAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'covers': covers, 'misses': misses}
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, separators=(',', ':'))
    print(f'{len(titles)} titoli senza copertina: {len(covers)} trovate su IGDB, {len(misses)} non trovate')


if __name__ == '__main__':
    main()
