# Water Ways — independent public evidence atlas candidate

The Water Ways application maps documented water-systems research to representative studies and researcher identities. This independent static export is derived from the version 10 native atlas and publishes only source-reviewed evidence and permissible public data. No private platform source configuration, personal contact details, account data, databases, or unpublished material are included. The historical native atlas remains untouched. Production: https://waterways.worldenergyflow.com/; GitHub Pages fallback: https://aryakia.github.io/water-ways-showcase/. This UX candidate is not yet deployed.

## Public scope
- 46 systems, 59 mapped studies, 65 total (34 peer-reviewed), 170 publication-linked normalized identities; 6 multi-region/method records not pinned to a single location.
- 15 curated institutional profiles; 426 IGRAC transboundary aquifer shapes and Natural Earth country context. Optional local lawfully obtained HydroBASINS layer; no bundled HydroBASINS boundaries.
- Map-first layout, responsive markers and zoomable geographic clusters, prominent search, researcher selection, method/source/year filters, publication-based coauthor discovery, permanent profiles, share links, filtered evidence exports (including nonspatial cases), insights, citation, and public issue draft/local worksheet.
- 102 historical profiles/303 legacy links, raw SuAVE collection and HydroBASINS polygons remain in the separate original baseline and are not redistributed. Contributions do not collect or store data; moderation via separately reviewed public issue suggestions only. No administrative or submission API.

## Develop and export
Requires Node 22.13+ (tested local Node 24). Install via `npm ci`. Independent own-domain root: `npm test`. GitHub Pages project subpath: `NEXT_PUBLIC_BASE_PATH=/water-ways-showcase npm test`. Deploy only the generated `out/` directory. Use HTTPS and review the resulting static routes before configuring a domain.

See [data provenance and limitations](docs/PUBLIC-DATA-PROVENANCE.md), [release checklist](docs/DEPLOYMENT-ROLLBACK.md) and the historical public project description maintained separately in repository history.

Original public showcase preserved under [previous-showcase](docs/previous-showcase/PROVENANCE.md). See [NEXT_EXECUTION](NEXT_EXECUTION.md) for open work.
