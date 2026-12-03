import { supabase } from '../lib/supabase'

const BUCKET_NAME = 'study-materials'

export const MAX_MATERIAL_SIZE_MB = 10

// A merged PDF is allowed to be larger than a single upload
export const MAX_MERGED_SIZE_MB = 50

export const ALLOWED_MATERIAL_EXTENSIONS = [
  'pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx',
  'txt', 'md', 'csv', 'png', 'jpg', 'jpeg', 'gif', 'webp',
]

// Returns an error message, or null if the file is acceptable.
export function validateMaterialFile(
  file: File,
  maxSizeMb: number = MAX_MATERIAL_SIZE_MB
): string | null {
  const extension = file.name.split('.').pop()?.toLowerCase() ?? ''

  if (!ALLOWED_MATERIAL_EXTENSIONS.includes(extension)) {
    return `This file type is not supported. Allowed: ${ALLOWED_MATERIAL_EXTENSIONS.join(', ')}.`
  }

  if (file.size === 0) {
    return 'This file is empty.'
  }

  if (file.size > maxSizeMb * 1024 * 1024) {
    return `This file is too large. The maximum size is ${maxSizeMb} MB.`
  }

  return null
}

export interface StudyMaterial {
  id: string
  user_id: string
  subject_id: string | null
  title: string
  file_name: string | null
  file_path: string | null
  file_type: string | null
  folder_id?: string | null
  created_at: string
}

export interface MaterialFolder {
  id: string
  user_id: string
  name: string
  created_at: string
}

// Get user's materials
export async function getMaterials(): Promise<StudyMaterial[]> {
  const { data, error } = await supabase
    .from('study_materials')
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    throw error
  }

  return data ?? []
}

// Upload a material
export async function uploadMaterial(
  file: File,
  title: string,
  subjectId?: string,
  folderId?: string,
  options?: { maxSizeMb?: number }
): Promise<StudyMaterial> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('User is not logged in')
  }

  const validationError = validateMaterialFile(file, options?.maxSizeMb)

  if (validationError) {
    throw new Error(validationError)
  }

  const fileExtension = file.name.split('.').pop() || 'file'

  const filePath =
    `${user.id}/${crypto.randomUUID()}.${fileExtension}`

  const { error: uploadError } = await supabase.storage
    .from(BUCKET_NAME)
    .upload(filePath, file, {
      contentType: file.type,
      upsert: false,
    })

  if (uploadError) {
    throw uploadError
  }

  const { data, error } = await supabase
    .from('study_materials')
    .insert({
      user_id: user.id,
      subject_id: subjectId || null,
      title,
      file_name: file.name,
      file_path: filePath,
      file_type: file.type,
      // only sent when a folder is chosen, so uploads work even before
      // the folders update has been run in Supabase
      ...(folderId ? { folder_id: folderId } : {}),
    })
    .select()
    .single()

  if (error) {
    // Remove uploaded file if database insert fails
    await supabase.storage
      .from(BUCKET_NAME)
      .remove([filePath])

    throw error
  }

  return data
}

// Get a temporary link (valid for one hour).
// Pass downloadName to make the browser save the file instead of showing it.
export async function getMaterialUrl(
  filePath: string,
  downloadName?: string
): Promise<string> {
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .createSignedUrl(
      filePath,
      3600,
      downloadName ? { download: downloadName } : undefined
    )

  if (error) {
    throw error
  }

  return data.signedUrl
}

// Delete a material.
// The database row goes first, so a failure never leaves a row that
// points to a missing file. A leftover file is harmless and is logged.
export async function deleteMaterial(
  id: string,
  filePath: string | null
): Promise<void> {
  const { error: databaseError } = await supabase
    .from('study_materials')
    .delete()
    .eq('id', id)

  if (databaseError) {
    throw databaseError
  }

  // An entry without a stored file has nothing to remove from storage
  if (!filePath) {
    return
  }

  const { error: fileError } = await supabase.storage
    .from(BUCKET_NAME)
    .remove([filePath])

  if (fileError) {
    console.error('Material deleted but file removal failed:', fileError)
  }
}

// Update a material's title and/or subject
export async function updateMaterial(
  id: string,
  updates: {
    title?: string
    subjectId?: string | null
    folderId?: string | null
  }
): Promise<StudyMaterial> {
  const databaseUpdates: {
    title?: string
    subject_id?: string | null
    folder_id?: string | null
  } = {}

  if (updates.title !== undefined) {
    databaseUpdates.title = updates.title
  }

  if (updates.subjectId !== undefined) {
    databaseUpdates.subject_id = updates.subjectId
  }

  if (updates.folderId !== undefined) {
    databaseUpdates.folder_id = updates.folderId
  }

  if (Object.keys(databaseUpdates).length === 0) {
    throw new Error('No material changes provided')
  }

  const { data, error } = await supabase
    .from('study_materials')
    .update(databaseUpdates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

// ---- Folders --------------------------------------------------------------

export async function getFolders(): Promise<MaterialFolder[]> {
  const { data, error } = await supabase
    .from('material_folders')
    .select('*')
    .order('name', { ascending: true })

  if (error) {
    throw error
  }

  return data ?? []
}

export async function createFolder(name: string): Promise<MaterialFolder> {
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    throw new Error('User is not logged in')
  }

  const { data, error } = await supabase
    .from('material_folders')
    .insert({ user_id: user.id, name })
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

export async function renameFolder(
  id: string,
  name: string
): Promise<MaterialFolder> {
  const { data, error } = await supabase
    .from('material_folders')
    .update({ name })
    .eq('id', id)
    .select()
    .single()

  if (error) {
    throw error
  }

  return data
}

// Deleting a folder keeps its files; they move back to "No folder".
export async function deleteFolder(id: string): Promise<void> {
  const { error } = await supabase
    .from('material_folders')
    .delete()
    .eq('id', id)

  if (error) {
    throw error
  }
}

// Reads a stored file back (used when merging PDFs). It goes through your
// signed-in session, so the same privacy rules as everything else apply.
export async function downloadMaterialFile(filePath: string): Promise<Blob> {
  const { data, error } = await supabase.storage
    .from(BUCKET_NAME)
    .download(filePath)

  if (error) {
    throw error
  }

  return data
}
