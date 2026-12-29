# italia-svg

Loghi SVG, icone e mappe interattive italiane per sviluppatori.
Italian logos, icons and interactive maps in SVG, for developers.

[Italiano](#italiano) · [English](#english)

---

## Italiano

Un hub open source con un'app vetrina (ricerca istantanea, anteprima chiara/scura, copia SVG/JSX con un clic,
mappa interattiva delle regioni) e tre pacchetti separati:

| Pacchetto | Contenuto | Licenza |
| --- | --- | --- |
| [`@italia-svg/icons`](packages/icons) | 237 icone originali a tema italiano | MIT |
| [`@italia-svg/brands`](packages/brands) | 350 loghi di marchi italiani | Codice MIT; **i loghi sono marchi dei titolari** ([NOTICE](packages/brands/NOTICE.md)) |
| [`@italia-svg/maps`](packages/maps) | Le 20 regioni, con componente React | Codice MIT; confini CC BY 4.0 ([NOTICE](packages/maps/NOTICE.md)) |

I pacchetti **non sono ancora pubblicati su npm**: per ora si usano da questo repository.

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
- **Brand:** se è in [Simple Icons](https://simpleicons.org), aggiungilo a `scripts/sync-brands.mjs` ed esegui `npm run sync:brands`. Altrimenti usa un SVG di Wikimedia Commons in pubblico dominio o CC0: monocromatico, 24×24, in `packages/brands/svg/<nome>.svg`, con `source` e `license` in `meta.json` e il titolare in `NOTICE.md`. Non ridisegnare loghi a mano.
- **Mappe:** `npm run sync:maps` rigenera i dati da ISTAT/openpolis (richiede rete).

---

## English

An open source hub with a showcase app (instant search, light/dark preview, one-click copy SVG/JSX,
interactive region map) and three separate packages:

| Package | Contents | License |
| --- | --- | --- |
| [`@italia-svg/icons`](packages/icons) | 237 original Italian-themed icons | MIT |
| [`@italia-svg/brands`](packages/brands) | 350 Italian brand logos | MIT code; **logos are trademarks of their owners** ([NOTICE](packages/brands/NOTICE.md)) |
| [`@italia-svg/maps`](packages/maps) | The 20 regions, with a React component | MIT code; boundaries CC BY 4.0 ([NOTICE](packages/maps/NOTICE.md)) |

The packages are **not published to npm yet**: for now, use them from this repository.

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
- **Brand:** if it is on [Simple Icons](https://simpleicons.org), add it to `scripts/sync-brands.mjs` and run `npm run sync:brands`. Otherwise use a public domain or CC0 SVG from Wikimedia Commons: single colour, 24×24, in `packages/brands/svg/<name>.svg`, with `source` and `license` in `meta.json` and the owner in `NOTICE.md`. Do not redraw logos by hand.
- **Maps:** `npm run sync:maps` regenerates the data from ISTAT/openpolis (needs network).

## License

[MIT](LICENSE), with the exceptions listed above for logos and map geometry.
