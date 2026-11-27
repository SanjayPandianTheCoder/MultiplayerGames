import { useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Menu, Shield } from 'lucide-react'
import { MOBILE_MENU } from '../../config/navigation'
import { ROUTES } from '../../config/routes'
import { isAdmin, useAuth } from '../../stores/auth'
import { Brand } from '../common/Brand'
import { Modal } from '../common/Modal'
import { NotificationBell } from '../common/NotificationBell'

export function MobileHeader() {
  const [open, setOpen] = useState(false)
  const user = useAuth((s) => s.user)
  const close = () => setOpen(false)
  return (
    <header className="mobileHead">
      <Brand />
      <div className="topActions">
        {user && <NotificationBell />}
        <button
          type="button"
          className="ghost iconButton"
          aria-label="Open menu"
          onClick={() => setOpen(true)}
        >
          <Menu aria-hidden />
        </button>
      </div>
      <Modal open={open} title="Menu" onClose={close} variant="sheet">
        <nav className="sheetNav" aria-label="More navigation">
          {MOBILE_MENU.map((item) => (
            <NavLink key={item.to} to={item.to} end onClick={close}>
              <item.icon size={18} aria-hidden />
              {item.label}
            </NavLink>
          ))}
          {isAdmin(user) && (
            <NavLink to={ROUTES.admin} onClick={close}>
              <Shield size={18} aria-hidden />
              Admin portal
            </NavLink>
          )}
        </nav>
      </Modal>
    </header>
  )
}
