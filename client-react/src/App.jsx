import { useState } from 'react'
import { NavLink, Route, Routes, Navigate } from 'react-router-dom'
import Dashboard from './pages/Dashboard.jsx'
import Applications from './pages/Applications.jsx'
import ApplicationForm from './components/ApplicationForm.jsx'

export default function App() {
  const [formOpen, setFormOpen] = useState(false)
  const [version, setVersion] = useState(0) // bump to make pages reload after a save
  const [toast, setToast] = useState('')

  const notify = (msg) => {
    setToast(msg)
    setTimeout(() => setToast(''), 2500)
  }

  return (
    <>
      <header className="topbar">
        <div className="brand">💼 Job Tracker <small>React</small></div>
        <nav className="nav">
          <NavLink to="/dashboard">Dashboard</NavLink>
          <NavLink to="/applications">Applications</NavLink>
        </nav>
        <div className="spacer" />
        <button className="btn primary" onClick={() => setFormOpen(true)}>+ Add application</button>
        <a className="btn" href="/logout" title="Sign out">Sign out</a>
      </header>
      <Routes>
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        <Route path="/dashboard" element={<Dashboard version={version} />} />
        <Route path="/applications" element={<Applications version={version} notify={notify} />} />
        <Route path="*" element={<Navigate to="/dashboard" replace />} />
      </Routes>
      {formOpen && (
        <ApplicationForm
          onClose={() => setFormOpen(false)}
          onSaved={() => { setFormOpen(false); setVersion((v) => v + 1); notify('Application added') }}
        />
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  )
}
