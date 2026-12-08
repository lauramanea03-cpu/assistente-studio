// Estrae il testo da un PDF, pagina per pagina (caricato solo quando serve).
export async function pdfText(blob: Blob, maxChars = 60000, maxPages = 120): Promise<string> {
  const pdfjs = await import('pdfjs-dist')
  const worker = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default
  pdfjs.GlobalWorkerOptions.workerSrc = worker
  const pdf = await pdfjs.getDocument({ data: await blob.arrayBuffer() }).promise
  let text = ''
  for (let p = 1; p <= Math.min(pdf.numPages, maxPages) && text.length < maxChars; p++) {
    const c = await (await pdf.getPage(p)).getTextContent()
    text += `\n[pag. ${p}] ` + c.items.map((x) => ('str' in x ? x.str : '')).join(' ')
  }
  return text.slice(0, maxChars)
}
