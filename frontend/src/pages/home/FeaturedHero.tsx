import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import { ChevronLeft, ChevronRight, Clock3, Play, Users, Zap } from 'lucide-react'
import { paths } from '../../config/routes'
import { TIMING } from '../../config/timing'
import { useReducedMotion } from '../../hooks/useReducedMotion'
import type { Game } from '../../types'
import { playerRange } from '../../utils/format'

/** Featured-games carousel. Auto-advances unless reduced motion is requested. */
export function FeaturedHero({ games }: Readonly<{ games: Game[] }>) {
  const still = useReducedMotion()
  const [index, setIndex] = useState(0)
  const count = games.length
  useEffect(() => {
    if (still || count < 2) return undefined
    const timer = window.setInterval(() => setIndex((i) => i + 1), TIMING.heroRotateMs)
    return () => window.clearInterval(timer)
  }, [still, count])
  if (count === 0) return null
  const hero = games[index % count]
  return (
    <section className={`hero ${hero.id}`} aria-roledescription="carousel" aria-label="Featured games">
      <AnimatePresence mode="wait">
        <motion.img
          key={hero.id}
          src={hero.banner || hero.art}
          alt=""
          initial={still ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        />
      </AnimatePresence>
      <div className="heroFade" />
      <div className="heroText">
        <span className="featured">
          <Zap size={12} fill="currentColor" aria-hidden /> FEATURED GAME
        </span>
        <h2>{hero.name}</h2>
        <p>{hero.shortDescription || hero.description}</p>
        <div className="heroMeta">
          <span>
            <Users size={15} aria-hidden />
            {playerRange(hero.min, hero.max)}
          </span>
          <span>
            <Clock3 size={15} aria-hidden />
            {hero.minutes} min
          </span>
        </div>
        <Link className="button primary" to={paths.game(hero.id)}>
          <Play size={16} fill="currentColor" aria-hidden />
          Play now
        </Link>
      </div>
      {count > 1 && (
        <div className="carousel">
          <button
            type="button"
            aria-label="Previous featured game"
            onClick={() => setIndex(index + count - 1)}
          >
            <ChevronLeft size={16} aria-hidden />
          </button>
          <button type="button" aria-label="Next featured game" onClick={() => setIndex(index + 1)}>
            <ChevronRight size={16} aria-hidden />
          </button>
        </div>
      )}
    </section>
  )
}
