// Turns LeetCode metadata (function name + param types) into runnable programs.
// Test I/O format: one JSON value per line per parameter (same as LeetCode's example testcases).

const CPP = { integer: 'int', long: 'long long', double: 'double', boolean: 'bool', string: 'string', character: 'char', ListNode: 'ListNode*', TreeNode: 'TreeNode*' }
const KNOWN = new Set(Object.keys(CPP))

function cppType(t) {
  t = t.trim()
  if (t.endsWith('[]')) return `vector<${cppType(t.slice(0, -2))}>`
  const m = t.match(/^list<(.+)>$/)
  if (m) return `vector<${cppType(m[1])}>`
  if (KNOWN.has(t)) return CPP[t]
  throw new Error(`unsupported type "${t}"`)
}

// -> { mode:'leetcode', fn, params:[{name,type}], ret, outIdx } | { mode:'unsupported', reason } | null (no metadata)
export function describe(lc) {
  if (!lc?.metaData) return null
  let m
  try { m = JSON.parse(lc.metaData) } catch { return null }
  if (m.systemdesign || m.classname || !m.name) return { mode: 'unsupported', reason: 'design-style problem (class with several methods)' }
  try {
    m.params.forEach((p) => cppType(p.type))
    if (m.return.type !== 'void') cppType(m.return.type)
  } catch (e) { return { mode: 'unsupported', reason: e.message } }
  return { mode: 'leetcode', fn: m.name, params: m.params, ret: m.return.type, outIdx: m.output?.paramindex ?? 0 }
}

const stripComments = (c) => c.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

const CPP_PRELUDE = String.raw`#include <bits/stdc++.h>
using namespace std;
namespace __h {
struct P { string s; size_t i = 0;
  void ws() { while (i < s.size() && isspace((unsigned char)s[i])) i++; }
  bool eat(char c) { ws(); if (i < s.size() && s[i] == c) { i++; return true; } return false; }
  bool null() { ws(); if (s.compare(i, 4, "null") == 0) { i += 4; return true; } return false; }
  string tok() { ws(); size_t j = i; while (j < s.size() && (isalnum((unsigned char)s[j]) || s[j]=='-' || s[j]=='+' || s[j]=='.')) j++; string t = s.substr(i, j - i); i = j; return t; }
};
void rd(P& p, int& x) { x = stoi(p.tok()); }
void rd(P& p, long long& x) { x = stoll(p.tok()); }
void rd(P& p, double& x) { x = stod(p.tok()); }
void rd(P& p, bool& x) { x = p.tok() == "true"; }
void rd(P& p, string& x) {
  p.ws(); p.eat('"'); x.clear();
  while (p.i < p.s.size() && p.s[p.i] != '"') {
    char c = p.s[p.i++];
    if (c == '\\') { char d = p.s[p.i++];
      if (d == 'n') x += '\n'; else if (d == 't') x += '\t';
      else if (d == 'u') { int v = stoi(p.s.substr(p.i, 4), nullptr, 16); p.i += 4; x += (char)v; }
      else x += d;
    } else x += c;
  }
  p.i++;
}
void rd(P& p, char& x) { string t; rd(p, t); x = t.empty() ? ' ' : t[0]; }
void rd(P& p, ListNode*& h) {
  h = nullptr; ListNode* t = nullptr; p.eat('[');
  if (p.eat(']')) return;
  do { ListNode* n = new ListNode(stoi(p.tok())); if (!h) h = t = n; else { t->next = n; t = n; } } while (p.eat(','));
  p.eat(']');
}
void rd(P& p, TreeNode*& root) {
  vector<pair<bool,int>> v; p.eat('[');
  if (!p.eat(']')) { do { if (p.null()) v.push_back({false, 0}); else v.push_back({true, stoi(p.tok())}); } while (p.eat(',')); p.eat(']'); }
  root = nullptr; if (v.empty() || !v[0].first) return;
  root = new TreeNode(v[0].second); queue<TreeNode*> q; q.push(root); size_t i = 1;
  while (!q.empty() && i < v.size()) {
    TreeNode* n = q.front(); q.pop();
    if (i < v.size()) { if (v[i].first) { n->left = new TreeNode(v[i].second); q.push(n->left); } i++; }
    if (i < v.size()) { if (v[i].first) { n->right = new TreeNode(v[i].second); q.push(n->right); } i++; }
  }
}
template <class T> void rd(P& p, vector<T>& v) {
  v.clear(); p.eat('['); if (p.eat(']')) return;
  do { T e; rd(p, e); v.push_back(e); } while (p.eat(','));
  p.eat(']');
}

void wr(ostream& o, int x) { o << x; }
void wr(ostream& o, long long x) { o << x; }
void wr(ostream& o, double x) { ostringstream s; s << setprecision(12) << x; o << s.str(); }
void wr(ostream& o, bool x) { o << (x ? "true" : "false"); }
void wr(ostream& o, const string& x) {
  o << '"';
  for (char c : x) { if (c == '"' || c == '\\') o << '\\' << c; else if (c == '\n') o << "\\n"; else if (c == '\t') o << "\\t"; else o << c; }
  o << '"';
}
void wr(ostream& o, char x) { wr(o, string(1, x)); }
void wr(ostream& o, ListNode* h) { o << '['; bool f = true; for (; h; h = h->next) { if (!f) o << ','; f = false; o << h->val; } o << ']'; }
void wr(ostream& o, TreeNode* r) {
  vector<string> out; queue<TreeNode*> q; if (r) q.push(r);
  while (!q.empty()) { TreeNode* n = q.front(); q.pop();
    if (!n) { out.push_back("null"); continue; }
    out.push_back(to_string(n->val)); q.push(n->left); q.push(n->right); }
  while (!out.empty() && out.back() == "null") out.pop_back();
  o << '['; for (size_t i = 0; i < out.size(); i++) { if (i) o << ','; o << out[i]; } o << ']';
}
template <class T> void wr(ostream& o, const vector<T>& v) {
  o << '['; for (size_t i = 0; i < v.size(); i++) { if (i) o << ','; T e = v[i]; wr(o, e); } o << ']';
}
} // namespace __h
`

const CPP_NODES = `struct ListNode { int val; ListNode *next; ListNode() : val(0), next(nullptr) {} ListNode(int x) : val(x), next(nullptr) {} ListNode(int x, ListNode *next) : val(x), next(next) {} };
struct TreeNode { int val; TreeNode *left; TreeNode *right; TreeNode() : val(0), left(nullptr), right(nullptr) {} TreeNode(int x) : val(x), left(nullptr), right(nullptr) {} TreeNode(int x, TreeNode *left, TreeNode *right) : val(x), left(left), right(right) {} };
`

// Source for C++ LeetCode-mode: prelude + user code + generated main.
export function cppSource(d, user) {
  const bare = stripComments(user)
  const nodes = (/struct\s+ListNode\s*\{/.test(bare) ? '' : CPP_NODES.split('\n')[0] + '\n') + (/struct\s+TreeNode\s*\{/.test(bare) ? '' : CPP_NODES.split('\n')[1] + '\n')
  const hasMain = /\bint\s+main\s*\(/.test(bare)
  const decls = d.params.map((p, i) => `  ${cppType(p.type)} a${i}; { __h::P p{L[${i}]}; __h::rd(p, a${i}); }`).join('\n')
  const args = d.params.map((_, i) => `a${i}`).join(', ')
  const call = d.ret === 'void'
    ? `  sol.${d.fn}(${args});\n  __h::wr(cout, a${d.outIdx});`
    : `  auto r = sol.${d.fn}(${args});\n  __h::wr(cout, r);`
  const main = `
#undef main
int main() {
  vector<string> L; string line;
  while (getline(cin, line)) { while (!line.empty() && (line.back() == '\\r')) line.pop_back(); if (!line.empty()) L.push_back(line); }
  if (L.size() < ${d.params.length}) { cerr << "expected ${d.params.length} input line(s) (${d.params.map((p) => p.name).join(', ')}), got " << L.size() << endl; return 3; }
${decls}
  Solution sol;
${call}
  cout << endl;
  return 0;
}
`
  // nodes come before the prelude's parsers (they need the types); #line keeps compiler errors on the user's own line numbers
  return CPP_PRELUDE.replace('namespace __h {', nodes + 'namespace __h {') +
    (hasMain ? '#define main __user_main\n' : '') + '#line 1 "solution.cpp"\n' + user + '\n#line 1 "harness"\n' + main
}

const PY_PRELUDE = String.raw`import sys, json
from typing import *
import collections, heapq, bisect, itertools, functools, math, string, re, random
from collections import *
from heapq import *
from bisect import *
from functools import *
from itertools import *
from math import inf, gcd, lcm, sqrt, ceil, floor, comb, factorial

class ListNode:
    def __init__(self, val=0, next=None):
        self.val = val; self.next = next
class TreeNode:
    def __init__(self, val=0, left=None, right=None):
        self.val = val; self.left = left; self.right = right

def _rd(v, t):
    if t == 'ListNode':
        h = t_ = None
        for x in v:
            n = ListNode(x)
            if h is None: h = t_ = n
            else: t_.next = n; t_ = n
        return h
    if t == 'TreeNode':
        if not v or v[0] is None: return None
        root = TreeNode(v[0]); q = collections.deque([root]); i = 1
        while q and i < len(v):
            n = q.popleft()
            if i < len(v):
                if v[i] is not None: n.left = TreeNode(v[i]); q.append(n.left)
                i += 1
            if i < len(v):
                if v[i] is not None: n.right = TreeNode(v[i]); q.append(n.right)
                i += 1
        return root
    if t.endswith('[]'): return [_rd(x, t[:-2]) for x in v]
    if t.startswith('list<'): return [_rd(x, t[5:-1]) for x in v]
    return v

def _wr(x):
    if isinstance(x, (list, tuple)): return [_wr(y) for y in x]
    if hasattr(x, 'val') and hasattr(x, 'next'):
        out = []
        while x is not None: out.append(x.val); x = x.next
        return out
    if hasattr(x, 'val') and hasattr(x, 'left'):
        out = []; q = collections.deque([x])
        while q:
            n = q.popleft()
            if n is None: out.append(None); continue
            out.append(n.val); q.append(n.left); q.append(n.right)
        while out and out[-1] is None: out.pop()
        return out
    return x
`

export function pySource(d) {
  const types = JSON.stringify(d.params.map((p) => p.type))
  const call = d.ret === 'void'
    ? `Solution().${d.fn}(*args)\nres = args[${d.outIdx}]`
    : `res = Solution().${d.fn}(*args)`
  return `${PY_PRELUDE}
_g = globals()
exec(compile(open('solution.py').read(), 'solution.py', 'exec'), _g)
ListNode, TreeNode = _g['ListNode'], _g['TreeNode']
_lines = [l.rstrip('\\r') for l in sys.stdin.read().split('\\n') if l.strip()]
_types = ${types}
if len(_lines) < ${d.params.length}:
    sys.stderr.write('expected ${d.params.length} input line(s) (${d.params.map((p) => p.name).join(', ')}), got %d\\n' % len(_lines)); sys.exit(3)
args = [_rd(json.loads(_lines[i]), _types[i]) for i in range(${d.params.length})]
${call}
if res is None and ${JSON.stringify(d.ret)} in ('ListNode', 'TreeNode'): res = []
print(json.dumps(_wr(res), separators=(',', ':')))
`
}
