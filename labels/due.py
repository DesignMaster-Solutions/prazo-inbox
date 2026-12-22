"""Writes the `due` of each labelled date with numpy, without the engine under test.
uv run --no-project --with numpy python3 labels/due.py          (add --check to only compare)
Holidays are typed here by hand. 25 January: city law 14.485/2007 and, for TRF3, Portaria CATRF3R 59/2026."""
import re, sys
from pathlib import Path
import numpy as np

CLOSED = ["2026-12-25", "2027-01-01", "2027-02-08", "2027-02-09", "2027-03-26"]
RECESS = [str(d) for d in np.arange("2026-12-20", "2027-01-21", dtype="datetime64[D]")]
# offices in the capital: 11ª Vara do Trabalho (Zona Sul), a TRF3 judge's office on Avenida Paulista, the 15ª Turma Recursal,
# the small-claims court of Santo Amaro, the Foro Central and the federal small-claims court on Avenida Paulista
CITY_SP = {818227409, 818504351, 818608772, 819488285, 819495824, 819487204}
DAY = np.timedelta64(1, "D")

def due(made, days, court, ident):
    closed = CLOSED + (["2027-01-25"] if ident in CITY_SP else [])
    stopped = closed + RECESS + (["2027-01-21", "2027-01-22"] if court == "TRT2" else [])
    published = np.busday_offset(np.datetime64(made) + DAY, 0, "forward", holidays=closed)
    start = np.busday_offset(published + DAY, 0, "forward", holidays=stopped)
    return str(np.busday_offset(start, days - 1, holidays=stopped))

bad = 0
for f in sorted(Path(__file__).parent.glob("2026-*.json")):
    out = []
    for line in f.read_text().splitlines():
        m = re.search(r'"court": "(\w+)", "id": (\d+),.*"expected": "date", "days": (\d+)', line)
        if m:
            d = f'"days": {m[3]}, "due": "{due(f.stem, int(m[3]), m[1], int(m[2]))}"'
            new = re.sub(r'"days": \d+(, "due": "[^"]+")?', d, line)
            bad += new != line
            line = new
        out.append(line)
    if "--check" not in sys.argv:
        f.write_text("\n".join(out) + "\n")
print(f"{bad} labels {'differ' if '--check' in sys.argv else 'written'}")
sys.exit(bool(bad) and "--check" in sys.argv)
