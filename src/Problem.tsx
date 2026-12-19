import { useEffect, useRef, useState } from 'react'
import CodeMirror from '@uiw/react-codemirror'
import { cpp } from '@codemirror/lang-cpp'
import { python } from '@codemirror/lang-python'
import { java } from '@codemirror/lang-java'
import { javascript } from '@codemirror/lang-javascript'
import { rust } from '@codemirror/lang-rust'
import { oneDark } from '@codemirror/theme-one-dark'
import { indentWithTab } from '@codemirror/commands'
import { indentUnit } from '@codemirror/language'
import { EditorState } from '@codemirror/state'
import { EditorView, keymap } from '@codemirror/view'
import { vim } from '@replit/codemirror-vim'
import { api, DIFFS, Detail, LANGS, lcLink, LcInfo, Meta, RunResponse, STATUSES, TestCase } from './api'

const ext = (lang: string) => {
  switch (lang) {
    case 'cpp': case 'c': return [cpp()]
    case 'py': return [python()]
    case 'java': return [java()]
    case 'js': return [javascript()]
    case 'ts': return [javascript({ typescript: true })]
    case 'rs': return [rust()]
    default: return []
  }
}

// statements come from LeetCode's API; still strip anything executable before rendering
function clean(html: string) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,iframe,object,embed,link,meta,form').forEach((n) => n.remove())
  doc.body.querySelectorAll('*').forEach((el) => {
    for (const a of [...el.attributes]) {
      if (/^on/i.test(a.name) || /^\s*javascript:/i.test(a.value)) el.removeAttribute(a.name)
    }
  })
  return doc.body.innerHTML
}

function useDebounced(fn: () => void, deps: unknown[], ms = 600, skip = false) {
  const first = useRef(true)
  useEffect(() => {
    if (first.current || skip) { first.current = false; return }
    const t = setTimeout(fn, ms)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)
}

export default function Problem({ slug, onChange }: { slug: string; onChange: () => void }) {
  const [d, setD] = useState<Detail | null>(null)
  const [file, setFile] = useState('')
  const [saved, setSaved] = useState(true)

  useEffect(() => {
    api.get(slug).then((x) => { setD(x); setFile(x.meta.solutions[0]?.file || '') }).catch(() => (location.hash = '#/'))
  }, [slug])

  if (!d) return <div className="empty">…</div>
  const { meta } = d

  const patch = async (p: Partial<Meta> & { notes?: string }) => {
    const m = await api.update(slug, p)
    setD((x) => x && { ...x, meta: m, notes: p.notes ?? x.notes })
    onChange()
  }

  return (
    <main className="problem">
      <a href="#/" className="back">← all</a>
      <h1>
        {meta.title}
        <button className={'starbtn' + (meta.starred ? ' on' : '')} onClick={() => patch({ starred: !meta.starred })}>★</button>
      </h1>
      <div className="meta">
        <select value={meta.status} onChange={(e) => patch({ status: e.target.value as Meta['status'] })}>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select value={meta.difficulty} onChange={(e) => patch({ difficulty: e.target.value })}>
          <option value="">difficulty</option>{DIFFS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <input defaultValue={meta.platform} placeholder="platform" onBlur={(e) => e.target.value !== meta.platform && patch({ platform: e.target.value })} />
        <input className="wide" defaultValue={meta.url} placeholder="url" onBlur={(e) => e.target.value !== meta.url && patch({ url: e.target.value })} />
        {meta.url && <a href={meta.url} target="_blank" rel="noreferrer">open ↗</a>}
        <input className="wide" defaultValue={meta.topics.join(', ')} placeholder="topics" onBlur={(e) => patch({ topics: e.target.value.split(',').map((s) => s.trim()).filter(Boolean) })} />
        <span className="muted">{meta.lastSolved ? `last solved ${meta.lastSolved}` : 'not solved yet'}</span>
      </div>

      <div className="links">
        <a className="lcbtn big" href={lcLink(meta).href} target="_blank" rel="noreferrer">{lcLink(meta).exact ? `open on LeetCode${meta.lcId ? ` #${meta.lcId}` : ''} ↗` : 'search on LeetCode ↗'}</a>
        {meta.article && <a href={meta.article} target="_blank" rel="noreferrer">article ↗</a>}
        {meta.video && <a href={meta.video} target="_blank" rel="noreferrer">video ↗</a>}
        {meta.sheets.map((s) => <span key={s.sheet} className="chip" title={s.importance}>{s.sheet.replace('Striver ', '')} · {s.path}</span>)}
        {meta.lcTags.map((t) => <span key={t} className="chip dim">{t}</span>)}
      </div>

      {d.statement
        ? <details className="statement" open><summary>problem statement</summary><div dangerouslySetInnerHTML={{ __html: clean(d.statement) }} /></details>
        : <p className="muted">no statement saved{meta.lcSlug ? ' (paid-only on LeetCode?)' : ' — this one has no LeetCode link; use the article link above'}.</p>}

      <Notes key={slug} initial={d.notes} onSave={(notes) => patch({ notes })} />

      <div className="tabs">
        {meta.solutions.map((s) => (
          <button key={s.file} className={file === s.file ? 'on' : ''} onClick={() => setFile(s.file)}>
            {s.approach || 'sol'} · {LANGS[s.lang] || s.lang}
          </button>
        ))}
        <NewSolution slug={slug} lc={d.lc} onAdded={async (m, f, code) => {
          setD((x) => x && { ...x, meta: m, code: { ...x.code, [f]: code } }); setFile(f); onChange()
        }} />
      </div>

      {meta.solutions.filter((s) => s.file === file).map((s) => (
        <div key={s.file} className="sol">
          <div className="solmeta">
            <input defaultValue={s.approach} placeholder="approach (brute / better / optimal)" onBlur={(e) => api.putSolution(slug, s.file, { approach: e.target.value }).then((m) => setD({ ...d, meta: m }))} />
            <input defaultValue={s.time} placeholder="time  O(n)" onBlur={(e) => api.putSolution(slug, s.file, { time: e.target.value }).then((m) => setD({ ...d, meta: m }))} />
            <input defaultValue={s.space} placeholder="space  O(1)" onBlur={(e) => api.putSolution(slug, s.file, { space: e.target.value }).then((m) => setD({ ...d, meta: m }))} />
            <span className="muted">{saved ? 'saved' : 'saving…'}</span>
            <button onClick={async () => {
              if (!confirm(`delete ${s.file}?`)) return
              const m = await api.rmSolution(slug, s.file)
              setD({ ...d, meta: m }); setFile(m.solutions[0]?.file || ''); onChange()
            }}>delete</button>
          </div>
          <Editor key={s.file} slug={slug} file={s.file} lang={s.lang} initial={d.code[s.file] ?? ''} setSaved={setSaved} />
        </div>
      ))}
      {!meta.solutions.length && <p className="muted">no solutions yet — add one above.</p>}
      {meta.solutions.some((s) => s.file === file) && <Tests key={slug} slug={slug} file={file} lc={d.lc} initial={d.tests} />}

      <button className="danger" onClick={async () => { if (confirm('delete this problem and all its solutions?')) { await api.remove(slug); onChange(); location.hash = '#/' } }}>delete problem</button>
    </main>
  )
}

function Notes({ initial, onSave }: { initial: string; onSave: (s: string) => void }) {
  const [v, setV] = useState(initial)
  useDebounced(() => onSave(v), [v])
  return <textarea className="notes" placeholder="notes — intuition, pitfalls, patterns…" value={v} onChange={(e) => setV(e.target.value)} rows={Math.max(3, v.split('\n').length + 1)} />
}

const pref = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem('striver.' + k) ?? '') as T } catch { return d } }
const setPref = (k: string, v: unknown) => localStorage.setItem('striver.' + k, JSON.stringify(v))

function Editor({ slug, file, lang, initial, setSaved }: { slug: string; file: string; lang: string; initial: string; setSaved: (b: boolean) => void }) {
  const [code, setCode] = useState(initial)
  const [size, setSize] = useState(pref('fontSize', 14))
  const [vimOn, setVimOn] = useState(pref('vim', false))
  const [full, setFull] = useState(false)
  useDebounced(() => { api.putSolution(slug, file, { code }).then(() => setSaved(true)) }, [code])
  useEffect(() => {
    if (!full) return
    const f = (e: KeyboardEvent) => e.key === 'Escape' && setFull(false)
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [full])

  const extensions = [
    ...ext(lang),
    keymap.of([indentWithTab]),
    indentUnit.of('    '), EditorState.tabSize.of(4),
    EditorView.theme({ '&': { fontSize: size + 'px' } }),
    ...(vimOn ? [vim()] : []),
  ]
  return (
    <div className={'editor' + (full ? ' full' : '')}>
      <div className="edbar">
        <span>{LANGS[lang] || lang}</span>
        <button onClick={() => { const v = Math.max(10, size - 1); setSize(v); setPref('fontSize', v) }}>A−</button>
        <button onClick={() => { const v = Math.min(28, size + 1); setSize(v); setPref('fontSize', v) }}>A+</button>
        <button className={vimOn ? 'on' : ''} onClick={() => { setVimOn(!vimOn); setPref('vim', !vimOn) }}>vim</button>
        <button onClick={() => navigator.clipboard.writeText(code)}>copy</button>
        <button onClick={() => setFull(!full)}>{full ? 'exit ⤡ (esc)' : 'expand ⤢'}</button>
      </div>
      <CodeMirror value={code} theme={oneDark} extensions={extensions} height={full ? 'calc(100vh - 44px)' : undefined} minHeight="320px"
        basicSetup={{ foldGutter: true, highlightActiveLine: true, indentOnInput: true, closeBrackets: true, autocompletion: true, tabSize: 4 }}
        onChange={(v) => { setCode(v); setSaved(false) }} />
    </div>
  )
}

const TEMPLATES: Record<string, string> = {
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nclass Solution {\npublic:\n    \n};\n',
  py: 'class Solution:\n    pass\n',
}

function NewSolution({ slug, lc, onAdded }: { slug: string; lc: LcInfo; onAdded: (m: Meta, file: string, code: string) => void }) {
  const [open, setOpen] = useState(false)
  const [lang, setLang] = useState('cpp')
  const [name, setName] = useState('')
  if (!open) return <button onClick={() => setOpen(true)}>+ solution</button>
  const go = async () => {
    const base = (name || 'sol').toLowerCase().replace(/[^a-z0-9]+/g, '-')
    const file = `${base}.${lang}`
    const snip = lang === 'cpp' ? lc.snippets.cpp && '#include <bits/stdc++.h>\nusing namespace std;\n\n' + lc.snippets.cpp
      : lang === 'py' ? lc.snippets.python3 : ''
    const code = snip || TEMPLATES[lang] || ''
    const m = await api.putSolution(slug, file, { code, lang, approach: name })
    setOpen(false); setName(''); onAdded(m, file, code)
  }
  return (
    <span className="newsol">
      <select value={lang} onChange={(e) => setLang(e.target.value)}>{Object.entries(LANGS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
      <input autoFocus placeholder="approach (optimal…)" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && go()} />
      <button onClick={go}>add</button><button onClick={() => setOpen(false)}>×</button>
    </span>
  )
}

const RUNNABLE = new Set(['cpp', 'py'])
const RAW_RUNNABLE = new Set(['cpp', 'c', 'py', 'js', 'rs'])

function Tests({ slug, file, lc, initial }: { slug: string; file: string; lc: LcInfo; initial: TestCase[] }) {
  const [tests, setTests] = useState<TestCase[]>(initial)
  const [resp, setResp] = useState<RunResponse | null>(null)
  const [busy, setBusy] = useState(false)
  const lang = file.split('.').pop() || ''
  const canRun = lc.mode === 'leetcode' ? RUNNABLE.has(lang) : RAW_RUNNABLE.has(lang)

  useDebounced(() => { api.saveTests(slug, tests) }, [tests])

  const run = async () => {
    if (busy || !canRun) return
    setBusy(true); setResp(null)
    try { await api.saveTests(slug, tests); setResp(await api.run(slug, file, tests)) }
    catch (e) { setResp({ error: (e as Error).message }) }
    setBusy(false)
  }
  // ctrl/cmd+enter runs from anywhere on the page
  const runRef = useRef(run); runRef.current = run
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') { e.preventDefault(); runRef.current() } }
    addEventListener('keydown', f)
    return () => removeEventListener('keydown', f)
  }, [])

  const loadExamples = async () => {
    const ex = await api.examples(slug)
    if (!ex.length) return setResp({ error: 'no examples available for this problem' })
    setTests(ex); setResp(null)
  }
  const set = (i: number, p: Partial<TestCase>) => setTests(tests.map((t, k) => (k === i ? { ...t, ...p } : t)))
  const hint = lc.mode === 'leetcode'
    ? `${lc.params.join('\n')}\n(one JSON value per line)`
    : 'stdin'

  const pass = resp?.results?.filter((r) => r.status === 'pass').length ?? 0
  const graded = resp?.results?.filter((r) => r.status !== 'ran').length ?? 0

  return (
    <section className="tests">
      <div className="testbar">
        <b>tests</b>
        <span className="muted">
          {lc.mode === 'leetcode' ? `runs your Solution as on LeetCode (${lc.params.join(', ')})`
            : lc.mode === 'unsupported' ? `${lc.reason} — runs as a plain program: stdin → stdout`
            : 'plain program: input → stdin, compared with expected stdout'}
        </span>
        <span className="sp" />
        {lc.mode !== 'raw' && <button onClick={loadExamples}>load examples</button>}
        <button onClick={() => setTests([...tests, { input: '', expected: '' }])}>+ test</button>
        <button className="runbtn" disabled={!canRun || busy} onClick={run} title="ctrl+enter">{busy ? 'running…' : '▶ run'}</button>
      </div>
      {!canRun && <p className="muted">can’t run {lang} {lc.mode === 'leetcode' ? 'on LeetCode-style problems' : ''} yet — cpp and py only.</p>}
      {resp?.error && <pre className="out err">{resp.error}</pre>}
      {resp?.compileError && <pre className="out err">{resp.compileError}</pre>}
      {resp?.results && <p className={'sum ' + (graded && pass === graded ? 'ok' : 'bad')}>{graded ? `${pass}/${graded} passed` : 'ran'}{resp.results.some((r) => r.status === 'ran') && ' · some tests have no expected output'}</p>}
      {tests.map((t, i) => {
        const r = resp?.results?.[i]
        return (
          <div key={i} className={'case ' + (r?.status || '')}>
            <div className="io">
              <textarea placeholder={hint} value={t.input} rows={Math.max(2, t.input.split('\n').length)} onChange={(e) => set(i, { input: e.target.value })} />
              <textarea placeholder="expected" value={t.expected} rows={Math.max(2, t.expected.split('\n').length)} onChange={(e) => set(i, { expected: e.target.value })} />
              <button title="remove" onClick={() => setTests(tests.filter((_, k) => k !== i))}>×</button>
            </div>
            {r && (
              <div className="res">
                <span className="badge">{r.status === 'pass' ? '✓ pass' : r.status === 'fail' ? '✗ wrong answer' : r.status === 'timeout' ? '⏱ time limit (5s)' : r.status === 'error' ? '! runtime error' : '· ran'} <em>{r.ms} ms</em></span>
                {r.status !== 'pass' && r.output && <pre className="out"><i>got</i> {r.output}</pre>}
                {r.stderr && <pre className="out err">{r.stderr}</pre>}
              </div>
            )}
          </div>
        )
      })}
      {!tests.length && <p className="muted">no tests yet — {lc.mode !== 'raw' ? 'load the examples, or ' : ''}add your own.</p>}
    </section>
  )
}
