/** Renders a trusted SVG string shipped by one of the @italia-svg packages */
export function Svg({ svg, className }: { svg: string; className?: string }) {
  return <span className={className} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}
