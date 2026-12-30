# Attribution / Attribuzione

Code: MIT.

National, region and division geometry (`svg/italy-regions.svg`, `svg/regions/`, `svg/macro-areas/`, `svg/small/italy.svg`, `svg/small/regions/`, `svg/small/macro-areas/`, `src/data.ts`, `src/small-data.ts`): © [ISTAT](https://www.istat.it/), published by
[openpolis/geojson-italy](https://github.com/openpolis/geojson-italy), licensed
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: simplified, small islands removed,
reprojected to Web Mercator, and the Sant'Antioco causeway is omitted from the detailed coastline.
Small silhouettes further simplify and round the main
landmass, omit holes, widen narrow features, compact proportions, and remove internal
division borders. The Sud boot is redrawn; Sicily and Sardinia are repositioned in Isole.
The small national silhouette shows mainland Italy, Sicily and Sardinia without administrative borders.

Province geometry and territorial data (`svg/provinces/`, `svg/small/provinces/`, `src/province-data/`, `src/province-metadata.ts`, `src/small-province-data.ts`):
© [ISTAT](https://www.istat.it/), [generalized ProvCM boundaries, 1 January 2026](https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: reprojected to
Web Mercator, simplified, and small islands removed. The 2026 edition includes the
Sardinian reform effective 1 January 2026, bringing the nationwide total to 110 units.
Small silhouettes simplify and round exterior outlines, compact narrow proportions and bring distant islands closer.
Province capitals use the `CC_UTS` flag in the Com edition below.

Municipality geometry and territorial data (`src/municipality-data/`):
© [ISTAT](https://www.istat.it/), [generalized Com boundaries, 1 January 2026](https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: reprojected to
Web Mercator and simplified. This edition includes 7,896 municipalities in 110
province-level units and 20 regions.

Island and archipelago geometry (`svg/islands/`, `svg/small/islands/`, `src/island-data.ts`):
© [ISTAT](https://www.istat.it/), [generalized Com boundaries, 1 January 2026](https://www.istat.it/storage/cartografia/confini_amministrativi/generalizzati/2026/Limiti01012026_g.zip),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Modified: selected island components
were dissolved across municipality borders, clipped at causeways where needed, reprojected to
Web Mercator and simplified. Small silhouettes round outlines and omit tiny islets; for widely spaced
archipelagos, they enlarge the principal islands and reduce the relative gaps between them.

Territorial metadata (`src/territory.ts`): © ISTAT, [Elenco dei comuni italiani](https://www.istat.it/storage/codici-unita-amministrative/Elenco-comuni-italiani.xlsx)
(21 February 2026 edition, including the Sardinian recoding effective 1 January 2026)
and [2021 locality points](https://www.istat.it/notizia/basi-territoriali-e-variabili-censuarie/)
([source archive](https://www.istat.it/storage/cartografia/basi_territoriali/2021/LocalitaPuntuali_21.zip)),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Coordinates use the points marked
`CENTRO_CL = 1` for the capital municipalities, transformed from WGS84 / UTM zone 32N
(EPSG:32632) to WGS84 (EPSG:4326) and rounded to five decimal places.
Trento's status is defined in [Article 1 of the special statute](https://www.normattiva.it/eli/id/1972/11/20/072U0670/CONSOLIDATED/).

Keep this attribution when you redistribute or publish the maps.
