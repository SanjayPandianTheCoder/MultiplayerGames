import { Link } from 'react-router-dom'
import { PageHeading } from '../components/common/PageHeading'
import { ROUTES } from '../config/routes'

export default function NotFoundPage() {
  return (
    <>
      <PageHeading label="404" title="Page unavailable" sub="This page does not exist or has moved." />
      <Link className="button primary" to={ROUTES.home}>
        Return home
      </Link>
    </>
  )
}
