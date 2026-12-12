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
    <main className="focus-page">
      <DaybreakScene progress={day.progress} className="focus-page-scene" />
      <div className="focus-page-layout">
        <section className="focus-page-intro" aria-label="Today's focus">
          <p className="focus-page-handwritten">FOCUS SESSION</p>
          <h1>Find your focus.</h1>
          <p className="focus-page-summary">
            A little progress adds up. Settle in and give one thing your
            attention.
          </p>
          <div className="focus-page-goal-card">
            <div className="focus-page-goal-heading">
              <span>Today's progress</span>
              <strong>{progressPercent}%</strong>
            </div>
            <p className="focus-page-goal-total">
              <strong>{day.studiedMinutes}</strong>
              <span> / {Math.round(day.dailyGoalMinutes)} min</span>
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
            <p className="focus-page-goal-caption">
              Your daily study goal
            </p>
          </div>
        </section>
        <div className="focus-page-overlay">
          {loadError && <p role="status">{loadError}</p>}
          <FocusTimerPanel
            subjects={subjects}
            variant="focus-page"
            onSaved={(session) =>
              setSessions((current) => [...current, session])
            }
          />
        </div>
      </div>
    </main>
  )
}
