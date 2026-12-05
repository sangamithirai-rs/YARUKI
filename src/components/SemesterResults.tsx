import { computeGpa, formatGpa, type GradeBand } from '../lib/grading'
import {
  describeSemesterDates,
  sortSemesters,
  type Semester,
} from '../services/semesterService'
import '../semesters.css'

type SubjectLike = {
  id: string
  name: string
  credits: number | null
  semester_id?: string | null
}

type MarkLike = {
  subject_id: string
  marks_obtained: number
  max_marks: number
}

interface SemesterResultsProps {
  semesters: Semester[]
  subjects: SubjectLike[]
  marks: MarkLike[]
  bands: GradeBand[]
  maxPoints: number
}

function plural(count: number, word: string) {
  return `${count} ${word}${count === 1 ? '' : 's'}`
}

// GPA for each semester, and the cumulative GPA (CGPA) across all of them.
export default function SemesterResults({
  semesters,
  subjects,
  marks,
  bands,
  maxPoints,
}: SemesterResultsProps) {
  const groups = sortSemesters(semesters).map((semester) => ({
    key: semester.id,
    name: semester.name,
    dates: describeSemesterDates(semester),
    subjects: subjects.filter((subject) => subject.semester_id === semester.id),
  }))

  const loose = subjects.filter(
    (subject) =>
      !subject.semester_id ||
      !semesters.some((semester) => semester.id === subject.semester_id)
  )

  if (loose.length > 0) {
    groups.push({ key: 'none', name: 'No semester', dates: '', subjects: loose })
  }

  const rows = groups
    .map((group) => ({
      ...group,
      result: computeGpa(group.subjects, marks, bands),
    }))
    .filter((row) => row.subjects.length > 0)

  const overall = computeGpa(subjects, marks, bands)

  if (rows.length === 0) {
    return null
  }

  return (
    <section className="analytics-panel semester-results">
      <div className="analytics-panel-heading">
        <div>
          <p className="page-eyebrow">TERM BY TERM</p>
          <h2>Semester results</h2>
        </div>
      </div>

      <table className="semester-table">
        <thead>
          <tr>
            <th scope="col">Semester</th>
            <th scope="col">Subjects</th>
            <th scope="col">Credits</th>
            <th scope="col">GPA</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row">
                {row.name}
                {row.dates && <small>{row.dates}</small>}
              </th>
              <td>{row.subjects.length}</td>
              <td>{row.result.totalCredits || '—'}</td>
              <td>
                {row.result.gpa === null ? '—' : formatGpa(row.result.gpa)}
              </td>
            </tr>
          ))}
        </tbody>

        <tfoot>
          <tr>
            <th scope="row">Cumulative (CGPA)</th>
            <td>{subjects.length}</td>
            <td>{overall.totalCredits || '—'}</td>
            <td>{overall.gpa === null ? '—' : formatGpa(overall.gpa)}</td>
          </tr>
        </tfoot>
      </table>

      <p className="semester-note">
        GPA is out of {maxPoints} and weights each subject by its credits.
        Subjects without credits or marks are left out. This is an estimate and
        may differ from your official result.
      </p>
      <p className="semester-note">
        {plural(subjects.filter((s) => s.credits === null).length, 'subject')}{' '}
        without credits.
      </p>
    </section>
  )
}
