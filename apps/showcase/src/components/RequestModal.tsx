import { useEffect, useId, useRef, useState } from 'react'
import { CONTACT_LINKEDIN, emailRequestUrl, issueRequestUrl, limitRequestName, requestFieldLimits, type IssueRequest } from '../lib/issueRequest'
import { verticals } from '../lib/verticals'
import { Select } from './Select'
import { Toast, type Feedback } from './Toast'

const kinds = [['icon', 'Nuova icona'], ['category', 'Nuova categoria']] as const
const categories = [
  { value: '', label: 'Seleziona una categoria' },
  ...verticals.map((name) => ({ value: name, label: name })),
  { value: 'Altra / nuova', label: 'Altra / nuova' },
]

export function RequestModal({ initialName = '', toast, onFeedback, onClose }: {
  initialName?: string
  toast: Feedback | null
  onFeedback: (message: string) => void
  onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const categoryId = useId()
  const [kind, setKind] = useState<IssueRequest['kind']>('icon')
  const [icon, setIcon] = useState({ name: limitRequestName(initialName), category: '', description: '', reference: '' })
  const [category, setCategory] = useState({ name: '', examples: '', description: '' })
  const request: IssueRequest = kind === 'icon' ? { kind, ...icon } : { kind, ...category }

  useEffect(() => {
    const dialog = ref.current
    const opener = document.activeElement
    if (dialog?.showModal) dialog.showModal()
    else dialog?.setAttribute('open', '')
    return () => {
      dialog?.close?.()
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true })
    }
  }, [])

  return (
    <dialog ref={ref} className="request-dialog" aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); onClose() }}
      onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div className="request-inner">
        <header className="request-head">
          <div>
            <div className="eyebrow">Contribuisci al catalogo</div>
            <h2 id={titleId}>Richiedi un’icona o una categoria</h2>
          </div>
          <button className="button" type="button" onClick={onClose}>Chiudi</button>
        </header>
        <div className="request-content">
          <div className="request-kinds" role="group" aria-label="Tipo di richiesta">
            {kinds.map(([id, label]) => (
              <button className="button" type="button" key={id} aria-pressed={kind === id} onClick={() => setKind(id)}>
                {label}
              </button>
            ))}
          </div>
          <form className="request-form" onSubmit={(event) => {
            event.preventDefault()
            window.open(issueRequestUrl(request), '_blank', 'noopener,noreferrer')
            onFeedback('Continua su GitHub per inviare la richiesta.')
          }}>
            <div className="request-fields" key={kind}>
              {kind === 'icon' ? <>
                <label>Nome icona o brand
                  <input required maxLength={requestFieldLimits.name} pattern={'.*\\S.*'} placeholder="Es. Fontanella pubblica" value={icon.name}
                    onChange={({ target }) => setIcon({ ...icon, name: target.value })} />
                </label>
                <div>
                  <div className="request-field-label" id={categoryId}>Categoria <span>(facoltativa)</span></div>
                  <Select labelId={categoryId} options={categories} value={icon.category}
                    onChange={(value) => setIcon({ ...icon, category: value })} />
                </div>
                <label>Descrizione o caso d’uso <span>(facoltativo)</span>
                  <textarea rows={2} maxLength={requestFieldLimits.description} value={icon.description}
                    onChange={({ target }) => setIcon({ ...icon, description: target.value })} />
                </label>
                <label>Link di riferimento <span>(facoltativo)</span>
                  <input type="url" maxLength={requestFieldLimits.reference} placeholder="https://…" value={icon.reference}
                    onChange={({ target }) => setIcon({ ...icon, reference: target.value })} />
                </label>
              </> : <>
                <label>Nome categoria
                  <input required maxLength={requestFieldLimits.name} pattern={'.*\\S.*'} placeholder="Es. Mestieri italiani" value={category.name}
                    onChange={({ target }) => setCategory({ ...category, name: target.value })} />
                </label>
                <label>Icone di esempio <span>(facoltativo)</span>
                  <textarea rows={2} maxLength={requestFieldLimits.examples} value={category.examples}
                    onChange={({ target }) => setCategory({ ...category, examples: target.value })} />
                </label>
                <label>Descrizione o caso d’uso <span>(facoltativo)</span>
                  <textarea rows={2} maxLength={requestFieldLimits.description} value={category.description}
                    onChange={({ target }) => setCategory({ ...category, description: target.value })} />
                </label>
              </>}
            </div>
            <button className="button primary" type="submit">Continua su GitHub ↗</button>
            <p>Si apre una nuova scheda. L’issue diventa pubblica solo dopo l’invio su GitHub.</p>
          </form>
          <div className="request-contact">
            <p>Non hai un account GitHub?</p>
            <div className="actions">
              <a className="button" href={emailRequestUrl(request)}>Email</a>
              <a className="button" href={CONTACT_LINKEDIN} target="_blank" rel="noreferrer">LinkedIn ↗</a>
            </div>
          </div>
        </div>
        <Toast feedback={toast} />
      </div>
    </dialog>
  )
}
