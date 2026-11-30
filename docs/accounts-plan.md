# حسابات اللاعبين وحفظ التقدم على السحابة

> وثيقة تصميم مبدئية. مفيش كود ولا نشر قبل موافقة معتز.

## الملخص بالعربي

عايزين كل طفل يبقى ليه حساب، والتقدم (المستوى، الجزر، الشارات، التحديات) يتحفظ في الحساب
ويظهر على أي جهاز تاني.

بس اللعبة للأطفال من ٧ لـ ١٥ سنة، فالحساب مش هيطلب إيميل ولا اسم حقيقي ولا باسورد:

1. الطفل بيكتب **لقبه السري** (زي «صقر نِكسو») ويدوس «اعمل حساب».
2. اللعبة بتعمل **كود لاعب** قصير زي `NX7K-3QP2`، والطفل يكتبه في مكان أمين (أو ولي الأمر يحفظه).
3. التقدم بيترفع للسحابة بعد كل جزيرة واختبار وتحدي.
4. على أي جهاز تاني: «دخول بكود اللاعب» ويكتب الكود، ويرجع بنفس التقدم.

اللي بيتخزن على السيرفر: اللقب، بصمة (هاش) للمفتاح والكود، ملف التقدم، ووقت آخر تحديث.
مفيش إيميل، مفيش اسم حقيقي، مفيش موقع، مفيش تتبع، مفيش شات، مفيش ملف عام.
وفي زرار «امسح حسابي» بيمسح كل حاجة.

الخادم: **Cloudflare Workers + D1** في نفس حساب كلاودفلير بتاع معتز (اللي عليه المعاينة).
الطبقة المجانية كفاية جدًا (١٠٠ ألف طلب في اليوم، ٥ جيجا تخزين). مفيش فيرسل ومفيش مزود جديد.

## English summary

Players get an account without an email or a password. A nickname plus a short written-down
player code is the whole credential, because the audience is children and every field we do
not ask for is one we cannot leak.

## Who this is for

- A child playing at home on a phone, who wants their progress back on another device.
- A teacher running the game on shared classroom tablets, where each child needs their own slot.
- A parent who does not want to hand over an email address to a game.

## Account model

| Field | Stored as | Notes |
| --- | --- | --- |
| `id` | random ULID | server side only |
| `nickname` | plain text, 2-16 chars | the same secret nickname the game already asks for |
| `token_hash` | SHA-256 of a 32-byte device key | the device keeps the key in `localStorage` |
| `code_hash` | SHA-256 of the player code, normalised | the code is shown once and can be re-shown in Settings |
| `save` | JSON text | the existing `SaveData`, already versioned and validated by `parseSave` |
| `created_at`, `updated_at` | unix seconds | for support and for cleaning up abandoned accounts |

No email, no real name, no phone, no IP logging, no analytics, no third-party scripts.

## Endpoints

All JSON, all under `/api`, all rate limited per IP and per account.

- `POST /api/accounts` - `{ nickname }` -> `{ id, token, code }`. `token` stays on the device,
  `code` is shown to the player. The server stores only hashes.
- `POST /api/accounts/session` - `{ code }` -> `{ id, token, nickname, save }`. Attaching an
  existing account on a new device. The old device keeps working; codes are not single use.
- `GET /api/progress` - bearer token -> `{ save, updatedAt }`.
- `PUT /api/progress` - bearer token + `{ save }` -> `{ updatedAt }`. Last write wins, and the
  client keeps a `rev` counter so a stale device cannot overwrite a newer save.
- `DELETE /api/accounts` - bearer token -> deletes the row and the progress.

Rejected on purpose: password reset by email, social login, public leaderboard, chat, and any
endpoint that returns another player's data.

## Client flow

1. First run: the existing hero screen gains one line, "اعمل حساب عشان تقدمك يتحفظ" with
   Create account / Play without an account.
2. After the account is created, a small card shows the player code with a copy button and a
   warning to write it down. It is also always visible in Settings.
3. Settings gains Account: nickname, player code (show / copy), Sync now, Sign out on this device,
   Delete account.
4. Every save change already goes through `SaveStore.update`, so the sync layer hooks there:
   debounce two seconds, push the save, keep the last error for the Settings row.
5. Offline keeps working exactly as today. The game never blocks on the network; it queues the
   push and retries when the connection comes back.

## Security and privacy

- The device key never leaves the device except as a bearer header over HTTPS.
- The code is 8 characters from a 32-symbol alphabet (no 0/O/1/I), about 40 bits: fine for a
  child's save, not fine for anything else, and rate limiting blocks guessing.
- Codes can be rotated from Settings, which invalidates the old one.
- No personal data means a breach leaks nicknames and save files, not identities.
- Data deletion is one button, and rows untouched for 24 months can be cleaned up automatically.

## Rollout

1. This document, for approval.
2. Worker + D1 schema + tests (`wrangler dev` locally, vitest for the handlers).
3. Client: account screen, code card, Settings row, sync hook, offline queue.
4. Deploy the Worker to the same Cloudflare account, point the preview at it, test on a phone.

## What is needed from Moataz

- Deployment credentials with **Workers Scripts:Edit** and **D1:Edit**, provided through the
  deployment environment only and never included in the repository or documentation.
- A yes or no on the approach, and whether the cheaper device-only profiles should come first.
