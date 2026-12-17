"""Writes public/data/unicode-names.txt from Python's Unicode database.

One line per named character: <gap from previous, hex>\t<name>\t<category>.
Names made from the code point (CJK ideographs, Hangul syllables, Tangut...) are left out;
the page rebuilds them. Run: python3 scripts/make-unicode-names.py
"""
import unicodedata, pathlib

lines, prev = [f"#unicode {unicodedata.unidata_version}"], -1
ranges = []  # [start, end, prefix, category]
for cp in range(0x110000):
    try:
        n = unicodedata.name(chr(cp))
    except ValueError:
        continue
    cat = unicodedata.category(chr(cp))
    pre = None
    if n.startswith('HANGUL SYLLABLE '):
        pre = 'HANGUL SYLLABLE '
    elif n.endswith('-%04X' % cp) or n.endswith('-%X' % cp):
        pre = n[: n.rindex('-') + 1]
    if pre:
        if ranges and ranges[-1][1] == cp - 1 and ranges[-1][2] == pre:
            ranges[-1][1] = cp
        else:
            ranges.append([cp, cp, pre, cat])
        continue
    lines.append(f"{cp - prev:x}\t{n}\t{cat}")
    prev = cp
# Ranges first, as "R start end prefix category"; HANGUL names are spelled out by the page.
lines[1:1] = [f"R\t{a:x}\t{b:x}\t{p}\t{c}" for a, b, p, c in ranges]
out = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'data' / 'unicode-names.txt'
out.write_text("\n".join(lines) + "\n", encoding='utf-8')
print(out, len(lines) - 1, 'ranges', len(ranges))
