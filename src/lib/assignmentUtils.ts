import type { Assignment } from '../services/assignmentService'
import { daysFromToday, parseDay, toDateKey } from './dates'

export type AssignmentFilter = 'all' | 'pending' | 'overdue' | 'completed'
export type AssignmentSort = 'due-asc' | 'due-desc' | 'title' | 'newest'

export type AssignmentGroup = {
  key: string
  label: string
  items: Assignment[]
}

export function getDays(assignment: Assignment): number | null {
  return assignment.due_date ? daysFromToday(assignment.due_date) : null
}

export function isOverdue(assignment: Assignment): boolean {
  const days = getDays(assignment)
  return !assignment.completed && days !== null && days < 0
}

export function formatDueDate(date: string | null): string {
  if (!date) return 'No due date'

  return parseDay(date).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

export function getDueLabel(assignment: Assignment): string {
  if (assignment.completed) return 'Completed'

  const days = getDays(assignment)
  if (days === null) return 'No due date'
  if (days < 0) {
    const late = Math.abs(days)
    return `${late} ${late === 1 ? 'day' : 'days'} overdue`
  }
  if (days === 0) return 'Due today'
  if (days === 1) return 'Due tomorrow'
  return `${days} days left`
}

export function byDueDate(a: Assignment, b: Assignment): number {
  if (!a.due_date && !b.due_date) return 0
  if (!a.due_date) return 1
  if (!b.due_date) return -1
  return toDateKey(a.due_date).localeCompare(toDateKey(b.due_date))
}

export function buildGroups(items: Assignment[]): AssignmentGroup[] {
  const pending = items.filter((assignment) => !assignment.completed)
  const overdue = pending.filter(isOverdue).sort(byDueDate)
  const soon = pending
    .filter((assignment) => {
      const days = getDays(assignment)
      return days !== null && days >= 0 && days <= 7
    })
    .sort(byDueDate)
  const later = pending
    .filter((assignment) => {
      const days = getDays(assignment)
      return days !== null && days > 7
    })
    .sort(byDueDate)
  const undated = pending.filter((assignment) => !assignment.due_date)
  const done = items
    .filter((assignment) => assignment.completed)
    .sort((a, b) => byDueDate(b, a))

  return [
    { key: 'overdue', label: 'Overdue', items: overdue },
    { key: 'soon', label: 'Due in the next 7 days', items: soon },
    { key: 'later', label: 'Later', items: later },
    { key: 'undated', label: 'No due date', items: undated },
    { key: 'done', label: 'Completed', items: done },
  ].filter((group) => group.items.length > 0)
}

export function sortAssignments(
  items: Assignment[],
  sortMode: AssignmentSort
): Assignment[] {
  return [...items].sort((a, b) => {
    if (sortMode === 'title') return a.title.localeCompare(b.title)
    if (sortMode === 'newest') return b.created_at.localeCompare(a.created_at)
    if (!a.due_date && !b.due_date) return 0
    if (!a.due_date) return 1
    if (!b.due_date) return -1

    const comparison = byDueDate(a, b)
    return sortMode === 'due-desc' ? -comparison : comparison
  })
}
