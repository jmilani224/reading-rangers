import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { milestonesCrossed, minutesText, trailFraction } from '../domain/reading.ts'

// Flourish 1 carried into data (#7, brand.md "Motion"): a winding trail whose walked part fills
// gold as minutes are logged, a marker with the child's initial, and a flag at the goal. When
// `from` is given, the marker walks from there to `minutes`, the big number counts up in step, a
// sparkle marks each milestone passed and the flag waves at the goal. Under reduced motion it
// shows the end state at once. The numbers are always written out (the label and the tally), so
// the trail never carries information on its own.

const PATH = 'M14 48C60 48 70 20 120 22S190 52 236 38S268 24 280 24'

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

function ease(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

export default function ProgressTrail({
  name,
  minutes,
  goal,
  from,
}: {
  name: string
  minutes: number
  goal: number
  /** Minutes to walk from, right after logging. Leave out to show `minutes` still. */
  from?: number
}) {
  const svg = useRef<SVGSVGElement>(null)
  const walked = useRef<SVGPathElement>(null)
  const [shown, setShown] = useState(from ?? minutes)

  // Place the marker for a minute count. Reads the path's real length, so it runs after layout.
  const draw = (value: number) => {
    const root = svg.current
    const path = walked.current
    if (!root || !path) return
    const fraction = trailFraction(value, goal)
    const length = path.getTotalLength()
    const point = path.getPointAtLength(length * fraction)
    for (const selector of ['.trail-walked', '.trail-edge']) {
      root.querySelector(selector)?.setAttribute('stroke-dasharray', `${length * fraction} ${length + 20}`)
    }
    for (const selector of ['.trail-marker', '.trail-sparkle']) {
      const circle = root.querySelector(selector)
      circle?.setAttribute('cx', String(point.x))
      circle?.setAttribute('cy', String(point.y))
    }
    const initial = root.querySelector('.trail-initial')
    initial?.setAttribute('x', String(point.x))
    initial?.setAttribute('y', String(point.y))
    root.classList.toggle('done', fraction >= 1)
  }

  useLayoutEffect(() => {
    draw(from ?? minutes)
    // Only the first paint: the walk below takes over from here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const start = from ?? minutes
    // Walk only forwards: a total that went down (an entry deleted meanwhile) just shows the end.
    if (start >= minutes || prefersReducedMotion()) {
      draw(minutes)
      setShown(minutes)
      return
    }
    const root = svg.current
    const marks = milestonesCrossed(start, minutes, goal)
    const play = (selector: string, keyframes: Keyframe[], duration: number, easing: string) => {
      const animation = root?.querySelector(selector)?.animate?.(keyframes, { duration, easing })
      if (animation) running.push(animation)
    }
    const sparkle = () => play('.trail-sparkle', [{ opacity: 1, r: 11 }, { opacity: 0, r: 24 }], 500, 'ease-out')
    // 600 to 1200ms, scaled to the distance (brand.md "Timing and feel"). start < minutes here.
    const duration = 600 + 600 * Math.min(((minutes - start) / Math.max(goal, 1)) * 3, 1)
    let frame = 0
    let t0: number | null = null
    const running: Animation[] = []
    const step = (now: number) => {
      t0 ??= now
      const k = Math.min((now - t0) / duration, 1)
      const value = start + (minutes - start) * ease(k)
      draw(value)
      setShown(Math.round(value))
      while (marks.length > 0 && value * 100 >= marks[0] * goal) {
        marks.shift()
        sparkle()
      }
      if (k < 1) frame = requestAnimationFrame(step)
      else if (minutes >= goal) {
        play(
          '.trail-flag',
          [{ transform: 'skewY(0)' }, { transform: 'skewY(-12deg)' }, { transform: 'skewY(8deg)' }, { transform: 'skewY(0)' }],
          700,
          'ease-in-out',
        )
      }
    }
    frame = requestAnimationFrame(step)
    return () => {
      cancelAnimationFrame(frame)
      for (const animation of running) animation.cancel()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [from, minutes, goal])

  const label =
    minutes >= goal
      ? `${name}: goal reached, ${minutes} of ${minutesText(goal)}`
      : `${name}: ${minutes} of ${minutesText(goal)}`
  return (
    <>
      <svg ref={svg} className="trail" viewBox="0 0 300 64" role="img" aria-label={label}>
        <path className="trail-track" pathLength={100} d={PATH} />
        <path className="trail-edge" d={PATH} />
        <path ref={walked} className="trail-walked" d={PATH} />
        <line className="trail-flag-pole" x1="280" y1="24" x2="280" y2="3" />
        <path className="trail-flag" d="M281 3.5 297 9 281 14.5Z" />
        <circle className="trail-sparkle" r="11" />
        <circle className="trail-marker" r="11" />
        <text className="trail-initial">{name.slice(0, 1).toUpperCase()}</text>
      </svg>
      <p className="tally" aria-hidden="true">
        <span className="big-number">{shown}</span>
        <span className="tally-of">of {minutesText(goal)}</span>
      </p>
    </>
  )
}
