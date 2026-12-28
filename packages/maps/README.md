# @italia-svg/maps

The 20 Italian regions as SVG. Geometry is CC BY 4.0 — keep the attribution in [NOTICE.md](./NOTICE.md).

```tsx
import { ItalyMap } from '@italia-svg/maps/react'

<ItalyMap selected={id} onSelect={(region) => setId(region.id)} />
```

Without React:

```ts
import { italySvg, getRegion, regionSvg } from '@italia-svg/maps'
element.innerHTML = italySvg({ fills: { 'IT-25': '#007a3d' } })
regionSvg(getRegion('toscana')!)
```

Style the React map through the `italy-region`, `is-selected` and `is-dimmed` classes.
