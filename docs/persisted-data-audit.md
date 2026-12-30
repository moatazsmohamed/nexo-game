# NEXO persisted data inventory (updates 71–73)

Scope: checked-in client and account-worker source only. No real player records, device storage, account credentials, deployments or infrastructure logs were inspected. All examples/tests use synthetic records. This is an engineering inventory, not a claim of legal or regulatory compliance, security certification, anonymity, or production configuration.

## Local progress record

The client reads/writes `nexo.save` in localStorage. In guest mode game-save contents are not sent to an account API. The optional account client sends the **full SaveData** when syncing, not merely XP. Device-only companion/key bindings/untimed preferences are retained on ordinary replacement, but are still included in its existing outgoing SaveData. This batch does not change the account protocol. Clearing browser storage can erase the local record.

Every current SaveData field includes an explicit use and portable-file decision. "Yes" means the explicit progress-file schema includes the typed field; "No" means importing leaves the corresponding destination-device field untouched. The local save remains version 2.

| SaveData field | Present purpose / necessity decision | Portable |
|---|---|---|
| `version` | Version-tagged migration and compatibility checks; required. | Yes |
| `locale` | Choose Arabic/English content before boot. | Yes |
| `musicVolume` | Remember player's music volume. | Yes |
| `sfxVolume` | Remember effects volume. | Yes |
| `muted` | Respect mute selection. | Yes |
| `sensitivity` | Camera-control preference. | Yes |
| `invertY` | Camera-control direction preference. | Yes |
| `keyboardBindings` | Accessibility and chosen physical-key map; device preference. | Yes |
| `untimedQuiz` | Accessibility choice for no-speed-bonus island quiz. | Yes |
| `quality` | Rendering quality preference. | Yes |
| `autoQuality` | Allow or disallow automatic rendering scaling. | Yes |
| `reducedMotion` | Respect reduced-motion preference. | Yes |
| `tutorialDone` | Avoid forcing the initial tutorial each session. | Yes |
| `fontScale` | Accessibility text-size preference. | Yes |
| `hints` | Respect guidance opt-out. | Yes |
| `narration` | Respect local read-aloud preference. | Yes |
| `playerName` | Local hero label/report and board row matching. Free text is optional and may identify a person; not needed to transfer progress. Use a made-up nickname. | No |
| `hero` | Chosen character model. | Yes |
| `accessories` | Chosen glasses/hat; nested `glasses` and `hat` constrained to authored choices. | Yes |
| `companion` | Chosen cosmetic companion; device preference. | Yes |
| `theme` | Chosen world/layout. | Yes |
| `started` | Resume the current run or show first-time hero selection. | Yes |
| `xp` | Progress/level/reward state. | Yes |
| `badges` | Existing earned reward IDs, prevent duplicate badge awards. | Yes |
| `islands` | Known island IDs to per-island `shields` and `letters` indices (once-only pickups), `decisions` authored IDs (completion/reward), `quizBest` (best result/stars), and `done` (unlocks). No answer free text, timestamps or real-message content. | Yes |
| `bossDone` | Final reward and completion gate. | Yes |
| `legacyBossUnlocked` | Compatibility for original eight-island saves. | Yes |
| `challengeBest` | Best optional game challenge score. | Yes |
| `bonus` | Authored island IDs that earned the one-time bonus. | Yes |
| `activities` | Authored activity completion IDs, no response content. | Yes |
| `playSeconds` | Aggregate expedition duration for parent/teacher report and score-board ranking; not a session timeline. | Yes |
| `correct` | Aggregate correct answers for report, not a real-world ability measure. | Yes |
| `answered` | Aggregate attempts, accuracy denominator. | Yes |
| `leaderboard` | Bounded local ten-entry board: `name` (free-text label), `score` (game score), `seconds` (time tiebreak), `at` (earlier-run tiebreak). Date/time and names aren't necessary for progress transfer; excluded entirely rather than anonymizing with unreliable heuristics. | No |

The local envelope also has `localRecoveryHold` (boolean only when set), outside SaveData, needed to stop automatic cloud writes/reads after recovery, import or explicit local reset across reload. Not in portable or account payloads. Portable format has the fixed `format` marker, independent `version` and explicit `progress` object only; names, local score board, account identity/keys and the recovery hold are excluded. Export refuses unsupported fields/values instead of silently producing a partial backup. Import checks size before reading, strict typed and complete canonical structure, known authored IDs, a 10,000,000 XP format ceiling to bound iterative level rendering (not a gameplay limit), and explicit replacement confirmation. It preserves destination nickname and score board, writes a local-only hold, and does not call automatic sync. Keep the downloaded JSON private; even without names, progress/preferences are personal. The file is not encrypted or authenticated, not an account recovery credential, and not evidence of achievement. Existing historical local v2 records remain supported by the normal local loader; portable interchange is independent of that tolerant loader.

## Explicit local run reset (#79)

The Settings action explains what is cleared (nickname, current run/tutorial, islands, XP, badges, quiz/challenge/bonus/activity state and aggregate expedition totals) and what stays (locale, device preferences including accessibility and keys, hero/theme/companion/accessories, local scoreboard, account identity and unrelated storage keys). One confirmation is required; cancellation makes no change. The action commits a checked replacement using the same persistent local-only hold and generation guard as a portable import. It refuses a known unreadable original, stale snapshot or failed durable write and leaves the existing record/session intact on rejection. This is not a transaction across independent browser tabs; old builds or an already-sent account request cannot be recalled. A successful local reset does not delete, upload or automatically restore an account; explicit cloud restore or creating a new account can resume normal sync. No server-side changes or real records were needed.

## Device account record (optional)
The account code and token are kept on the device in localStorage under `nexo.account` if an account is created or signed into and storage works. Never part of the downloadable file.

| Account field | Existing purpose / necessity |
|---|---|
| `nickname` | Display connected account label; user-entered free text can identify someone, so use a made-up nickname. |
| `code` | Show/copy the player code used to explicitly sign in on another device; sensitive plaintext on device, keep private. |
| `token` | Bearer authorization for account API; sensitive plaintext on device, never export. |
| `rev` | Last account save revision used to detect stale writes. |

Existing account sign-out forgets device identity; it does not delete the server account. Explicit account creation or cloud restoration after a hold is distinct from a file import. Pending pre-import requests may already have been sent with the previous record; imported contents are not uploaded automatically. Current clients refuse stale writes across a held local record; older previously loaded app versions do not receive this new guard until updated. Check/read and localStorage set are not a cross-process atomic transaction; use one game tab when importing.

## Account-worker schema (source only)
`server/schema.sql` defines these fields. No server schema or API migration is part of this batch.

| Table.column | Existing purpose / necessity |
|---|---|
| `accounts.id` | Generated primary key, account-to-token linkage. |
| `accounts.nickname` | Account label; optional account uses nickname instead of requiring an email/password. Free text remains identifying if a user enters it. |
| `accounts.code_hash` | Verify sign-in code without keeping plaintext code in D1; HMAC with server pepper. |
| `accounts.save` | Full client progress/preferences/scoreboard JSON for optional cross-device restore. Existing API validates JSON and bounds bytes; not equivalent to strict portable-file validation. |
| `accounts.rev` | Existing save revision/ordering for synchronization. |
| `accounts.created_at` | Account creation timestamp; presently retained but not necessary for game mechanics. Review retention/audit use separately (#78). |
| `accounts.updated_at` | Last stored progress-update timestamp, returned by progress API; presently retained, not needed for a local-only game. Review retention separately (#78). |
| `tokens.token_hash` | Verify bearer token with server pepper, without plaintext token in D1. |
| `tokens.account_id` | Link each device access token to the account. |
| `tokens.created_at` | Order tokens for existing five-device limit. |

The separately configured server pepper is an infrastructure secret used for HMAC; never written to a client save, account record or portable file. No values were inspected. Existing source includes explicit account deletion of account and token rows, but actual hosting, retention, backup expiration, provider access logs and privacy policy are not established here; see [the source-only retention/deletion review](account-retention-review.md) for #78; production evidence is still missing. Do not promise no personal data or no network traffic. The game can load network assets and an optional account sends game-save data, even though an email/password is not required.

## Offline cache and transient state
The service worker's Cache Storage caches build-versioned static app-shell/asset requests and an internal metadata response with `version` and `urls` (needed for cache completeness and offline/update coordination). Account API requests are not portable data; the scoped worker bypasses its `api/` path and does not intentionally cache account responses. No separate analytics or user-history store was found in the checked-in client storage call sites. In-memory quiz reviews, button states, navigation hints, movement and transient input state are not persisted in these records. Browser/file-system downloads and printed parent reports are user-managed outside the game's localStorage; a printed report can include the nickname, aggregate progress, and print-date stamp, so treat it as private.

## Follow-up minimization decisions
Keep version, preferences and completion/reward state to preserve compatibility. Keep the existing local scoreboard and nickname for the game experience, but exclude them from portable progress. Evaluate separating pure progress from device preferences and excluding names/score-board rows from future account sync only with an explicit compatibility/migration plan. Review server timestamps, real retention/delete behavior and provider logging separately before making claims. No real child data is needed for these tests.
