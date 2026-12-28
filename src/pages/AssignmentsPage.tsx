import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  addAssignment,
  deleteAssignment,
  getAssignments,
  updateAssignment,
  getAssignmentSubtasks,
  addAssignmentSubtask,
  updateAssignmentSubtask,
  deleteAssignmentSubtask,
} from '../services/assignmentService'
import type { Assignment, AssignmentSubtask } from '../services/assignmentService'
import { getSubjects } from '../services/subjectService'
import type { Subject } from '../types/database'
import { getErrorMessage } from '../lib/errors'
import {
  dateKeyFromToday,
  daysFromToday,
  toDateKey,
} from '../lib/dates'
import { confirmDialog } from '../lib/confirm'
import { supabase } from '../lib/supabase'
import { cacheKey, queueKey } from '../lib/assignmentStorage'
import {
  buildGroups,
  formatDueDate,
  getDueLabel,
  getDays,
  isOverdue,
  sortAssignments,
  type AssignmentFilter,
  type AssignmentSort,
} from '../lib/assignmentUtils'
import {
  exportAssignmentsCsv,
  exportAssignmentsPdf,
} from '../services/exportService'
import StatCard from '../components/StatCard'
import EmptyState from '../components/EmptyState'
import ProgressRing from '../components/ProgressRing'
import { getSubjectHue } from '../lib/subjectColors'
import './AssignmentsPage.css'

const MAX_TITLE_LENGTH = 100
const MAX_DESCRIPTION_LENGTH = 1000

type AssignmentFormSnapshot = {
  title: string
  description: string
  dueDate: string
  subjectId: string
  completed: boolean
}

// Reads the saved login, so it also works offline.
async function getUserId() {
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id
}

function AssignmentsPage() {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [togglingId, setTogglingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const [showForm, setShowForm] = useState(false)
  const [editingAssignment, setEditingAssignment] =
    useState<Assignment | null>(null)
  const titleInputRef = useRef<HTMLInputElement>(null)

  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [subjectId, setSubjectId] = useState('')
  const [completed, setCompleted] = useState(false)
  const [formSnapshot, setFormSnapshot] =
    useState<AssignmentFormSnapshot | null>(null)
  const [subtasks, setSubtasks] = useState<AssignmentSubtask[]>([])
  const [subtaskDrafts, setSubtaskDrafts] = useState<string[]>([])
  const [quickTitle, setQuickTitle] = useState('')
  const [quickSubjectId, setQuickSubjectId] = useState('')
  const [quickDueDate, setQuickDueDate] = useState('')
  const [notificationStatus, setNotificationStatus] =
    useState<NotificationPermission>(
      'Notification' in window ? Notification.permission : 'denied'
    )

  const [filter, setFilter] = useState<AssignmentFilter>('all')
  const [search, setSearch] = useState('')
  const [subjectFilter, setSubjectFilter] = useState('')
  const [sortMode, setSortMode] = useState<AssignmentSort>(() => {
    const saved = window.localStorage.getItem('yaruki.assignments.sort')
    return saved === 'due-desc' ||
      saved === 'title' ||
      saved === 'newest'
      ? saved
      : 'due-asc'
  })

  const formDirty =
    showForm &&
    formSnapshot !== null &&
    (title !== formSnapshot.title ||
      description !== formSnapshot.description ||
      dueDate !== formSnapshot.dueDate ||
      subjectId !== formSnapshot.subjectId ||
      completed !== formSnapshot.completed)

  useEffect(() => {
    let isMounted = true

    async function loadPageData() {
      setLoadError('')

      try {
        const [assignmentData, subjectData] = await Promise.all([
          getAssignments(),
          getSubjects(),
        ])
        const subtaskData = await getAssignmentSubtasks(
          assignmentData.map((assignment) => assignment.id)
        )

        if (isMounted) {
          setAssignments(assignmentData)
          setSubjects(subjectData)
          setSubtasks(subtaskData)
          const userId = await getUserId()
          if (userId) {
            window.localStorage.setItem(
              cacheKey(userId),
              JSON.stringify({ assignments: assignmentData, subjects: subjectData, subtasks: subtaskData })
            )
          }
        }
      } catch (err) {
        if (isMounted) {
          const userId = await getUserId()
          const cached = userId
            ? window.localStorage.getItem(cacheKey(userId))
            : null
          if (cached) {
            try {
              const parsed = JSON.parse(cached) as {
                assignments: Assignment[]
                subjects: Subject[]
                subtasks: AssignmentSubtask[]
              }
              setAssignments(parsed.assignments)
              setSubjects(parsed.subjects)
              setSubtasks(parsed.subtasks)
              setError('You are offline. Showing saved assignments.')
            } catch {
              setLoadError(getErrorMessage(err, 'Unable to load assignments.'))
            }
          } else {
            setLoadError(getErrorMessage(err, 'Unable to load assignments.'))
          }
        }
      } finally {
        if (isMounted) {
          setLoading(false)
        }
      }
    }

    void loadPageData()

    return () => {
      isMounted = false
    }
  }, [reloadKey])

  useEffect(() => {
    if (!showForm) return

    titleInputRef.current?.focus()

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape' && !saving) {
        void (async () => {
          if (
            formDirty &&
            !(await confirmDialog('Discard your unsaved assignment changes?', {
              confirmLabel: 'Discard',
              destructive: true,
            }))
          ) {
            return
          }

          resetForm()
        })()
      }
    }

    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [showForm, saving, formDirty])

  useEffect(() => {
    window.localStorage.setItem('yaruki.assignments.sort', sortMode)
  }, [sortMode])

  useEffect(() => {
    async function syncOfflineQueue() {
      if (!navigator.onLine) return

      const userId = await getUserId()
      if (!userId) return

      const rawQueue = window.localStorage.getItem(queueKey(userId))
      if (!rawQueue) return

      const queue = JSON.parse(rawQueue) as Array<
        | { type: 'toggle'; id: string; completed: boolean }
        | { type: 'delete'; id: string }
      >
      const remaining: typeof queue = []

      for (const item of queue) {
        try {
          if (item.type === 'toggle') {
            await updateAssignment(item.id, { completed: item.completed })
          } else {
            await deleteAssignment(item.id)
          }
        } catch {
          remaining.push(item)
        }
      }

      if (remaining.length > 0) {
        window.localStorage.setItem(
          queueKey(userId),
          JSON.stringify(remaining)
        )
      } else {
        window.localStorage.removeItem(queueKey(userId))
      }
    }

    void syncOfflineQueue()
  }, [])

  useEffect(() => {
    if (notificationStatus !== 'granted') return

    const dueSoon = assignments.filter((assignment) => {
      if (assignment.completed || !assignment.due_date) return false
      const days = daysFromToday(assignment.due_date)
      return days >= 0 && days <= 1
    })
    if (dueSoon.length === 0) return

    const today = dateKeyFromToday()
    const notifiedKey = `yaruki.assignments.reminded.${today}`
    if (window.localStorage.getItem(notifiedKey)) return

    for (const assignment of dueSoon.slice(0, 3)) {
      new Notification(
        assignment.due_date &&
          daysFromToday(assignment.due_date) === 0
          ? 'Assignment due today'
          : 'Assignment due tomorrow',
        { body: assignment.title }
      )
    }
    window.localStorage.setItem(notifiedKey, 'true')
  }, [assignments, notificationStatus])

  async function enableAssignmentReminders() {
    if (!('Notification' in window)) {
      setError('Browser notifications are not supported on this device.')
      return
    }

    const permission = await Notification.requestPermission()
    setNotificationStatus(permission)
    if (permission !== 'granted') {
      setError('Assignment reminders are not enabled.')
    }
  }

  useEffect(() => {
    if (!formDirty) return

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ''
    }

    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [formDirty])

  function resetForm() {
    setTitle('')
    setDescription('')
    setDueDate('')
    setSubjectId('')
    setCompleted(false)
    setEditingAssignment(null)
    setFormSnapshot(null)
    setSubtaskDrafts([])
    setShowForm(false)
  }

  async function closeForm() {
    if (
      formDirty &&
      !(await confirmDialog('Discard your unsaved assignment changes?', {
        confirmLabel: 'Discard',
        destructive: true,
      }))
    ) {
      return
    }

    resetForm()
  }

  function handleRetryLoad() {
    setLoading(true)
    setLoadError('')
    setReloadKey((key) => key + 1)
  }

  function openAddForm() {
    const snapshot: AssignmentFormSnapshot = {
      title: '',
      description: '',
      dueDate: '',
      subjectId: '',
      completed: false,
    }
    setTitle(snapshot.title)
    setDescription(snapshot.description)
    setDueDate(snapshot.dueDate)
    setSubjectId(snapshot.subjectId)
    setCompleted(snapshot.completed)
    setEditingAssignment(null)
    setFormSnapshot(snapshot)
    setSubtaskDrafts([])
    setError('')
    setShowForm(true)
  }

  function openEditForm(assignment: Assignment) {
    const snapshot: AssignmentFormSnapshot = {
      title: assignment.title,
      description: assignment.description ?? '',
      dueDate: assignment.due_date ? toDateKey(assignment.due_date) : '',
      subjectId: assignment.subject_id ?? '',
      completed: assignment.completed,
    }
    setEditingAssignment(assignment)
    setTitle(snapshot.title)
    setDescription(snapshot.description)
    setDueDate(snapshot.dueDate)
    setSubjectId(snapshot.subjectId)
    setCompleted(snapshot.completed)
    setFormSnapshot(snapshot)
    setSubtaskDrafts([])
    setError('')
    setShowForm(true)
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const trimmedTitle = title.trim()
    const trimmedDescription = description.trim()

    if (!trimmedTitle) {
      setError('Please enter an assignment title.')
      return
    }

    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      setError(`Title must be ${MAX_TITLE_LENGTH} characters or fewer.`)
      return
    }

    if (trimmedDescription.length > MAX_DESCRIPTION_LENGTH) {
      setError(
        `Description must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`
      )
      return
    }

    try {
      setSaving(true)

      if (editingAssignment) {
        const updated = await updateAssignment(editingAssignment.id, {
          title: trimmedTitle,
          description: trimmedDescription || null,
          due_date: dueDate || null,
          subject_id: subjectId || null,
          completed,
        })

        setAssignments((current) =>
          current.map((assignment) =>
            assignment.id === updated.id ? updated : assignment
          )
        )
        for (const title of subtaskDrafts.map((item) => item.trim()).filter(Boolean)) {
          const subtask = await addAssignmentSubtask(updated.id, title)
          setSubtasks((current) => [...current, subtask])
        }
      } else {
        const created = await addAssignment(
          trimmedTitle,
          trimmedDescription || undefined,
          dueDate || undefined,
          subjectId || undefined,
          completed
        )

        setAssignments((current) => [...current, created])
        for (const title of subtaskDrafts.map((item) => item.trim()).filter(Boolean)) {
          const subtask = await addAssignmentSubtask(created.id, title)
          setSubtasks((current) => [...current, subtask])
        }
      }

      resetForm()
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save assignment.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleQuickAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')

    const trimmedTitle = quickTitle.trim()
    if (!trimmedTitle) {
      setError('Please enter an assignment title.')
      return
    }

    try {
      setSaving(true)
      const created = await addAssignment(
        trimmedTitle,
        undefined,
        quickDueDate || undefined,
        quickSubjectId || undefined
      )
      setAssignments((current) => [...current, created])
      setQuickTitle('')
      setQuickSubjectId('')
      setQuickDueDate('')
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save assignment.'))
    } finally {
      setSaving(false)
    }
  }

  async function handleToggleCompleted(assignment: Assignment) {
    if (togglingId || deletingId) return

    const previousCompleted = assignment.completed
    const optimisticAssignment = {
      ...assignment,
      completed: !previousCompleted,
    }

    try {
      setTogglingId(assignment.id)
      setError('')
      setAssignments((current) =>
        current.map((item) =>
          item.id === assignment.id ? optimisticAssignment : item
        )
      )

      const updated = await updateAssignment(assignment.id, {
        completed: optimisticAssignment.completed,
      })

      setAssignments((current) =>
        current.map((item) => (item.id === updated.id ? updated : item))
      )
    } catch (err) {
      const userId = await getUserId()
      if (!navigator.onLine && userId) {
        const rawQueue =
          window.localStorage.getItem(queueKey(userId))
        const queue = rawQueue
          ? (JSON.parse(rawQueue) as Array<
              | { type: 'toggle'; id: string; completed: boolean }
              | { type: 'delete'; id: string }
            >)
          : []
        queue.push({
          type: 'toggle',
          id: assignment.id,
          completed: optimisticAssignment.completed,
        })
        window.localStorage.setItem(
          queueKey(userId),
          JSON.stringify(queue)
        )
        setError('Updated offline. Changes will sync when you reconnect.')
      } else {
        setAssignments((current) =>
          current.map((item) =>
            item.id === assignment.id
              ? { ...item, completed: previousCompleted }
              : item
          )
        )
        setError(getErrorMessage(err, 'Unable to update assignment status.'))
      }
    } finally {
      setTogglingId(null)
    }
  }

  async function handleDelete(assignment: Assignment) {
    if (togglingId || deletingId) return

    const confirmed = await confirmDialog(
      `Delete the assignment "${assignment.title}"?`
    )

    if (!confirmed) return

    try {
      setDeletingId(assignment.id)
      setError('')
      setAssignments((current) =>
        current.filter((item) => item.id !== assignment.id)
      )

      await deleteAssignment(assignment.id)
    } catch (err) {
      const userId = await getUserId()
      if (!navigator.onLine && userId) {
        const rawQueue =
          window.localStorage.getItem(queueKey(userId))
        const queue = rawQueue
          ? (JSON.parse(rawQueue) as Array<
              | { type: 'toggle'; id: string; completed: boolean }
              | { type: 'delete'; id: string }
            >)
          : []
        queue.push({ type: 'delete', id: assignment.id })
        window.localStorage.setItem(
          queueKey(userId),
          JSON.stringify(queue)
        )
        setError('Deleted offline. Changes will sync when you reconnect.')
      } else {
        setAssignments((current) => {
          if (current.some((item) => item.id === assignment.id)) return current
          return [...current, assignment]
        })
        setError(getErrorMessage(err, 'Unable to delete assignment.'))
      }
    } finally {
      setDeletingId(null)
    }
  }

  function getSubjectName(id: string | null) {
    if (!id) return 'No subject'

    return (
      subjects.find((subject) => subject.id === id)?.name ??
      'Subject unavailable'
    )
  }

  const pendingCount = assignments.filter(
    (assignment) => !assignment.completed
  ).length

  const completedCount = assignments.length - pendingCount
  const overdueCount = assignments.filter(isOverdue).length

  const completionRate =
    assignments.length > 0
      ? Math.round((completedCount / assignments.length) * 100)
      : 0

  const query = search.trim().toLowerCase()

  const filteredAssignments = assignments.filter((assignment) => {
    if (filter === 'pending' && assignment.completed) return false
    if (filter === 'completed' && !assignment.completed) return false
    if (filter === 'overdue' && !isOverdue(assignment)) return false

    if (subjectFilter === 'none' && assignment.subject_id) return false

    if (
      subjectFilter &&
      subjectFilter !== 'none' &&
      assignment.subject_id !== subjectFilter
    ) {
      return false
    }

    if (
      query &&
      !`${assignment.title} ${assignment.description ?? ''}`
        .toLowerCase()
        .includes(query)
    ) {
      return false
    }

    return true
  })

  const groups = buildGroups(filteredAssignments).map((group) => ({
    ...group,
    items: sortAssignments(group.items, sortMode),
  }))
  const filtersActive =
    filter !== 'all' || query !== '' || subjectFilter !== ''

  function clearFilters() {
    setFilter('all')
    setSearch('')
    setSubjectFilter('')
  }

  async function handleToggleSubtask(subtask: AssignmentSubtask) {
    try {
      setError('')
      setSubtasks((current) =>
        current.map((item) =>
          item.id === subtask.id
            ? { ...item, completed: !item.completed }
            : item
        )
      )
      await updateAssignmentSubtask(subtask.id, {
        completed: !subtask.completed,
      })
    } catch (err) {
      setSubtasks((current) =>
        current.map((item) =>
          item.id === subtask.id
            ? { ...item, completed: subtask.completed }
            : item
        )
      )
      setError(getErrorMessage(err, 'Unable to update subtask.'))
    }
  }

  async function handleDeleteSubtask(subtask: AssignmentSubtask) {
    try {
      setError('')
      setSubtasks((current) =>
        current.filter((item) => item.id !== subtask.id)
      )
      await deleteAssignmentSubtask(subtask.id)
    } catch (err) {
      setSubtasks((current) => [...current, subtask])
      setError(getErrorMessage(err, 'Unable to delete subtask.'))
    }
  }

  const dueDays = dueDate ? daysFromToday(dueDate) : null

  const filterOptions: { value: AssignmentFilter; label: string; count: number }[] = [
    { value: 'all', label: 'All', count: assignments.length },
    { value: 'pending', label: 'Pending', count: pendingCount },
    { value: 'overdue', label: 'Overdue', count: overdueCount },
    { value: 'completed', label: 'Completed', count: completedCount },
  ]

  return (
    <main className="page-main assignments-page">
      <header className="page-header">
        <div>
          <p className="page-eyebrow">TASK MANAGEMENT</p>
          <h1>Assignments</h1>
          <p className="page-description">
            Organize your coursework and keep track of due dates.
          </p>
        </div>

        <div className="assignments-header-actions">
          {notificationStatus !== 'granted' && (
            <button
              type="button"
              className="secondary-button"
              onClick={() => void enableAssignmentReminders()}
            >
              Enable reminders
            </button>
          )}
          <button
            type="button"
            className="page-primary-button"
            onClick={openAddForm}
          >
            <span>+</span> Add assignment
          </button>
        </div>
      </header>

      <div className="page-main-scroll">
      {error && (
        <div className="page-error" role="alert">
          {error}
        </div>
      )}

      {loadError && !loading && (
        <div className="page-error assignments-load-error" role="alert">
          <span>{loadError}</span>
          <button type="button" onClick={handleRetryLoad}>
            Try again
          </button>
        </div>
      )}

      {pendingCount === 0 && completedCount === 0 && overdueCount === 0 ? (
        <p className="assignment-zero-summary">
          0 pending · 0 completed · 0 overdue
        </p>
      ) : (
        <section className="assignment-stat-grid" aria-label="Assignment summary">
          <StatCard
            label="Pending"
            value={pendingCount}
            detail="Still to do"
            tone="lavender"
          />
          <StatCard
            label="Completed"
            value={completedCount}
            detail="Finished tasks"
            tone="sage"
          />
          <StatCard
            label="Overdue"
            value={overdueCount}
            detail="Past the due date"
            tone="peach"
          />
        </section>
      )}

      {assignments.length > 0 && (
        <div className="assignment-progress">
          <div className="assignment-progress-copy">
            <div className="assignment-progress-text">
              <span>
                {completedCount} of {assignments.length} assignments completed
              </span>
              <strong>{completionRate}%</strong>
            </div>

            <div
              className="assignment-progress-bar"
              role="progressbar"
              aria-label="Assignment completion"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={completionRate}
            >
              <span style={{ width: `${completionRate}%` }} />
            </div>
          </div>

          <div className="assignment-progress-ring">
            <ProgressRing
              progress={completionRate / 100}
              label="done"
              valueText={`${completionRate}%`}
              size={76}
            />
          </div>
        </div>
      )}

      {showForm && (
        <section
          className="subject-form-card assignment-form-card"
          aria-busy={saving}
        >
          <div className="subject-form-header">
            <div>
              <p className="page-eyebrow">
                {editingAssignment ? 'EDIT ASSIGNMENT' : 'NEW ASSIGNMENT'}
              </p>
              <h2>
                {editingAssignment
                  ? 'Update assignment'
                  : 'Add an assignment'}
              </h2>
            </div>

            <button
              type="button"
              className="form-close-button"
              onClick={() => void closeForm()}
              aria-label="Close form"
            >
              ×
            </button>
          </div>

          <form className="subject-form" onSubmit={handleSubmit}>
            <div className="subject-form-grid assignment-form-grid">
              <div className="form-field form-field-wide">
                <label htmlFor="assignment-title">Assignment title</label>
                <input
                  id="assignment-title"
                  ref={titleInputRef}
                  autoFocus
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  placeholder="e.g. Database normalization report"
                  maxLength={MAX_TITLE_LENGTH}
                  disabled={saving}
                />
              </div>

              <div className="form-field">
                <label htmlFor="assignment-due-date">Due date (optional)</label>
                <input
                  id="assignment-due-date"
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                  disabled={saving}
                />

                <div className="assignment-quick-dates">
                  {[
                    { label: 'Today', offset: 0 },
                    { label: 'Tomorrow', offset: 1 },
                    { label: 'In a week', offset: 7 },
                  ].map((option) => (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() =>
                        setDueDate(dateKeyFromToday(option.offset))
                      }
                      disabled={saving}
                    >
                      {option.label}
                    </button>
                  ))}

                  {dueDate && (
                    <button
                      type="button"
                      onClick={() => setDueDate('')}
                      disabled={saving}
                    >
                      Clear
                    </button>
                  )}
                </div>

                {dueDays !== null &&
                  dueDays < 0 &&
                  !completed && (
                    <p className="assignment-date-hint">
                      This date has already passed, so the assignment will
                      show as overdue.
                    </p>
                  )}
              </div>

              <div className="form-field">
                <label htmlFor="assignment-subject">Subject (optional)</label>
                <select
                  id="assignment-subject"
                  value={subjectId}
                  onChange={(event) => setSubjectId(event.target.value)}
                  disabled={saving}
                >
                  <option value="">No subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                      {subject.code ? ` (${subject.code})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field form-field-wide">
                <label
                  className="assignment-completed-field"
                  htmlFor="assignment-completed"
                >
                  <input
                    id="assignment-completed"
                    type="checkbox"
                    checked={completed}
                    onChange={(event) => setCompleted(event.target.checked)}
                    disabled={saving}
                  />
                  <span>Mark as completed</span>
                </label>
              </div>

              <div className="form-field form-field-wide">
                <label htmlFor="assignment-description">
                  Description (optional)
                </label>
                <textarea
                  id="assignment-description"
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Add instructions, requirements, or notes..."
                  maxLength={MAX_DESCRIPTION_LENGTH}
                  disabled={saving}
                />
                <p className="assignment-date-hint">
                  {description.length}/{MAX_DESCRIPTION_LENGTH}
                </p>
              </div>

              <div className="form-field form-field-wide">
                <label htmlFor="assignment-subtask">Subtasks (optional)</label>
                <div className="assignment-subtask-inputs">
                  {subtaskDrafts.map((value, index) => (
                    <div className="assignment-subtask-input" key={index}>
                      <input
                        id={index === 0 ? 'assignment-subtask' : undefined}
                        type="text"
                        value={value}
                        placeholder={`Subtask ${index + 1}`}
                        onChange={(event) => {
                          const next = [...subtaskDrafts]
                          next[index] = event.target.value
                          setSubtaskDrafts(next)
                        }}
                        disabled={saving}
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setSubtaskDrafts((current) =>
                            current.filter((_, itemIndex) => itemIndex !== index)
                          )
                        }
                        disabled={saving}
                        aria-label={`Remove subtask ${index + 1}`}
                      >
                        ×
                      </button>
                    </div>
                  ))}
                  <button
                    type="button"
                    className="secondary-button"
                    onClick={() =>
                      setSubtaskDrafts((current) => [...current, ''])
                    }
                    disabled={saving}
                  >
                    + Add subtask
                  </button>
                </div>
              </div>
            </div>

            <div className="subject-form-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={() => void closeForm()}
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="submit"
                className="page-primary-button"
                disabled={saving}
              >
                {saving
                  ? 'Saving...'
                  : editingAssignment
                    ? 'Save changes'
                    : 'Add assignment'}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="assignments-section" aria-busy={loading}>
        <div className="assignments-toolbar">
          <div className="section-heading">
            <div>
              <h2>Your assignments</h2>
              <p>
                {loading
                  ? 'Loading your coursework...'
                  : `${filteredAssignments.length} ${
                      filteredAssignments.length === 1
                        ? 'assignment'
                        : 'assignments'
                    }`}
              </p>
            </div>
          </div>

          <div className="assignment-filters" aria-label="Filter assignments">
            {filterOptions.map((option) => (
              <button
                key={option.value}
                type="button"
                className={filter === option.value ? 'active' : ''}
                onClick={() => setFilter(option.value)}
                aria-pressed={filter === option.value}
              >
                {option.label} ({option.count})
              </button>
            ))}
          </div>

          {filteredAssignments.length > 0 && (
            <div className="assignment-export-actions" aria-label="Export assignments">
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  exportAssignmentsCsv(filteredAssignments, subjects)
                }
              >
                Export CSV
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() =>
                  void exportAssignmentsPdf(filteredAssignments, subjects)
                }
              >
                Export PDF
              </button>
            </div>
          )}
        </div>

        {!loading && assignments.length > 0 && (
          <div className="assignments-controls">
            <div className="form-field">
              <label htmlFor="assignments-search">Search</label>
              <input
                id="assignments-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search by title or description"
              />
            </div>

            <div className="form-field">
              <label htmlFor="assignments-subject-filter">Subject</label>
              <select
                id="assignments-subject-filter"
                value={subjectFilter}
                onChange={(event) => setSubjectFilter(event.target.value)}
              >
                <option value="">All subjects</option>
                <option value="none">No subject</option>
                {subjects.map((subject) => (
                  <option key={subject.id} value={subject.id}>
                    {subject.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label htmlFor="assignments-sort">Sort by</label>
              <select
                id="assignments-sort"
                value={sortMode}
                onChange={(event) =>
                  setSortMode(event.target.value as AssignmentSort)
                }
              >
                <option value="due-asc">Due date (soonest)</option>
                <option value="due-desc">Due date (latest)</option>
                <option value="title">Title (A-Z)</option>
                <option value="newest">Newest first</option>
              </select>
            </div>
          </div>
        )}

        {!loading &&
          assignments.length > 0 &&
          filteredAssignments.length > 0 && (
            <form
              className="assignment-quick-add"
              onSubmit={handleQuickAdd}
              aria-label="Quick add an assignment"
            >
              <div className="assignment-quick-field">
                <label htmlFor="quick-assignment-title">Assignment</label>
                <input
                  id="quick-assignment-title"
                  type="text"
                  value={quickTitle}
                  onChange={(event) => setQuickTitle(event.target.value)}
                  placeholder="What needs doing?"
                  maxLength={MAX_TITLE_LENGTH}
                  required
                  disabled={saving}
                />
              </div>
              <div className="assignment-quick-field">
                <label htmlFor="quick-assignment-subject">Subject</label>
                <select
                  id="quick-assignment-subject"
                  value={quickSubjectId}
                  onChange={(event) => setQuickSubjectId(event.target.value)}
                  disabled={saving}
                >
                  <option value="">No subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="assignment-quick-field">
                <label htmlFor="quick-assignment-date">Due date</label>
                <input
                  id="quick-assignment-date"
                  type="date"
                  value={quickDueDate}
                  onChange={(event) => setQuickDueDate(event.target.value)}
                  disabled={saving}
                />
              </div>
              <button
                type="submit"
                className="page-primary-button"
                disabled={saving}
              >
                {saving ? 'Adding…' : 'Add'}
              </button>
            </form>
          )}

        {loading ? (
          <div className="assignments-state-card">
            <div className="state-spinner" aria-hidden="true" />
            <p>Loading your assignments...</p>
          </div>
        ) : assignments.length === 0 ? (
          <EmptyState
            title="No assignments yet"
            description="Add an assignment to keep your coursework and deadlines organized."
            action={
              <button
                type="button"
                className="page-primary-button"
                onClick={openAddForm}
              >
                <span>+</span> Add your first assignment
              </button>
            }
          />
        ) : filteredAssignments.length === 0 ? (
          <EmptyState
            title="No matching assignments"
            description="Try a different search or filter."
            action={
              filtersActive ? (
                <button
                  type="button"
                  className="secondary-button"
                  onClick={clearFilters}
                >
                  Clear filters
                </button>
              ) : undefined
            }
          />
        ) : (
          groups.map((group) => (
            <div className="assignment-group" key={group.key}>
              <h3 className="assignment-group-title">
                {group.key === 'overdue' ? 'Past due' : group.label}{' '}
                <span>{group.items.length}</span>
              </h3>

              <div className="assignments-list">
                {group.items.map((assignment) => {
                  const days = getDays(assignment)
                  const overdue = isOverdue(assignment)
                  const assignmentSubtasks = subtasks.filter(
                    (subtask) => subtask.assignment_id === assignment.id
                  )
                  const completedSubtasks = assignmentSubtasks.filter(
                    (subtask) => subtask.completed
                  ).length
                  const subtaskProgress = assignmentSubtasks.length
                    ? Math.round(
                        (completedSubtasks / assignmentSubtasks.length) * 100
                      )
                    : 0
                  const subjectName = getSubjectName(assignment.subject_id)
                  const subjectHue = getSubjectHue(subjectName)
                  const soon =
                    !assignment.completed &&
                    days !== null &&
                    days >= 0 &&
                    days <= 2

                  return (
                    <article
                      key={assignment.id}
                      className={`assignment-card ${
                        assignment.completed ? 'assignment-completed' : ''
                      } ${overdue ? 'assignment-overdue-card' : ''}`}
                    >
                      <button
                        type="button"
                        className={`assignment-check ${
                          assignment.completed ? 'checked' : ''
                        }`}
                        onClick={() => handleToggleCompleted(assignment)}
                        disabled={togglingId === assignment.id}
                        aria-label={
                          assignment.completed
                            ? `Mark ${assignment.title} as pending`
                            : `Mark ${assignment.title} as completed`
                        }
                        aria-pressed={assignment.completed}
                      >
                        {assignment.completed ? '✓' : ''}
                      </button>

                      <div className="assignment-card-content">
                        <div className="assignment-card-heading">
                          <h3>{assignment.title}</h3>
                          <span
                            className={`assignment-due-label ${
                              overdue ? 'assignment-overdue' : ''
                            } ${soon ? 'assignment-soon' : ''} ${
                              assignment.completed
                                ? 'assignment-done-label'
                                : ''
                            }`}
                          >
                            {overdue ? 'Past due' : getDueLabel(assignment)}
                          </span>
                        </div>

                        <div className="assignment-card-meta">
                          <span
                            className="assignment-subject"
                            style={{
                              backgroundColor: `hsl(${subjectHue} 55% 88%)`,
                              color: '#292725',
                            }}
                          >
                            {subjectName}
                          </span>
                          <time
                            className="assignment-due-date"
                            dateTime={
                              assignment.due_date
                                ? toDateKey(assignment.due_date)
                                : undefined
                            }
                          >
                            {formatDueDate(assignment.due_date)}
                          </time>
                        </div>

                        {assignment.description && (
                          <p className="assignment-description">
                            {assignment.description}
                          </p>
                        )}

                        {assignmentSubtasks.length > 0 && (
                          <div className="assignment-subtask-block">
                            <div className="assignment-subtask-progress-label">
                              <span>Subtasks</span>
                              <strong>
                                {completedSubtasks} of {assignmentSubtasks.length} done
                              </strong>
                            </div>
                            <div
                              className="assignment-subtask-progress"
                              role="progressbar"
                              aria-label={`${assignment.title} subtask progress`}
                              aria-valuemin={0}
                              aria-valuemax={assignmentSubtasks.length}
                              aria-valuenow={completedSubtasks}
                            >
                              <span
                                style={{ width: `${subtaskProgress}%` }}
                              />
                            </div>
                            <div className="assignment-subtasks">
                              {assignmentSubtasks.map((subtask) => (
                                <div
                                  className="assignment-subtask"
                                  key={subtask.id}
                                >
                                  <button
                                    type="button"
                                    onClick={() => handleToggleSubtask(subtask)}
                                    aria-pressed={subtask.completed}
                                    aria-label={
                                      subtask.completed
                                        ? `Mark ${subtask.title} pending`
                                        : `Mark ${subtask.title} complete`
                                    }
                                    className={
                                      subtask.completed ? 'completed' : ''
                                    }
                                  >
                                    {subtask.completed ? '✓' : ''}
                                  </button>
                                  <span
                                    className={
                                      subtask.completed ? 'completed' : ''
                                    }
                                  >
                                    {subtask.title}
                                  </span>
                                  <button
                                    type="button"
                                    className="assignment-subtask-delete"
                                    onClick={() =>
                                      handleDeleteSubtask(subtask)
                                    }
                                    aria-label={`Delete subtask ${subtask.title}`}
                                  >
                                    ×
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        <div className="assignment-card-footer">
                          <div className="assignment-actions">
                            <button
                              type="button"
                              className={
                                assignment.completed
                                  ? 'reopen-action'
                                  : 'complete-action'
                              }
                              onClick={() => handleToggleCompleted(assignment)}
                              disabled={togglingId === assignment.id}
                            >
                              {togglingId === assignment.id
                                ? 'Updating...'
                                : assignment.completed
                                  ? '↺ Reopen'
                                  : '✓ Mark complete'}
                            </button>

                            <button
                              type="button"
                              onClick={() => openEditForm(assignment)}
                              aria-label={`Edit ${assignment.title}`}
                              disabled={
                                togglingId === assignment.id ||
                                deletingId === assignment.id
                              }
                            >
                              Edit
                            </button>

                            <button
                              type="button"
                              className="delete-action"
                              onClick={() => handleDelete(assignment)}
                              aria-label={`Delete ${assignment.title}`}
                              disabled={
                                deletingId === assignment.id ||
                                togglingId === assignment.id
                              }
                            >
                              {deletingId === assignment.id
                                ? 'Deleting...'
                                : 'Delete'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </div>
          ))
        )}
      </section>
      </div>
    </main>
  )
}

export default AssignmentsPage
