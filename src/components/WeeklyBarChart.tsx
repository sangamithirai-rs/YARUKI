export type BarChartDatum = {
  label: string
  value: number
}

type WeeklyBarChartProps = {
  data: BarChartDatum[]
  label?: string
  unit?: string
}

export default function WeeklyBarChart({
  data,
  label = 'Weekly progress',
  unit = 'minutes',
}: WeeklyBarChartProps) {
  const max = Math.max(1, ...data.map((item) => item.value))

  return (
    <div className="daybreak-bar-chart" role="img" aria-label={label}>
      {data.map((item) => (
        <div className="daybreak-bar-column" key={item.label}>
          <span className="daybreak-bar-value">
            {item.value} {unit}
          </span>
          <div className="daybreak-bar-track">
            <span
              className="daybreak-bar-fill"
              style={{ height: `${Math.max(3, (item.value / max) * 100)}%` }}
            />
          </div>
          <span className="daybreak-bar-label">{item.label}</span>
        </div>
      ))}
    </div>
  )
}
