type ProgressRingProps = {
  progress: number
  label: string
  valueText?: string
  size?: number
}

export default function ProgressRing({
  progress,
  label,
  valueText,
  size = 104,
}: ProgressRingProps) {
  const safeProgress = Math.max(0, Math.min(1, progress))
  const radius = 42
  const circumference = 2 * Math.PI * radius

  return (
    <div
      className="progress-ring"
      role="img"
      aria-label={`${label}: ${Math.round(safeProgress * 100)}%`}
      style={{ width: size, height: size }}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle className="progress-ring-track" cx="50" cy="50" r={radius} />
        <circle
          className="progress-ring-value"
          cx="50"
          cy="50"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - safeProgress)}
        />
      </svg>
      <span className="progress-ring-copy">
        <strong>{valueText ?? `${Math.round(safeProgress * 100)}%`}</strong>
        <small>{label}</small>
      </span>
    </div>
  )
}
