# NEXO — 100 verifiable updates

This is a numbered engineering roadmap, not a claim of 100 shipped features. The baseline is the existing nine-island bilingual 3D PWA, not a blank application. Updates 1–27 were merged into main; 28–33 are implemented and verified in draft PR #67; 34–100 remain planned. An item is complete only when its acceptance evidence exists. Production verification and source/asset licensing are independent of code integration.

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
| 28 | Verified draft | Replay completed decisions directly from map without awarding duplicate decision XP. |
| 29 | Verified draft | Add safe quick-access quiz review for already completed island using existing content, no rewards. |
| 30 | Verified draft | Separate exploration, assessment and extra practice labels consistently in all menus. |
| 31 | Verified draft | First-visit contextual tutorial teaches map / lab / controls using dismissible local hints. |
| 32 | Verified draft | Add optional practice prompt after an imperfect island quiz, without forcing navigation. |
| 33 | Verified draft | Add one-page journey overview of nine island topics in guide. |
| 34 | Planned | Add island glossary for key words, translated in Egyptian Arabic and English. |
| 35 | Planned | Present existing gold-letter tips in a browsable island appendix. |
| 36 | Planned | Add clean end-of-island actionable checklist using existing scenario tips. |
| 37 | Planned | Teach distinction between learning score and security expertise; no certification implied. |
| 38 | Planned | Audit every progress transition against save compatibility and duplicate rewards. |

### Batch 28–33 acceptance evidence

Verified application head `fd2511acefaabe658ffb3a1ee53fb545f6a69756`:
- Locked dependencies, TypeScript, **305 tests in 44 files**, production/PWA build passed; review-availability fixture confirms only known completed decision IDs and previously finished quiz, including legacy save edge cases.
- All four actual AR/EN desktop/mobile emulated browser cases passed. From title → map, dismiss/reopen in-memory help; completed decisions replay with wrong choice and retry, completed quiz with miss and perfect replay; no timed bonus, no XP/best/answers/other save changes, no automatic navigation, no page errors. Nine guide lesson states and totals render and return to title.
- Ordinary scored island quiz regression passed separately in all four AR/EN desktop/mobile browser cases: two missed answer reviews, optional Safety Lab prompt only after imperfect scores, perfect retake retains normal bonus, keyboard focus, scroll reachability and no HUD overlap, gameplay HUD restored, review not persisted.
- Original gameplay map → practice return and timed challenge passed, including actual 5-second timeout, 11/12, exactly 110 XP and existing badge.
- [Push CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52324907716) and [PR CI](https://github.com/moatazsmohamed/nexo-game/actions/runs/52324933883) passed on exact application head. This final roadmap recording changes documentation only.

## Accessibility and input (39–55)

| Update | State | Scope and acceptance |
|---:|---|---|
| 39 | Planned | Keyboard-only title-to-lesson-to-exit path, with no focus escape into canvas. |
| 40 | Planned | Restore actual launcher focus after every practice return, including map scrolled position. |
| 41 | Planned | Consolidate modal accessible names and focus handling across every flow. |
| 42 | Planned | Label directional touch/gamepad operations in both languages. |
| 43 | Planned | Add configurable keyboard bindings, default mapping and validation; save migration tested. |
| 44 | Planned | Reduced-motion audit for every animated dialog, success effect and world theme. |
| 45 | Planned | User-selectable untimed accessibility alternative for speed-only quizzes, reward semantics documented. |
| 46 | Planned | Text contrast audit across all five themes, minimum target documented and measured. |
| 47 | Planned | Confirm all primary action tap targets at 320px and 1.5 font scale. |
| 48 | Planned | Prevent text overlap at 200% browser zoom in all major menus. |
| 49 | Planned | Responsive handling for landscape phones and safe areas in lab/quiz screens. |
| 50 | Planned | Color-independent icons and text for correct/wrong/locked states. |
| 51 | Planned | Improve narration controls with stop/replay and no external speech dependency requirement. |
| 52 | Planned | Provide repeatable text instruction for all audio-only cues. |
| 53 | Planned | Add optional camera sensitivity presets with accessible names. |
| 54 | Planned | Input disconnect/reconnect recovery for gamepad and pointer lock. |
| 55 | Planned | Regression test focus, zoom, scrolling, and contrast keyboard/RTL/LTR combinations. |

## Exploration and game quality (56–68)

| Update | State | Scope and acceptance |
|---:|---|---|
| 56 | Planned | Ensure every named world station appears on the map and route graph. |
| 57 | Planned | Check navigation beacons when a player moves backwards along every bridge. |
| 58 | Planned | Add a safe visual orientation hint after falling and respawning. |
| 59 | Planned | Add recoverable practice-only tutorial for jump and dash without changing campaign rewards. |
| 60 | Planned | Improve camera obstacle tests at edge cases in Ocean and Robot worlds. |
| 61 | Planned | Validate all hero hitboxes against matching physics sizes. |
| 62 | Planned | Verify companion animation transitions at every quality level. |
| 63 | Planned | Add gamepad reconnection and interrupted-input journey regression. |
| 64 | Planned | Add optional stationary hub interaction help for new players. |
| 65 | Planned | Ensure visual objective beacon remains unobtrusive in proximity and reduced motion. |
| 66 | Planned | Test every island traversal and return route using real movement, no teleport fixture. |
| 67 | Planned | Verify collectable totals and bounds for each world layout. |
| 68 | Planned | Expand boss scenario feedback and retry guidance while preserving existing phase gates. |

## Privacy, save integrity, offline (69–80)

| Update | State | Scope and acceptance |
|---:|---|---|
| 69 | Planned | Save schema compatibility fixtures from preserved historical versions. |
| 70 | Planned | Recover gracefully from malformed and oversized local save records. |
| 71 | Planned | Optional local save export/import with validation and explicit overwrite confirmation; no upload. |
| 72 | Planned | Explain device-local saves and optional account scope clearly to parents. |
| 73 | Planned | Audit every persisted field for necessity; no actual child data in test fixtures. |
| 74 | Planned | Add synthetic quota-exceeded/storage-disabled fallback tests. |
| 75 | Planned | Verify cache-update process never resets progress or auto-reloads active lessons. |
| 76 | Planned | Test offline practice and quiz recap from installed cached build, no live accounts. |
| 77 | Planned | Verify offline Arabic and English text/fonts across all themes. |
| 78 | Planned | Document account service data retention and deletion only after actual authorized implementation review. |
| 79 | Planned | Provide clear local reset scope and one explicit confirmation, preserving unrelated settings as specified. |
| 80 | Planned | Audit dependency licenses and security advisories; no project license grant without owner evidence. |

## Teacher/guardian experience (81–88)

| Update | State | Scope and acceptance |
|---:|---|---|
| 81 | Planned | Add printable offline classroom lesson outline with no player identifiers. |
| 82 | Planned | Create a non-scored group discussion mode with short fictional prompts. |
| 83 | Planned | Include clear suggested safety conversations and adult escalation guidance. |
| 84 | Planned | Improve existing local progress-print layout for Arabic and English on A4. |
| 85 | Planned | Explain score limitations and that the game does not verify practical competence. |
| 86 | Planned | Add accessible printable reference cards with actual lesson content and no tracking. |
| 87 | Planned | Add instructions for using installed offline PWA with school permissions. |
| 88 | Planned | Conduct consent-based educator usability review if owner arranges it; results are not assumed. |

## Engineering, validation and deployment (89–100)

| Update | State | Scope and acceptance |
|---:|---|---|
| 89 | Planned | Make unit tests a required CI stage, alongside existing production build. |
| 90 | Planned | Make focused browser regression reproducible in CI with compatible Chromium and documented resources. |
| 91 | Planned | Update older browser fixture loaders for native TypeScript compatibility; rerun affected suites. |
| 92 | Planned | Add bundle budgets with named reductions and measured before/after transfer sizes. |
| 93 | Planned | Profile scene and UI performance on low-quality mode; record reproducible benchmark, no fake FPS claims. |
| 94 | Planned | Test actual Android device installation, touch, offline and progress save; device required. |
| 95 | Planned | Test actual iPhone Safari/PWA installation, orientation, touch and offline; device required. |
| 96 | Planned | Audit build artifacts, dependency notices and existing media provenance before considering an OSS license. |
| 97 | Planned | Verify ownership/access to Vercel project serving configured domain and its Git/source mapping. |
| 98 | Planned | Preview exact approved main build and compare static asset fingerprints; deploy only after explicit permission. |
| 99 | Planned | Verify approved production domain exact deployment, installability, old-cache update and rollback plan; no automatic manual deploy. |
| 100 | Planned | Publish reproducible release checklist with evidence, unresolved device/rights limits and maintenance owner. |

**Scope safeguards:** practice and educational changes must preserve existing timed rewards, island unlock rules, PWA save compatibility, no unnecessary data collection and no false claims. Public repository visibility alone does not grant asset reuse. Any deployment or license change needs separate authorization and verification.
