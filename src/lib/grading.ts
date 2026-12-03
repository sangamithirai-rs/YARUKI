// Grading scales and GPA. Everything here is plain calculation, so it can be
// tested without the screen. The scale itself is chosen in Settings.

export type GradeBand = {
  min: number // lowest percentage that earns this grade (inclusive)
  grade: string
  points: number
}

export type ScaleId = 'india10' | 'us4' | 'custom'

export type GradingScale = {
  id: ScaleId
  name: string
  bands: GradeBand[] // highest first
}

export const MAX_BANDS = 15

// Anna University's published table (Regulation 2021). Older regulations
// used slightly different bands, and other colleges differ again, which is
// why the scale can be edited in Settings.
export const INDIA_10: GradingScale = {
  id: 'india10',
  name: '10-point scale (Anna University, Regulation 2021)',
  bands: [
    { min: 91, grade: 'O', points: 10 },
    { min: 81, grade: 'A+', points: 9 },
    { min: 71, grade: 'A', points: 8 },
    { min: 61, grade: 'B+', points: 7 },
    { min: 56, grade: 'B', points: 6 },
    { min: 50, grade: 'C', points: 5 },
    { min: 0, grade: 'RA', points: 0 },
  ],
}

export const US_4: GradingScale = {
  id: 'us4',
  name: '4.0 scale (A to F)',
  bands: [
    { min: 90, grade: 'A', points: 4 },
    { min: 80, grade: 'B', points: 3 },
    { min: 70, grade: 'C', points: 2 },
    { min: 60, grade: 'D', points: 1 },
    { min: 0, grade: 'F', points: 0 },
  ],
}

export const PRESET_SCALES: Record<'india10' | 'us4', GradingScale> = {
  india10: INDIA_10,
  us4: US_4,
}

// Until someone chooses, guess from the device's language: Indian English
// gets the 10-point scale, everything else the 4.0 scale. The active scale
// is always named on screen, so this is never hidden.
export function defaultScaleId(): 'india10' | 'us4' {
  const language =
    typeof navigator === 'undefined' ? '' : (navigator.language ?? '')

  return /-IN$/i.test(language) ? 'india10' : 'us4'
}

export function sortBands(bands: GradeBand[]): GradeBand[] {
  return [...bands].sort((a, b) => b.min - a.min)
}

// Returns a problem description, or null when the bands are usable.
export function validateBands(bands: GradeBand[]): string | null {
  if (bands.length < 2) {
    return 'Add at least two grades.'
  }

  if (bands.length > MAX_BANDS) {
    return `Use at most ${MAX_BANDS} grades.`
  }

  const mins = new Set<number>()

  for (const band of bands) {
    const label = band.grade.trim()

    if (!label || label.length > 4) {
      return 'Every grade needs a name of 1 to 4 characters, such as A+.'
    }

    if (!Number.isFinite(band.min) || band.min < 0 || band.min > 100) {
      return 'The lowest mark for a grade must be between 0 and 100.'
    }

    if (!Number.isFinite(band.points) || band.points < 0 || band.points > 100) {
      return 'Grade points must be a number between 0 and 100.'
    }

    if (mins.has(band.min)) {
      return `Two grades start at ${band.min}%. Each grade needs its own starting mark.`
    }

    mins.add(band.min)
  }

  if (!mins.has(0)) {
    return 'The lowest grade must start at 0%, so every mark gets a grade.'
  }

  return null
}

export function resolveScale(
  id: ScaleId | null,
  customBands: GradeBand[]
): GradingScale {
  if (id === 'custom' && validateBands(customBands) === null) {
    return {
      id: 'custom',
      name: 'Custom scale',
      bands: sortBands(customBands),
    }
  }

  if (id === 'india10' || id === 'us4') {
    return PRESET_SCALES[id]
  }

  return PRESET_SCALES[defaultScaleId()]
}

export function scaleMaxPoints(scale: GradingScale): number {
  return Math.max(...scale.bands.map((band) => band.points))
}

// Rounded to 2 decimals first, so 90.999 counts as 91.
export function gradeFor(percent: number, bands: GradeBand[]): GradeBand {
  const sorted = sortBands(bands)
  const value = Math.round(percent * 100) / 100

  return (
    sorted.find((band) => value >= band.min) ?? sorted[sorted.length - 1]
  )
}

export function formatGpa(value: number): string {
  return value.toFixed(2)
}

type SubjectLike = { id: string; name: string; credits: number | null }

type MarkLike = {
  subject_id: string
  marks_obtained: number
  max_marks: number
}

export type SubjectGrade = {
  subjectId: string
  name: string
  credits: number | null
  percent: number
  band: GradeBand
}

// GPA = sum(grade points x credits) / sum(credits).
// A subject's percentage is all of its marks added up, so a 50-mark test
// counts for more than a 10-mark quiz. Subjects without credits still get a
// grade but cannot be part of the GPA.
export function computeGpa(
  subjects: SubjectLike[],
  marks: MarkLike[],
  bands: GradeBand[]
) {
  const graded: SubjectGrade[] = []
  const noMarks: string[] = []

  for (const subject of subjects) {
    const own = marks.filter(
      (mark) =>
        mark.subject_id === subject.id &&
        mark.max_marks > 0 &&
        mark.marks_obtained >= 0
    )

    const maximum = own.reduce((sum, mark) => sum + mark.max_marks, 0)

    if (maximum === 0) {
      noMarks.push(subject.name)
      continue
    }

    const obtained = own.reduce((sum, mark) => sum + mark.marks_obtained, 0)
    const percent = (obtained / maximum) * 100

    graded.push({
      subjectId: subject.id,
      name: subject.name,
      credits: subject.credits,
      percent,
      band: gradeFor(percent, bands),
    })
  }

  const counted = graded.filter(
    (item) => item.credits !== null && item.credits > 0
  )

  const totalCredits = counted.reduce(
    (sum, item) => sum + (item.credits as number),
    0
  )

  const gpa =
    totalCredits > 0
      ? counted.reduce(
          (sum, item) => sum + item.band.points * (item.credits as number),
          0
        ) / totalCredits
      : null

  return {
    gpa,
    graded,
    counted,
    totalCredits,
    missingCredits: graded
      .filter((item) => !counted.includes(item))
      .map((item) => item.name),
    noMarks,
  }
}
