import { getSubjects } from './subjectService'
import { getAllMarks } from './markService'
import { getExams } from './examService'
import { getAssignments } from './assignmentService'
import { getStudySessions } from './SessionService'
import { getStudyPlans } from './studyPlanService'
import { getMaterials, getFolders } from './materialService'
import { getSemesters } from './semesterService'
import type { Assignment } from './assignmentService'
import type { Subject } from '../types/database'
import { formatDueDate } from '../lib/assignmentUtils'

// Everything stored for the signed-in user, ready to save as a JSON file.
// Uploaded files themselves are not included, only their details.
export async function collectUserData() {
  const results = await Promise.allSettled([
    getSubjects(),
    getAllMarks(),
    getExams(),
    getAssignments(),
    getStudySessions(),
    getStudyPlans(),
    getMaterials(),
    getFolders(),
    getSemesters(),
  ])

  const names = [
    'subjects',
    'marks',
    'exams',
    'assignments',
    'studySessions',
    'studyPlans',
    'materials',
    'materialFolders',
    'semesters',
  ] as const

  const data: Record<string, unknown[]> = {}
  const unavailable: string[] = []

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      data[names[index]] = result.value
    } else {
      unavailable.push(names[index])
    }
  })

  // The folders and semesters tables only exist once their optional updates
  // have been run, so a missing one is normal and not worth mentioning.
  const missing = unavailable.filter(
    (name) => name !== 'materialFolders' && name !== 'semesters'
  )

  if (missing.length > 0) {
    throw new Error(`Could not read your ${missing.join(', ')}. Nothing was exported.`)
  }

  const count = Object.values(data).reduce(
    (total, rows) => total + rows.length,
    0
  )

  return {
    exportedAt: new Date().toISOString(),
    app: 'YARUKI',
    itemCount: count,
    data,
  }
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  URL.revokeObjectURL(url)
}

function csvCell(value: unknown): string {
  const text = value == null ? '' : String(value)
  return `"${text.replace(/"/g, '""')}"`
}

export function exportAssignmentsCsv(
  assignments: Assignment[],
  subjects: Subject[]
) {
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]))
  const rows = [
    ['Title', 'Subject', 'Due date', 'Status', 'Description'],
    ...assignments.map((assignment) => [
      assignment.title,
      assignment.subject_id ? subjectNames.get(assignment.subject_id) ?? 'Subject unavailable' : 'No subject',
      formatDueDate(assignment.due_date),
      assignment.completed ? 'Completed' : 'Pending',
      assignment.description ?? '',
    ]),
  ]

  const csv = rows.map((row) => row.map(csvCell).join(',')).join('\r\n')
  downloadBlob(
    new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }),
    'yaruki-assignments.csv'
  )
}

export async function exportAssignmentsPdf(
  assignments: Assignment[],
  subjects: Subject[]
) {
  const { PDFDocument, StandardFonts, rgb } = await import('pdf-lib')
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const subjectNames = new Map(subjects.map((subject) => [subject.id, subject.name]))

  let page = pdf.addPage([595, 842])
  let y = 790
  page.drawText('YARUKI - Assignments', {
    x: 40,
    y,
    size: 20,
    font: bold,
    color: rgb(0.1, 0.1, 0.1),
  })
  y -= 32

  for (const assignment of assignments) {
    if (y < 80) {
      page = pdf.addPage([595, 842])
      y = 790
    }

    const subject = assignment.subject_id
      ? subjectNames.get(assignment.subject_id) ?? 'Subject unavailable'
      : 'No subject'
    const status = assignment.completed ? 'Completed' : 'Pending'

    page.drawText(assignment.title.slice(0, 90), {
      x: 40,
      y,
      size: 12,
      font: bold,
    })
    y -= 18
    page.drawText(`${subject} | ${formatDueDate(assignment.due_date)} | ${status}`, {
      x: 40,
      y,
      size: 10,
      font,
      color: rgb(0.35, 0.35, 0.35),
    })
    y -= 28
  }

  const bytes = await pdf.save()
  const pdfBuffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer
  downloadBlob(
    new Blob([pdfBuffer], { type: 'application/pdf' }),
    'yaruki-assignments.pdf'
  )
}
