# Showcase factual correction — draft for owner review

This note proposes later copy for the separate `nexo-showcase` README. That repository has **not** been edited, and no asset or licensing rights are asserted. It currently contains an older three-world gallery, describes eight islands, and makes a contradictory private-source statement despite linking the public game repository.

## Suggested replacement copy

**NEXO · نِكسو — learn safer digital choices through play.** A bilingual Arabic-first 3D browser/PWA game, with nine educational islands and five selectable visual worlds (storybook, neon, paper, robotics and ocean). The game repository is publicly viewable at [nexo-game](https://github.com/moatazsmohamed/nexo-game), with runnable source and build/test instructions. This separate gallery shows historical in-game screenshots demonstrating the older three-world edition; it is not a current release or deployment report. Public source visibility does not grant reuse rights in source, illustrations or assets; a project license and media provenance must be verified separately.

**Guest play:** The nickname prompt explicitly requests a fictional nickname, not a real child's name. The guest save uses device-local storage (source: `src/engine/save.ts`), and local practice does not require an account. The optional account-sync implementation takes a nickname and player code when configured via `VITE_ACCOUNTS_API`; do not describe that mode or current production as guest-only or as independently privacy-certified. No actual player records or account API were accessed during local verification. New browser screenshots use an isolated synthetic guest profile.

**Technical evidence:** Three.js, Rapier, TypeScript, Vite and a PWA build with local save/offline support. Browser emulation in Chromium is not the same as an actual iPhone or Android test. Link the game repo and exact CI runs for the tested code; do not state the configured homepage is current until its deployed assets match the tested release.

العرض ده بيوثّق لقطات من نسخة أقدم للعبة. الكود الحالي متاح للمشاهدة في مستودع اللعبة، وفيه ٩ جزر و٥ عوالم بصرية ولغتان عربي وإنجليزي. اللعب كضيف بيستخدم لقب تجريبي وحفظ محلي، وفيه كمان كود لحساب اختياري لو الخدمة متوصّلة. اختبار أحجام الموبايل على Chromium محاكاة متصفح، مش اختبار جهاز iPhone أو Android حقيقي. إتاحة المستودع للعامة مش ترخيص بإعادة استخدام الكود أو الرسومات.

## Verification boundaries

- Five worlds: `src/game/themes.ts`, `THEME_ORDER`. Nine island topics in both content bundles.
- Guest local-storage behavior: `src/engine/save.ts`, `src/engine/accounts.ts` configuration gate; synthetic browser regression only, no live account records.
- Real device test checklist and limits: `docs/device-testing.md`.
- Existing gallery screenshots remain historical until an approved refresh with actual captured game frames, accurately captioned.
- Latest verified main code is not automatically evidence of a live deployment. Current deployment and licensing must be independently confirmed.
