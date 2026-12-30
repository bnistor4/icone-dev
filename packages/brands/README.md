# @italia-svg/brands

Logos of Italian brands. The [MIT license](./LICENSE) covers only the code, not the logos. The logos are trademarks of their owners; see [NOTICE.md](./NOTICE.md) for rights and sources.

Logo geometry comes from Simple Icons (CC0-1.0), Wikimedia Commons (public domain or CC0 SVGs), or the owner's official site or press kit. The label `Official brand asset` identifies a protected trademark included only to identify its owner; it is not an open license. No logos are redrawn or traced from raster images.

```sh
npm install @italia-svg/brands
```

```ts
import { ferrari, colored } from '@italia-svg/brands'
element.innerHTML = colored(ferrari)
```

Raw files: `@italia-svg/brands/svg/ferrari.svg`. Per-logo sources and any recorded usage guidelines are also in the shipped `meta.json`.

Official PNG logos are listed separately in `rasterBrands` and can be looked up with `getRasterBrand(name)`. Import the file via your bundler (for example, `@italia-svg/brands/png/dalfilo.png`) and render it as an image. PNGs retain their original colours and are not open-license artwork.
