import { useEffect, useState } from 'react'
import {
  MAX_MERGED_SIZE_MB,
  deleteMaterial,
  downloadMaterialFile,
  uploadMaterial,
  type MaterialFolder,
  type StudyMaterial,
} from '../services/materialService'
import type { Subject } from '../types/database'
import { mergePdfs } from '../lib/pdfMerge'
import { getErrorMessage } from '../lib/errors'
import '../mergePdf.css'

const MAX_TITLE_LENGTH = 120

interface MergePdfDialogProps {
  // The PDFs to merge, in the order they were chosen
  materials: StudyMaterial[]
  subjects: Subject[]
  folders: MaterialFolder[]
  defaultFolderId: string
  onClose: () => void
  // `removed` are the ids of originals that were deleted after saving, and
  // `failed` the titles of any that could not be
  onSaved: (
    material: StudyMaterial,
    outcome: { removed: string[]; failed: string[] }
  ) => void
}

type Phase = 'ready' | 'merging' | 'done'

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`

  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function safeFileName(title: string): string {
  const cleaned = title.replace(/[\\/:*?"<>|]/g, '').trim()

  return `${cleaned || 'Merged PDF'}.pdf`
}

export default function MergePdfDialog({
  materials,
  subjects,
  folders,
  defaultFolderId,
  onClose,
  onSaved,
}: MergePdfDialogProps) {
  const [items, setItems] = useState(materials)

  // The result goes into the folder you are looking at. If you are not in a
  // folder but all chosen PDFs share one, it goes there.
  const [initialFolderId] = useState(() => {
    if (defaultFolderId) return defaultFolderId

    const ids = new Set(materials.map((material) => material.folder_id ?? ''))

    return ids.size === 1 ? [...ids][0] : ''
  })

  const [title, setTitle] = useState(() => {
    const folder = folders.find((item) => item.id === initialFolderId)

    return folder ? `${folder.name} (merged)` : 'Merged PDF'
  })

  // If every chosen PDF belongs to the same subject, use it for the result
  const [subjectId, setSubjectId] = useState(() => {
    const ids = new Set(materials.map((material) => material.subject_id ?? ''))

    return ids.size === 1 ? [...ids][0] : ''
  })

  const [folderId, setFolderId] = useState(initialFolderId)
  const [phase, setPhase] = useState<Phase>('ready')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  // The PDFs that actually went into the merged file (not any left out)
  const [mergedItems, setMergedItems] = useState<StudyMaterial[]>([])
  // After merging you rarely want the separate pieces as well
  const [removeOriginals, setRemoveOriginals] = useState(true)
  const [result, setResult] = useState<{ blob: Blob; pages: number } | null>(
    null
  )

  const busy = phase === 'merging' || saving

  useEffect(() => {
    const previousOverflow = document.body.style.overflow

    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = previousOverflow
    }
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) {
        onClose()
      }
    }

    document.addEventListener('keydown', handleKeyDown)

    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [busy, onClose])

  function move(index: number, direction: -1 | 1) {
    setItems((current) => {
      const target = index + direction

      if (target < 0 || target >= current.length) return current

      const next = [...current]

      ;[next[index], next[target]] = [next[target], next[index]]

      return next
    })
  }

  function removeAt(index: number) {
    setItems((current) => current.filter((_, i) => i !== index))
  }

  async function handleMerge() {
    setError('')

    const cleanTitle = title.trim()

    if (!cleanTitle) {
      setError('Please give the merged PDF a title.')
      return
    }

    if (items.length < 2) {
      setError('Keep at least two PDFs to merge.')
      return
    }

    try {
      setPhase('merging')

      const inputs = []

      for (let index = 0; index < items.length; index += 1) {
        const material = items[index]

        setProgress(`Reading ${index + 1} of ${items.length}…`)

        const blob = await downloadMaterialFile(material.file_path as string)

        inputs.push({ name: material.title, data: await blob.arrayBuffer() })
      }

      setProgress('Combining pages…')

      const merged = await mergePdfs(inputs, cleanTitle)

      setMergedItems(items)
      setResult({
        blob: new Blob([new Uint8Array(merged.bytes)], {
          type: 'application/pdf',
        }),
        pages: merged.pageCount,
      })
      setPhase('done')
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to merge these PDFs.'))
      setPhase('ready')
    } finally {
      setProgress('')
    }
  }

  function handleDownload() {
    if (!result) return

    const url = URL.createObjectURL(result.blob)
    const link = document.createElement('a')

    link.href = url
    link.download = safeFileName(title)
    document.body.appendChild(link)
    link.click()
    link.remove()

    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  async function handleSave() {
    if (!result) return

    try {
      setSaving(true)
      setError('')

      const file = new File([result.blob], safeFileName(title), {
        type: 'application/pdf',
      })

      const created = await uploadMaterial(
        file,
        title.trim(),
        subjectId || undefined,
        folderId || undefined,
        { maxSizeMb: MAX_MERGED_SIZE_MB }
      )

      // Originals are only touched once the merged file is safely saved
      const removed: string[] = []
      const failed: string[] = []

      if (removeOriginals) {
        for (const original of mergedItems) {
          try {
            await deleteMaterial(original.id, original.file_path)
            removed.push(original.id)
          } catch (err) {
            console.error('Unable to remove an original PDF:', err)
            failed.push(original.title)
          }
        }
      }

      onSaved(created, { removed, failed })
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to save the merged PDF.'))
    } finally {
      setSaving(false)
    }
  }

  const tooLarge = result !== null && result.blob.size > MAX_MERGED_SIZE_MB * 1024 * 1024

  return (
    <div
      className="merge-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) {
          onClose()
        }
      }}
    >
      <div
        className="merge-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="merge-title"
      >
        <h2 id="merge-title">Merge PDFs into one</h2>

        {phase === 'done' && result ? (
          <>
            <p className="merge-success" role="status">
              Done: {result.pages} {result.pages === 1 ? 'page' : 'pages'},{' '}
              {formatBytes(result.blob.size)}.
            </p>

            {tooLarge && (
              <p className="page-error">
                This file is larger than {MAX_MERGED_SIZE_MB} MB, so it cannot
                be saved to your library. You can still download it.
              </p>
            )}

            <label className="merge-remove">
              <input
                type="checkbox"
                checked={removeOriginals}
                onChange={(event) => setRemoveOriginals(event.target.checked)}
                disabled={saving || tooLarge}
              />

              <span>
                Remove the {mergedItems.length} original PDFs after saving
                <small>
                  Their pages are inside the merged file. Downloading never
                  removes anything.
                </small>
              </span>
            </label>

            {error && <p className="page-error">{error}</p>}

            <div className="merge-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
                disabled={saving}
              >
                Close
              </button>

              <button
                type="button"
                className="secondary-button"
                onClick={handleDownload}
                disabled={saving}
              >
                Download
              </button>

              <button
                type="button"
                className="page-primary-button"
                onClick={handleSave}
                disabled={saving || tooLarge}
              >
                {saving
                  ? 'Saving…'
                  : removeOriginals
                    ? 'Save and remove originals'
                    : 'Save to library'}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="merge-intro">
              The PDFs are joined in this order. Use the arrows to change it.
            </p>

            <ol className="merge-list">
              {items.map((material, index) => (
                <li key={material.id}>
                  <span className="merge-position">{index + 1}</span>

                  <span className="merge-name">{material.title}</span>

                  <span className="merge-controls">
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      disabled={busy || index === 0}
                      aria-label={`Move ${material.title} up`}
                    >
                      ↑
                    </button>

                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      disabled={busy || index === items.length - 1}
                      aria-label={`Move ${material.title} down`}
                    >
                      ↓
                    </button>

                    <button
                      type="button"
                      onClick={() => removeAt(index)}
                      disabled={busy || items.length <= 2}
                      aria-label={`Leave ${material.title} out`}
                      title={
                        items.length <= 2
                          ? 'You need at least two PDFs'
                          : undefined
                      }
                    >
                      ×
                    </button>
                  </span>
                </li>
              ))}
            </ol>

            <div className="merge-fields">
              <div className="form-field">
                <label htmlFor="merge-title-input">Title of the new PDF</label>
                <input
                  id="merge-title-input"
                  type="text"
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                  maxLength={MAX_TITLE_LENGTH}
                  disabled={busy}
                  autoFocus
                />
              </div>

              <div className="form-field">
                <label htmlFor="merge-subject">Subject</label>
                <select
                  id="merge-subject"
                  value={subjectId}
                  onChange={(event) => setSubjectId(event.target.value)}
                  disabled={busy}
                >
                  <option value="">No subject</option>
                  {subjects.map((subject) => (
                    <option key={subject.id} value={subject.id}>
                      {subject.name}
                    </option>
                  ))}
                </select>
              </div>

              {folders.length > 0 && (
                <div className="form-field">
                  <label htmlFor="merge-folder">Save in folder</label>
                  <select
                    id="merge-folder"
                    value={folderId}
                    onChange={(event) => setFolderId(event.target.value)}
                    disabled={busy}
                  >
                    <option value="">No folder</option>
                    {folders.map((folder) => (
                      <option key={folder.id} value={folder.id}>
                        {folder.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <p className="merge-note">
              Your original files stay as they are. Merging happens in your
              browser.
            </p>

            {error && <p className="page-error">{error}</p>}

            <div className="merge-actions">
              <button
                type="button"
                className="secondary-button"
                onClick={onClose}
                disabled={busy}
              >
                Cancel
              </button>

              <button
                type="button"
                className="page-primary-button"
                onClick={handleMerge}
                disabled={busy || items.length < 2}
              >
                {phase === 'merging' ? progress || 'Merging…' : 'Merge PDFs'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
