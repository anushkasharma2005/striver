"""Extract Striver sheets from takeuforward.org page HTML (Next.js flight data) -> JSON.
usage: extract.py page.html out.json"""
import re, sys, json

html = open(sys.argv[1], encoding='utf8').read()
chunks = re.findall(r'self\.__next_f\.push\(\[1,("(?:[^"\\]|\\.)*")\]\)', html)
flight = ''.join(json.loads(c) for c in chunks)

i = flight.find('"rows":[[')
assert i >= 0, 'rows not found'
j = i + len('"rows":')
depth = 0; k = j; instr = False; esc = False
while True:
    c = flight[k]
    if instr:
        if esc: esc = False
        elif c == '\\': esc = True
        elif c == '"': instr = False
    else:
        if c == '"': instr = True
        elif c == '[': depth += 1
        elif c == ']':
            depth -= 1
            if depth == 0: break
    k += 1
rows = json.loads(flight[j:k+1])

parent = {}   # child row index -> parent row index (category child lists are row indices)
for i, r in enumerate(rows):
    if r[3] == 'category' and isinstance(r[5], list):
        for c in r[5]: parent[c] = i

def path_of(idx):
    names = []; cur = parent.get(idx)
    while cur is not None:
        names.append(rows[cur][4]); cur = parent.get(cur)
    return [n.strip() for n in reversed(names)]

out = []
for ri, r in enumerate(rows):
    if r[3] != 'item': continue
    lc = next((x for x in r if isinstance(x, str) and 'leetcode.com/problems/' in x), '')
    other = next((x for x in r if isinstance(x, str) and re.match(r'https?://', x) and 'youtu' not in x and 'leetcode' not in x), '')
    out.append({
        'title': r[5], 'slug': r[2], 'kind': r[4], 'path': path_of(ri),
        'leetcode': lc, 'other': other,
        'article': next((x for x in r if isinstance(x, str) and x.startswith('/blogs/')), ''),
        'video': next((x for x in r if isinstance(x, str) and 'youtu' in x), ''),
        'importance': r[-1] if isinstance(r[-1], str) else '',
    })
json.dump(out, open(sys.argv[2], 'w'), indent=1, ensure_ascii=False)
import collections
print(len(out), 'items', dict(collections.Counter(o['kind'] for o in out)),
      '| with leetcode:', sum(1 for o in out if o['leetcode']))
