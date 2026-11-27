import { Fragment } from 'react'
import { NavLink } from 'react-router-dom'
import { PanelLeftClose, PanelLeftOpen, Shield } from 'lucide-react'
import { NAV_ITEMS } from '../../config/navigation'
import { ROUTES } from '../../config/routes'
import { isAdmin, useAuth } from '../../stores/auth'
import { Brand } from '../common/Brand'

interface SidebarProps {
  collapsed: boolean
  onToggle: () => void
}

function CollapseIcon({ collapsed }: Readonly<{ collapsed: boolean }>) {
  if (collapsed) return <PanelLeftOpen size={17} aria-hidden />
  return <PanelLeftClose size={17} aria-hidden />
}

export function Sidebar({ collapsed, onToggle }: Readonly<SidebarProps>) {
  const user = useAuth((s) => s.user)
  return (
    <aside className={collapsed ? 'rail collapsed' : 'rail'} aria-label="Primary">
      <Brand />
      <nav className="navitems" aria-label="Main navigation">
        {NAV_ITEMS.map((item, index) => (
          <Fragment key={item.to}>
            {item.group !== NAV_ITEMS[index - 1]?.group && <small className="groupLabel">{item.group}</small>}
            <NavLink to={item.to} end title={item.label}>
              <item.icon size={18} aria-hidden />
              <span>{item.label}</span>
            </NavLink>
          </Fragment>
        ))}
        {isAdmin(user) && (
          <NavLink to={ROUTES.admin} title="Admin portal">
            <Shield size={18} aria-hidden />
            <span>Admin portal</span>
          </NavLink>
        )}
      </nav>
      <button
        type="button"
        className="railfoot"
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={onToggle}
      >
        <CollapseIcon collapsed={collapsed} />
        <span>Collapse sidebar</span>
      </button>
    </aside>
  )
}
