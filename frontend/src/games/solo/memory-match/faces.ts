import {
  Anchor,
  Bell,
  Bird,
  Cherry,
  Cloud,
  Crown,
  Feather,
  Fish,
  Flame,
  Gem,
  Heart,
  Key,
  Leaf,
  Moon,
  Music,
  Rocket,
  Snowflake,
  Star,
  Sun,
  Umbrella,
  type LucideIcon,
} from 'lucide-react'

export interface Face {
  name: string
  Icon: LucideIcon
  color: string
}

/** Card faces. Each has its own icon and colour so pairs are told apart by shape first, colour second. */
export const FACES: readonly Face[] = [
  { name: 'rocket', Icon: Rocket, color: '#ff8a6b' },
  { name: 'anchor', Icon: Anchor, color: '#7cc4ff' },
  { name: 'leaf', Icon: Leaf, color: '#c0f658' },
  { name: 'star', Icon: Star, color: '#f5c451' },
  { name: 'moon', Icon: Moon, color: '#c79bff' },
  { name: 'sun', Icon: Sun, color: '#ffb547' },
  { name: 'heart', Icon: Heart, color: '#ff7aa8' },
  { name: 'music note', Icon: Music, color: '#8fe3d0' },
  { name: 'fish', Icon: Fish, color: '#5cd8ff' },
  { name: 'cloud', Icon: Cloud, color: '#d0e4ff' },
  { name: 'flame', Icon: Flame, color: '#ff6b4a' },
  { name: 'key', Icon: Key, color: '#e6d27a' },
  { name: 'bell', Icon: Bell, color: '#ffd36b' },
  { name: 'umbrella', Icon: Umbrella, color: '#9b8cff' },
  { name: 'snowflake', Icon: Snowflake, color: '#b9ffff' },
  { name: 'feather', Icon: Feather, color: '#f6deff' },
  { name: 'bird', Icon: Bird, color: '#7ee08a' },
  { name: 'gem', Icon: Gem, color: '#5ce1e6' },
  { name: 'cherry', Icon: Cherry, color: '#ff5f7e' },
  { name: 'crown', Icon: Crown, color: '#ffc94d' },
]
