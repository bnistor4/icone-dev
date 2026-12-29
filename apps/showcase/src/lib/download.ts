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

export async function downloadSvgPng(svg: string, width: number, height: number, filename: string) {
  const url = URL.createObjectURL(svgBlob(svg))
  try {
    const picture = new Image()
    await new Promise<void>((resolve, reject) => {
      picture.onload = () => resolve()
      picture.onerror = () => reject(new Error('Unable to render SVG'))
      picture.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Canvas unavailable')
    ctx.drawImage(picture, 0, 0, width, height)
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('Unable to create PNG')), 'image/png')
    })
    downloadBlob(png, filename)
  } finally {
    URL.revokeObjectURL(url)
  }
}
