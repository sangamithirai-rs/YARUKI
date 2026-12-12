import { useEffect, useState, type CSSProperties } from 'react'
import './DaybreakScene.css'

type DaybreakSceneProps = {
  progress: number
  className?: string
}

export default function DaybreakScene({
  progress,
  className = '',
}: DaybreakSceneProps) {
  const [visible, setVisible] = useState(!document.hidden)
  const safeProgress = Math.min(1, Math.max(0, progress))

  useEffect(() => {
    function updateVisibility() {
      setVisible(!document.hidden)
    }

    document.addEventListener('visibilitychange', updateVisibility)
    return () =>
      document.removeEventListener('visibilitychange', updateVisibility)
  }, [])

  return (
    <div
      className={`daybreak-scene ${visible ? '' : 'daybreak-scene-paused'} ${className}`}
      style={
        {
          '--day-progress': safeProgress,
          '--sun-top': `${68 - safeProgress * 48}%`,
          '--warm-opacity': 0.2 + safeProgress * 0.8,
          '--ray-opacity': safeProgress * 0.3,
          '--twilight-glow-opacity': safeProgress * 0.76,
        } as CSSProperties
      }
      role="img"
      aria-label={`Sunrise: ${Math.round(safeProgress * 100)}% of today's goal done`}
    >
      <div className="daybreak-sky-warmth" />
      <div className="daybreak-rays" />
      <div className="daybreak-sun">
        <span />
      </div>
      <svg className="daybreak-cloud daybreak-cloud-one" viewBox="0 0 180 56">
        <path d="M22 44h132a20 20 0 0 0 0-40 28 28 0 0 0-53-1A24 24 0 0 0 22 17a13.5 13.5 0 0 0 0 27Z" />
      </svg>
      <svg className="daybreak-cloud daybreak-cloud-two" viewBox="0 0 180 56">
        <path d="M22 44h132a20 20 0 0 0 0-40 28 28 0 0 0-53-1A24 24 0 0 0 22 17a13.5 13.5 0 0 0 0 27Z" />
      </svg>
      <svg className="daybreak-cloud daybreak-cloud-three" viewBox="0 0 180 56">
        <path d="M22 44h132a20 20 0 0 0 0-40 28 28 0 0 0-53-1A24 24 0 0 0 22 17a13.5 13.5 0 0 0 0 27Z" />
      </svg>
      <svg className="daybreak-landscape" viewBox="0 0 1200 260" preserveAspectRatio="none">
        <path className="daybreak-hill-back" d="M0 180c180-90 300-54 480 1s310 3 440-40 210-30 280 12v107H0Z" />
        <path className="daybreak-hill-front" d="M0 151c160 52 260 40 400 8s255-16 380 36 270 42 420-3v68H0Z" />
      </svg>
      <div className="daybreak-scene-shade" />
    </div>
  )
}
