import type { CSSProperties } from 'react'

export interface Feedback {
  message: string
  id: number
}

const burst = [[-90, -34], [-60, -48], [-20, -54], [24, -54], [60, -47], [94, -34], [-106, -15], [104, -12]]

export function Toast({ feedback, inline = false }: { feedback: Feedback | null; inline?: boolean }) {
  const copied = feedback?.message.startsWith('Copiato') ?? false
  return (
    <div className="toast-region" role={!inline || feedback ? 'status' : undefined} aria-live="polite" aria-atomic="true">
      {feedback && <span className="toast" key={feedback.id} data-copied={copied}>
        {copied && <span className="toast-decoration" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
            <path d="m3 8 3 3 7-7" pathLength="100" />
          </svg>
          {burst.map(([x, y], index) => <i key={index} style={{ '--tx': `${x}px`, '--ty': `${y}px` } as CSSProperties} />)}
        </span>}
        {feedback.message}
      </span>}
    </div>
  )
}
