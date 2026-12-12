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

  return (
    <main className="focus-page">
      <DaybreakScene progress={day.progress} className="focus-page-scene" />
      <div className="focus-page-overlay">
        <p className="focus-page-handwritten">a little time for yourself</p>
        <h1>Find your focus.</h1>
        <p className="focus-page-summary">
          {day.studiedMinutes} of {Math.round(day.dailyGoalMinutes)} minutes
          studied today
        </p>
        {loadError && <p role="status">{loadError}</p>}
        <FocusTimerPanel
          subjects={subjects}
          onSaved={(session) =>
            setSessions((current) => [...current, session])
          }
        />
      </div>
    </main>
  )
}
