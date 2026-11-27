import { Link } from 'react-router-dom'
import { Zap } from 'lucide-react'
import { BRAND } from '../../config/constants'
import { ROUTES } from '../../config/routes'

export function Brand() {
  return (
    <Link to={ROUTES.home} className="brand" aria-label={`${BRAND} home`}>
      <i aria-hidden>
        <Zap size={22} fill="currentColor" />
      </i>
      <span>{BRAND}</span>
    </Link>
  )
}
