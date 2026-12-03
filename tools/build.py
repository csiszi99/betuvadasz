"""words.js előállítása a data/ mappa listáiból.
Futtatás a tároló gyökeréből: python3 tools/build.py
- data/solutions.txt     – kitalálandó szavak (gyakori, szótári alak)
- data/guesses.txt       – érvényes tippek (ragozott alakok is)
- data/extra_guesses.txt – a napi átnézés során felvett szavak (soronként egy)
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
ABC = set('aábcdeéfghiíjklmnoóöőpqrstuúüűvwxyz')


def load(name):
    words = []
    for i, line in enumerate((ROOT / 'data' / name).read_text(encoding='utf-8').splitlines(), 1):
        w = line.strip().lower()
        if not w or w.startswith('#'):
            continue
        if len(w) != 5 or not set(w) <= ABC:
            sys.exit(f'HIBA: data/{name} {i}. sor: „{w}” nem 5 magyar betűből áll')
        words.append(w)
    return words


sol = load('solutions.txt')
guess = set(load('guesses.txt')) | set(load('extra_guesses.txt')) | set(sol)
if len(set(sol)) != len(sol):
    sys.exit('HIBA: ismétlődő szó a solutions.txt-ben')
js = ('/* Automatikusan generált fájl (tools/build.py) – ne szerkeszd kézzel. */\n'
      f'window.BV_SOL="{" ".join(sol)}";\n'
      f'window.BV_GUESS="{" ".join(sorted(guess))}";\n')
(ROOT / 'words.js').write_text(js, encoding='utf-8')
print(f'words.js kész: {len(sol)} kitalálandó szó, {len(guess)} érvényes tipp')
