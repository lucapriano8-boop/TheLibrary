"""Backup settimanale dei dati: copia data/ in una cartella con la data e aggiorna l'elenco.

    python3 tools/backup.py <cartella data> <cartella del branch backup>

Lo esegue .github/workflows/backup.yml. Nel branch `backup`:
  - <AAAA-MM-GG_OOMM>/data/...  copia completa dei dati (tutti i profili, foto comprese)
  - index.json                  elenco dei backup, dal più recente: { id, at, profiles: { <id profilo>: { <lista>: quanti } } }
Se un file dei dati è illeggibile si ferma senza toccare i backup che ci sono già.
Restano gli ultimi 12 backup più il primo di ogni mese degli ultimi 12 mesi con un backup.
"""
import datetime
import json
import os
import shutil
import sys

KINDS = ['games', 'upcoming', 'backlog', 'collection', 'consoles', 'goals', 'tiers', 'manga', 'books', 'books-wishlist',
         'movies', 'movies-watchlist', 'movies-owned', 'series', 'series-watchlist']
KEEP_WEEKS = 12
KEEP_MONTHS = 12


def read_list(path):
    with open(path, encoding='utf-8') as f:
        data = json.load(f)
    if not isinstance(data, list):
        raise ValueError(f'{path}: non è un elenco')
    return data


def keep(ids):
    """Quali backup tenere (gli id cominciano con AAAA-MM)."""
    ids = sorted(ids)
    first = {}
    for i in ids:
        first.setdefault(i[:7], i)
    return set(ids[-KEEP_WEEKS:]) | {first[m] for m in sorted(first)[-KEEP_MONTHS:]}


def backup(data_dir, out_dir, now=None):
    now = now or datetime.datetime.now(datetime.timezone.utc)
    for root, _, files in os.walk(data_dir):  # prima si controlla tutto, poi si scrive
        for name in files:
            if name.endswith('.json'):
                read_list(os.path.join(root, name))
    users = read_list(os.path.join(data_dir, 'users.json'))
    if not users:
        raise ValueError('nessun profilo in users.json')
    profiles = {}
    for u in users:
        base = os.path.join(data_dir, os.path.relpath(u['dir'], 'data'))
        paths = {k: os.path.join(base, f'{k}.json') for k in KINDS}
        profiles[u['id']] = {k: len(read_list(p)) for k, p in paths.items() if os.path.exists(p)}

    index_path = os.path.join(out_dir, 'index.json')
    index = read_list(index_path) if os.path.exists(index_path) else []
    new_id = now.strftime('%Y-%m-%d_%H%M')
    dest = os.path.join(out_dir, new_id)
    if os.path.exists(dest):
        raise ValueError(f'il backup {new_id} esiste già')
    shutil.copytree(data_dir, os.path.join(dest, 'data'))
    index.insert(0, {'id': new_id, 'at': now.strftime('%Y-%m-%dT%H:%M:%SZ'), 'profiles': profiles})
    kept = keep([b['id'] for b in index])
    for b in index:
        if b['id'] not in kept:
            shutil.rmtree(os.path.join(out_dir, b['id']), ignore_errors=True)
    index = [b for b in index if b['id'] in kept]
    with open(index_path, 'w', encoding='utf-8') as f:
        json.dump(index, f, ensure_ascii=False, indent=1)
        f.write('\n')
    return new_id, len(index)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        raise SystemExit(__doc__)
    name, total = backup(sys.argv[1], sys.argv[2])
    print(f'Backup {name} fatto ({total} conservati)')
