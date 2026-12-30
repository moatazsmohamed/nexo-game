# Dependency license and advisory snapshot (#80)

Checked 31 December 2026 against repository main `5d52a72b5cba17eb74176795b1e8068eec865629` and unchanged lockfiles. This is a read-only package inventory and point-in-time registry advisory check, **not** a grant of a license to NEXO or a guarantee of security or distribution compliance.

## Exact inputs and evidence

| Lock input | SHA-256 |
|---|---|
| `package-lock.json` | `a048c9229caf95ae6da523608fd3fc56be744f9a5e4cd8d13f1eeda27692f741` |
| `pnpm-lock.yaml` | `d8ee20181a7717be2491bcbd78cb2e9964892bf235f2a5c0095d52c8a6dd9ce6` |

- CI uses `pnpm install --frozen-lockfile` (configured pnpm 10.18.0). The npm and pnpm locks each contain 94 package versions (excluding the npm root). Five names have different versions; see the exact inventory below, not just the manifest ranges.
- Local Node 24.24.0 / npm 11.21.3: `npm ci --ignore-scripts`, then `npm audit --json` returned exit 0, zero advisories including development and optional dependencies; its metadata counted 94 dependencies. See the [official npm audit documentation](https://docs.npmjs.com/cli/v11/commands/npm-audit).
- Local pnpm 11.25.0: `pnpm audit --json` on the checked-in pnpm lock also returned exit 0, no advisories, 94 total dependencies (2 production, 92 dev, 49 optional). Official [pnpm audit documentation](https://pnpm.io/cli/audit). This tests the database response at this date, not all future vulnerabilities or every possible platform/deployed bundle.
- `pnpm licenses list --json` reported 48 installed package versions on this Linux x64 environment. Compared them to the exact pnpm versions and corresponding npm-lock license metadata; no disagreements. The 46 uninstalled pnpm entries are platform-optional and are inventoried using their matching npm-lock `license` metadata, not inspected package license texts. The five differing versions were checked independently with `npm view <exact package@version> license --json` and the installed pnpm license metadata. Source: [public npm registry](https://registry.npmjs.org/), [pnpm licenses](https://pnpm.io/cli/licenses).
- The 94 pnpm package versions carry these license declarations: MIT 53, Apache-2.0 27, MPL-2.0 12, ISC 1, BSD-3-Clause 1. The npm lock has the same declaration breakdown despite its five version differences. Platform-optional package binaries and transitive package license files still need artifact-level review.
- Runtime declarations are `three@0.187.0` (MIT; installed `LICENSE` copyright states 2010–2026 three.js authors) and `@dimforge/rapier3d-compat@0.21.0` (Apache-2.0; installed full `LICENSE` present). The dev graph also resolves `@dimforge/rapier3d-compat@0.12.0`. Retain the applicable upstream notices/terms; no root license is inferred from them.

## What this does not establish

The repository has no root `LICENSE` in the reviewed commit, and the root package is private. Public source visibility is not a license grant. Font assets have a short `public/fonts/OFL.txt` attribution and link to SIL OFL 1.1; full font provenance and distribution notices are not established by this package audit. In particular, check required notices for runtime JavaScript/Wasm, required full OFL text and upstream notices, bundled art/audio and source provenance before redistribution; roadmap #96 is still planned. No project licensing decision, dependency change, notice compliance certification, production check or dependency upgrade was made.

A registry advisory scan returning zero is not proof of no vulnerabilities, and it does not cover native executables, media, code defects, secrets, runtime configuration or actual deployed assets. Re-run audit after lockfile changes/new disclosures; inspect any findings and applicable upgrade/compatibility risk before changing versions. Keep the two lockfiles distinct in CI and review differences instead of silently rewriting either lock.

## Exact package inventory

Each row is one pnpm resolution, with corresponding npm-lock resolution where it differs. “Installed” means declared package metadata only, not a review of each complete license text. All other platform-optional license declarations are from the matching checked-in npm lock. This is not a redistribution notice file.

| Package | pnpm version | npm version | Declared license | Scope | License evidence |
|---|---|---|---|---|---|
| `@dimforge/rapier3d-compat` | 0.12.0 | 0.12.0 | Apache-2.0 | dev/optional | installed + lock |
| `@dimforge/rapier3d-compat` | 0.21.0 | 0.21.0 | Apache-2.0 | runtime | installed + lock |
| `@jridgewell/resolve-uri` | 3.1.3 | 3.1.3 | MIT | dev/optional | installed + lock |
| `@jridgewell/sourcemap-codec` | 1.6.0 | 1.6.0 | MIT | dev/optional | installed + lock |
| `@jridgewell/trace-mapping` | 0.3.31 | 0.3.31 | MIT | dev/optional | installed + lock |
| `@oxc-project/types` | 0.161.0 | 0.161.0 | MIT | dev/optional | installed + lock |
| `@rolldown/binding-android-arm-eabi` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-android-arm64` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-darwin-arm64` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-darwin-x64` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-freebsd-x64` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-arm-gnueabihf` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-arm64-gnu` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-arm64-musl` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-ppc64-gnu` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-s390x-gnu` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-linux-x64-gnu` | 1.4.0 | 1.4.0 | MIT | dev/optional | installed + lock |
| `@rolldown/binding-linux-x64-musl` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-openharmony-arm64` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-wasm32-wasi` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-win32-arm64-msvc` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/binding-win32-x64-msvc` | 1.4.0 | 1.4.0 | MIT | dev/optional | lock metadata, platform optional |
| `@rolldown/pluginutils` | 1.1.1 | 1.1.2 | MIT | dev/optional | installed + exact registry |
| `@tweenjs/tween.js` | 23.1.3 | 23.1.3 | MIT | dev/optional | installed + lock |
| `@types/chai` | 5.2.3 | 5.2.3 | MIT | dev/optional | installed + lock |
| `@types/deep-eql` | 4.0.2 | 4.0.2 | MIT | dev/optional | installed + lock |
| `@types/estree` | 1.0.11 | 1.0.11 | MIT | dev/optional | installed + lock |
| `@types/stats.js` | 0.17.4 | 0.17.4 | MIT | dev/optional | installed + lock |
| `@types/three` | 0.187.0 | 0.187.0 | MIT | dev/optional | installed + lock |
| `@types/webxr` | 0.5.24 | 0.5.24 | MIT | dev/optional | installed + lock |
| `@typescript/typescript-aix-ppc64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-darwin-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-darwin-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-freebsd-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-freebsd-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-arm` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-loong64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-mips64el` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-ppc64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-riscv64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-s390x` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-linux-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | installed + lock |
| `@typescript/typescript-netbsd-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-netbsd-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-openbsd-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-openbsd-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-sunos-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-win32-arm64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@typescript/typescript-win32-x64` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | lock metadata, platform optional |
| `@vitest/mocker` | 5.1.2 | 5.1.2 | MIT | dev/optional | installed + lock |
| `@vitest/spy` | 5.1.2 | 5.1.2 | MIT | dev/optional | installed + lock |
| `assertion-error` | 2.0.1 | 2.0.1 | MIT | dev/optional | installed + lock |
| `chai` | 6.3.0 | 6.3.0 | MIT | dev/optional | installed + lock |
| `detect-libc` | 2.1.2 | 2.1.2 | Apache-2.0 | dev/optional | installed + lock |
| `es-module-lexer` | 2.3.2 | 2.3.2 | MIT | dev/optional | installed + lock |
| `estree-walker` | 3.0.3 | 3.0.3 | MIT | dev/optional | installed + lock |
| `expect-type` | 1.4.0 | 1.4.0 | Apache-2.0 | dev/optional | installed + lock |
| `fdir` | 6.5.0 | 6.5.0 | MIT | dev/optional | installed + lock |
| `fflate` | 0.8.4 | 0.8.4 | MIT | dev/optional | installed + lock |
| `fsevents` | 2.3.3 | 2.3.3 | MIT | dev/optional | lock metadata, platform optional |
| `lightningcss-android-arm64` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-darwin-arm64` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-darwin-x64` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-freebsd-x64` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-linux-arm-gnueabihf` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-linux-arm64-gnu` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-linux-arm64-musl` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-linux-x64-gnu` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | installed + lock |
| `lightningcss-linux-x64-musl` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-win32-arm64-msvc` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss-win32-x64-msvc` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | lock metadata, platform optional |
| `lightningcss` | 1.33.0 | 1.33.0 | MPL-2.0 | dev/optional | installed + lock |
| `magic-string` | 1.4.5 | 1.4.5 | MIT | dev/optional | installed + lock |
| `meshoptimizer` | 1.1.1 | 1.1.1 | MIT | dev/optional | installed + lock |
| `nanoid` | 3.3.20 | 3.3.20 | MIT | dev/optional | installed + lock |
| `napi-windows-process-start-time` | 0.1.0 | 0.1.0 | MIT | dev/optional | lock metadata, platform optional |
| `obug` | 3.0.0 | 3.0.0 | MIT | dev/optional | installed + lock |
| `picocolors` | 1.1.1 | 1.1.1 | ISC | dev/optional | installed + lock |
| `picomatch` | 4.0.7 | 4.0.7 | MIT | dev/optional | installed + lock |
| `playwright-core` | 1.65.2 | 1.66.0 | Apache-2.0 | dev/optional | installed + exact registry |
| `playwright` | 1.65.2 | 1.66.0 | Apache-2.0 | dev/optional | installed + exact registry |
| `postcss` | 8.5.34 | 8.5.35 | MIT | dev/optional | installed + exact registry |
| `rolldown` | 1.4.0 | 1.4.0 | MIT | dev/optional | installed + lock |
| `source-map-js` | 1.3.0 | 1.3.0 | BSD-3-Clause | dev/optional | installed + lock |
| `std-env` | 4.3.0 | 4.3.0 | MIT | dev/optional | installed + lock |
| `three` | 0.187.0 | 0.187.0 | MIT | runtime | installed + lock |
| `tinybench` | 6.2.5 | 6.2.5 | MIT | dev/optional | installed + lock |
| `tinyexec` | 1.5.1 | 1.5.1 | MIT | dev/optional | installed + lock |
| `tinyglobby` | 0.2.17 | 0.2.17 | MIT | dev/optional | installed + lock |
| `typescript` | 7.0.2 | 7.0.2 | Apache-2.0 | dev/optional | installed + lock |
| `vite` | 8.4.2 | 8.4.3 | MIT | dev/optional | installed + exact registry |
| `vitest` | 5.1.2 | 5.1.2 | MIT | dev/optional | installed + lock |
| `why-is-node-running` | 3.2.1 | 3.2.1 | MIT | dev/optional | installed + lock |
