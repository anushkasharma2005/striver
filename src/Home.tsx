import { useMemo, useState } from 'react'
import { api, DIFFS, lcLink, Meta, STATUSES } from './api'

const DAY = 86400000
const STALE_DAYS = 30

function Heatmap({ list }: { list: Meta[] }) {
  const counts = new Map<string, number>()
  list.forEach((p) => p.lastSolved && counts.set(p.lastSolved, (counts.get(p.lastSolved) || 0) + 1))
  const days: string[] = []
  const end = new Date()
  for (let i = 26 * 7 - 1 + ((6 - end.getDay() + 7) % 7); i >= 0; i--) {
    const d = new Date(end.getTime() - i * DAY)
    days.push(d.toISOString().slice(0, 10))
  }
  return (
    <div className="heat" title="last-solved dates">
      {days.map((d) => {
        const c = counts.get(d) || 0
        return <i key={d} className={'h' + Math.min(c, 4)} title={`${d}: ${c}`} />
      })}
    </div>
  )
}

function streak(list: Meta[]) {
  const set = new Set(list.map((p) => p.lastSolved).filter(Boolean))
  let n = 0, t = Date.now()
  if (!set.has(new Date(t).toISOString().slice(0, 10))) t -= DAY
  while (set.has(new Date(t).toISOString().slice(0, 10))) { n++; t -= DAY }
  return n
}

export default function Home({ list, reload }: { list: Meta[]; reload: () => void }) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [topic, setTopic] = useState('')
  const [diff, setDiff] = useState('')
  const [lang, setLang] = useState('')
  const [sheet, setSheet] = useState('')
  const [starred, setStarred] = useState(false)
  const [adding, setAdding] = useState(false)

  const sheets = useMemo(() => [...new Set(list.flatMap((p) => p.sheets.map((s) => s.sheet)))].sort(), [list])
  const inSheet = useMemo(() => list.filter((p) => !sheet || p.sheets.some((s) => s.sheet === sheet)), [list, sheet])
  const topics = useMemo(() => [...new Set(inSheet.flatMap((p) => p.topics))], [inSheet])
  const langs = useMemo(() => [...new Set(list.flatMap((p) => p.solutions.map((s) => s.lang)))].sort(), [list])
  const solved = list.filter((p) => p.status === 'solved').length

  const rows = inSheet
    .filter((p) => (!q || p.title.toLowerCase().includes(q.toLowerCase())) &&
      (!status || p.status === status) && (!topic || p.topics.includes(topic)) &&
      (!diff || p.difficulty === diff) && (!lang || p.solutions.some((s) => s.lang === lang)) &&
      (!starred || p.starred))

  const byTopic = topics.map((t) => {
    const ps = inSheet.filter((p) => p.topics.includes(t))
    return { t, done: ps.filter((p) => p.status === 'solved').length, total: ps.length }
  })

  const random = () => {
    const cutoff = new Date(Date.now() - STALE_DAYS * DAY).toISOString().slice(0, 10)
    const pool = list.filter((p) => p.status === 'revise' || p.status === 'attempted' ||
      (p.status === 'solved' && p.lastSolved && p.lastSolved < cutoff))
    const pick = pool.length ? pool : list.filter((p) => p.status === 'todo')
    if (pick.length) location.hash = '#/p/' + pick[Math.floor(Math.random() * pick.length)].slug
  }

  return (
    <main>
      <section className="stats">
        <div><b>{solved}</b><span>solved of {list.length}</span></div>
        <div><b>{streak(list)}</b><span>day streak</span></div>
        <div><b>{list.filter((p) => p.status === 'revise').length}</b><span>to revise</span></div>
        <Heatmap list={list} />
      </section>

      <section className="topics">
        {byTopic.map((b) => (
          <button key={b.t} className={'topic' + (topic === b.t ? ' on' : '')} onClick={() => setTopic(topic === b.t ? '' : b.t)}>
            <span>{b.t}</span>
            <em>{b.done}/{b.total}</em>
            <u style={{ width: `${(b.done / b.total) * 100}%` }} />
          </button>
        ))}
      </section>

      <section className="bar">
        <input placeholder="search…" value={q} onChange={(e) => setQ(e.target.value)} />
        {sheets.length > 0 && <select value={sheet} onChange={(e) => { setSheet(e.target.value); setTopic('') }}><option value="">all sheets</option>{sheets.map((s) => <option key={s}>{s}</option>)}</select>}
        <select value={status} onChange={(e) => setStatus(e.target.value)}><option value="">status</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
        <select value={diff} onChange={(e) => setDiff(e.target.value)}><option value="">difficulty</option>{DIFFS.map((s) => <option key={s}>{s}</option>)}</select>
        <select value={lang} onChange={(e) => setLang(e.target.value)}><option value="">language</option>{langs.map((s) => <option key={s}>{s}</option>)}</select>
        <button className={starred ? 'on' : ''} onClick={() => setStarred(!starred)}>★</button>
        <button onClick={random}>revise something</button>
        <button onClick={() => setAdding(true)}>+ add</button>
      </section>

      {adding && <AddForm onDone={(slug) => { setAdding(false); reload(); if (slug) location.hash = '#/p/' + slug }} />}

      <ul className="rows">
        {rows.map((p) => (
          <li key={p.slug}>
            <i className={'dot ' + p.status} title={p.status} />
            <a href={'#/p/' + p.slug}>{p.title}</a>
            {p.starred && <span className="star">★</span>}
            <span className="tags">{p.sheets.length ? p.sheets.map((s) => s.sheet.replace('Striver ', '')).join(' · ') : p.topics.join(' · ')}</span>
            {p.difficulty && <span className={'diff ' + p.difficulty}>{p.difficulty}</span>}
            <a className="lcbtn" href={lcLink(p).href} target="_blank" rel="noreferrer" title={lcLink(p).exact ? 'open on LeetCode' : 'search on LeetCode (no exact link)'}>{lcLink(p).exact ? 'LC ↗' : 'LC ?'}</a>
            <span className="langs">{[...new Set(p.solutions.map((s) => s.lang))].join(' ')}</span>
          </li>
        ))}
        {!rows.length && <li className="empty">nothing here</li>}
      </ul>
    </main>
  )
}

function AddForm({ onDone }: { onDone: (slug?: string) => void }) {
  const [title, setTitle] = useState('')
  const [url, setUrl] = useState('')
  const [platform, setPlatform] = useState('')
  const [diff, setDiff] = useState('')
  const [topics, setTopics] = useState('')
  const [err, setErr] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    try {
      const m = await api.create({ title, url, platform, difficulty: diff, topics: topics.split(',').map((s) => s.trim()).filter(Boolean) })
      onDone(m.slug)
    } catch (e) { setErr((e as Error).message) }
  }
  return (
    <form className="add" onSubmit={submit}>
      <input autoFocus placeholder="title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <input placeholder="url" value={url} onChange={(e) => setUrl(e.target.value)} />
      <input placeholder="platform (leetcode, gfg…)" value={platform} onChange={(e) => setPlatform(e.target.value)} />
      <select value={diff} onChange={(e) => setDiff(e.target.value)}><option value="">difficulty</option>{DIFFS.map((s) => <option key={s}>{s}</option>)}</select>
      <input placeholder="topics, comma separated" value={topics} onChange={(e) => setTopics(e.target.value)} />
      <button>add</button><button type="button" onClick={() => onDone()}>cancel</button>
      {err && <span className="err">{err}</span>}
    </form>
  )
}
