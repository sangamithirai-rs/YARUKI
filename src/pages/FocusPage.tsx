import { useEffect, useState } from 'react'
import DaybreakScene from '../components/DaybreakScene'
import FocusTimerPanel from '../components/FocusTimerPanel'
import type { Assignment } from '../services/assignmentService'
import { getAssignments } from '../services/assignmentService'
import type { StudySession } from '../services/SessionService'
import { getStudySessions } from '../services/SessionService'
import type { Subject } from '../types/database'
import { getSubjects } from '../services/subjectService'
import { usePreferences } from '../lib/preferences'
import { getDayProgress } from '../lib/dayProgress'

export default function FocusPage() {
  const preferences = usePreferences()
  const [textOnly, setTextOnly] = useState(false)
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [sessions, setSessions] = useState<StudySession[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([getSubjects(), getStudySessions(), getAssignments()])
      .then(([subjectData, sessionData, assignmentData]) => {
        if (!active) return
        setSubjects(subjectData)
        setSessions(sessionData)
        setAssignments(assignmentData)
      })
      .catch(() => {
        if (active) setLoadError('Focus timer is ready; today’s progress is unavailable.')
      })

    return () => {
      active = false
    }
  }, [])

  const day = getDayProgress(
    sessions,
    assignments,
    preferences.weeklyGoalMinutes
  )
  const progressPercent = Math.round(day.progress * 100)

  return (
    <main className={`focus-page ${textOnly ? 'focus-page-text-only' : ''}`}>
      <DaybreakScene progress={day.progress} className="focus-page-scene" />
      <div className="focus-page-overlay">
        <p className="focus-page-handwritten">a little time for yourself</p>
        <h1>Find your focus.</h1>
        <p className="focus-page-summary">
          {day.studiedMinutes} of {Math.round(day.dailyGoalMinutes)} minutes
          studied today
        </p>
        <div
          className="focus-day-progress"
          role="progressbar"
          aria-label="Today's study goal"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={progressPercent}
          aria-valuetext={`${day.studiedMinutes} of ${Math.round(
            day.dailyGoalMinutes
          )} minutes`}
        >
          <span style={{ width: `${progressPercent}%` }} />
        </div>
        {loadError && <p role="status">{loadError}</p>}
        <FocusTimerPanel
          subjects={subjects}
          variant="focus-page"
          onSaved={(session) =>
            setSessions((current) => [...current, session])
          }
        />
      </div>
      <button
        type="button"
        className="focus-text-toggle"
        aria-label={textOnly ? 'Show focus controls' : 'Hide focus controls'}
        aria-pressed={textOnly}
        onClick={() => setTextOnly((current) => !current)}
      >
        text
      </button>
    </main>
  )
}
