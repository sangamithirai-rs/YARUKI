import type { ReactNode } from 'react'

type StatCardProps = {
  label: string
  value: ReactNode
  detail?: ReactNode
  tone?: 'lavender' | 'peach' | 'sage' | 'blue'
  icon?: ReactNode
  onClick?: () => void
}

export default function StatCard({
  label,
  value,
  detail,
  tone = 'lavender',
  icon,
  onClick,
}: StatCardProps) {
  const content = (
    <>
      <span className="daybreak-stat-label">{label}</span>
      {icon && <span className="daybreak-stat-icon">{icon}</span>}
      <strong className="daybreak-stat-value">{value}</strong>
      {detail && <span className="daybreak-stat-detail">{detail}</span>}
    </>
  )

  return onClick ? (
    <button
      type="button"
      className={`daybreak-stat-card daybreak-tone-${tone}`}
      onClick={onClick}
    >
      {content}
    </button>
  ) : (
    <article className={`daybreak-stat-card daybreak-tone-${tone}`}>
      {content}
    </article>
  )
}
