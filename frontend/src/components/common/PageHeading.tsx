import type { ReactNode } from 'react'

interface PageHeadingProps {
  label: string
  title: string
  sub?: string
  actions?: ReactNode
}

export function PageHeading({ label, title, sub, actions }: Readonly<PageHeadingProps>) {
  return (
    <div className="heading">
      <div>
        <div className="eyebrow">
          <i />
          {label}
        </div>
        <h1>{title}</h1>
        {sub && <p>{sub}</p>}
      </div>
      {actions && <div className="headingActions">{actions}</div>}
    </div>
  )
}
