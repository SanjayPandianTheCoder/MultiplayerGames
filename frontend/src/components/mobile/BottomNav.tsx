import { NavLink } from 'react-router-dom'
import { MOBILE_TABS } from '../../config/navigation'

export function BottomNav() {
  return (
    <nav className="bottom" aria-label="Main navigation">
      {MOBILE_TABS.map((item) => (
        <NavLink key={item.to} to={item.to} end>
          <item.icon size={20} aria-hidden />
          {item.short}
        </NavLink>
      ))}
    </nav>
  )
}
