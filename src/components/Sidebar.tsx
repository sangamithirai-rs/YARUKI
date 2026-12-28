interface SidebarProps {
  activeItem: string
  onNavigate: (item: string) => void
  onLogout: () => void
  mobileMenuOpen: boolean
  onClose: () => void
}

import AppIcon, { type AppIconName } from './AppIcon'

const navigationItems: { label: string; icon: AppIconName }[] = [
  { label: 'Dashboard', icon: 'dashboard' },
  { label: 'Focus', icon: 'focus' },
  { label: 'Subjects', icon: 'subjects' },
  { label: 'Marks', icon: 'marks' },
  { label: 'Exams', icon: 'exams' },
  { label: 'Assignments', icon: 'assignments' },
  { label: 'Study Planner', icon: 'planner' },
  { label: 'Materials', icon: 'materials' },
  { label: 'Analytics', icon: 'analytics' },
]

function Sidebar({
  activeItem,
  onNavigate,
  onLogout,
  mobileMenuOpen,
  onClose,
}: SidebarProps) {
  return (
    <aside
      className={`sidebar ${mobileMenuOpen ? 'mobile-sidebar-open' : ''}`}
      aria-label="Main navigation"
    >
      <div className="sidebar-brand">
        <img className="brand-mark" src="/favicon.svg" alt="" />
        <span>YARUKI</span>

        <button
          type="button"
          className="mobile-sidebar-close"
          aria-label="Close navigation menu"
          onClick={onClose}
        >
          ✕
        </button>
      </div>

      <nav className="sidebar-nav">
        {navigationItems.map((item) => (
          <button
            key={item.label}
            type="button"
            className={`sidebar-item ${
              activeItem === item.label ? 'active' : ''
            }`}
            aria-current={activeItem === item.label ? 'page' : undefined}
            onClick={() => onNavigate(item.label)}
          >
            <span className="sidebar-icon" aria-hidden="true">
              <AppIcon name={item.icon} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
      </nav>

      <div className="sidebar-bottom">
        <button
          type="button"
          className={`sidebar-item ${
            activeItem === 'Settings' ? 'active' : ''
          }`}
          aria-current={activeItem === 'Settings' ? 'page' : undefined}
          onClick={() => onNavigate('Settings')}
        >
          <span className="sidebar-icon" aria-hidden="true">
            <AppIcon name="settings" />
          </span>
          <span>Settings</span>
        </button>

        <button
          type="button"
          className="sidebar-logout"
          onClick={onLogout}
        >
          Log out
        </button>
      </div>
    </aside>
  )
}

export default Sidebar