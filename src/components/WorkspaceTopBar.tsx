import AppIcon from './AppIcon'
import ThemeToggle from './ThemeToggle'

type WorkspaceTopBarProps = {
  activePage: string
  email?: string
  onNavigate: (page: string) => void
}

export default function WorkspaceTopBar({
  activePage,
  email,
  onNavigate,
}: WorkspaceTopBarProps) {
  const isFocus = activePage === 'Focus'
  const initials = email?.trim().charAt(0).toUpperCase() || 'S'

  return (
    <header className="workspace-topbar">
      <div className="workspace-breadcrumb">
        <span>Overview</span>
        {activePage !== 'Dashboard' && (
          <>
            <span aria-hidden="true">/</span>
            <strong>{activePage}</strong>
          </>
        )}
      </div>

      <div className="workspace-topbar-actions">
        <label className="focus-mode-toggle">
          <span>Focus mode</span>
          <input
            type="checkbox"
            checked={isFocus}
            onChange={(event) =>
              onNavigate(event.target.checked ? 'Focus' : 'Dashboard')
            }
          />
          <span className="focus-mode-track" aria-hidden="true" />
        </label>

        <button
          type="button"
          className="workspace-icon-button"
          onClick={() => onNavigate('Assignments')}
          aria-label="Open assignment reminders"
          title="Assignment reminders"
        >
          <AppIcon name="bell" />
        </button>

        <div className="workspace-profile" title={email || 'Your profile'}>
          <span>{initials}</span>
          <small>{email?.split('@')[0] || 'Student'}</small>
        </div>

        <ThemeToggle />
      </div>
    </header>
  )
}
