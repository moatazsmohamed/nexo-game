# Save and reward transition audit (Update 38)

All fixtures are synthetic and current v2 or legacy eight-island saves. No real player or account data.

| Transition | Intended existing rule | Verification |
|---|---|---|
| Shield / golden letter pickup | Each item only once. | All nine islands, repeated pickup across save reload; XP conserved. |
| Decision | Wrong answer records response but not completion; correct decision awards once. | Nine islands, wrong and repeated correct action before/after reload, duplicate progression events checked. |
| Scored quiz | Correct answers (including legitimate retakes) award existing XP with time bonus. Best score never decreases; first finished quiz satisfies an existing completion requirement. | Pure scoring tests and current local browser quiz flow; best retention and milestone across reload, stale Next prevented. |
| Island completion / unlock | One milestone per island; existing prerequisites preserved. | All nine islands and legacy saved completion. |
| Boss phase / victory | Correct response required to advance boss quiz; victory paid once. | Stale-next guard on wrong response; one boss reward and one best leaderboard row after reload. |
| Timed challenge | Each genuine completed timed round pays existing per-message XP; best score retained; badge once. | Repeat round through progress controller; existing actual timed browser regression. |
| Bonus | Correct award once per island; no additional payment for repeat correct answer or wrong answer. | Existing UI pick method with isolated save and DOM feedback stubs, all nine islands, duplicate pick and reload. |
| Hub activities | Completion flags once, no reward. | Existing activity-step method with isolated save and DOM stubs, five activities, duplicates and reload. |
| Map review / untimed additional practice | Read-only campaign state, no score/badge/XPs. | Previously accepted actual map review and practice suites; existing unit tests; stale Next guard shared by answered practice flow. |
| Guide / glossary / classroom reflection | Read-only or ephemeral UI, no score or new save field. | Current actual Arabic and English desktop/mobile browser suite compares whole synthetic save before/after review and reflection. |
| Legacy and local board | Preserve earned boss access and historical progress; best board entry only. | Legacy eight-island fixture, existing save tests and victory reload fixture. |

## Delimitations
- Multi-write persistence in the legacy score controller is unchanged; crash interruption between individual writes and quota/oversized storage robustness need a separate migration/transaction design and belong to future roadmap work. No new guarantee of atomic writes.
- Deliberate normal scored replays are not deduplicated across separate rounds, matching existing game behavior. The Next guard prevents advancing without an answer; it does not disable honest retakes.
- Browser tests use an isolated local production bundle and synthetic starting state, not the live service, physical device, screen reader, or full end-to-end real-account sync.
