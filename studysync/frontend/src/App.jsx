import ReactMarkdown from 'react-markdown'
import { useEffect, useMemo, useState } from 'react'
import { LayoutDashboard, BookOpen, CalendarClock, ListChecks, BarChart3, Sparkles, Settings, Clock, CheckCircle2, Hourglass, GraduationCap, Trash2, RefreshCw, Plus, Cloud } from 'lucide-react'
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts'
import { firebaseEnabled, signIn, signOutUser, saveRemote, loadRemote } from './firebase.js'

const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const addDays = (s, n) => { const d = new Date(s + 'T00:00'); d.setDate(d.getDate() + n); return iso(d) }
const today = () => iso(new Date())
const daysLeft = s => Math.ceil((new Date(s + 'T00:00') - new Date(today() + 'T00:00')) / 864e5)
const uid = () => Math.random().toString(36).slice(2, 9)
const mins = t => +t.slice(0, 2) * 60 + +t.slice(3)
const DEFAULT = { name: '', subjects: [], settings: { hoursPerDay: 3, timing: 'evening', breakMin: 10 }, plan: { sessions: [], unscheduled: [] } }
const NAV = [['Dashboard', LayoutDashboard], ['My Subjects', BookOpen], ['Study Planner', CalendarClock], ['My Tasks', ListChecks], ['Performance Analytics', BarChart3], ['AI Study Assistant', Sparkles], ['Settings', Settings]]

async function api(path, body) {
  try {
    const r = await fetch('/api/' + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    const j = await r.json(); if (!r.ok) throw new Error(j.error || 'Request failed'); return j
  } catch (e) { throw new Error(e.message === 'Failed to fetch' ? 'Cannot reach the backend. Start it with: python app.py' : e.message) }
}

export default function App() {
  const [db, setDb] = useState(() => { try { return { ...DEFAULT, ...JSON.parse(localStorage.getItem('studysync')) } } catch { return DEFAULT } })
  const [view, setView] = useState('Dashboard'), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [user, setUser] = useState(null)
  const [sel, setSel] = useState(today()), [mode, setMode] = useState('day'), [tips, setTips] = useState('')
  useEffect(() => { localStorage.setItem('studysync', JSON.stringify(db)); if (user) saveRemote(user.uid, db).catch(() => {}) }, [db, user])

  const topics = useMemo(() => db.subjects.flatMap(s => s.topics.map(t => ({ ...t, subject: s.name, subjectId: s.id, examDate: s.examDate }))), [db.subjects])
  const doneIds = new Set(topics.filter(t => t.done).map(t => t.id))
  const status = s => doneIds.has(s.topicId) ? 'done' : s.missed ? 'missed' : 'pending'
  const study = db.plan.sessions.filter(s => s.type === 'study')
  const done = topics.filter(t => t.done).length, pending = topics.length - done
  const exams = db.subjects.filter(s => s.examDate && daysLeft(s.examDate) >= 0).map(s => ({ subject: s.name, days: daysLeft(s.examDate), date: s.examDate })).sort((a, b) => a.days - b.days)
  const sh = s => (mins(s.end) - mins(s.start)) / 60
  const todayHours = study.filter(s => s.date === today()).reduce((a, s) => a + sh(s), 0)
  const totalHours = study.reduce((a, s) => a + sh(s), 0)
  const summary = { name: db.name, pending, done, hard: topics.filter(t => !t.done && t.difficulty === 'Hard').length, exams, hoursPerDay: db.settings.hoursPerDay }
  const overdue = study.filter(s => s.date < today() && status(s) === 'pending')

  const patch = p => setDb(d => ({ ...d, ...p }))
  const setSubjects = fn => setDb(d => ({ ...d, subjects: fn(d.subjects) }))
  const toggle = id => setSubjects(ss => ss.map(s => ({ ...s, topics: s.topics.map(t => t.id === id ? { ...t, done: !t.done } : t) })))

  async function generate(fromToday = false) {
    setErr(''); setBusy(true)
    try {
      const kept = fromToday ? db.plan.sessions.filter(s => s.type === 'study' && s.date < today() && doneIds.has(s.topicId)) : []
      const r = await api('schedule', { subjects: db.subjects, settings: db.settings, startDate: today() })
      patch({ plan: { sessions: [...kept, ...r.sessions], unscheduled: r.unscheduled } }); setSel(today()); setView('Study Planner')
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const replanMissed = () => { patch({ plan: { ...db.plan, sessions: db.plan.sessions.map(s => s.type === 'study' && s.date < today() && status(s) === 'pending' ? { ...s, missed: true } : s) } }); setTimeout(() => generate(true), 0) }
  async function loadTips(q) {
    setBusy(true); setErr('')
    try { const r = await api('ai', { summary, question: q }); setTips(r.text + (r.source === 'local' ? '\n\n(Offline tips: add GEMINI_API_KEY for Gemini.)' : '')) } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  useEffect(() => { if (view === 'Dashboard' && !tips && topics.length) loadTips() }, [view])

  const Day = ({ date, actions = true }) => {
    const list = db.plan.sessions.filter(s => s.date === date).sort((a, b) => a.start.localeCompare(b.start))
    if (!list.length) return <div className="empty">No sessions on this day.</div>
    return list.map((s, i) => s.type === 'break' ? <div key={i} className="slot break"><span className="time">{s.start}–{s.end}</span>Break</div> :
      <div key={s.id} className={'slot ' + status(s)}><span className="time">{s.start}–{s.end}</span>
        <div className="grow"><b>{s.topic}</b><br /><small>{s.subject}</small></div><span className={'pill ' + s.difficulty}>{s.difficulty}</span>
        {actions && <button className="btn sm ghost" onClick={() => toggle(s.topicId)}>{status(s) === 'done' ? 'Undo' : 'Mark done'}</button>}</div>)
  }
  const Err = () => err ? <div className="err" role="alert">{err}</div> : null

  const pages = {
    Dashboard: <>
      <h1>Welcome back{db.name ? ', ' + db.name : ''}</h1><p className="sub">Plan smart. Study better. Achieve more.</p><Err />
      <div className="grid g4">
        {[[Clock, todayHours.toFixed(1) + ' h', "Today's study hours"], [CheckCircle2, done, 'Completed tasks'], [Hourglass, pending, 'Pending tasks'], [GraduationCap, exams.length, 'Upcoming exams']].map(([I, v, l]) =>
          <div className="card stat" key={l}><div className="ico"><I size={20} /></div><div><b>{v}</b><small>{l}</small></div></div>)}
      </div><br />
      <div className="grid g2"><div className="card"><h2>Today's timetable</h2>{study.length ? <Day date={today()} /> : <div className="empty">No plan yet. <button className="btn sm" onClick={() => setView(topics.length ? 'Study Planner' : 'My Subjects')}>Get started</button></div>}</div>
        <div className="grid" style={{ alignContent: 'start' }}>
          <div className="card"><h2>Upcoming exams</h2>{exams.length ? exams.map(e => <div className="topic" key={e.subject}><b className="grow" style={{ flex: 1 }}>{e.subject}</b><small>{e.date}</small><span className="pill">{e.days}d left</span></div>) : <div className="empty">Add an exam date to a subject.</div>}</div>
          <div className="card"><h2>AI recommendations</h2></div><div className="chat ai-response">
  {tips ? <ReactMarkdown>{tips}</ReactMarkdown> : 'Add subjects to get recommendations.'}
</div></div></div><br />
      <div className="card"><h2>Weekly progress</h2><Weekly /></div></>,
    'My Subjects': <Subjects />, 'Study Planner': Planner(), 'My Tasks': <Tasks />, 'Performance Analytics': <Analytics />, 'AI Study Assistant': <Assistant />, Settings: Prefs(),
  }

  function Weekly() {
    const data = Array.from({ length: 7 }, (_, i) => { const d = addDays(today(), i - 3), l = study.filter(s => s.date === d)
      return { day: d.slice(5), planned: l.length, completed: l.filter(s => status(s) === 'done').length } })
    return <ResponsiveContainer width="100%" height={220}><BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#e8e3f6" /><XAxis dataKey="day" /><YAxis allowDecimals={false} /><Tooltip /><Bar dataKey="planned" fill="#d8ccff" radius={[6, 6, 0, 0]} /><Bar dataKey="completed" fill="#7c5cf0" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer>
  }

  function Subjects() {
    const [f, setF] = useState({ name: '', examDate: '', importance: 3 }), [e, setE] = useState(''), [tf, setTf] = useState({})
    const add = x => { x.preventDefault(); if (!f.name.trim()) return setE('Enter a subject name.'); if (!f.examDate) return setE('Choose the exam date.'); if (daysLeft(f.examDate) < 1) return setE('Exam date must be in the future.')
      setE(''); setSubjects(s => [...s, { id: uid(), name: f.name.trim(), examDate: f.examDate, importance: +f.importance, topics: [] }]); setF({ name: '', examDate: '', importance: 3 }) }
    const addTopic = (sid, x) => { x.preventDefault(); const t = tf[sid] || {}; if (!t.name?.trim()) return setE('Enter a topic name.'); setE('')
      setSubjects(ss => ss.map(s => s.id === sid ? { ...s, topics: [...s.topics, { id: uid(), name: t.name.trim(), difficulty: t.difficulty || 'Medium', done: false }] } : s)); setTf({ ...tf, [sid]: {} }) }
    const demo = () => { const d = n => addDays(today(), n), T = (name, difficulty, done = false) => ({ id: uid(), name, difficulty, done })
      setSubjects(() => [{ id: uid(), name: 'Mathematics', examDate: d(6), importance: 5, topics: [T('Calculus', 'Hard'), T('Matrices', 'Medium'), T('Probability', 'Hard'), T('Trigonometry', 'Easy', true)] },
        { id: uid(), name: 'Physics', examDate: d(9), importance: 4, topics: [T('Optics', 'Medium'), T('Thermodynamics', 'Hard'), T('Kinematics', 'Easy')] },
        { id: uid(), name: 'Chemistry', examDate: d(13), importance: 3, topics: [T('Organic Reactions', 'Hard'), T('Periodic Table', 'Easy'), T('Equilibrium', 'Medium')] }]) }
    return <><h1>My Subjects</h1><p className="sub">Add subjects, exam dates and topics with a difficulty.</p>{e && <div className="err">{e}</div>}
      <form className="card row" onSubmit={add} style={{ marginBottom: 16, alignItems: 'end' }}>
        <label>Subject<input value={f.name} onChange={x => setF({ ...f, name: x.target.value })} placeholder="e.g. Mathematics" /></label>
        <label>Exam date<input type="date" min={addDays(today(), 1)} value={f.examDate} onChange={x => setF({ ...f, examDate: x.target.value })} /></label>
        <label>Importance<select value={f.importance} onChange={x => setF({ ...f, importance: x.target.value })}>{[1, 2, 3, 4, 5].map(n => <option key={n}>{n}</option>)}</select></label>
        <button className="btn"><Plus size={16} />Add subject</button><button type="button" className="btn ghost" onClick={demo}>Load demo data</button></form>
      {!db.subjects.length && <div className="card empty">No subjects yet. Add one above or load demo data.</div>}
      <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill,minmax(340px,1fr))' }}>{db.subjects.map(s => { const dn = s.topics.filter(t => t.done).length, pc = s.topics.length ? Math.round(dn / s.topics.length * 100) : 0
        return <div className="card" key={s.id}><div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ margin: 0 }}>{s.name}</h2><button aria-label="Delete subject" className="btn sm ghost" onClick={() => setSubjects(ss => ss.filter(x => x.id !== s.id))}><Trash2 size={14} /></button></div>
          <small style={{ color: 'var(--mute)' }}>Exam {s.examDate} ({daysLeft(s.examDate)} days) · importance {s.importance}/5</small><div className="bar" style={{ margin: '10px 0' }}><i style={{ width: pc + '%' }} /></div>
          {s.topics.map(t => <div className={'topic ' + (t.done ? 'd' : '')} key={t.id}><input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} aria-label={'Complete ' + t.name} /><span style={{ flex: 1 }}>{t.name}</span><span className={'pill ' + t.difficulty}>{t.difficulty}</span>
            <button aria-label="Delete topic" className="btn sm ghost" onClick={() => setSubjects(ss => ss.map(x => x.id === s.id ? { ...x, topics: x.topics.filter(y => y.id !== t.id) } : x))}><Trash2 size={13} /></button></div>)}
          <form className="row" style={{ marginTop: 12 }} onSubmit={x => addTopic(s.id, x)}><input style={{ flex: 1, minWidth: 100 }} placeholder="New topic" value={tf[s.id]?.name || ''} onChange={x => setTf({ ...tf, [s.id]: { ...tf[s.id], name: x.target.value } })} />
            <select value={tf[s.id]?.difficulty || 'Medium'} onChange={x => setTf({ ...tf, [s.id]: { ...tf[s.id], difficulty: x.target.value } })}>{['Easy', 'Medium', 'Hard'].map(d => <option key={d}>{d}</option>)}</select><button className="btn sm">Add</button></form></div> })}</div></>
  }

  function Planner() {
    const st = db.settings, set = p => patch({ settings: { ...st, ...p } })
    const dates = [...new Set(study.map(s => s.date))].sort(), weekStart = sel
    return <><h1>Study Planner</h1><p className="sub">Your availability drives the timetable.</p><Err />
      <div className="card row" style={{ alignItems: 'end', marginBottom: 16 }}>
        <label>Study hours per day<input type="number" min="0.5" max="12" step="0.5" value={st.hoursPerDay} onChange={e => set({ hoursPerDay: Math.min(12, Math.max(0.5, +e.target.value || 0.5)) })} /></label>
        <label>Preferred time<select value={st.timing} onChange={e => set({ timing: e.target.value })}><option value="morning">Morning (06:00)</option><option value="afternoon">Afternoon (13:00)</option><option value="evening">Evening (18:00)</option><option value="night">Night (20:00)</option></select></label>
        <label>Break (minutes)<select value={st.breakMin} onChange={e => set({ breakMin: +e.target.value })}>{[5, 10, 15, 20].map(n => <option key={n}>{n}</option>)}</select></label>
        <button className="btn" disabled={busy || !topics.length} onClick={() => generate(false)}><Sparkles size={16} />{study.length ? 'Regenerate plan' : 'Generate my study plan'}</button></div>
      {!topics.length && <div className="info">Add subjects and topics first in My Subjects.</div>}
      {overdue.length > 0 && <div className="info row" style={{ justifyContent: 'space-between' }}><span>{overdue.length} past session(s) were not completed. Replan them into your remaining free time.</span><button className="btn sm" onClick={replanMissed}><RefreshCw size={14} />Reschedule pending topics</button></div>}
      {db.plan.unscheduled.length > 0 && <div className="err"><b>Unscheduled topics (not enough time):</b>{db.plan.unscheduled.map(u => <div key={u.topicId}>{u.subject}: {u.topic}. {u.reason}.</div>)}<small>Increase daily hours or move the exam date.</small></div>}
      {study.length > 0 && <div className="card"><div className="row" style={{ justifyContent: 'space-between', marginBottom: 14 }}>
        <div className="tabs"><button className={mode === 'day' ? 'on' : ''} onClick={() => setMode('day')}>Daily</button><button className={mode === 'week' ? 'on' : ''} onClick={() => setMode('week')}>Weekly</button></div>
        <div className="row"><button className="btn sm ghost" onClick={() => setSel(addDays(sel, mode === 'day' ? -1 : -7))}>Prev</button><b>{sel}</b><button className="btn sm ghost" onClick={() => setSel(addDays(sel, mode === 'day' ? 1 : 7))}>Next</button></div></div>
        {mode === 'day' ? <Day date={sel} /> : <><div className="week">{Array.from({ length: 7 }, (_, i) => addDays(weekStart, i)).map(d => <div key={d} className={'wd ' + (d === sel ? 'on' : '')} onClick={() => { setSel(d); setMode('day') }}><b>{d.slice(5)}</b>
          {study.filter(s => s.date === d).sort((a, b) => a.start.localeCompare(b.start)).map(s => <div key={s.id} className={'c ' + (status(s) === 'done' ? 'dn' : '')}>{s.start} {s.topic}</div>)}</div>)}</div></>}</div>}</>
  }

  function Tasks() {
    const [flt, setFlt] = useState('pending'), list = topics.filter(t => flt === 'all' || (flt === 'done') === t.done).sort((a, b) => a.examDate.localeCompare(b.examDate))
    return <><h1>My Tasks</h1><p className="sub">Every topic across your subjects.</p><div className="tabs" style={{ marginBottom: 14 }}>{['pending', 'done', 'all'].map(k => <button key={k} className={flt === k ? 'on' : ''} onClick={() => setFlt(k)}>{k[0].toUpperCase() + k.slice(1)}</button>)}</div>
      <div className="card">{list.length ? list.map(t => <div className={'topic ' + (t.done ? 'd' : '')} key={t.id}><input type="checkbox" checked={t.done} onChange={() => toggle(t.id)} aria-label={t.name} /><span style={{ flex: 1 }}>{t.name} <small style={{ color: 'var(--mute)' }}>{t.subject}</small></span><span className={'pill ' + t.difficulty}>{t.difficulty}</span></div>) : <div className="empty">Nothing here.</div>}</div></>
  }

  function Analytics() {
    const sd = db.subjects.map(s => ({ name: s.name, progress: s.topics.length ? Math.round(s.topics.filter(t => t.done).length / s.topics.length * 100) : 0 }))
    const wk = study.filter(s => s.date >= addDays(today(), -((new Date().getDay() + 6) % 7)) && s.date <= addDays(today(), 6 - ((new Date().getDay() + 6) % 7)))
    const pct = wk.length ? Math.round(wk.filter(s => status(s) === 'done').length / wk.length * 100) : 0
    return <><h1>Performance Analytics</h1><p className="sub">How your preparation is going.</p><div className="grid g4">
      {[['Total planned hours', totalHours.toFixed(1)], ['Completed topics', done], ['Pending topics', pending], ['Weekly completion', pct + '%']].map(([l, v]) => <div className="card" key={l}><b style={{ fontSize: 26 }}>{v}</b><br /><small style={{ color: 'var(--mute)' }}>{l}</small></div>)}</div><br />
      <div className="grid g2"><div className="card"><h2>Subject-wise progress (%)</h2>{sd.length ? <ResponsiveContainer width="100%" height={240}><BarChart data={sd}><CartesianGrid strokeDasharray="3 3" stroke="#e8e3f6" /><XAxis dataKey="name" /><YAxis domain={[0, 100]} /><Tooltip /><Bar dataKey="progress" fill="#7c5cf0" radius={[6, 6, 0, 0]} /></BarChart></ResponsiveContainer> : <div className="empty">No subjects yet.</div>}</div>
        <div className="card"><h2>Weekly progress</h2><Weekly /></div></div></>
  }

  function Assistant() {
    const [q, setQ] = useState('')
    return <><h1>AI Study Assistant</h1><p className="sub">Powered by Gemini, with offline tips as a fallback.</p><Err />
      <div className="card"><form className="row" onSubmit={e => { e.preventDefault(); loadTips(q) }}><input style={{ flex: 1, minWidth: 200 }} value={q} onChange={e => setQ(e.target.value)} placeholder="Ask e.g. How should I revise Calculus in 3 days?" /><button className="btn" disabled={busy}>{busy ? 'Thinking…' : 'Ask'}</button><button type="button" className="btn ghost" disabled={busy} onClick={() => loadTips('')}>Get tips for my plan</button></form><div className="chat ai-response">
  {tips ? <ReactMarkdown>{tips}</ReactMarkdown> : 'Ask a question or request tips.'}
</div></div></>
  }

  function Prefs() {
    return <><h1>Settings</h1><p className="sub">Your profile and data.</p><div className="card grid" style={{ maxWidth: 520 }}>
      <label>Your name<input value={db.name} onChange={e => patch({ name: e.target.value })} placeholder="Student name" /></label>
      <div className="row">{firebaseEnabled ? (user ? <button className="btn ghost" onClick={() => { signOutUser(); setUser(null) }}><Cloud size={16} />Signed in as {user.displayName}. Sign out</button>
        : <button className="btn" onClick={async () => { try { const u = await signIn(); setUser(u); const r = await loadRemote(u.uid); if (r) setDb({ ...DEFAULT, ...r }) } catch (e) { setErr(e.message) } }}><Cloud size={16} />Sign in with Google to sync</button>) : <small style={{ color: 'var(--mute)' }}>Firebase is not configured. Data is saved in this browser. See .env.example.</small>}</div>
      <button className="btn ghost" onClick={() => { if (confirm('Delete all subjects and plans?')) { setDb({ ...DEFAULT, name: db.name }); setTips('') } }}><Trash2 size={16} />Reset all data</button></div></>
  }

  return <div className="app"><aside><div className="brand">StudySync <span>AI</span></div><div className="tag">Plan Smart. Study Better. Achieve More.</div>
    {NAV.map(([n, I]) => <button key={n} className={'nav ' + (view === n ? 'on' : '')} onClick={() => { setView(n); setErr('') }}><I size={18} />{n}</button>)}</aside><main>{pages[view]}</main></div>
}
