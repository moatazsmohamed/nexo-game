# NEXO release readiness — update #100

Last reviewed 31 December 2026. **Do not interpret this checklist as permission
to deploy, redistribute, or advertise 100 completed updates.** The maintained
source baseline is main `2cf13494588c76d3f5d5db99f332f33e65bdf19c` (92 verified
numbered updates before this candidate); its [exact postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52970360973)
passed. #100 adds a repeatable release-candidate identity check, not another
device, educator, policy, or deployment result. NEXO owner/maintainer is
responsible for release approval, hosting access, rights clearance, and
arranging consented external testing; a reviewer verifies evidence independently.

## Repeat on every candidate

1. Review the exact source changes and both lockfiles; no undeclared dependency,
   migration, license, or real-account changes. Start in a clean checkout.
2. Use Node 20.19+ or 24 and the repository's pinned pnpm 10.18.0. Install
   with `pnpm install --frozen-lockfile`; run `pnpm test` and `pnpm run build`.
   The build includes typecheck, social metadata, PWA generation and size
   guard. Lockfiles must remain unchanged.
3. Run the real isolated browser commands in
   [Browser CI](browser-ci-and-bundle.md#reproduce-locally) with compatible
   Chromium and Poppler. Include classroom printable/offline scope, PWA
   update/regression, original Haku timed challenge, four bilingual journeys,
   bilingual practice and fonts/guest reset. Use no actual learner/account;
   the browser suites run against loopback-only synthetic fixtures.
4. Run `node scripts/low-quality-benchmark.mjs` and
   `node scripts/artifact-inventory.mjs`. Record real local software-rendered
   timings as observations, not hardware FPS. Review the per-file notice/media
   audit against [provenance review](artifact-provenance-review.md).
5. Run the artifact identity commands below on the final output (not pre-PWA
   Vite files). Keep the exact successful workflow run URL, checkout SHA and
   report with release evidence. Verify both push and PR CI for the exact
   reviewed head, then normal protected merge and exact postmerge CI. A PR run
   may check out GitHub's synthetic merge commit; the reported checkout SHA
   is that actual commit, not a claim that it is the PR's head SHA. Do not
   substitute an unrelated green run or bypass required checks.

```sh
node --test scripts/release-readiness.test.mjs
node scripts/release-readiness.mjs > /tmp/nexo-release-readiness.json
node scripts/release-readiness.mjs --verify /tmp/nexo-release-readiness.json
# Optional: compare a separate, already-obtained authorized static artifact copy.
node scripts/release-readiness.mjs --verify /tmp/nexo-release-readiness.json --dist /tmp/authorized-copy
```

The report lists each regular final file's path, SHA-256 and byte count, sorted
by path; the aggregate SHA-256 is over the canonical JSON list. It verifies that
every non-worker byte exactly matches the generated service worker's precache
entries, rejects missing/extra or linked files and includes the worker itself
in the aggregate. An edited artifact with a coherently regenerated worker still
cannot match the original fingerprint. No remote fetch, credentials, account
records, deployment action, or app data is involved. CI executes this last,
after all existing test steps; its full report appears in the job log, checks
the actual GitHub checkout SHA and clean working tree, and never promotes or
publishes. Local reports identify dirty checkouts explicitly; even a clean
checkout is not proof that arbitrary downloaded binaries came from that source.
Keep a trusted reference from the exact successful run; this report is not a
cryptographic signature or attestation. Different valid build inputs or hosting
rewrites can change bytes; record and investigate mismatches rather than
silently accepting them. A static directory copy match cannot prove domain
ownership, hosting deployment identity or response behavior. The report always
retains the unresolved external gates below.

## External release gates — currently blocked/unverified

| Gate | Required independently verifiable evidence | Next action / responsible owner |
|---|---|---|
| #78 account retention & privacy | Actual authorized deployed Worker/D1 configuration, retention periods and backup/log policies, synthetic deletion verification (including related data); source-only two-statement deletion review is not sufficient | Owner supplies scoped read access and separately approves any controlled synthetic deletion test. See [source review](account-retention-review.md). |
| #88 educator review | Consented adult educator feedback on the actual guide/reference and lesson flow, recorded anonymously with date/version, observations and fixes; no child records | Owner arranges educator permission; reviewer observes or receives authorized feedback. |
| #94 Android | Physical device model, OS/Chrome version, tested exact build fingerprint, install, touch, rotation, offline cache and save/reopen outcomes | Owner or tester runs the [device checklist](device-testing.md) on a separate synthetic profile; no screenshots with identifiers. |
| #95 iPhone | Physical model/iOS/Safari version, exact build, homepage install, touch/orientation, offline relaunch and local save results | Owner or tester runs the same checklist; no emulated substitute. |
| #96 rights and notices | Creator/source/license evidence for each shipped media group; complete applicable font and runtime notices; owner-approved project licensing decision | Owner gathers provenance and reviews applicable notices before distribution; no automatic relicensing. |
| #97 hosting identity | Authorized Vercel project/team, exact linked Git repository and deployment/domain mapping | Owner provides correct account/team access. Prior read-only lookup returned zero matches/404 in visible team; public HTTP 200 alone was insufficient. |
| #98 preview | Exact approved source and deployment identity, artifact comparison and real preview entry/locale/PWA checks | Only inspect an existing authorized preview; any creation or manual promotion needs separate explicit approval. |
| #99 production | Approved exact production deployment/domain plus real installability, old-cache update/recovery and documented verified rollback target | Owner approves specific rollout/rollback separately. Verify existing release first; no manual production deploy, deletion, or rollback implied here. |

Release remains **blocked pending external evidence**. The previous public site
inspection returned older entry assets; it is not proof of the current source
being live. No prior query is repeated without new authorized access. If a
check fails, keep the last verified release unchanged, record expected/observed
results against the exact candidate, fix independently, rerun and re-review.
No production traffic or user data is touched by this checklist. Do not record
secret values, emails, student names, scores, storage identifiers or account
tokens in reports; do not claim store readiness or licensing from CI alone.

## Evidence record for the next actual release

- Exact reviewed PR head / base and successful push & PR run links:
- Exact merged SHA and postmerge successful run link:
- Checked-out Git SHA, locked toolchain, clean working-tree status, artifact
  tree SHA-256, PWA version, full report location:
- Existing preview/project/deployment/domain mapping and artifact check:
- Physical device and consented educator review entries:
- Deployed privacy and retention evidence, rights/notice clearance:
- Owner's explicit release approval and authorized rollback target:
- Final decision (blocked / approved by owner after all gate evidence):

Leave entries unverified when evidence is missing. Update the roadmap count only
for the specific numbered acceptance completed and independently verified.
