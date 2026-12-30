# italia-svg

Loghi SVG, icone e mappe interattive italiane per sviluppatori.
Italian logos, icons and interactive maps in SVG, for developers.

[Italiano](#italiano) · [English](#english)

---

## Italiano

Un hub open source con un'app vetrina (ricerca istantanea, anteprima chiara/scura, copia SVG/JSX con un clic,
mappa interattiva delle regioni) e quattro pacchetti separati:

| Pacchetto | Contenuto | Licenza |
| --- | --- | --- |
| [`@icone-dev/icons`](packages/icons) | 267 icone originali a tema italiano | MIT |
| [`@icone-dev/brands`](packages/brands) | 350 loghi di marchi italiani | Codice MIT; **i loghi sono marchi dei titolari** ([NOTICE](packages/brands/NOTICE.md)) |
| [`@icone-dev/maps`](packages/maps) | 20 regioni, con componente React, 110 unità provinciali e 7.896 comuni caricati per regione su richiesta | Codice MIT; confini ISTAT CC BY 4.0 ([NOTICE](packages/maps/NOTICE.md)) |
| [`@icone-dev/mcp`](packages/mcp) | Server MCP su stdio per tutti gli asset | Server MIT; si applicano le licenze degli asset |

Prima della pubblicazione su npm con il nuovo scope, usa i pacchetti da questo repository.

### Avvio rapido

Serve Node.js 22.12 o superiore.

```bash
npm install
npm run dev      # vetrina su http://localhost:5173
npm test         # build dei pacchetti + test
npm run check    # typecheck, test e build di produzione
npm run build    # sito statico in apps/showcase/dist
```

### Contribuire

- **Icona:** aggiungi `packages/icons/svg/<nome>.svg` (24×24, `stroke="currentColor"`, disegno originale) e la voce in `packages/icons/meta.json`.
- **Brand:** se è in [Simple Icons](https://simpleicons.org), aggiungilo a `scripts/sync-brands.mjs` ed esegui `npm run sync:brands`. Altrimenti usa un SVG di Wikimedia Commons in pubblico dominio o CC0, oppure un SVG ufficiale dal sito o dal kit stampa del titolare. Salvalo monocromatico, 24×24, in `packages/brands/svg/<nome>.svg`, con l'URL della fonte e `license` in `meta.json` e il titolare in `NOTICE.md`. Per gli asset ufficiali usa `Official brand asset`: sono marchi protetti, inclusi solo per identificare il titolare, non concessi in licenza MIT, CC0 o pubblico dominio. Non ridisegnare loghi né vettorializzare immagini raster.
- **Mappe:** `npm run sync:maps` rigenera i dati da ISTAT/openpolis (richiede rete).

---

## English

An open source hub with a showcase app (instant search, light/dark preview, one-click copy SVG/JSX,
interactive region map) and four separate packages:

| Package | Contents | License |
| --- | --- | --- |
| [`@icone-dev/icons`](packages/icons) | 267 original Italian-themed icons | MIT |
| [`@icone-dev/brands`](packages/brands) | 350 Italian brand logos | MIT code; **logos are trademarks of their owners** ([NOTICE](packages/brands/NOTICE.md)) |
| [`@icone-dev/maps`](packages/maps) | 20 regions, with a React component, 110 province-level units, and 7,896 municipalities loaded by region on demand | MIT code; ISTAT boundaries CC BY 4.0 ([NOTICE](packages/maps/NOTICE.md)) |
| [`@icone-dev/mcp`](packages/mcp) | Stdio MCP server for all assets | MIT server; asset terms still apply |

Until the packages are published under the new npm scope, use them from this repository.

### Quick start

Requires Node.js 22.12 or newer.

```bash
npm install
npm run dev      # showcase at http://localhost:5173
npm test         # builds the packages, runs the tests
npm run check    # typecheck, tests and production build
npm run build    # static site in apps/showcase/dist
```

### Contributing

- **Icon:** add `packages/icons/svg/<name>.svg` (24×24, `stroke="currentColor"`, your own drawing) and its entry in `packages/icons/meta.json`.
- **Brand:** if it is on [Simple Icons](https://simpleicons.org), add it to `scripts/sync-brands.mjs` and run `npm run sync:brands`. Otherwise use a public domain or CC0 SVG from Wikimedia Commons, or an official SVG from the owner's site or press kit. Save it in single colour at 24×24 in `packages/brands/svg/<name>.svg`, with the source URL and `license` in `meta.json` and the owner in `NOTICE.md`. Use `Official brand asset` for official assets: these are protected trademarks included only to identify the owner, not licensed under MIT or CC0 or dedicated to the public domain. Do not redraw logos or trace raster images.
- **Maps:** `npm run sync:maps` regenerates the data from ISTAT/openpolis (needs network).

## Publishing to npm (maintainers)

1. Sign in to npm and [create the `icone-dev` organization](https://www.npmjs.com/org/create) for the `@icone-dev` scope, or use an account with publish access if the organization already exists.
2. In npm's [Access Tokens settings](https://www.npmjs.com/settings/~/tokens), generate a granular token. Under **Packages and scopes**, grant **Read and write (publish and stage)** for only the `@icone-dev` scope and enable **Bypass two-factor authentication** for non-interactive CI publishing. Set an expiration and leave organization-management permissions disabled.
3. Save the token value as the repository Actions secret `NPM_TOKEN` in [Settings → Secrets and variables → Actions](https://github.com/bnistor4/italia-svg/settings/secrets/actions).
4. From the merged branch, run [Publish to npm](https://github.com/bnistor4/italia-svg/actions/workflows/publish.yml) with **Check and pack without publishing** unchecked, or publish a GitHub Release from the intended commit (choose one). The workflow runs checks and packs all four packages before publishing the assets, then the MCP server. Leave the checkbox enabled for a rehearsal without the token.

The first publication uses the existing `0.1.0` versions. Before a later release, update the versions of the packages being released, the workspace dependency pins that reference them, and the lockfile together. npm does not allow republishing the same package version.

## License

[MIT](LICENSE), with the exceptions listed above for logos and map geometry.
