# حسابات NEXO — الـ API

السحابة بتحفظ تقدم اللاعب: لقب وكود بيتكتب على ورقة. مفيش إيميل، مفيش باسورد، ومفيش اسم حقيقي.
السيرفر مش بيحفظ غير هاش للكود وهاش لتوكن الجهاز، الاتنين متخلطين بـ pepper سري.

حالياً الكود ده على GitHub بس: مفيش Worker متشغّل ولا قاعدة بيانات متعملة. اللعبة نفسها شغالة
من غير الحساب زي ما هي، والحساب بيتفعّل أول ما `VITE_ACCOUNTS_API` يتظبط على رابط الـ Worker.

## Endpoints

| Method | Path | Body | Returns |
| --- | --- | --- | --- |
| `GET` | `/api/health` | — | `{ ok: true }` |
| `POST` | `/api/accounts` | `{ nickname }` | `201 { id, nickname, token, code }` — the token and code are shown once |
| `POST` | `/api/accounts/session` | `{ code }` | `200 { id, nickname, token, code, save, rev }` — a new device token |
| `GET` | `/api/progress` | — (bearer token) | `200 { nickname, save, rev, updatedAt }` |
| `PUT` | `/api/progress` | `{ save, rev }` (bearer token) | `200 { rev, updatedAt }`, `409 { rev }` when the device is behind |
| `DELETE` | `/api/accounts` | — (bearer token) | `200 { deleted: true }` |

The player code is 8 characters from `23456789ABCDEFGHJKLMNPQRSTUVWXYZ` (no `0/O` or `1/I`, so it
cannot be misread) and is shown as `XXXX-XXXX`. `save` is the game's own save JSON, capped at 32 KB.

## Rules that matter

- **Nothing to leak.** No email, no password, no real name, no IP logging in the schema. Deleting
  an account removes its save and every device token in one request.
- **Devices.** Signing in with the code adds a device token instead of replacing the old one, so a
  phone and a tablet both keep saving. The newest 5 devices stay; older ones drop off.
- **Stale devices.** Every save write carries the revision it started from. A device that has not
  caught up gets `409` and cannot overwrite newer progress.
- **Hashes.** Token and code are HMAC-SHA-256 under the `PEPPER` secret, so a database dump on its
  own does not reveal a working code.

## Deploying (not done yet)

```bash
cd server
wrangler d1 create nexo-accounts          # then paste the id into wrangler.toml
wrangler d1 execute nexo-accounts --remote --file schema.sql
wrangler secret put PEPPER                # a long random string, never committed
wrangler deploy
```

Then build the game with `VITE_ACCOUNTS_API=https://<worker-url>` so the sign-in screen turns on.

## Tests

`pnpm test` covers the handlers against an in-memory store: creating, signing in, several devices,
the stale-write guard, the size and JSON guards, deletion, and nickname cleaning. No D1 needed.
