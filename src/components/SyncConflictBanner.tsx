import type { SyncConflict } from '../lib/merge'
import type { PersonId } from '../types'

type Props = {
  conflicts: SyncConflict[]
  person: PersonId
  onDismiss: () => void
  onTakeRemote: (conflict: SyncConflict) => void
}

function who(p?: PersonId): string {
  if (p === 'annie') return 'Annie'
  if (p === 'drew') return 'Drew'
  return 'Other phone'
}

export function SyncConflictBanner({ conflicts, person, onDismiss, onTakeRemote }: Props) {
  if (!conflicts.length) return null
  const mine = person === 'annie' ? 'Annie' : 'Drew'

  return (
    <aside className="sync-conflict-banner" role="status" aria-live="polite">
      <div className="sync-conflict-head">
        <strong>Sync needs a look</strong>
        <p>
          Both of you edited the same field on {conflicts.length} item
          {conflicts.length === 1 ? '' : 's'}. We kept {mine}’s value and noted the other in the item
          notes.
        </p>
      </div>
      <ul className="sync-conflict-list">
        {conflicts.slice(0, 6).map((c) => (
          <li key={c.id}>
            <div>
              <span className="sync-conflict-label">{c.label}</span>
              <span className="sync-conflict-field"> · {c.field}</span>
              <div className="sync-conflict-values">
                <span>
                  {who(c.localBy) || mine}: {c.localValue || '—'}
                </span>
                <span>
                  {who(c.remoteBy)}: {c.remoteValue || '—'}
                </span>
              </div>
            </div>
            <button type="button" className="btn btn-ghost" onClick={() => onTakeRemote(c)}>
              Use {who(c.remoteBy)}’s
            </button>
          </li>
        ))}
      </ul>
      {conflicts.length > 6 && (
        <p className="stat-line">+{conflicts.length - 6} more — check item notes for “[Also …]” tags.</p>
      )}
      <button type="button" className="btn" onClick={onDismiss}>
        Dismiss
      </button>
    </aside>
  )
}
