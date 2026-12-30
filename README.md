<h1 align="center">
  <a href="https://icone.dev">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="apps/showcase/public/brand/icone-dev-lockup-orizzontale-dark.svg">
      <source media="(prefers-color-scheme: light)" srcset="apps/showcase/public/brand/icone-dev-lockup-orizzontale-colore.svg">
      <img src="apps/showcase/public/brand/icone-dev-lockup-orizzontale-colore.svg" alt="icone.dev" width="280">
    </picture>
  </a>
</h1>

<p align="center">
  <strong>Icone, loghi e mappe per progetti italiani.</strong><br>
  Original icons, Italian brand logos, and interactive maps for the web.
</p>

<p align="center">
  <a href="https://icone.dev"><strong>Esplora il catalogo · Browse the catalog ↗</strong></a>
  · <a href="#italiano">Italiano</a> · <a href="#english">English</a>
</p>

<p align="center">
  <a href="https://github.com/bnistor4/icone-dev/stargazers"><img src="https://img.shields.io/github/stars/bnistor4/icone-dev?style=flat-square" alt="GitHub stars"></a>
  <a href="https://github.com/bnistor4/icone-dev/actions/workflows/ci.yml"><img src="https://github.com/bnistor4/icone-dev/actions/workflows/ci.yml/badge.svg?branch=main" alt="CI status"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT code license"></a>
  <a href="https://www.npmjs.com/package/@icone-dev/icons"><img src="https://img.shields.io/npm/v/%40icone-dev%2Ficons?label=icons&amp;style=flat-square" alt="@icone-dev/icons npm version"></a>
  <a href="https://www.npmjs.com/package/@icone-dev/brands"><img src="https://img.shields.io/npm/v/%40icone-dev%2Fbrands?label=brands&amp;style=flat-square" alt="@icone-dev/brands npm version"></a>
  <a href="https://www.npmjs.com/package/@icone-dev/maps"><img src="https://img.shields.io/npm/v/%40icone-dev%2Fmaps?label=maps&amp;style=flat-square" alt="@icone-dev/maps npm version"></a>
  <a href="https://www.npmjs.com/package/@icone-dev/mcp"><img src="https://img.shields.io/npm/v/%40icone-dev%2Fmcp?label=mcp&amp;style=flat-square" alt="@icone-dev/mcp npm version"></a>
</p>

[![Anteprima di icone.dev: ricerca, filtri e griglia di icone / icone.dev preview with search, filters, and icon grid](docs/showcase-preview.png)](https://icone.dev)

## Italiano

Cerca icone e loghi, regola colore e spessore e copia SVG, React JSX, Vue o CSS. Nella mappa interattiva puoi esplorare regioni, province e comuni. Parti dalla [vetrina](https://icone.dev) oppure usa i [pacchetti](#pacchetti--packages) e gli [esempi](#esempi--quick-start) qui sotto.

## English

Search icons and logos, customize colors and strokes, and copy SVG, React JSX, Vue, or CSS. Explore regions, provinces, and municipalities in the interactive map. Start in the [showcase](https://icone.dev) or use the [packages](#pacchetti--packages) and [examples](#esempi--quick-start) below.

## Pacchetti / Packages

| Pacchetto / Package | Contenuto / Contents | Installazione / Install |
| --- | --- | --- |
| [`@icone-dev/icons`](packages/icons) | Icone originali / Original icons | `npm install @icone-dev/icons` |
| [`@icone-dev/brands`](packages/brands) | Loghi italiani SVG e PNG / Italian SVG and PNG logos | `npm install @icone-dev/brands` |
| [`@icone-dev/maps`](packages/maps) | Mappe e dati territoriali / Maps and geographic data | `npm install @icone-dev/maps` |
| [`@icone-dev/mcp`](packages/mcp) | Server MCP su stdio / Stdio MCP server | `npm install -g @icone-dev/mcp` |

Se una versione non è ancora disponibile su npm, usa la [copia locale](#sviluppo--development). / If a release isn't available on npm yet, use the [local checkout](#sviluppo--development).

## Esempi / Quick start

### React e mappe / React and maps

```jsx
import { useState } from 'react'
import { ItalyMap } from '@icone-dev/maps/react'

export function RegionPicker() {
  const [selected, setSelected] = useState(null)

  return (
    <ItalyMap
      aria-label="Seleziona una regione / Select a region"
      selected={selected}
      onSelect={(region) => setSelected(region.id)}
    />
  )
}
```

### Registro shadcn / shadcn registry

In un progetto shadcn, aggiungi `MokaIcon` come componente React. / In a shadcn project, add `MokaIcon` as a React component.

```sh
npx shadcn@latest add https://raw.githubusercontent.com/bnistor4/icone-dev/main/registry/icon-moka.json
```

[Catalogo JSON / JSON catalog](catalog.json) · [Indice del registro / Registry index](registry/index.json)

### Server MCP / MCP server

Richiede Node.js 22.12 o successivo. / Requires Node.js 22.12 or newer.

```sh
npx --yes @icone-dev/mcp
```

Per i client MCP usa il trasporto stdio. / For MCP clients, configure stdio transport. [Setup for Claude, Cursor, and Devin](packages/mcp#setup).

## Sviluppo / Development

Serve Node.js 22.12 o successivo. / Requires Node.js 22.12 or newer.

```sh
npm ci
npm run dev    # http://localhost:5173
npm run check  # typecheck, tests, and production build
```

- **Icone / Icons:** aggiungi un SVG originale 24×24 con `stroke="currentColor"` e i metadati / add an original 24×24 SVG with `stroke="currentColor"` and its metadata. [`packages/icons`](packages/icons)
- **Loghi / Brands:** usa fonti ufficiali o chiaramente licenziate; non ridisegnare i loghi / use official or clearly licensed sources; do not redraw logos. See the [brand source rules](packages/brands#readme) and [NOTICE](packages/brands/NOTICE.md).
- **Mappe / Maps:** `npm run sync:maps` rigenera i dati ISTAT/openpolis e richiede rete / regenerates ISTAT/openpolis data and requires network access.

<details>
<summary>Pubblicazione npm / Publishing to npm (maintainers)</summary>

Use an npm account with publish access to the `@icone-dev` organization. Save a granular token scoped to that organization with publish access and bypass 2FA enabled as the `NPM_TOKEN` [Actions secret](https://github.com/bnistor4/icone-dev/settings/secrets/actions).

From the merged commit, run [Publish to npm](https://github.com/bnistor4/icone-dev/actions/workflows/publish.yml) with **Check and pack without publishing** unchecked, or publish a GitHub Release (choose one). Leave the checkbox enabled for a rehearsal. Update released package versions, workspace dependency pins, and the lockfile together; npm versions cannot be reused.

</details>

## Licenze e attribuzioni / Licenses and attribution

- **Codice e icone originali / Code and original icons:** [MIT](LICENSE).
- **Loghi / Logos:** marchi dei rispettivi titolari, non coperti dalla licenza MIT / trademarks of their owners, not covered by MIT. [Brands NOTICE](packages/brands/NOTICE.md).
- **Confini ISTAT / ISTAT boundaries:** [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Maps NOTICE](packages/maps/NOTICE.md).

## Stelle su GitHub / GitHub stars

Ti è utile? [Metti una stella su GitHub](https://github.com/bnistor4/icone-dev). / Finding it useful? [Star the repo on GitHub](https://github.com/bnistor4/icone-dev).

<a href="https://www.star-history.com/#bnistor4/icone-dev&amp;Date">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://api.star-history.com/svg?repos=bnistor4/icone-dev&amp;type=Date&amp;theme=dark">
    <source media="(prefers-color-scheme: light)" srcset="https://api.star-history.com/svg?repos=bnistor4/icone-dev&amp;type=Date">
    <img src="https://api.star-history.com/svg?repos=bnistor4/icone-dev&amp;type=Date" alt="Storico delle stelle / GitHub star history for icone.dev">
  </picture>
</a>
