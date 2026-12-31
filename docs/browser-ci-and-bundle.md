# Browser CI and final bundle budgets

The existing GitHub Actions build job runs unit tests and the final production build
before browser checks. It uses the checked-in frozen pnpm lock, Node 20 and the
matching Playwright Chromium (installed with Linux dependencies), plus Poppler
for PDF checks. No branch-protection policy has been changed.

## Reproduce locally

Use the repository's locked dependencies, a supported Node 20.19+ or 24 release,
and a compatible Chromium with software WebGL. On Linux:

```sh
pnpm install --frozen-lockfile
pnpm exec playwright install --with-deps chromium
pnpm test
pnpm run build
node scripts/classroom-check.mjs           # also needs pdfinfo and pdftotext
pnpm test:pwa
SAFETY_LAB_TIMED_ONLY=1 pnpm test:safety-lab
JOURNEY_SIZES='[[1280,720],[320,568]]' pnpm test:journey
SAFETY_LAB_SKIP_TIMED=1 SAFETY_LAB_LOCALE=ar SAFETY_LAB_WIDTH=1280 pnpm test:safety-lab
SAFETY_LAB_SKIP_TIMED=1 SAFETY_LAB_LOCALE=en SAFETY_LAB_WIDTH=390 pnpm test:safety-lab
node scripts/offline-fonts-reset-check.mjs
```

These browser fixtures accept `CHROMIUM_PATH` for an already installed compatible
executable. They use loopback-only production servers, fresh local browser
contexts, synthetic game data, and temporary/ignored outputs. No actual learner
account, external API, remote installation or native device is required. CI does
not upload screenshots, PDFs or saved records. Classroom and PWA regressions cover
different flows: timed Haku scoring, offline update, practice, routes and fonts.

TypeScript 7's native compiler no longer provides `transpileModule`. The journey
and safety-lab fixtures use Vite's installed module-transform pipeline to read
the checked-in locale and practice modules, without starting a listening Vite
server or executing regex-extracted source. Their expected content comes from
repository modules, not from the browser's live UI or saved state. Importing these
fixtures does not access real browser storage or alter the production bundle.

## Measured reduction

The Arabic preload URLs in index.html already point to the four original
public fonts. The previous CSS imported those same four fonts by relative path
into Vite's hashed assets. Both copies were precached. The CSS now references
Vite's public /fonts URLs, which resolve to ../fonts/ in generated CSS. The
original public files, Unicode ranges, font-display, weights and attribution
remain unchanged.

Fresh local locked builds (Node 24.24.0, pnpm 11.25.0, Vite 8.4.2), baseline
`5af52cde8f0f0ab0f3471e138a6be61143612612`, same budget analyzer on both complete
outputs after social tags and worker generation:

| Metric (bytes) | Before | After |
|---|---:|---:|
| JS incl. worker, gzip-9 | 1,968,699 | 1,968,628 |
| CSS gzip-9 | 18,177 | 18,133 |
| WOFF2 files, raw | 455,408 | 227,704 |
| Social images, raw | 3,860,611 | 3,860,611 |
| Total estimated wire | 9,324,247 | 9,096,429 |
| Total raw file bytes | 12,941,136 | 12,712,853 |
| Precache entries | 70 | 66 |

This is a 50% reduction in shipped font bytes, 227,818 fewer estimated wire bytes
overall. The measurement includes every dist file; gzip level 9 for JS, CSS,
HTML, JSON, SVG and webmanifest; all other files as shipped. Not a latency,
real-network transfer or browser storage measurement. Builds can differ slightly
with toolchain versions. The new analyzer runs last in `pnpm run build` and
exits nonzero when budget exceeded or identical font bytes appear twice:

- JS 2 MiB; CSS 24 KiB; fonts 250 KiB; share 4 MiB.
- Total file-estimated wire 9.5 MiB; total raw 13 MiB.

The cached font regression checks exactly four original font URLs, actual rendered
custom glyphs via Chromium, Arabic/English and all five themes with networking
disabled, plus guest reset invariants. Physical OS installation, Android/iOS,
actual school deployment, CDN compression behavior and font/art redistribution
rights are outside this check.
