"""Adds keys to the three dictionaries of src/lib/i18n.ts: python3 tools/i18n_add.py file.txt
The file has blocks "== en", "== ru", "== sr" with lines `key: 'text',` (inserted after the `remove:` key)."""
import re, sys
p = 'src/lib/i18n.ts'
s = open(p, encoding='utf-8').read()
blocks = {}
cur = None
for line in open(sys.argv[1], encoding='utf-8').read().splitlines():
    m = re.match(r'^== (en|ru|sr)$', line)
    if m: cur = m.group(1); blocks[cur] = []; continue
    if cur and line.strip(): blocks[cur].append('  ' + line.strip())
anchors = {'en': "remove: 'Remove',", 'ru': "remove: 'Убрать',", 'sr': "remove: 'Уклони',"}
for lang, a in anchors.items():
    assert s.count(a) == 1, a
    keys = [re.match(r'\s*(\w+):', l).group(1) for l in blocks[lang]]
    s = s.replace(a, a + '\n' + '\n'.join(blocks[lang]))
counts = {l: len(blocks[l]) for l in blocks}
assert len(set(counts.values())) == 1, counts
open(p, 'w', encoding='utf-8').write(s)
print('added', counts)
