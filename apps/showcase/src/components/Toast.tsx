import type { CSSProperties } from 'react'

export interface Feedback {
  message: string
  id: number
}

const burst = [[-22, -18], [-12, -26], [0, -28], [12, -26], [22, -18], [26, -7], [-26, -7], [20, 1]]

export function Toast({ feedback }: { feedback: Feedback | null }) {
  const copied = feedback?.message === 'Copiato negli appunti'
  return (
    <div className="toast-region" role="status" aria-live="polite" aria-atomic="true">
      {feedback && <span className="toast" key={feedback.id} data-copied={copied}>
        {copied && <span className="toast-decoration" aria-hidden="true">
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor">
            <path d="m3 8 3 3 7-7" pathLength="100" />
          </svg>
          {burst.map(([x, y], index) => <i key={index} style={{ '--dx': `${x}px`, '--dy': `${y}px` } as CSSProperties} />)}
        </span>}
        {feedback.message}
      </span>}
    </div>
  )
}
