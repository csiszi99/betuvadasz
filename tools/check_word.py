"""Megnézi, hogy egy szó már elfogadott tipp-e.
Használat: python3 tools/check_word.py szó [szó ...]
"""
import pathlib, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
known = set()
for name in ('guesses.txt', 'extra_guesses.txt', 'solutions.txt'):
    known |= {w.strip().lower() for w in (ROOT / 'data' / name).read_text(encoding='utf-8').splitlines() if w.strip() and not w.startswith('#')}
for w in sys.argv[1:]:
    w = w.strip().lower()
    print(f'{w}\t' + ('MÁR ELFOGADOTT' if w in known else ('ÚJ' if len(w) == 5 else 'NEM 5 BETŰS')))
