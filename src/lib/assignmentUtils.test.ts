import { describe, expect, it } from 'vitest'
import type { Assignment } from '../services/assignmentService'
import { dateKeyFromToday } from './dates'
import {
  buildGroups,
  isOverdue,
  sortAssignments,
} from './assignmentUtils'

function assignment(
  id: string,
  title: string,
  dueDate: string | null,
  completed = false,
  createdAt = '2026-01-01T00:00:00Z'
): Assignment {
  return {
    id,
    user_id: 'user-1',
    subject_id: null,
    title,
    description: null,
    due_date: dueDate,
    completed,
    created_at: createdAt,
  }
}

describe('assignment utilities', () => {
  it('identifies pending assignments with past dates as overdue', () => {
    expect(
      isOverdue(
        assignment('1', 'Late', dateKeyFromToday(-2))
      )
    ).toBe(true)
    expect(
      isOverdue(
        assignment('2', 'Done', dateKeyFromToday(-2), true)
      )
    ).toBe(false)
  })

  it('groups assignments by due-date state', () => {
    const groups = buildGroups([
      assignment('1', 'Late', dateKeyFromToday(-1)),
      assignment('2', 'Soon', dateKeyFromToday(3)),
      assignment('3', 'Later', dateKeyFromToday(10)),
      assignment('4', 'Undated', null),
      assignment('5', 'Done', dateKeyFromToday(1), true),
    ])

    expect(groups.map((group) => group.key)).toEqual([
      'overdue',
      'soon',
      'later',
      'undated',
      'done',
    ])
  })

  it('sorts titles alphabetically without mutating the input', () => {
    const input = [
      assignment('1', 'Zeta', null),
      assignment('2', 'Alpha', null),
    ]
    const sorted = sortAssignments(input, 'title')

    expect(sorted.map((item) => item.title)).toEqual(['Alpha', 'Zeta'])
    expect(input.map((item) => item.title)).toEqual(['Zeta', 'Alpha'])
  })

  it('puts undated assignments last for ascending due-date sort', () => {
    const sorted = sortAssignments(
      [
        assignment('1', 'Undated', null),
        assignment('2', 'Soon', dateKeyFromToday(1)),
      ],
      'due-asc'
    )

    expect(sorted.map((item) => item.title)).toEqual(['Soon', 'Undated'])
  })
})
