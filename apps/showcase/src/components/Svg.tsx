import { useLayoutEffect, useRef } from 'react'

/** Fits the viewBox to the drawing, so that the empty bands around a wide logo take no room */
function cropToInk(svg: SVGSVGElement) {
  const { x, y, width, height } = svg.getBBox?.() ?? { x: 0, y: 0, width: 0, height: 0 }
  const left = Math.max(x, 0)
  const top = Math.max(y, 0)
  const right = Math.min(x + width, 24)
  const bottom = Math.min(y + height, 24)
  if (right > left && bottom > top) svg.setAttribute('viewBox', `${left} ${top} ${right - left} ${bottom - top}`)
}

/** Renders a trusted SVG string shipped by one of the @italia-svg packages */
export function Svg({ svg, className, crop = false }: { svg: string; className?: string; crop?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null)

  // After every render, because React may write the markup again
  useLayoutEffect(() => {
    const root = crop ? ref.current?.querySelector('svg') : null
    if (root) cropToInk(root)
  })

  return <span ref={ref} className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}
