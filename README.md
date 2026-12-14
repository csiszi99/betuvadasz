# Betűvadász

Magyar szókitaláló játék (Wordle-szerű) a böngészőben, egyedül vagy barátokkal, fiók nélkül. A [Mélymerülés](https://csiszi99.github.io/krillion-magyar/) testvérjátéka.

**Játék:** https://csiszi99.github.io/betuvadasz/

- Ötbetűs magyar szó, hat tipp; minden karakter egy mező, az ékezetes betű külön betű.
- Tippnek bármely létező magyar szóalak jó, ragozott is.
- Egyjátékos mód: minden játék új, véletlen szót ad, eszközönként ismétlődés nélkül.
- Szoba (link vagy 5 karakteres kód): mindenki ugyanazt az 5 szót fejti, szavanként max. 3 percig; pont a tippszám és a gyorsaság alapján. A kapcsolat PeerJS-szel közvetlenül a böngészők között jön létre, a szoba gazdájának böngészője a központ.
- Az el nem fogadott tippeket (csak a szót, név nélkül) a játék elküldi; naponta átnézzük, és a helyes szavak bekerülnek a listába.

## Felépítés

- `index.html`, `style.css`, `app.js` – a játék (CsD arculat: fekete-arany, vágott sarkok, világos/sötét téma)
- `sound.js` – visszafogott hangeffektek WebAudio-val (nincs hangfájl), rezgés telefonon; a „Hang” gombbal némítható
- `fonts/` – helyben tárolt Barlow és IBM Plex Sans betűtípusok
- `words.js` – generált szólista (`python3 tools/build.py`)
- `data/solutions.txt` – kitalálandó szavak (gyakori, szótári alakú szavak, kézzel szűrve)
- `data/guesses.txt` – érvényes tippek (ragozott alakokkal)
- `data/extra_guesses.txt` – a napi átnézés során felvett szavak
- `tools/NAPI_ATNEZES.md` – a napi átnézés leírása

## Források és licencek

A szólisták a következő szabad forrásokból készültek:

- [Magyar Ispell](https://github.com/LibreOffice/dictionaries/tree/master/hu_HU) helyesírási szótár (Németh László, Godó Ferenc) – MPL 2.0 / LGPL 3+. Ezzel ellenőriztük, hogy egy szóalak helyes-e.
- [FrequencyWords](https://github.com/hermitdave/FrequencyWords) magyar gyakorisági lista (Hermit Dave, OpenSubtitles alapján) – CC BY-SA 4.0. Ebből vettük a gyakori szóalakokat és a szavak gyakoriságát.

A `data/` mappa szólistái ezért a CC BY-SA 4.0 feltételei szerint használhatók fel.

A `fonts/` mappa betűtípusai (Barlow, IBM Plex Sans) az SIL Open Font License 1.1 alatt állnak; a licencszövegek a mappában találhatók.
