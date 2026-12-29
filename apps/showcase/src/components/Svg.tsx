import { useLayoutEffect, useRef } from 'react'

/** Cropped viewBox of each drawing, keyed by its markup inside the root tag, which size and colour leave alone */
const crops = new Map<string, string>()
const pending = new Map<Element, string>()

const drawing = (svg: string) => svg.slice(svg.indexOf('>') + 1)

function inkViewBox(svg: SVGSVGElement) {
  const { x, y, width, height } = svg.getBBox?.() ?? { x: 0, y: 0, width: 0, height: 0 }
  const left = Math.max(x, 0)
  const top = Math.max(y, 0)
  const right = Math.min(x + width, 24)
  const bottom = Math.min(y + height, 24)
  if (right > left && bottom > top) return `${left} ${top} ${right - left} ${bottom - top}`
}

/** Reads every box before writing any, so that the batch costs one layout */
function measure(hosts: Element[]) {
  const measured = hosts.map((host) => {
    const root = host.querySelector('svg')
    return { host, root, viewBox: root && inkViewBox(root) }
  })
  for (const { host, root, viewBox } of measured) {
    if (!root || !viewBox) continue
    crops.set(pending.get(host)!, viewBox)
    root.setAttribute('viewBox', viewBox)
    pending.delete(host)
    observer?.unobserve(host)
  }
}

let observer: IntersectionObserver | undefined

/** Fits the viewBox to the drawing, so that the empty bands around a wide logo take no room */
function cropToInk(host: Element, svg: string) {
  const key = drawing(svg)
  const viewBox = crops.get(key)
  if (viewBox) {
    host.querySelector('svg')?.setAttribute('viewBox', viewBox)
    return
  }
  pending.set(host, key)
  if (typeof IntersectionObserver === 'undefined') {
    measure([host])
    return
  }
  // Waits until the logo is on screen: offscreen cards and a dialog not open yet have no boxes to measure
  observer ??= new IntersectionObserver(
    (entries) => measure(entries.filter((entry) => entry.isIntersecting && pending.has(entry.target)).map((entry) => entry.target)),
    { rootMargin: '200px' },
  )
  observer.observe(host)
  return () => {
    pending.delete(host)
    observer?.unobserve(host)
  }
}

/** Renders a trusted SVG string shipped by one of the @italia-svg packages */
export function Svg({ svg, className, crop = false }: { svg: string; className?: string; crop?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)

  // After every render, because React may write the markup again
  useLayoutEffect(() => {
    if (crop && ref.current) return cropToInk(ref.current, svg)
  })

  return <span ref={ref} className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}
