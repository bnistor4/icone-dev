import { Component, createRef, lazy, Suspense, type FunctionComponent, type LazyExoticComponent } from 'react'

interface Props<P> {
  load: () => Promise<{ default: FunctionComponent<P> }>
  explorerProps: P
  title: string
  backLabel: string
  loadingLabel: string
  viewBox: string
  showHeader?: boolean
}

interface State<P> {
  failed: boolean
  Explorer: LazyExoticComponent<FunctionComponent<P>>
}

export class ExplorerErrorBoundary<P extends { onBack: () => void }> extends Component<Props<P>, State<P>> {
  state: State<P> = { failed: false, Explorer: lazy(this.props.load) }
  private retry = createRef<HTMLButtonElement>()

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidUpdate(_props: Props<P>, previous: State<P>) {
    if (this.state.failed && !previous.failed) this.retry.current?.focus()
  }

  render() {
    const { Explorer, failed } = this.state
    const { explorerProps, title, backLabel, loadingLabel, viewBox, load, showHeader = true } = this.props
    const fallback = (
      <>
        {showHeader && <div className="map-province-head">
          <button className="button" type="button" onClick={explorerProps.onBack}>
            <span aria-hidden="true">←</span> {backLabel}
          </button>
          <h3>{title}</h3>
        </div>}
        <div className="map-layout">
          <div className="map-canvas dots">
            <p className="map-label" role={failed ? 'alert' : 'status'}>
              {failed ? 'Impossibile caricare l’esploratore' : loadingLabel}
            </p>
            <svg className="map" viewBox={viewBox} aria-hidden="true" />
          </div>
          {failed && <div className="panel">
            <button className="button" type="button" ref={this.retry} onClick={() => {
              this.setState({ failed: false, Explorer: lazy(load) })
            }}>Riprova</button>
          </div>}
        </div>
      </>
    )
    return failed ? fallback : <Suspense fallback={fallback}><Explorer {...explorerProps} /></Suspense>
  }
}
