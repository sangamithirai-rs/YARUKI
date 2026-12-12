import type { Assignment } from '../services/assignmentService'
import type { StudySession } from '../services/SessionService'
import { dateKeyFromToday, toDateKey } from './dates'

export type DayProgress = {
  progress: number
  studiedMinutes: number
  dailyGoalMinutes: number
  tasksDoneToday: number
  tasksDueToday: number
}

export function getDayProgress(
  sessions: StudySession[],
  assignments: Assignment[],
  weeklyGoalMinutes: number
): DayProgress {
  const today = dateKeyFromToday()
  const dailyGoalMinutes =
    weeklyGoalMinutes > 0 ? weeklyGoalMinutes / 7 : 120

  const studiedMinutes = sessions
    .filter(
      (session) =>
        session.completed && toDateKey(session.session_date) === today
    )
    .reduce(
      (total, session) => total + (session.duration_minutes ?? 0),
      0
    )

  const dueToday = assignments.filter(
    (assignment) =>
      assignment.due_date && toDateKey(assignment.due_date) === today
  )
  const tasksDoneToday = dueToday.filter(
    (assignment) => assignment.completed
  ).length

  const studyProgress = Math.min(1, studiedMinutes / dailyGoalMinutes)
  const taskProgress =
    dueToday.length > 0 ? tasksDoneToday / dueToday.length : null
  const progress =
    taskProgress === null
      ? studyProgress
      : Math.min(1, Math.max(0, studyProgress * 0.7 + taskProgress * 0.3))

  return {
    progress,
    studiedMinutes,
    dailyGoalMinutes,
    tasksDoneToday,
    tasksDueToday: dueToday.length,
  }
}
