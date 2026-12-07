import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { api, STATUSES, fmtDate, isOverdue } from '../api.js'
import ApplicationForm from '../components/ApplicationForm.jsx'

const COLUMNS = [
  ['company', 'Company'], ['appliedDate', 'Applied'], ['status', 'Status'], ['followUpDate', 'Follow-up'],
]

export default function Applications({ version, notify }) {
  const [params, setParams] = useSearchParams()
  const [search, setSearch] = useState(params.get('search') || '')
  const status = params.get('status') || ''
  const followUp = params.get('followUp') || ''
  const sort = params.get('sort') || '-appliedDate'
  const page = Number(params.get('page') || 1)

  const [data, setData] = useState({ items: [], total: 0, pages: 1 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null)
  const [reload, setReload] = useState(0)

  const update = useCallback((patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }, [params, setParams])

  // debounce the search box
  useEffect(() => {
    const t = setTimeout(() => { if (search !== (params.get('search') || '')) update({ search }) }, 300)
    return () => clearTimeout(t)
  }, [search, params, update])

  useEffect(() => {
    setLoading(true)
    api.list({ search: params.get('search') || '', status, followUp, sort, page, limit: 25 })
      .then((d) => { setData(d); setError('') })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [params, status, followUp, sort, page, version, reload])

  const changeStatus = async (a, newStatus) => {
    try {
      await api.update(a._id, { status: newStatus })
      notify(`${a.company}: ${newStatus}`)
      setReload((r) => r + 1)
    } catch (e) { notify(e.message) }
  }

  const remove = async (a) => {
    if (!window.confirm(`Delete ${a.company} - ${a.role}?`)) return
    await api.remove(a._id)
    notify('Deleted')
    setReload((r) => r + 1)
  }

  const toggleSort = (key) => update({ sort: sort === `-${key}` ? key : `-${key}` })
  const arrow = (key) => (sort === key ? ' ↑' : sort === `-${key}` ? ' ↓' : '')

  return (
    <main className="page">
      <div className="page-head">
        <h1>Applications</h1>
        <span className="muted">{data.total} found</span>
        <div className="spacer" />
        <a className="btn" href={api.exportUrl({ search: params.get('search') || '', status, followUp })}>Export CSV</a>
      </div>

      <div className="toolbar">
        <input className="input search" placeholder="Search company, role, location, notes..." value={search}
          onChange={(e) => setSearch(e.target.value)} aria-label="Search" />
        <select className="input" value={status} onChange={(e) => update({ status: e.target.value })} aria-label="Status filter">
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s}>{s}</option>)}
        </select>
        <label className="btn" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={followUp === 'due'} onChange={(e) => update({ followUp: e.target.checked ? 'due' : '' })} />
          Follow-up due
        </label>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {COLUMNS.map(([k, label]) => (
                <th key={k} className="sortable" onClick={() => toggleSort(k)}>{label}{arrow(k)}</th>
              ))}
              <th>Source</th>
              <th>Location</th>
              <th aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {!loading && data.items.length === 0 && (
              <tr><td colSpan="7" className="empty">No applications match. Add one or import your CSV/Excel with the Python script.</td></tr>
            )}
            {data.items.map((a) => (
              <tr key={a._id}>
                <td className="company">
                  <b>{a.jobLink ? <a href={a.jobLink} target="_blank" rel="noreferrer">{a.company}</a> : a.company}</b>
                  <span>{a.role}</span>
                </td>
                <td>{fmtDate(a.appliedDate)}</td>
                <td>
                  <span className={`dot st-${a.status}`} style={{ marginRight: 6 }} />
                  <select className="status-select" value={a.status} onChange={(e) => changeStatus(a, e.target.value)} aria-label="Status">
                    {STATUSES.map((s) => <option key={s}>{s}</option>)}
                  </select>
                </td>
                <td className={isOverdue(a) ? 'overdue' : ''}>{fmtDate(a.followUpDate) || <span className="muted">-</span>}</td>
                <td>{a.source || <span className="muted">-</span>}</td>
                <td>{a.location || <span className="muted">-</span>}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="btn sm" onClick={() => setEditing(a)}>Edit</button>{' '}
                  <button className="btn sm danger" onClick={() => remove(a)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="pager">
        <span className="muted">Page {page} of {data.pages}</span>
        <button className="btn sm" disabled={page <= 1} onClick={() => update({ page: String(page - 1) })}>Previous</button>
        <button className="btn sm" disabled={page >= data.pages} onClick={() => update({ page: String(page + 1) })}>Next</button>
      </div>

      {editing && (
        <ApplicationForm application={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); setReload((r) => r + 1); notify('Saved') }} />
      )}
    </main>
  )
}
