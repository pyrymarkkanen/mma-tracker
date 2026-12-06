# System Map — Kävely- ja ylläpito-ohje

Tämä kartta kuvaa `mma-tracker`-repon rakenteen agentteja varten. Lataa vain se polku, jota tehtävä vaatii (juuren `AGENTS.md` + `map/AGENTS.md` + yksi hakemisto + 1–2 korttia pysyy selvästi alle 8 000 tokenin).

## Universumit

| Universumi | Merkitys |
| :--- | :--- |
| **live** | Käytössä oleva koodi tai skeema. Toteuta ja viittaa tähän. |
| **leftover** | Yhä olemassa, mutta ei enää pääpolku. Koske vain jos tehtävä erikseen vaatii. |
| **ghost** | Nimetty tai suunniteltu, ei kytketty. Älä toteuta tämän pohjalta. |

## Kävelyohje

1. Aloita juuren [AGENTS.md](../AGENTS.md) → [map/AGENTS.md](AGENTS.md).
2. Jos suunnittelet muutosta, avaa [effects/CONTEXT.md](effects/CONTEXT.md) ja lue vain sen listaamat kortit.
3. Avaa kortin `See`-linkistä varsinainen lähdekooditiedosto ennen muokkausta. Älä koskaan lue kaikkia `objects/`-kortteja kerralla.

## Ylläpito

- Älä muokkaa `_index.md`-tiedostoja käsin. Päivitä ne ajamalla juuresta:
  `python -I map/_tools/index.py objects/domain objects/sync objects/ui processes`
- Tarkista linkit juuresta:
  `python -I map/_tools/links.py .`
- Uusi kortti kopioidaan aina kansiosta `_templates/` ([object.md](_templates/object.md) tai [process.md](_templates/process.md)).
