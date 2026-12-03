export type PdfInput = {
  // used in error messages, so use the material's title
  name: string
  data: ArrayBuffer
}

export type MergeResult = {
  bytes: Uint8Array
  pageCount: number
}

// Combines PDFs, in the order given, into one new PDF. It runs entirely in
// the browser. The PDF library is loaded only when this is first used, so it
// does not slow down the rest of the app.
export async function mergePdfs(
  inputs: PdfInput[],
  title?: string
): Promise<MergeResult> {
  if (inputs.length < 2) {
    throw new Error('Choose at least two PDFs to merge.')
  }

  const { PDFDocument } = await import('pdf-lib')

  const merged = await PDFDocument.create()

  for (const input of inputs) {
    let source

    try {
      source = await PDFDocument.load(input.data)
    } catch {
      // password-protected and damaged files both end up here
      throw new Error(
        `“${input.name}” could not be read. It may be password-protected or damaged.`
      )
    }

    const pages = await merged.copyPages(source, source.getPageIndices())

    pages.forEach((page) => merged.addPage(page))
  }

  if (title) {
    merged.setTitle(title)
  }

  merged.setCreator('YARUKI')
  merged.setProducer('YARUKI')

  const bytes = await merged.save()

  return { bytes, pageCount: merged.getPageCount() }
}
