import { initialOf } from '../../utils/format'

interface AvatarProps {
  name: string
  avatar?: string
  size?: 'sm' | 'md' | 'lg'
  online?: boolean
  active?: boolean
}

export function Avatar({ name, avatar, size = 'md', online, active }: Readonly<AvatarProps>) {
  const classes = ['avatar', size, active ? 'activeTurn' : ''].join(' ').trim()
  return (
    <span className={classes} aria-hidden>
      {avatar || initialOf(name)}
      {online !== undefined && <i className={online ? 'dot on' : 'dot'} />}
    </span>
  )
}
