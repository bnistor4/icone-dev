import { useEffect, useState } from 'react'
import { copyText } from '../lib/clipboard'

interface Props {
  label: string
  text: string | (() => string)
  /** Accessible name, when the visible label is ambiguous */
  describe?: string
  onFeedback?: (message: string) => void
  feedbackMessage?: string
}

export function CopyButton({ label, text, describe, onFeedback, feedbackMessage }: Props) {
  const [status, setStatus] = useState<'idle' | 'copied' | 'failed'>('idle')

  useEffect(() => {
    if (status === 'idle') return
    const timer = setTimeout(() => setStatus('idle'), 1500)
    return () => clearTimeout(timer)
  }, [status])

  const copy = async () => {
    try {
      await copyText(typeof text === 'string' ? text : text())
    } catch {
      setStatus('failed')
      onFeedback?.('Impossibile copiare negli appunti')
      return
    }
    setStatus('copied')
    onFeedback?.(feedbackMessage ?? 'Copiato negli appunti')
  }

  return (
    <button type="button" className={`button ${status}`} onClick={copy} aria-label={describe}>
      <span aria-live={onFeedback ? undefined : 'polite'}>{status === 'idle' ? label : status === 'copied' ? 'Copiato ✓' : 'Errore'}</span>
    </button>
  )
}
