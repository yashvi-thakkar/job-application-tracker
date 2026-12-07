import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, fmtDate } from '../api.js'
import StatusPill from '../components/StatusPill.jsx'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export default function Dashboard({ version }) {
  const [s, setS] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.stats().then(setS).catch((e) => setError(e.message))
  }, [version])

  if (error) return <main className="page"><div className="error">Could not load dashboard: {error}</div></main>
  if (!s) return <main className="page muted">Loading...</main>

  const maxStatus = Math.max(1, ...Object.values(s.byStatus))
  const maxMonth = Math.max(1, ...s.byMonth.map((m) => m.count))
  const maxSource = Math.max(1, ...s.bySource.map((x) => x.count))

  return (
    <main className="page">
      <div className="page-head">
        <h1>Dashboard</h1>
        <span className="muted">Your job search at a glance</span>
      </div>

      <section className="grid tiles">
        <Tile label="Total applications" value={s.total} sub={`${s.thisWeek} in the last 7 days`} />
        <Tile label="Replies received" value={s.replied} sub={`${s.replyRate}% reply rate`} />
        <Tile label="Interviews + offers" value={s.interviews} sub={`${s.interviewRate}% of applications`} />
        <Tile label="Offers" value={s.offers} sub={`${s.active} still active`} />
        <Tile label="No reply yet" value={s.noReply} sub="Applied, ghosted or withdrawn" />
      </section>

      <section className="grid two">
        <div className="card">
          <h2>Status breakdown</h2>
          <div className="hbars">
            {Object.entries(s.byStatus).map(([status, n]) => (
              <div className="hbar" key={status} title={`${status}: ${n}`}>
                <div className="name"><span className={`dot st-${status}`} />{status}</div>
                <div className="track"><div className={`fill st-${status}`} style={{ width: `${(n / maxStatus) * 100}%` }} /></div>
                <div className="num">{n}<span>{s.total ? Math.round((n / s.total) * 100) : 0}%</span></div>
              </div>
            ))}
          </div>
        </div>

        <div className="card">
          <h2>Follow-ups {s.followUps.overdueCount > 0 && <span className="badge-overdue">{s.followUps.overdueCount} overdue</span>}</h2>
          <FollowList items={[...s.followUps.overdue, ...s.followUps.upcoming].slice(0, 8)} />
          <Link to="/applications?followUp=due" className="btn sm" style={{ marginTop: 10 }}>See all due follow-ups</Link>
        </div>

        <div className="card">
          <h2>Applications per month</h2>
          <div className="cols" role="img" aria-label="Applications per month for the last 12 months">
            {s.byMonth.map((m) => (
              <div className="col" key={m.month}>
                <span className="tip">{monthLabel(m.month, true)}: {m.count} applications</span>
                {m.count > 0 && <span className="count">{m.count}</span>}
                <div className="bar" style={{ height: `${(m.count / maxMonth) * 85}%` }} />
              </div>
            ))}
          </div>
          <div className="col-labels">{s.byMonth.map((m) => <span key={m.month}>{monthLabel(m.month)}</span>)}</div>
        </div>

        <div className="card">
          <h2>Where you applied (replies / total)</h2>
          {s.bySource.length === 0 && <div className="empty">No data yet</div>}
          <div className="hbars">
            {s.bySource.map((x) => (
              <div className="hbar" key={x.source} title={`${x.source}: ${x.replied} replies from ${x.count}`}>
                <div className="name">{x.source}</div>
                <div className="track"><div className="fill" style={{ width: `${(x.count / maxSource) * 100}%` }} /></div>
                <div className="num">{x.replied}/{x.count}</div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </main>
  )
}

function Tile({ label, value, sub }) {
  return (
    <div className="card tile">
      <div className="label">{label}</div>
      <div className="value">{value}</div>
      <div className="sub">{sub}</div>
    </div>
  )
}

function FollowList({ items }) {
  if (!items.length) return <div className="empty">No follow-ups due in the next 7 days 🎉</div>
  const today = new Date().toISOString().slice(0, 10)
  return (
    <ul className="flist">
      {items.map((a) => {
        const overdue = a.followUpDate.slice(0, 10) < today
        return (
          <li key={a._id}>
            <div className="who"><b>{a.company}</b><span>{a.role}</span></div>
            <StatusPill status={a.status} />
            <span className={overdue ? 'badge-overdue' : 'muted'}>{overdue ? 'Overdue ' : ''}{fmtDate(a.followUpDate)}</span>
          </li>
        )
      })}
    </ul>
  )
}

function monthLabel(ym, long) {
  const [y, m] = ym.split('-').map(Number)
  return long ? `${MONTHS[m - 1]} ${y}` : MONTHS[m - 1]
}
