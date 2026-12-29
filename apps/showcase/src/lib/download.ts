export function downloadBlob(blob: Blob, filename: string) {
  const objectUrls = URL
  const url = objectUrls.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  try {
    link.click()
  } finally {
    link.remove()
    setTimeout(() => objectUrls.revokeObjectURL(url), 1000)
  }
}

export const svgBlob = (svg: string) => new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
