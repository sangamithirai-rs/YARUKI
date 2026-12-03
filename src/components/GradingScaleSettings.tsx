import { useState } from 'react'
import {
  MAX_BANDS,
  PRESET_SCALES,
  resolveScale,
  sortBands,
  validateBands,
  type GradeBand,
  type ScaleId,
} from '../lib/grading'
import { setPreferences, usePreferences } from '../lib/preferences'
import '../grading.css'

type Row = { min: string; grade: string; points: string }

function toRows(bands: GradeBand[]): Row[] {
  return bands.map((band) => ({
    min: String(band.min),
    grade: band.grade,
    points: String(band.points),
  }))
}

function rowsToBands(rows: Row[]): GradeBand[] {
  return rows.map((row) => ({
    min: row.min.trim() === '' ? Number.NaN : Number(row.min),
    grade: row.grade.trim(),
    points: row.points.trim() === '' ? Number.NaN : Number(row.points),
  }))
}

// The grading scale used for GPA estimates on the Dashboard, Analytics and
// Marks pages. Choose a ready-made scale or build your own.
export default function GradingScaleSettings() {
  const preferences = usePreferences()
  const active = resolveScale(preferences.gradingScaleId, preferences.customBands)

  const [choice, setChoice] = useState<ScaleId>(active.id)
  const [rows, setRows] = useState<Row[]>(() => toRows(active.bands))
  const [problem, setProblem] = useState('')
  const [saved, setSaved] = useState(false)

  const shownBands =
    choice === 'custom' ? null : PRESET_SCALES[choice].bands

  function handleChoice(next: ScaleId) {
    setSaved(false)
    setProblem('')

    // Starting a custom scale copies the one you were looking at
    if (next === 'custom' && choice !== 'custom') {
      setRows(toRows(PRESET_SCALES[choice].bands))
    }

    setChoice(next)
  }

  function updateRow(index: number, field: keyof Row, value: string) {
    setSaved(false)
    setRows((current) =>
      current.map((row, i) => (i === index ? { ...row, [field]: value } : row))
    )
  }

  function addRow() {
    setSaved(false)
    setRows((current) => [...current, { min: '', grade: '', points: '' }])
  }

  function removeRow(index: number) {
    setSaved(false)
    setRows((current) => current.filter((_, i) => i !== index))
  }

  function handleSave() {
    setSaved(false)

    if (choice === 'custom') {
      const bands = rowsToBands(rows)
      const found = validateBands(bands)

      if (found) {
        setProblem(found)
        return
      }

      setPreferences({ gradingScaleId: 'custom', customBands: sortBands(bands) })
    } else {
      setPreferences({ gradingScaleId: choice })
    }

    setProblem('')
    setSaved(true)
  }

  return (
    <div className="settings-card grading-settings">
      <div className="form-field">
        <label htmlFor="grading-scale">Grading scale</label>

        <select
          id="grading-scale"
          value={choice}
          onChange={(event) => handleChoice(event.target.value as ScaleId)}
        >
          <option value="india10">{PRESET_SCALES.india10.name}</option>
          <option value="us4">{PRESET_SCALES.us4.name}</option>
          <option value="custom">Custom scale</option>
        </select>
      </div>

      <p className="grading-note">
        In use now: <strong>{active.name}</strong>. These grades turn your marks
        into a GPA on the Dashboard, Analytics and Marks pages. Colleges differ
        (and older rules used different bands), so check yours and edit the
        scale if needed. The GPA shown is an estimate and may differ from your
        official result.
      </p>

      <table className="grading-table">
        <thead>
          <tr>
            <th scope="col">Lowest mark (%)</th>
            <th scope="col">Grade</th>
            <th scope="col">Grade points</th>
            {choice === 'custom' && <th scope="col" />}
          </tr>
        </thead>

        <tbody>
          {shownBands
            ? shownBands.map((band) => (
                <tr key={band.min}>
                  <td>{band.min}</td>
                  <td>{band.grade}</td>
                  <td>{band.points}</td>
                </tr>
              ))
            : rows.map((row, index) => (
                <tr key={index}>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={row.min}
                      onChange={(event) =>
                        updateRow(index, 'min', event.target.value)
                      }
                      aria-label={`Lowest mark for grade ${index + 1}`}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      maxLength={4}
                      value={row.grade}
                      onChange={(event) =>
                        updateRow(index, 'grade', event.target.value)
                      }
                      aria-label={`Name of grade ${index + 1}`}
                    />
                  </td>
                  <td>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      step="any"
                      value={row.points}
                      onChange={(event) =>
                        updateRow(index, 'points', event.target.value)
                      }
                      aria-label={`Grade points for grade ${index + 1}`}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="grading-remove"
                      onClick={() => removeRow(index)}
                      disabled={rows.length <= 2}
                      aria-label={`Remove grade ${index + 1}`}
                    >
                      ×
                    </button>
                  </td>
                </tr>
              ))}
        </tbody>
      </table>

      {choice === 'custom' && (
        <button
          type="button"
          className="secondary-button grading-add"
          onClick={addRow}
          disabled={rows.length >= MAX_BANDS}
        >
          + Add a grade
        </button>
      )}

      {problem && (
        <p className="settings-notice settings-notice-error" role="alert">
          {problem}
        </p>
      )}

      {saved && (
        <p className="settings-notice settings-notice-success" role="status">
          Grading scale saved on this device.
        </p>
      )}

      <button
        type="button"
        className="page-primary-button"
        onClick={handleSave}
      >
        Save grading scale
      </button>
    </div>
  )
}
