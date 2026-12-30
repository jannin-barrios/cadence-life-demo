/** An error message that tells you what failed and lets you load again. */
export function Problem({ message, onReload }: { message: string; onReload: () => void }) {
  if (!message) return null
  return (
    <div role="alert" className="error">
      <span>{message}</span>
      <button className="quiet" onClick={onReload}>Reload</button>
    </div>
  )
}
