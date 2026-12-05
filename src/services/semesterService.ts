import { supabase } from '../lib/supabase'
import { parseDay } from '../lib/dates'

export interface Semester {
  id: string
  user_id: string
  name: string
  start_date: string | null
  end_date: string | null
  created_at: string
}

// Oldest first: by start date when there is one, otherwise by when it was
// created. Semesters without a date come after dated ones.
export function sortSemesters(semesters: Semester[]): Semester[] {
  return [...semesters].sort((a, b) => {
    if (a.start_date && b.start_date) {
      const byDate = a.start_date.localeCompare(b.start_date)

      if (byDate !== 0) return byDate
    } else if (a.start_date) {
      return -1
    } else if (b.start_date) {
      return 1
    }

    return a.created_at.localeCompare(b.created_at)
  })
}

function monthYear(value: string): string {
  return parseDay(value).toLocaleDateString(undefined, {
    month: 'short',
    year: 'numeric',
  })
}

export function describeSemesterDates(semester: Semester): string {
  if (semester.start_date && semester.end_date) {
    return `${monthYear(semester.start_date)} – ${monthYear(semester.end_date)}`
  }

  if (semester.start_date) return `From ${monthYear(semester.start_date)}`
  if (semester.end_date) return `Until ${monthYear(semester.end_date)}`

  return ''
}

export async function getSemesters(): Promise<Semester[]> {
  const { data, error } = await supabase.from('semesters').select('*')

  if (error) {
    throw error
  }

  return sortSemesters(data ?? [])
}

export async function createSemester(
  name: string,
  startDate?: string,
  endDate?: string
): Promise<Semester> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('User is not logged in')
  }

  const { data, error } = await supabase
    .from('semesters')
    .insert({
      user_id: user.id,
      name,
      start_date: startDate || null,
      end_date: endDate || null,
    })
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function updateSemester(
  id: string,
  updates: {
    name?: string
    start_date?: string | null
    end_date?: string | null
  }
): Promise<Semester> {
  const { data, error } = await supabase
    .from('semesters')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

// Deleting a semester keeps its subjects; they move to "No semester".
export async function deleteSemester(id: string): Promise<void> {
  const { error } = await supabase.from('semesters').delete().eq('id', id)

  if (error) {
    throw error
  }
}
