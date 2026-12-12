import { describe, expect, it } from 'vitest'
import type { Assignment } from '../services/assignmentService'
import type { StudySession } from '../services/SessionService'
import { dateKeyFromToday } from './dates'
import { getDayProgress } from './dayProgress'

const assignment = (completed: boolean): Assignment => ({
  id: completed ? 'done' : 'todo',
  user_id: 'user',
  subject_id: null,
  title: 'Assignment',
  description: null,
  due_date: dateKeyFromToday(),
  completed,
  created_at: new Date().toISOString(),
})

const session = (minutes: number): StudySession => ({
  id: 'session',
  user_id: 'user',
  subject_id: null,
  topic: 'Study',
  duration_minutes: minutes,
  session_date: dateKeyFromToday(),
  completed: true,
  created_at: new Date().toISOString(),
})

describe('getDayProgress', () => {
  it('uses the 120-minute daily default and clamps progress to one', () => {
    expect(getDayProgress([session(180)], [], 0)).toMatchObject({
      progress: 1,
      studiedMinutes: 180,
      dailyGoalMinutes: 120,
    })
  })

  it('divides weekly goal by seven and blends due tasks with study progress', () => {
    const result = getDayProgress([session(70)], [assignment(true), assignment(false)], 700)
    expect(result.dailyGoalMinutes).toBe(100)
    expect(result.progress).toBeCloseTo(0.64)
    expect(result.tasksDoneToday).toBe(1)
    expect(result.tasksDueToday).toBe(2)
  })

  it('uses study progress alone when nothing is due today', () => {
    const result = getDayProgress([session(60)], [], 840)
    expect(result.progress).toBe(0.5)
  })
})
