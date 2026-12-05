import { useState, type FormEvent } from 'react'
import {
  createSemester,
  deleteSemester,
  sortSemesters,
  describeSemesterDates,
  updateSemester,
  type Semester,
} from '../services/semesterService'
import { confirmDialog } from '../lib/confirm'
import { getErrorMessage } from '../lib/errors'
import '../semesters.css'

const MAX_NAME_LENGTH = 60

type Editor = {
  mode: 'create' | 'edit'
  name: string
  start: string
  end: string
}

interface SemesterBarProps {
  semesters: Semester[]
  // The ids of each subject's semester ('' when it has none)
  subjectSemesterIds: string[]
  active: string // 'all' | 'none' | a semester id
  onActiveChange: (value: string) => void
  onSemestersChange: (semesters: Semester[]) => void
  onSemesterDeleted: (id: string) => void
}

// Chips for choosing a semester, plus creating, editing and deleting them.
export default function SemesterBar({
  semesters,
  subjectSemesterIds,
  active,
  onActiveChange,
  onSemestersChange,
  onSemesterDeleted,
}: SemesterBarProps) {
  const [editor, setEditor] = useState<Editor | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const countFor = (id: string) =>
    subjectSemesterIds.filter((item) => item === id).length

  const activeSemester = semesters.find((semester) => semester.id === active)

  function openCreate() {
    setError('')
    setEditor({ mode: 'create', name: '', start: '', end: '' })
  }

  function openEdit(semester: Semester) {
    setError('')
    setEditor({
      mode: 'edit',
      name: semester.name,
      start: semester.start_date ?? '',
      end: semester.end_date ?? '',
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!editor) return

    const name = editor.name.trim()
    const editingId = editor.mode === 'edit' ? activeSemester?.id : undefined

    if (!name) {
      setError('Please give the semester a name.')
      return
    }

    if (name.length > MAX_NAME_LENGTH) {
      setError(`Semester names can be up to ${MAX_NAME_LENGTH} characters.`)
      return
    }

    if (
      semesters.some(
        (semester) =>
          semester.id !== editingId &&
          semester.name.toLowerCase() === name.toLowerCase()
      )
    ) {
      setError(`You already have a semester called “${name}”.`)
      return
    }

    if (editor.start && editor.end && editor.end < editor.start) {
      setError('The end date cannot be before the start date.')
      return
    }

    try {
      setBusy(true)
      setError('')

      if (editor.mode === 'create') {
        const created = await createSemester(name, editor.start, editor.end)

        onSemestersChange(sortSemesters([...semesters, created]))
        onActiveChange(created.id)
      } else if (editingId) {
        const updated = await updateSemester(editingId, {
          name,
          start_date: editor.start || null,
          end_date: editor.end || null,
        })

        onSemestersChange(
          sortSemesters(
            semesters.map((semester) =>
              semester.id === updated.id ? updated : semester
            )
          )
        )
      }

      setEditor(null)
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save the semester.'))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    if (!activeSemester) return

    const count = countFor(activeSemester.id)

    const confirmed = await confirmDialog(
      count > 0
        ? `Delete the semester “${activeSemester.name}”? Its ${count} ${
            count === 1 ? 'subject is' : 'subjects are'
          } kept and moved to “No semester”.`
        : `Delete the empty semester “${activeSemester.name}”?`
    )

    if (!confirmed) return

    try {
      setBusy(true)
      setError('')

      await deleteSemester(activeSemester.id)

      onSemestersChange(
        semesters.filter((semester) => semester.id !== activeSemester.id)
      )
      onSemesterDeleted(activeSemester.id)
      onActiveChange('all')
      setEditor(null)
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to delete the semester.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="semester-bar">
      <div className="semester-chips" role="group" aria-label="Semesters">
        <button
          type="button"
          className={active === 'all' ? 'active' : ''}
          onClick={() => onActiveChange('all')}
        >
          All ({subjectSemesterIds.length})
        </button>

        {semesters.map((semester) => (
          <button
            type="button"
            key={semester.id}
            className={active === semester.id ? 'active' : ''}
            onClick={() => onActiveChange(semester.id)}
          >
            {semester.name} ({countFor(semester.id)})
          </button>
        ))}

        {countFor('') > 0 && semesters.length > 0 && (
          <button
            type="button"
            className={active === 'none' ? 'active' : ''}
            onClick={() => onActiveChange('none')}
          >
            No semester ({countFor('')})
          </button>
        )}

        <button
          type="button"
          className="semester-add"
          onClick={openCreate}
          disabled={busy}
        >
          ＋ New semester
        </button>
      </div>

      {activeSemester && !editor && (
        <div className="semester-details">
          {describeSemesterDates(activeSemester) && (
            <span>{describeSemesterDates(activeSemester)}</span>
          )}

          <button
            type="button"
            className="secondary-button"
            onClick={() => openEdit(activeSemester)}
            disabled={busy}
          >
            Edit semester
          </button>

          <button
            type="button"
            className="secondary-button semester-delete"
            onClick={handleDelete}
            disabled={busy}
          >
            Delete semester
          </button>
        </div>
      )}

      {editor && (
        <form className="semester-editor" onSubmit={handleSubmit}>
          <div className="form-field">
            <label htmlFor="semester-name">Semester name</label>
            <input
              id="semester-name"
              type="text"
              value={editor.name}
              onChange={(event) =>
                setEditor({ ...editor, name: event.target.value })
              }
              placeholder="e.g. Semester 3"
              maxLength={MAX_NAME_LENGTH}
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="semester-start">Starts (optional)</label>
            <input
              id="semester-start"
              type="date"
              value={editor.start}
              onChange={(event) =>
                setEditor({ ...editor, start: event.target.value })
              }
            />
          </div>

          <div className="form-field">
            <label htmlFor="semester-end">Ends (optional)</label>
            <input
              id="semester-end"
              type="date"
              value={editor.end}
              onChange={(event) =>
                setEditor({ ...editor, end: event.target.value })
              }
            />
          </div>

          <div className="semester-editor-actions">
            <button
              type="submit"
              className="page-primary-button"
              disabled={busy}
            >
              {editor.mode === 'create' ? 'Create semester' : 'Save changes'}
            </button>

            <button
              type="button"
              className="secondary-button"
              onClick={() => setEditor(null)}
              disabled={busy}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {error && <p className="page-error">{error}</p>}
    </div>
  )
}
