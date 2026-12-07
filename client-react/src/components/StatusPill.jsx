export default function StatusPill({ status }) {
  return (
    <span className="pill">
      <span className={`dot st-${status}`} aria-hidden="true" />
      {status}
    </span>
  )
}
