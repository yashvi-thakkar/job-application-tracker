import { useEffect, useState } from 'react'
import { api, STATUSES, toInputDate, todayStr } from '../api.js'

const EMPTY = {
  company: '', role: '', location: '', source: '', jobLink: '', appliedDate: todayStr(),
  status: 'Applied', followUpDate: '', contactName: '', contactEmail: '', salary: '', notes: '',
}
const SOURCES = ['LinkedIn', 'Naukri', 'Indeed', 'Company Website', 'Referral', 'Internshala', 'Wellfound', 'Other']

export default function ApplicationForm({ application, onClose, onSaved }) {
  const [form, setForm] = useState(() =>
    application
      ? { ...EMPTY, ...application, appliedDate: toInputDate(application.appliedDate), followUpDate: toInputDate(application.followUpDate) }
      : { ...EMPTY, followUpDate: plusDays(todayStr(), 7) },
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const submit = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    try {
      const body = { ...form, followUpDate: form.followUpDate || null }
      const saved = application ? await api.update(application._id, body) : await api.create(body)
      onSaved(saved)
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit} role="dialog" aria-modal="true" aria-labelledby="form-title">
        <h2 id="form-title">{application ? 'Edit application' : 'Add application'}</h2>
        {error && <div className="error">{error}</div>}
        <div className="form-grid">
          <Field label="Company" required><input className="input" value={form.company} onChange={set('company')} required autoFocus /></Field>
          <Field label="Role" required><input className="input" value={form.role} onChange={set('role')} required /></Field>
          <Field label="Applied date" required><input type="date" className="input" value={form.appliedDate} onChange={set('appliedDate')} required /></Field>
          <Field label="Status">
            <select className="input" value={form.status} onChange={set('status')}>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Follow-up date"><input type="date" className="input" value={form.followUpDate} onChange={set('followUpDate')} /></Field>
          <Field label="Source">
            <input className="input" list="sources" value={form.source} onChange={set('source')} placeholder="LinkedIn, Naukri..." />
            <datalist id="sources">{SOURCES.map((s) => <option key={s} value={s} />)}</datalist>
          </Field>
          <Field label="Location"><input className="input" value={form.location} onChange={set('location')} /></Field>
          <Field label="Salary / CTC"><input className="input" value={form.salary} onChange={set('salary')} /></Field>
          <Field label="Contact name"><input className="input" value={form.contactName} onChange={set('contactName')} /></Field>
          <Field label="Contact email"><input type="email" className="input" value={form.contactEmail} onChange={set('contactEmail')} /></Field>
          <Field label="Job link" full><input type="url" className="input" value={form.jobLink} onChange={set('jobLink')} placeholder="https://" /></Field>
          <Field label="Notes" full><textarea className="input" rows="3" value={form.notes} onChange={set('notes')} /></Field>
        </div>
        <div className="form-actions">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={saving}>{saving ? 'Saving...' : 'Save'}</button>
        </div>
      </form>
    </div>
  )
}

function Field({ label, required, full, children }) {
  return (
    <div className={`field${full ? ' full' : ''}`}>
      <label>{label}{required && <span className="req"> *</span>}</label>
      {children}
    </div>
  )
}

function plusDays(iso, n) {
  const d = new Date(iso)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
