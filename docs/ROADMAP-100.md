# NEXO — 100 verifiable updates

This is a numbered engineering roadmap, not a claim of 100 shipped features. The baseline is the existing nine-island bilingual 3D PWA, not a blank application. Updates 1–77, 79–87, 89–93 and 96 were merged into main (92 verified updates). #100 is a candidate pending integration. Seven numbered device, privacy, educator and deployment gates remain open; release rights and notices also remain unresolved. An item is complete only when its acceptance evidence exists. Production verification and source/asset licensing are independent of code integration.

| Update | State | Scope and acceptance |
|---:|---|---|
| 1 | Merged | Quiz mistake review, focus and HUD isolation. PR #61, main aa978d33; 292 tests, production build and four AR/EN desktop/mobile quiz flows; main CI passed. |
| 2 | Merged | Untimed 12-message Digital Safety Lab, specific bilingual feedback, no practice rewards, original timed mode retained. PR #62, main 0d3b0e4; 295 tests, production build and four AR/EN desktop/mobile practice flows plus genuine 5-second timed miss and 110 XP/badge; main CI passed. |
| 3 | Merged | Practice recap lists only missed messages, the selected/correct classification and existing lesson; two distinct missed cards asserted in browser. |
| 4 | Merged | Retry only missed messages, then retry all; browser proves two-card subset, 2/2 score and no stale review. |
| 5 | Merged | Explicit correct classification after each practice answer in both languages; browser matches feedback and classification. |
| 6 | Merged | Labeled semantic completion meter updates on every answer and uses actual round length, not a timer. |
| 7 | Merged | Keyboard 1/2 classification, Escape return and heading focus; actual desktop keyboard interaction verified. |
| 8 | Merged | Direct title entry into untimed lab and return to originating title/map, while retaining in-game map entry. |
| 9 | Merged | Numeric results for perfect and partial rounds, including targeted retries; practice score/XP/save isolation verified. |

### Batch 3–9 acceptance evidence

PR #63 merged normally to main `74cfb41852173e8976aada6524edd92488fd3bdb`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52309528388) passed and GitHub comparison confirmed no content difference from the tested final head.

Verified implementation head `d431b79d0e0fc7d1b0a951995f045479d1e1ec1d`:
- Locked dependency TypeScript, **297 tests in 42 files**, production build and PWA passed.
- AR/EN at 1280×720 desktop and 390×844 emulated mobile passed: all 12 scenarios, 10/12 result, two distinct missed cards and matching lessons/classifications, targeted 2/2 replay with numeric score and clean recap, retry-all resets to 12, actual per-answer progress, title/map return, desktop key shortcuts and heading focus, no save/XP changes, overflow or page errors. Three cases ran together; final EN-mobile was recovered from exact head after the computer disconnected.
- Existing real timed 5-second timeout, 11/12 result and 110 XP/achievement passed; in-game practice return preserved. Synthetic local saves only.
- Exact implementation head [push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52302252604) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52302260056) passed. This roadmap update is documentation-only.

## Learning depth and feedback (10–24)

| Update | State | Scope and acceptance |
|---:|---|---|
| 10 | Merged | Group practice cards by explicit warning-sign taxonomy, with locale-parity test. |
| 11 | Merged | Filter lab by phishing, account protection, privacy and source verification; round sizes and progress agree. |
| 12 | Merged | Choose a short five-card round without changing timed challenge rewards. |
| 13 | Merged | Explain that authenticity cannot be determined from text alone; every ordinary card includes verification advice. |
| 14 | Merged | New fictional QR-code safety cases, no real QR or external URL. |
| 15 | Merged | New fake-support cases with safe prevention and trusted-adult guidance. |
| 16 | Merged | New app-permission scenarios, age-appropriate and mapped to Permission Port. |
| 17 | Merged | New privacy settings scenarios, never collecting actual accounts or identifiers. |
| 18 | Merged | New synthetic AI/deepfake warning-sign cases and source-checking actions. |
| 19 | Merged | New in-game-purchase and reward-scam teaching cases with no payment flows. |
| 20 | Merged | New cyberbullying and reporting choices with de-escalation guidance. |
| 21 | Merged | New password recovery/2FA cases using fictional credentials only. |
| 22 | Merged | Distinguish suspicious message from proven malicious content in UI and tests. |
| 23 | Merged | Add tactic explanation versus safe next action as separate lesson fields; locale completeness checks. |
| 24 | Merged | Add content editor lint for missing answer explanations, real URLs, mismatched IDs and placeholders. |

### Batch 10–15 acceptance evidence

PR #64 merged normally to main `0b9ea0a1186437a15d912f4fb56fbe76e6462697`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52318308661) passed. GitHub comparison confirmed zero content differences from tested final head.

Verified implementation head `58d7a72176be44611d96419e03e1360c1038357b`:
- Fresh locked dependencies, TypeScript, **301 tests in 43 files**, production bundle and PWA build passed.
- Four final actual browser cases passed: Egyptian Arabic/English at 1280×720 desktop and 390×844 emulated mobile. Every one of 18 bilingual practice cards (including all six new QR/support scenarios) matched its specific lesson, 16/18 result and two missed-card review, targeted 2/2 replay, translated category counts and pressed state, privacy filter and smaller-than-five round, source filter and exactly five distinct short-round cards, selected-round replay, progress/heading/keyboard and map/title return. Explicit caution present throughout; no save/XP mutation, horizontal overflow or page errors.
- Existing 12-card timed challenge remained unchanged. Real 5-second timeout, 11 correct, 110 XP and existing achievement verified again, as well as existing in-game map practice return.
- Exact implementation head [push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52311217266) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52311225510) passed. This roadmap update is documentation-only.

### Batch 16–21 acceptance evidence

PR #65 merged normally to main `86d83385912c213f29420848fa2647ee2174c1f8`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52321570325) passed; zero file differences from verified head.

Verified implementation head `460f57b5dd2bb385b54a49fd84841001419f12d3`:
- Locked dependency TypeScript, **301 tests in 43 files**, production/PWA build passed; catalog tests expanded in scope rather than inflating counts.
- Four final actual browser cases passed: AR/EN at 1280×720 desktop and 390×844 mobile emulation. All 30 fictional cards and 12 new related-island mappings (including Permission Port), 28/30 results, two accurate missed cards and targeted 2/2 replay, five-category counts, kindness two-card and source five-card short practice, progress/classification/heading/keyboard and return paths, caution even when a message is real. No progress/XP mutation, account API requests or account local-storage records in isolated guest mode, horizontal overflow or page errors.
- Existing 12-card timed mode verified: real 5-second timeout produced the scenario lesson; 11 correct yielded exactly 110 XP and the existing badge. In-game map practice return preserved.
- Exact implementation [push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52319311689) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52319361011) passed. This roadmap update is documentation-only.
- Separate showcase remains unchanged. `docs/showcase-refresh-draft.md` is suggested factual copy, not deployment, real-device, privacy-certification or licensing evidence.

### Batch 22–27 acceptance evidence

PR #66 merged normally to main `dab745138dbcb581d114fc6f056514c1e80f38c8`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52324150030) passed; zero file differences from verified head.

Verified application head `07c3f36ccc8cfe870a1e8c90f5a15db7c953bf76`:
- Locked dependencies, TypeScript, **304 tests in 44 files**, production bundle and PWA build passed. Content lint validates the 30 bilingual lesson/action pairs, duplicate/mismatched IDs, missing fields and fixture URLs/placeholders. Map helper tests match existing completion, unlock and star rules including legacy completion.
- All four actual browser cases passed (AR/EN at 1280×720 desktop and 390×844 mobile emulation); all 30 scenarios matched explanation, safe action and caution/not-proof classification, two missed-card recap and targeted replay; initial map recommendation, eight locked prerequisites and three star requirements. No practice XP/save mutation, guest account requests, horizontal dialog overflow or page errors.
- Separate actual timed browser case scrolled completed star requirements into view: recommendation advanced to island two; seven locked prerequisites now reference island two; earned completion/perfect quiz labels verified with actual visible DOM and screenshot. Original timed mode: real 5-second timeout, 11/12, 110 XP and existing badge unchanged; gameplay map return remained intact.
- [Push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52322675722) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52322686962) passed on application head. Final test-only adjustment waits for visible completed map row and reads exact label rather than transition-time innerText; no application code changed.

## Progress and lesson guidance (25–38)

| Update | State | Scope and acceptance |
|---:|---|---|
| 25 | Merged | Learning map shows next recommended topic based on explicit current progression, without new tracking. |
| 26 | Merged | Add clear locked-island reason and prerequisites without changing unlock rules. |
| 27 | Merged | Show which existing requirement remains for each island star. |
| 28 | Merged | Replay completed decisions directly from map without awarding duplicate decision XP. |
| 29 | Merged | Add safe quick-access quiz review for already completed island using existing content, no rewards. |
| 30 | Merged | Separate exploration, assessment and extra practice labels consistently in all menus. |
| 31 | Merged | First-visit contextual tutorial teaches map / lab / controls using dismissible local hints. |
| 32 | Merged | Add optional practice prompt after an imperfect island quiz, without forcing navigation. |
| 33 | Merged | Add one-page journey overview of nine island topics in guide. |
| 34 | Merged | Each island reference card has two age-appropriate, Egyptian Arabic / English glossary definitions (18 pairs across all nine islands). |
| 35 | Merged | Browsable golden-letter companion appendix: exact existing collection count and all 36 authored scenario tips. The collectibles never contained individual text; tips are accessible independently of collection. |
| 36 | Merged | Optional self-reflection checklist after island completion uses the existing four authored tips, native labelled checkboxes, no persistence, reward, gating, or real-world verification. |
| 37 | Merged | Game-only scoring disclaimer in quiz result, completed-island dialog and parent report clarifies that XP/stars/scores are not a qualification, certification, or evidence of a real message’s safety. |
| 38 | Merged | Save/reward audit: nine islands (once-only pickup, decision, milestone, unlock, boss and badge rewards), bonus and activity completion through UI-method tests, scored replay and existing legacy boss access; stale Next guard prevents unintended advancement before an answer, wrong campaign decisions or boss answers. |

### Batch 28–33 acceptance evidence

PR #67 merged normally to main `0a91aca7847834cc1e4ff61aa6d7b7fa6b110f16`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52325884707) passed.

Verified application head `fd2511acefaabe658ffb3a1ee53fb545f6a69756`:
- Locked dependencies, TypeScript, **305 tests in 44 files**, production/PWA build passed; review-availability fixture confirms only known completed decision IDs and previously finished quiz, including legacy save edge cases.
- All four actual AR/EN desktop/mobile emulated browser cases passed. From title → map, dismiss/reopen in-memory help; completed decisions replay with wrong choice and retry, completed quiz with miss and perfect replay; no timed bonus, no XP/best/answers/other save changes, no automatic navigation, no page errors. Nine guide lesson states and totals render and return to title.
- Ordinary scored island quiz regression passed separately in all four AR/EN desktop/mobile browser cases: two missed answer reviews, optional Safety Lab prompt only after imperfect scores, perfect retake retains normal bonus, keyboard focus, scroll reachability and no HUD overlap, gameplay HUD restored, review not persisted.
- Original gameplay map → practice return and timed challenge passed, including actual 5-second timeout, 11/12, exactly 110 XP and existing badge.
- [Push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52324907716) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52324933883) passed on exact application head. This final roadmap recording changes documentation only.

### Batch 34–38 acceptance evidence

PR #68 merged normally to main `0d96982829f4041eb7855d83a7d4bfd2cc8911da`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52344887651) passed, matching the tested final tree.

Application content tree `b5281fcb7378ce09cdbe6a4014da258f1a11dc40` on application head `e9ebc1973e09c0dbeb2b40aaeabca1162d9e17eb`, PR #68. [Push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52343890434) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52343928289) passed before the final audit-test/documentation-only commit.

- Locked local dependencies, TypeScript, **311 tests in 46 files**, production bundle and PWA build passed. The one additional test after the first build exercises original bonus and activity idempotence; it changes tests only.
- Four actual local Chromium browser cases passed (AR/EN at 1280×720 desktop and 390×844 emulated mobile) through title → guide, nine expandable reference cards, 18 definitions, 36 existing tips, correct synthetic letter counts and no save mutation, then gameplay → quiz → completion notice and optional reflection checkboxes. Mouse, native keyboard Space and emulated touch paths exercised, no extra save/XP, account requests, horizontal overflow or page errors. The quiz station is opened through the existing game/UI method on a synthetic completed-decision save, not by walking the entire world.
- Actual timed challenge regression passed: gameplay map to untimed practice return, real 5-second timeout, specific lesson, 11/12 correct, exactly 110 XP and the original achievement.
- Audit explicitly distinguishes repeated timed quiz/bonus attempts, earned once-only rewards and reward-free practice/guide/review. See `docs/progress-transition-audit.md`. Does not assert physical device, native screen-reader, crash-consistent multi-write save, or production deployment acceptance.
- Golden letters are collection items, not text-bearing collectibles; the appendix uses actual authored scenario tips, no fabricated one-to-one mapping or new collection rewards.

## Accessibility and input (39–55)

| Update | State | Scope and acceptance |
|---:|---|---|
| 39 | Merged | Keyboard-only title → practice configuration → answers/feedback/result → retry/exit. Native Space/Enter, summary disclosure, range arrows, and modal-only Tab/Shift+Tab retained; no accidental gameplay input in menus. |
| 40 | Merged | Return focus to the exact practice/map-review launcher (even when island rows are rebuilt), preserve the map modal/list scroll offsets, and restore nested menu launchers. |
| 41 | Merged | Name the top dialog by its visible heading, give dynamic learning/assessment/notice flows focusable headings, include read-aloud in keyboard navigation, scope live feedback and avoid inactive dialog exposure. |
| 42 | Merged | Explicit Egypt Arabic/English directional touch and controller instructions (both sticks/D-pad and action buttons), settings/guide text and labelled touch control group; gamepad Back returns from reward-free practice/review. |
| 43 | Merged | Eight configurable physical primary keys, conflict prevention, safe defaults and retained fixed alternates, native labelled selects, focus/keyboard hints, reset; save migration and reload tested. |
| 44 | Merged | Static reduced-motion DOM transitions/animations and visible timed banner/popup cleanup; shared scenery cloud/spinner/barrier motion suppressed across all five actual worlds, system preference honored; player and gameplay movement unchanged. |
| 45 | Merged | Selectable island quizzes without speed bonus, countdown/ticks suppressed, normal correct-answer base XP/completion unchanged, score/retry semantics clear. Timed Haku and separate reward-free lab unchanged. |
| 46 | Merged | Separate readable text colors from decorative accents; solid text surfaces for neon, readable semantic feedback and meter labels; measured 4.5:1 minimum in all five theme palettes. |
| 47 | Merged | 44×44 CSS-pixel minimum primary action targets; wrapping labels and reflowing controls/rows; actual AR/EN 320px workflows at 1.5 font scale, including HUD, hero and pause. |
| 48 | Merged | Permit browser zoom; use visual viewport dimensions for menu reflow, allow pinch without capturing menu gestures; verify actual pinch and desktop zoom-equivalent layout. |
| 49 | Merged | Short landscape dialogs use a single bounded scroll region and asymmetric physical safe-area padding in both directions; actual AR/EN mobile-emulated QA. |
| 50 | Merged | Explicit bilingual correct/incorrect labels and icons in assessment and lab feedback, labels on reviewed answers, lock/status icon plus text on island map. |
| 51 | Merged | Explicit Read aloud/Stop controls, replay current text, cancellation on transitions, local installed voice only; fallback text for unavailable/muted voices. |
| 52 | Merged | Repeatable bilingual guide for all 28 named sound cues and semantic gate text independent of audio availability. |
| 53 | Merged | Three named keyboard-operable camera presets, a synchronized custom range and localized current multiplier. |
| 54 | Merged | Active controller loss cancels input and pauses play; neutral gate before reconnect, explicit resume and pointer-capture failure/retry text. |
| 55 | Merged | Real browser AR/EN keyboard, focus, 2× zoom, scrolling and computed cue contrast regression; see PR acceptance evidence. |

### Batch 39–42 acceptance evidence

PR #69 merged normally to main `15454e81e52c9f326c60b2cac0bd0385cf8805dd`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52387788258) passed; identical tree to tested head `e1ed273801874f21f08c28e1c4acb9b7ae0f6bd2`.

- Unit tests: **314 in 46 files**, including three additional tests for native controls in HTML menus, original gameplay jump/movement and pause/resume. TypeScript and production/PWA build passed.
- Real local Chromium keyboard-only checks passed for AR/EN at 1280×720 desktop and 390×844 emulated mobile with reduced motion: title-to-practice using native Space/Enter, two-card practice, feedback/retry/result, Tab/Shift+Tab wrap including read-aloud, heading and modal accessible name assertions, precise title/map/rebuilt review launcher focus after Escape and preservation of both map scroll offsets. Native guide summary and settings range keyboard interaction also passed. No local synthetic save mutations or page errors. Additional EN desktop normal-motion case passed on the final build.
- Restored original gameplay map → practice return and actual 5-second timed miss, 11/12 correct, exactly 110 XP and existing achievement.
- Input labels describe the existing standard mapping. No physical controller/device, native screen reader, or native speech verification. No actual accounts, production data or deployment touched. Configurable remapping (43) remains planned.
- Re-run via `npm run test:keyboard` with a local Chromium and `npm run test:safety-lab` (use `SAFETY_LAB_TIMED_ONLY=1` for the timed regression). Browser fixture is entirely synthetic.

### Batch 43–45 acceptance evidence

PR #71 merged normally to main `a2a43bcc48010a2609dd0b708550d8dbab01e780`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52423287876) passed.

- TypeScript, production/PWA build, **318 unit tests in 48 files**, including new binding validation/save migration, real input mapping and world-motion invariants. Locked dependencies; no new runtime dependencies.
- Actual local Chromium AR/EN at 1280×720 desktop and 390×844 emulated mobile: legacy defaults, conflict-disabled remap, reload persistence, new and old physical keyboard events, fixed arrow movement, settings reset preserving progress and other preferences; a correct untimed quiz answer earned exactly 60 XP (base) and zero speed bonus. Station entry uses existing UI with synthetic completed decisions, not a complete world traversal.
- Static success feedback and popup/banner remain visible and independently clean up; all five actual worlds (story, neon, robots, paper, ocean) with OS-emulated reduced motion retained static cloud/spinner/visible barrier states over time, settings animations/transitions off, no runtime errors. Essential motion for world navigation/combat remains; no claim of full vestibular/physical device validation.
- Existing keyboard regression passed all four actual AR/EN desktop/mobile emulated cases: practice, return focus, map scroll, modal labels, summary/range native keys and unchanged synthetic save. Original Haku timed challenge real 5-second timeout, specific lesson, 11 correct, 110 XP and achievement preserved. No live data, payments, manual production deployment or license changes. Native accessibility technology and physical controller/touch hardware not verified.
- Run `npm run test:accessibility-preferences` with Chromium; `PREF_THEMES_ONLY=1` limits to five theme cases. No additional tests claimed until measured.

### Batch 46–48 acceptance evidence

- **Contrast (#46):** real Chromium, all five rendered themes; 16 measured text/surface pairs per theme (80 total), using computed CSS colors and WCAG relative luminance, target ≥4.5:1 for normal text. Minimum ratios: story 5.22, neon 5.73, robots 4.89, paper 4.53, ocean 4.71. This is a scoped semantic color audit, not a full WCAG-conformance or canvas-art audit.
- **Targets (#47):** both AR and EN at 320×568 with 1.5 font scale, 155 measured primary action/control instances per locale across title, settings, map, guide (including expanded reference), heroes, companions, app, account, lab configure/answer/feedback, gameplay HUD, pause and first-run hero selection. All measured ≥44×44 CSS px (0.5 CSS px rounding tolerance), no overlapping controls, clipped action text or horizontal overflow in the observed layouts.
- **Zoom (#48):** both locales passed actual Chromium `Emulation.setPageScaleFactor(2)` (640×720 layout viewport, 320px visual viewport), plus desktop 200%-zoom-equivalent viewport (640×360 CSS px at deviceScaleFactor 2); 146 measured action instances per locale/configuration, same menu paths including pause/first-run hero but not the HUD while zoomed. Real input operated each major menu, expanded reference and practice answer. Desktop test emulates zoom-equivalent layout, not browser chrome zoom.
- All 318 existing unit tests in 48 files passed alongside TypeScript and production/PWA build. EN 390×844 actual keyboard regression retained focus and scroll restoration including review launcher, native controls and unchanged synthetic save. Existing timed Haku challenge real five-second miss, specific lesson, 11/12 score, exactly 110 XP and achievement retained. No physical devices, native AT, account creation, live data, manual deployment, or license changes.
- Re-run `npm run test:readability` with local Chromium; `READ_CASE=tap|reflow|pinch`, `READ_LOCALE=ar|en`, and `READ_THEMES_ONLY=1` support focused reruns. Browser state is synthetic and isolated.

### Batch 49–51 acceptance evidence

- Both Arabic and English actual Chromium landscape mobile emulation at 844×390, 1.5 text scale, with asymmetric simulated safe areas (44px left, 28px right, 12px top, 24px bottom). Real configuration, practice choice/feedback and map-quiz answer/feedback controls stayed inside safe bounds, no horizontal overflow, scrollable dialogs, primary controls at least 44×44 CSS px (rounding tolerance 0.5px).
- Explicit icon + text feedback, reviewed correct/incorrect options, locked map status. Practice and map-review preserved complete synthetic save.
- Deterministic browser API double proves local matching-language voice selected rather than remote, current on-screen question and feedback replay, explicit stop, transition cancellation, translated remote-only failure text. No real speech synthesis/acoustic or physical-notch/device verification claimed; no network speech required.
- 318 unit tests and TypeScript/production/PWA build locally passed. No new runtime dependencies, real data, live deployment, or license changes.
- Re-run with `npm run test:landscape-narration` and an available Chromium (`LANDSCAPE_LOCALE=ar|en` narrows scope).

### Batch 52–55 acceptance commands

- `npm run test:input-recovery` uses a genuine Chromium browser with an isolated synthetic save. Controller and pointer-capture browser APIs are deterministic doubles, not physical controller/device verification. Checks all translated cues, muted gate fallback, presets, custom range persistence, disconnected pause, held-input suppression, and explicit resumption.
- `npm run test:readability` covers RTL/LTR narrow screens, desktop zoom-equivalent dimensions, mobile page zoom, reachable controls, focus/scroll restoration and computed contrast; the pinch variant combines keyboard-operated cue disclosure, scrolling, focus return and contrast. `npm run test:keyboard` covers separate existing menu keyboard workflows.
- `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab` retains original timed scoring checks. No new runtime dependencies, production deployment, real data or license changes.

## Exploration and game quality (56–68)

| Update | State | Scope and acceptance |
|---:|---|---|
| 56 | Merged (PR #75; main 18993d40, CI 52572939651) | Every named physical station is listed with eligibility and its real world route; optional tracking does not alter progress. |
| 57 | Merged (PR #75; main 18993d40, CI 52572939651) | All bridge approaches retain the return marker until the solid hub; synthetic position fixtures and real rendered beacon checks, distinct from full traversal #66. |
| 58 | Merged (PR #75; main 18993d40, CI 52572939651) | Localized static-friendly recovery notice naming the checkpoint area, route hint, stale input cleared; no scoring changes. |
| 59 | Merged (PR #76; main aacaa643, CI 52615691623) | Optional title-screen jump/dash rehearsal observes actual player events, with localized restart/exit and safe reset; isolated from all progression, play-time and auto-quality save writes. |
| 60 | Merged (PR #76; main aacaa643, CI 52615691623) | Real Ocean/Dolphin and Robot/Helper Bot colliders tested at four grazing angles each in portrait and landscape; center rays miss, sweep rays shorten the camera, including pending shake. |
| 61 | Merged (PR #76; main aacaa643, CI 52615691623) | All five heroes and all ten outfits keep the same Rapier capsule; neutral feet/core geometry, grounded wall contact and accepted jump tested. Cosmetic hair, sleeves and accessories intentionally overhang. |
| 62 | Merged (PR #77; main 43a6144f, CI 52652512531) | Real rendered owl and robot perch-to-flight-to-perch transitions at low/medium/high quality; synthetic XP fixtures, finite poses and retained root. |
| 63 | Merged (PR #77; main 43a6144f, CI 52652512531) | Disarm still-connected controllers on interruption until neutral, keep keyboard fallback; browser disconnect/replacement with held input and fresh resume. |
| 64 | Merged (PR #77; main 43a6144f, CI 52652512531) | Three-second grounded stationary hub hint in Arabic/English, responsive to keyboard/controller/touch and hints preference; never overrides earlier tutorial or station prompts. |
| 65 | Merged (PR #78) | Objective beacon within 3.4m keeps a smaller, stationary ground ring and hides stem/chevron; revised actual rendered near/far marker checks and reduced-motion regression. |
| 66 | Merged (PR #78) | Test all nine islands in each of five worlds through continuous actual Player/Rapier or game Input/Game.step movement, from hub to island and back; no position fixture or teleport; synthetic completed guest-save gate unlock only. |
| 67 | Merged (PR #78) | All five real world layouts have 72 shields and 27 letters per world with unique persistent indices, bounded positions, physical support and player-sized clearance; blocked shield placements relocated deterministically. |
| 68 | Merged (PR #79; main f8e697e6, CI 52721101318) | Bilingual scenario-specific safe actions, persistent boss HUD feedback, untimed shield retry and single transition after all fake letters. |

### Batch 59–61 acceptance commands

- `npm run test:movement-practice` uses a built local application and genuine Chromium keyboard/touch input for the Arabic and English drill. The opt-in mode does not award XP, mutate islands/tutorial completion, update expedition time, auto-quality settings or send score changes. Restart and fall reset only temporary motion and clear pending input; exiting returns to title. Synthetic fall position is explicitly a recovery fixture, not true island traversal (#66).
- `npm test -- --reporter=dot` includes the real themed camera obstacle regressions and all five avatar-model / Rapier collider parity cases. Camera tests use the actual themed scene and collider, including eight grazing orientations/aspect combinations in each world; avatar tests use real floor/wall contact and jump, validating the neutral core rather than claiming all animated ornaments fit the collision shape.
- `npm run build` covers TypeScript, production and PWA. `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab` preserves the original timed challenge regression. These are browser emulation/synthetic fixtures, not physical device, native assistive technology, production, real account or deployment validation. No new project dependency or license change.

### Batch 62–64 acceptance commands

- `npm run test:hub-companion` runs the built site in genuine Chromium and isolated synthetic guest saves. The controller/pointer APIs are doubles, not physical hardware testing. Real keyboard and Arabic narrow mobile touch events cover idle help, movement, interruption, replacement and opt-out. XP is set explicitly in fixtures to drive the rendered owl/robot perch and flight transitions at all three quality settings; no earned progress or actual account is implied.
- `npm test -- --reporter=dot` covers the stationary-hub gates and neutral recovery including keyboard fallback. `npm run build` covers typechecking, production build and PWA. `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab` retains original timed scoring checks. No dependency, license, production deployment or real account changes.

### Batch 65–67 acceptance commands

- `npm test -- --reporter=dot` runs actual Rapier traversals from spawn across every bridge out and back (45 routes); no fixture positioning; each frame displacement bounded. It also checks every layout collectible using collider support and capsule clearance, unique persistent IDs and horizontal/vertical bounds. Original shield positions are retained wherever clear; alternatives are deterministic, preserving saved indices.
- `npm run test:traversal-collectibles` uses the built local Chromium site with narrow Arabic touch and English keyboard title interaction, actual Input/Game.step accelerated synthetic analog navigation, unchanged pre-collected ID and XP fixtures, and rendered beacon near/far checks in reduced motion. Synthetic unlocks let movement be tested independently of lesson completion; not a human real-time campaign, physical gamepad/device or native assistive technology test.
- `npm run build` verifies TypeScript/production/PWA. `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab` preserves the existing timed challenge. No new dependencies, production deployment, real accounts or data, or licensing changes.

## Privacy, save integrity, offline (69–80)

| Update | State | Scope and acceptance |
|---:|---|---|
| 69 | Merged (PR #79; main f8e697e6, CI 52721101318) | Synthetic full version-2 fixtures reconstructed from checked-in historical save schemas; preserve completed progress and defaults for new fields. |
| 70 | Merged (PR #79; main f8e697e6, CI 52721101318) | Bounded local JSON parsing, coherent locale and safe island keys, original unreadable record preserved until explicit local replacement; no account pushes during recovery. |
| 71 | Merged (PR #80; main da3fc09e, CI 52758350106) | Explicit, bounded, versioned portable progress/preferences JSON; no names, local scoreboard, account credentials or arbitrary identifiers. Validate full shape and known authored IDs, confirm replacement, preserve destination nickname and board, persist local-only hold; refuse stale-tab changes or corrupt/truncated/newer files. |
| 72 | Merged (PR #80; main da3fc09e, CI 52758350106) | Arabic/English parent-facing Settings and guide describe no-account, optional account, temporary unreadable-save recovery and committed held-sync scope, nickname/code privacy, browser-storage loss and private backup files. |
| 73 | Merged (PR #80; main da3fc09e, CI 52758350106) | Inventory each SaveData/nested, local envelope, device account, D1 schema and static cache field; test coverage of the inventory with synthetic records only; mark follow-up minimization/retention gaps. |
| 74 | Merged (PR #81; main 9dd39c43, CI 52800215887) | Safe in-memory save fallback, warning and sync pause when storage read/write fails; refuse overwrite of unread original and block update reload while unsaved. |
| 75 | Merged (PR #81; main 9dd39c43, CI 52800215887) | Keep waiting worker across active quiz/practice, refuse delayed controller reload during lessons and preserve progress on explicit safe update. |
| 76 | Merged (PR #81; main 9dd39c43, CI 52800215887) | Controlled cached production build offline practice, accurate quiz recap, explicit update and subsequent offline reopen with synthetic guest. |
| 77 | Merged (PR #82; main 5d52a72b, CI 52841796142) | Verify real offline Arabic and English text, direction, rendered custom-font glyphs and loaded locale subsets across all five themes after controlled cached reopen. |
| 78 | Partial (not counted) | [Source-only review](account-retention-review.md) and actual Worker/D1 SQL through disposable SQLite. No production retention, provider backup/log expiry or deployed deletion policy verified. |
| 79 | Merged (PR #82; main 5d52a72b, CI 52841796142) | Localized scope and one explicit confirmation; clear local run only, preserve language/hero/accessibility/settings/cosmetics/score board and account record, persist local-only hold. Cancel, quota, unreadable, stale-tab and async account guards. |
| 80 | Merged (PR #83; main ed4b58e8, CI 52861948014) | [Exact dependency and advisory audit](dependency-audit-2026-12-31.md) of both checked-in lockfiles; point-in-time results, package declarations and remaining artifact-level notices; no project license grant. |

## Teacher/guardian experience (81–88)

| Update | State | Scope and acceptance |
|---:|---|---|
| 81 | Merged (PR #83; main ed4b58e8, CI 52861948014) | Separate bilingual 30-minute classroom outline, offline cached and printable A4; no player report, identifiers or sign-in. |
| 82 | Merged (PR #83; main ed4b58e8, CI 52861948014) | Six short fictional bilingual discussion prompts, shared verbally, reveal/hide a suggested safer habit; no scoring, timer, input, network or saved progression. |
| 83 | Merged (PR #84; main c7e7e85d, CI 52876285133) | Bilingual, age-appropriate child and adult conversation guidance on classroom outline and discussion screen; stop, seek trusted adult, listen without blame, keep individual concerns private; offline and not scored. |
| 84 | Merged (PR #84; main c7e7e85d, CI 52876285133) | A4 progress-only layout with print-safe typography and logical direction; omit names, account details, storage-status details and signature lines from both report/whole guide; no hidden report print from unrelated screens. |
| 85 | Merged (PR #84; main c7e7e85d, CI 52876285133) | Explain attempt-based accuracy including retries, best quiz result, exploration rewards, distinguish no attempts from zero accuracy and suggest an unscored fictional transfer conversation. |
| 86 | Merged (PR #85; main 5af52cde, CI 52906944616) | Nine semantic lesson reference cards from actual localized glossary and decision tips, three A4 print sheets, no saved inputs or progress. |
| 87 | Merged (PR #85; main 5af52cde, CI 52906944616) | Bilingual school/device-owner permission, online setup, cache readiness, offline reopen and shared-device privacy steps; existing app controls and paper fallback. |
| 88 | Planned | Conduct consent-based educator usability review if owner arranges it; results are not assumed. |

## Engineering, validation and deployment (89–100)

| Update | State | Scope and acceptance |
|---:|---|---|
| 89 | Merged (PR #85; main 5af52cde, CI 52906944616) | Required unit-test step in existing build CI job, same frozen lock and existing production build; no branch-protection policy change. |
| 90 | Merged (PR #86; main e8b4aa3f, CI 52937287603) | CI executes real PWA update and original timed-challenge regression beyond existing classroom checks, with documented setup and bounded job times. |
| 91 | Merged (PR #86; main e8b4aa3f, CI 52937287603) | Replace removed TypeScript 7 transpileModule API and brittle regex/VM extraction with installed Vite fixture-module loader; run real journey and AR/EN practice. |
| 92 | Merged (PR #86; main e8b4aa3f, CI 52937287603) | Deduplicate four identical fonts, enforce final output budgets and duplicate detection, verify actual cache/font rendering in both locales and five themes. |
| 93 | Merged (PR #87; main 2cf13494, CI 52970360973) | Profile scene and UI performance on low-quality mode; record reproducible benchmark, no fake FPS claims. |
| 94 | Planned | Test actual Android device installation, touch, offline and progress save; device required. |
| 95 | Planned | Test actual iPhone Safari/PWA installation, orientation, touch and offline; device required. |
| 96 | Merged (PR #87; main 2cf13494, CI 52970360973; rights still unresolved) | Audit build artifacts, dependency notices and existing media provenance before considering an OSS license. |
| 97 | Partial, uncounted | Verify ownership/access to Vercel project serving configured domain and its Git/source mapping. |
| 98 | Partial, uncounted | Preview exact approved main build and compare static asset fingerprints; deploy only after explicit permission. |
| 99 | Partial, uncounted | Verify approved production domain exact deployment, installability, old-cache update and rollback plan; no automatic manual deploy. |
| 100 | Candidate, exact-head CI required | [Reproducible release-readiness checklist](release-readiness.md) and fail-closed artifact identity checks: generated PWA coverage, exact SHA-256 tree, offline comparison, explicit unresolved release gates and owner actions. |

**Scope safeguards:** practice and educational changes must preserve existing timed rewards, island unlock rules, PWA save compatibility, no unnecessary data collection and no false claims. Public repository visibility alone does not grant asset reuse. Any deployment or license change needs separate authorization and verification.

### Batch 68–70 acceptance commands

- `npm test -- --reporter=dot`: synthetic records reconstructed from actual historical v2 field sets at `2c20c8c`, `ff81d3e`, and the parent of `c9a5565`. Preserve historic fields, default only newer ones, and grandfather the completed-eight-island gate. Unsupported version, malformed, oversized UTF-16 record (128 Ki code-unit bound), stale-tab changes, prototype keys and blocked account writes are covered. Original unreadable local record remains until explicit local replacement; temporary play does not persist or push account progress. Explicit replacement keeps a local-only recovery hold across reload/reset; no upload or automatic pull until explicit complete historic/canonical v2 cloud restoration (reject version-only/truncated/corrupt progress) or a deliberate new account. Conflict responses do not blindly advance write revisions. No actual recovery of unreadable contents is claimed.
- `node scripts/boss-save-recovery-check.mjs`: isolated built local Chromium with synthetic unlocked guest saves; actual boss station touch/keyboard and UI wrong/retry/correct options, actual Game.step/Boss.touch using position fixtures for letter contact only; no hidden reward/phase mutations. Verify six fake gate, real/fake safe guidance, all three shields, victory, and malformed/oversized original retained through reload until explicit replacement. This is not a human full campaign or physical-device test.
- `npm run build` includes typecheck and production/PWA asset generation. `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab` retains the original timed scoring regression. Existing PWA browser checker can use `CHROMIUM_PATH` for the same isolated test executable. No production, dependency, license, or real account/data changes.

- For account-enabled UI verification, build with `VITE_ACCOUNTS_API=/synthetic node_modules/.bin/vite build --outDir /tmp/nexo-account-recovery-test`, then `NEXO_ACCOUNT_TEST_DIST=/tmp/nexo-account-recovery-test node scripts/account-recovery-check.mjs`. The local route is mocked; assert zero upload requests, equal-revision cloud restore after explicit confirmation, and clear the persisted hold only after valid local replacement. No live service or actual account.

### Batch 71–73 acceptance commands

- `npm test -- --reporter=dot`: strict versioned portable projection, all three historical synthetic v2 shapes, independent file version and size, exact canonical typed shape/known authored IDs, bounded XP, unknown/nested names/credentials/metadata rejection, stale-tab/failed-storage refusal, local hold across reload/reset, deferred source-account response guard, and persisted-field inventory coverage against SaveData, account type and D1 schema. No real data.
- Build the isolated account-enabled UI with `VITE_ACCOUNTS_API=/synthetic node_modules/.bin/vite build --outDir /tmp/nexo-portable-test`; run `NEXO_PORTABLE_TEST_DIST=/tmp/nexo-portable-test node scripts/portable-save-check.mjs`, optionally set `CHROMIUM_PATH` to an available Chromium executable. The mock API stays on loopback. Checks name-free download, broken/truncated/oversized/newer-file rejection, confirmed/cancelled imports, cross-language reload, current-device nickname and scoreboard preservation, guest and connected account cases, local-only hold and subsequent setting writes. Set `NEXO_PORTABLE_DEFAULT_ONLY=1` with an isolated copy of the ordinary account-disabled production build to check disabled-account copy; the recovery checker also distinguishes unsaved temporary recovery from committed held saves. The browser fixture is synthetic; no physical-device, native AT, actual cloud account or deployment claims.
- `docs/persisted-data-audit.md` inventories client preferences/progress data, nested island/board values, local envelope, device account, D1 account/token columns and static caches. It explicitly distinguishes actual guest vs optional account sync, data minimization decisions and unverified infrastructure/retention (#78).
- `npm run build`, `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab`, `npm run test:pwa`, and the existing isolated `scripts/account-recovery-check.mjs` preserve production bundle, original timed scoring and recovery/update behavior. No dependency, license, account schema, real-account or production deployment changes.

### Batch 74–76 acceptance commands

PR #81 merged normally to main `9dd39c43abdbf5905dea6e09aadd5e7c79532441`; [postmerge CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52800215887) passed. Exact verified implementation head `0c6fddbdd505cb7ea531253b109112ad9c34289f`; 385 tests in 57 files, all eight existing PWA checks and real timed challenge retained.

- `npm test -- --reporter=dot`: synthetic quota and getter failures, unobserved original preservation, memory-only preferences/export, retry and paused sync; storage-only failure cannot start cloud restore or advance its revision after an in-flight read or failed local setItem. Existing-account restore writes the validated local cloud copy before advancing account metadata; identity creation/sign-in ordering is unchanged.
- `npm run build`; `node scripts/offline-lessons-check.mjs`: isolated Chromium service-worker controlled production copy, waiting worker discovery and delayed activation while a practice lesson is active, explicit safe offline reload, actual short practice and completed-map quiz recap with no progression/reward changes. The worker delay is only in the temporary browser fixture. The same test exercises disabled browser storage and quota failures with real settings and portable-file download. No physical device or OS installation claim. The disconnected fixture rejects all server requests; only a browser worker refresh check can occur, not game assets or account API. The isolated account-recovery browser script also verifies an ordinary connected quota error does not expose a cloud-restore action or change saved bytes/revision.
- `SAFETY_LAB_TIMED_ONLY=1 npm run test:safety-lab`; `npm run test:pwa`: original timed scoring and eight previous offline/update regressions. Synthetic guest only, no real data or production deployment.

### Batch 77–79 candidate acceptance evidence

- #77: `node scripts/offline-fonts-reset-check.mjs` against the production/PWA build in actual headless Chromium 158, two isolated synthetic guest browser contexts. Install then control a cached build, disable ordinary HTTP cache, disconnect browser and reject server requests. Reopen each of story, neon, robots, paper and ocean in Egyptian Arabic and English (ten cases). Every case verifies document language/direction, exact rendered localized Settings heading and scope body text, loaded locale-specific Baloo Bhaijaan 2 and Noto Kufi Arabic faces via FontFaceSet, actual custom display/body glyphs via CDP, and the real practice question/feedback. All four public font resources are precached; the application rendered on every cached reopen. No network-served assets or account requests; the fixture rejected 18 browser worker refresh checks. No claim of physical hardware, font appearance on Safari or native accessibility technology.
- #79: same script verifies Arabic/English offline guest reset plus the separate account-enabled local build (`VITE_ACCOUNTS_API=/synthetic node_modules/.bin/vite build --outDir /tmp/nexo-local-reset-test`, then `NEXO_RESET_TEST_DIST=/tmp/nexo-local-reset-test node scripts/offline-fonts-reset-check.mjs`). In all four contexts, cancellation and synthetic quota failure preserve exact memory and durable save; each action uses one explicit confirmation. Success clears only the named run fields, retains settings/cosmetics/score board and exact account/unrelated storage bytes, persists the local-only hold and retains it across reload and subsequent preference edits. Mocked connected initially-unheld and previously-held cases made one initial GET total and no subsequent requests or writes. Unit tests cover stale tabs, unreadable originals, queued debounced pushes and in-flight pulls; no already-sent request can be recalled.
- #78 stays **partial, uncounted**. [Review](account-retention-review.md) documents the checked-in Worker and schema plus two actual SQL tests in an in-memory SQLite fixture; no automatic TTL in reviewed logic, successful authenticated two-statement deletion, device cap, unrelated account preserved, and a simulated second-statement failure showing why deletion is non-atomic. No actual deployed Worker/D1, infrastructure access logs, retention durations, backups or production policy were inspected. No provider/API/schema behavior changed.
- `npm test -- --reporter=dot`: 391 tests in 59 files (Node 24, including two SQLite cases); `npm run build` and TypeScript passed, 70 verified precached assets. Existing real timed Haku challenge retained the 5-second miss, specific lesson, 11/12 correct, 110 XP and achievement. All eight prior PWA checks passed including delayed/explicit update and offline reopen; prior cached offline practice/quiz recap and denied/quota regressions passed. Prior isolated connected recovery verified three mock GETs / zero writes, and separate quota-only one GET / zero writes.
- Extra real 320×568 narrow-viewport check at 1.5 text scale: 171 measured action targets per locale (342 total), no horizontal overflow, overlapping controls or clipped action text; menu and practice navigation passed.
- Test browser installed outside repo, no manifest/dependency or license changes. All fixtures synthetic, no production/manual deployment or real-account changes. Exact branch review and push/PR CI are prerequisites for integration; #78 must not be counted until remaining evidence exists.

### Batch 80–82 candidate acceptance evidence

- #80: [Dependency inventory and advisory snapshot](dependency-audit-2026-12-31.md); exact SHA-256 inputs, 94 package versions per checked-in lock, five version divergences; 48 installed declared license metadata and 46 platform-optional lock declarations, exact registry checks on five differing pnpm resolutions. Both official registry audit commands return zero known advisories at this check, not a security/compliance guarantee. No license grant, dependency or artifact changes. #78 remains partial; no production retention claim.
- #81/#82: [Classroom usage and offline test](classroom-guide.md). Four 30-minute suggested teaching segments and six fictional topic cards in Arabic and English. Browser print action and normal print stylesheet scopes from both classroom and discussion, actual PDF output in both locales, 1 page A4 each, visually reviewed; a populated synthetic guide remains hidden and no identifiers printed. Real offline cached production build, account/save/hold/unrelated key unchanged; back/restart, all six prompts, reveal/hide, keyboard path, and disabled boundary controls. No learner answers, points, timer, ranking or network actions; two rejected background service-worker checks only in each 390px and 320px/150% text-scale test; narrow controls, no clipping/overlap/overflow. Existing connected reset fixture passed in Arabic (initially unheld) and English (previously held) with one initial synthetic GET total and no subsequent account writes or calls. Eight prior PWA checks passed.
- Local npm and frozen pnpm installation/build, TypeScript, 394 tests in 60 files; PWA manifest verifies 70 precached files. Both locks unchanged. Existing timed challenge retained five-second miss, 11 correct, 110 XP and achievement on normal rerun. First run had a failed raw map-name assertion: pre-existing renderMap includes aria-hidden guardian initials until a lazy portrait paints, while its recommendation uses only the island name. Neither production map nor scoring logic was changed. A corrected semantic assertion excludes just decorative aria-hidden text; optional SAFETY_LAB_DELAY_PORTRAIT=1 delayed the local portrait chunk, reproduced the old raw-text failure condition, verified the actual recommended island and passed the entire original timed scoring regression. Additional offline/PWA validation reported separately on the candidate PR. The local fixture uses headless Chromium 158, not a device/printer/educator usability test. No real data, deployment, schema, license or dependency changes.

### Batch 83–85 candidate acceptance evidence

- #83: age-appropriate bilingual safety guidance available on both classroom and discussion screens, including an example child request for help, trusted-adult escalation without blame, private rather than public discussion, and no disclosure of real messages or account codes. Existing six unscored fictional cards remain unchanged.
- #84/#85: cached local production Chromium 158, Arabic and English at 320 × 568 and 150% text scale in dark theme. Both real print buttons checked; corrected a pre-existing zero-delay print scope race that actually produced the whole four-page guide during a report print. After retaining scope through the print dialog, each report and classroom outline printed one A4 page (594.96 × 841.92 pt); inspected rendered pages in both languages. Both report-only and whole-guide output exclude synthetic nickname, connected account row, token, code and score-board name; no signature line or browser-storage status printed. Hidden report stays hidden from title print. Connected local-hold build uses a loopback-only configured account endpoint with zero API requests; no real account or remote connection. Preserved exact save, account, unrelated key, and recovery-hold state through all printable screens and offline reloads.
- Accurate zero-attempt state shown in Arabic; English synthetic 11/12 attempts shown as 92%. Report explains recorded attempts/retries, best quiz result and reward interpretation, plus an unscored fictional help conversation and explicit inability to infer practical competence. No added scores, saved answers, or learner inputs.
- Reproduce via `pnpm run build && node scripts/classroom-check.mjs`. For the held synthetic account build, use `VITE_ACCOUNTS_API=/synthetic node_modules/.bin/vite build --outDir /tmp/nexo-report-connected`, copy `dist/share` from the ordinary build into that temp build, run `DIST_DIR=../../../../tmp/nexo-report-connected node scripts/build-pwa.mjs` (adjust relative path for your checkout depth), then `NEXO_REPORT_TEST_DIST=/tmp/nexo-report-connected node scripts/classroom-check.mjs`. Each isolated offline fixture rejects only two browser worker-refresh requests; no remote assets or account routes. 394 tests in 60 files passed; build/typecheck/70 precached files passed. Native printer, Safari print dialog, physical hardware and teacher usability are not claimed. No dependencies, licenses, schema, deployments or real data changed.

### Batch 86, 87 and 89 candidate acceptance

- #86: [Classroom reference sheets](classroom-guide.md#lesson-reference-sheets). Actual nine island definitions and two tips per island, validated against both original content bundles; all cards are independent of game progress. New dedicated screen and print-only scope. Actual Chromium fixture exercises keyboard and touch controls, 320px at 150% text scale, separate three-page A4 PDF per locale, visible semantic headings and no private guide/report, controls or identifiers.
- #87: [School offline setup](classroom-guide.md#school-offline-setup). Guide explicitly requests permission from school IT/device owner and does not bypass installed app or storage restrictions. Existing PWA cache readiness and app panel are reused instead of promising installation. Controlled local fixture caches production assets, closes network access, reloads, exercises both locales' steps and existing install/download panel and paper fallback; no player inputs, saved progression or remote calls. No OS-level installation, actual school device/policy or teacher usability is claimed. #88 remains planned and uncounted pending owner-arranged educator consent.
- #89: existing frozen-lock GitHub CI build job now gates production build on successful `pnpm test`; focused classroom/offline browser regression after build. Job success is not a claim that branch-protection rules changed. No dependencies, licenses, schema, deployment, real data, or native printer/device tests.


### Batch 90–92 candidate acceptance

- #90: Required CI browser step executes `pnpm test:pwa` and `SAFETY_LAB_TIMED_ONLY=1 pnpm test:safety-lab`, plus existing classroom checks. See [browser CI and bundle verification](browser-ci-and-bundle.md). Prior unit/build/classroom checks retained.
- #91: Current locked TypeScript 7.0.2 exposes no `transpileModule`. Vite's existing module transform reads only checked-in source fixture modules in middleware mode and closes before regression servers start. Journey and both practice locale flows run from production output with synthetic local records; no raw-source VM or regex fixture extraction.
- #92: Actual fresh locked build: four duplicate hashed font copies removed by referencing their existing public URLs in CSS, matching preloads and preserving font source bytes/notices. Final output gzip-9 estimate 9,324,247 → 9,096,429 bytes (−227,818); font bytes 455,408 → 227,704 (−50%); raw output 12,941,136 → 12,712,853 bytes; PWA entries 70 → 66. Final script checks aggregate JS/CSS, fonts, share, full transfer and raw size and identifies identical font bodies. Unit fixtures reject duplicate bodies and over-budget final share output. Browser acceptance requires verified cache exactly four original font URLs, custom rendered glyphs AR/EN in all five themes and existing guest reset. No dependency/license/schema/live-account/production deployment changes. These are file-based estimates, not real HTTP/CDN bandwidth measurements or physical device/browser storage tests.

### Batch 93 and 96–99 evidence

- #93: run `pnpm run build && node scripts/low-quality-benchmark.mjs`; use `CHROMIUM_PATH` only for a compatible locally installed Chromium. CI executes the actual production entry point in the locked Playwright browser and explicitly requests software rasterization. Each bilingual synthetic guest starts the real game at low quality with auto-quality disabled, enters the map via its real HUD control, and measures 3 seconds of animation-frame intervals, draw calls, triangles and canvas size per view. The console output records browser, renderer and viewport plus p50/p95/max, not a promised FPS or hardware benchmark. Map action-to-visible timing includes driver overhead. The local browser package was present but the locked download was blocked (403); local timing was unverified. [Verified main CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52970360973) passed the actual software-rendered benchmark. Candidate push/PR runs 52969308755 and 52969320630 measured bilingual scene median 204 draw calls and 15,520 triangles; map 201 and 15,160. Frame intervals vary with software scheduling; no real device FPS claimed. Physical Android/iPhone (#94/#95) remain unverified.
- #96: [artifact and media notice review](artifact-provenance-review.md), [machine-readable snapshot](artifact-inventory-2026-12-31.json); reproducible script hashes each final artifact and matches shipped media against checked-in bytes. No creator or distribution rights asserted. Full runtime notices and actual font license text remain release blockers, as do unresolved media provenance and owner licensing decision.
- #97–99: configured hostname served HTTP 200 with Vercel response headers but the authenticated visible team found zero projects for exact repository URL or name search, and the deployment lookup by exact hostname returned 404. The public HTML references older assets than the approved main build. No project mapping, exact authorized preview, exact production deployment, production installability, old-cache update or rollback exercise established. No deployment was attempted.
- Local frozen pnpm build and 399 tests in 61 files passed, 66 precached entries. No license, dependency, schema, source behavior, live data or deployment change. #78/#88 remain incomplete.

### Update 100 candidate acceptance

- Run the existing frozen-lock CI, then the native Node release-readiness tests and the exact local build fingerprint/verification commands in [the checklist](release-readiness.md). The report records the actual checkout SHA, working-tree state, PWA version and every final artifact hash, including the worker. Any missing, extra, linked, duplicated, changed or stale-precache file is rejected. This is not a deployment, rights grant or release approval. #100 does not complete #78, #88, #94, #95 or #97–99; the rights actions under #96 remain unresolved.
