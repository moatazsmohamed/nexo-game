# حسابات NEXO — الـ API

السحابة بتحفظ تقدم اللاعب: لقب وكود بيتكتب على ورقة. مفيش إيميل، مفيش باسورد، ومفيش اسم حقيقي.
السيرفر مش بيحفظ غير هاش للكود وهاش لتوكن الجهاز، الاتنين متخلطين بـ pepper سري.

الملف الموجود في المستودع فيه إعداد قاعدة بيانات غير مكتمل؛ مش دليل على حالة النشر الفعلية. اللعبة شغالة من غير حساب، وواجهة الحساب بتتفعّل لو `VITE_ACCOUNTS_API` اتظبط. راجع [حدود الاحتفاظ والحذف في الكود](../docs/account-retention-review.md)؛ مش سياسة استضافة مؤكدة.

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

- **Data scope.** No required email/password or IP column in this schema; nicknames and full saved JSON can still contain identifying data. Authenticated deletion removes token rows then the account/save row if both statements succeed; it is not an atomic deletion or a hosting/backups guarantee. No expiry is implemented in the reviewed queries.
- **Devices.** Signing in with the code adds a device token instead of replacing the old one, so a
  phone and a tablet both keep saving. The newest 5 devices stay; older ones drop off.
- **Stale devices.** Every save write carries the revision it started from. A device that has not
  caught up gets `409` and cannot overwrite newer progress.
- **Hashes.** Token and code are HMAC-SHA-256 under the `PEPPER` secret, so a database dump on its
  own does not reveal a working code.

## Deployment reference (not a verified deployment status)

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
