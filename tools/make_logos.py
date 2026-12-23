"""Genera i loghi del sito (stile "Blocchi").

    python3 tools/make_logos.py

Scrive:
  - assets/logo.svg            logo generale: piccola griglia di blocchi colorati su quadrato scuro arrotondato
  - assets/icon.svg            lo stesso a tutto quadrato, per le icone (iPhone, Android)
  - assets/sections/<nome>.svg icona di ogni sezione (games, manga = Fumetti, books, movies, series), stile "Adesivi";
                               <nome>-dark.svg è la versione per il tema scuro
Le icone PNG (favicon, apple-touch-icon, icon-192/512) si ricavano da assets/icon.svg.
"""
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')

BLOCKS = ('<rect x="22" y="22" width="34" height="76" rx="11" fill="#5b6ee8"/>'
          '<rect x="62" y="22" width="36" height="34" rx="11" fill="#ffd166"/>'
          '<rect x="62" y="62" width="15" height="36" rx="7" fill="#ff8fab"/>'
          '<rect x="82" y="62" width="16" height="36" rx="7" fill="#4fd18b"/>')


def logo(rounded=True):
    bg = '<rect width="120" height="120" rx="32" fill="#16161a"/>' if rounded else '<rect width="120" height="120" fill="#16161a"/>'
    if not rounded:  # sull'icona del telefono i blocchi stanno un po' più al centro
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' + bg
                + '<g transform="translate(9 9) scale(.85)">' + BLOCKS + '</g></svg>\n')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">' + bg + BLOCKS + '</svg>\n'


# icone delle sezioni, stile "Adesivi": fondo bianco, contorno scuro spesso e colore pieno (viewBox 64)
S = 'stroke="#16161a" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"'


def stripes(x0, y0, w, h, step, sw, lean):
    """Righe oblique del ciak (poi ritagliate dentro la fascia)."""
    d, x = '', x0 - h
    while x < x0 + w + h:
        d += f'M{x:.1f} {y0}h{sw}l{-lean} {h}h{-sw}z'
        x += step
    return d


def shrink(inner, k):
    return f'<g transform="translate(32 32) scale({k}) translate(-32 -32)">{inner}</g>'


GAMES = shrink(
    f'<path d="M18 18h28a10 10 0 0 1 9.8 8l3 15a6 6 0 0 1-10.5 5L42 40H22l-6.3 6a6 6 0 0 1-10.5-5l3-15A10 10 0 0 1 18 18z" fill="#5b6ee8" {S}/>'
    f'<path d="M20 25.5v9M15.5 30h9" fill="none" {S}/>'
    '<circle cx="43" cy="27.5" r="2.7" fill="#16161a"/><circle cx="48.5" cy="33" r="2.7" fill="#16161a"/>', .9)

# nuvola "pensiero" col bordo a onde (9 archi su un'ellisse), bollicine e puntini
MANGA = (f'<path d="M32.0 13.0A8.1 8.1 0 0 1 45.5 16.3A6.4 6.4 0 0 1 52.7 24.6A5.7 5.7 0 0 1 50.2 34.0A7.3 7.3 0 0 1 39.2 40.2A8.3 8.3 0 0 1 24.8 40.2A7.3 7.3 0 0 1 13.8 34.0A5.7 5.7 0 0 1 11.3 24.6A6.4 6.4 0 0 1 18.5 16.3A8.1 8.1 0 0 1 32.0 13.0z" fill="#ff8fab" {S}/>'
         f'<circle cx="17" cy="47" r="3.6" fill="#ff8fab" {S}/>'
         '<circle cx="10.5" cy="54" r="2.2" fill="#ff8fab" stroke="#16161a" stroke-width="2.4"/>'
         + ''.join(f'<circle cx="{x}" cy="27" r="3" fill="#16161a"/>' for x in (23, 32, 41)))

BOOKS = (f'<path d="M10 18c7-3 15-3 22 2 7-5 15-5 22-2v29c-7-3-15-3-22 2-7-5-15-5-22-2z" fill="#ffd166" {S}/>'
         f'<path d="M32 20v29" {S}/>')

MOVIES = shrink(
    '<defs><clipPath id="arm"><rect x="10" y="17" width="44" height="9" rx="2"/></clipPath>'
    '<clipPath id="band"><rect x="10" y="28" width="44" height="8"/></clipPath></defs>'
    '<rect x="10" y="28" width="44" height="24" rx="4" fill="#ff6b6b"/>'
    '<rect x="10" y="28" width="44" height="8" fill="#fff"/>'
    f'<path clip-path="url(#band)" d="{stripes(10, 28, 44, 8, 11, 5.5, -4.5)}" fill="#16161a"/>'
    f'<path d="M10 36h44" {S}/><rect x="10" y="28" width="44" height="24" rx="4" fill="none" {S}/>'
    '<circle cx="11.5" cy="27" r="2.2" fill="#16161a"/>'
    '<g transform="rotate(-14 11.5 27)"><rect x="10" y="17" width="44" height="9" rx="2" fill="#fff"/>'
    f'<path clip-path="url(#arm)" d="{stripes(10, 17, 44, 9, 11, 5.5, 4.5)}" fill="#16161a"/>'
    f'<rect x="10" y="17" width="44" height="9" rx="2" fill="none" {S}/></g>', .92)

SERIES = (f'<path d="M23 10l9 8 9-8" fill="none" {S}/>'
          f'<rect x="9" y="18" width="46" height="34" rx="8" fill="#4fd1c5" {S}/>'
          f'<path d="M28 28v14l12-7z" fill="#16161a" {S}/>')

GLYPH = {'games': GAMES, 'manga': MANGA, 'books': BOOKS, 'movies': MOVIES, 'series': SERIES}


def section(name, dark=False):
    if dark:  # tema scuro: fondo grigio scuro; l'antenna della TV (solo contorno) diventa chiara, se no sparisce
        glyph = GLYPH[name].replace(f'fill="none" {S}/><rect x="9"', f'fill="none" {S.replace("#16161a", "#c2c1c9")}/><rect x="9"')
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
                f'<rect width="64" height="64" rx="18" fill="#2e2e36"/>{glyph}</svg>\n')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">'
            '<rect x="2" y="2" width="60" height="60" rx="17" fill="#fff" stroke="#16161a" stroke-width="3"/>'
            f'{GLYPH[name]}</svg>\n')


def main():
    os.makedirs(os.path.join(ROOT, 'assets', 'sections'), exist_ok=True)
    open(os.path.join(ROOT, 'assets', 'logo.svg'), 'w').write(logo())
    open(os.path.join(ROOT, 'assets', 'icon.svg'), 'w').write(logo(rounded=False))
    for name in GLYPH:
        open(os.path.join(ROOT, 'assets', 'sections', f'{name}.svg'), 'w').write(section(name))
        open(os.path.join(ROOT, 'assets', 'sections', f'{name}-dark.svg'), 'w').write(section(name, dark=True))
    print('Loghi scritti in assets/ e assets/sections/')


if __name__ == '__main__':
    main()
