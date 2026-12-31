# Classroom lesson outline and group discussion

From the title menu, open **Guide → Classroom & group discussion**. The Arabic interface has the same path (الدليل → درس ونقاش جماعي). No account, completed island or player profile is required. The selected language is the existing game language.

- Suggested duration: 30 minutes, divided into 5 minutes to start, 10 for an example lesson, 10 for discussion and 5 to wrap up. A teacher or guardian may adapt this.
- The classroom outline is deliberately not a player's progress report. Select **Print classroom outline** to use the browser print dialog, or print from the classroom/group discussion screen. The print stylesheet includes only the static outline and excludes the private guide report, UI controls and game canvas. The A4 page is separate from the existing report/guide print actions.
- Select **Start group discussion** to read one of six fictional cards about phishing, passwords, personal information, online kindness, suspicious images and app permissions. Ask the group to explain signs and safer steps aloud; use **Show discussion takeaway** when ready, or hide it again. Go forwards/backwards or start the cards again. The position and reveal state are temporary and return to the first card on entry.
- Both the outline and discussion include a bilingual “real worry” panel: a suggested child conversation starter, reassurance without blame, practical steps for a trusted adult and guidance to keep concerns private. Do not ask a learner to publicly disclose real incidents.
- No student text entry, recording, ranking, timer, XP, saved answers or account/remote discussion calls are added. Do not ask children to share identifying details, actual passwords, links or account codes; use fictional examples only.
- The installed cached application can show the classroom and cards offline once the existing PWA has completed its offline preparation. If only a printout is available, the outline can still guide the discussion. This is a suggested teaching support, not a formal curriculum, verified competence assessment or a tested classroom deployment.

## Reproduce

Build with the unchanged lockfile, for example `pnpm install --frozen-lockfile && pnpm run build`. Install a compatible Chromium for Playwright (e.g. `pnpm exec playwright install chromium`) or set `CHROMIUM_PATH` to an already installed compatible executable. The PDF checks require `pdfinfo` and `pdftotext` (Poppler utilities).

Run `node scripts/classroom-check.mjs`. The test starts a loopback-only static production build, installs and controls the app's cache, disconnects browser and fixture server, and exercises the real classroom/print/discussion actions in both locales with a synthetic local record. It checks one-page A4 PDFs, no fixture identifiers, print scope in both screens, navigation, keyboard reveal, position boundaries, and identical saved state and unrelated keys. The narrow-viewport test also checks 320px at 150% text scaling, 44px controls, no horizontal clipping or overflow, and no overlapping action buttons. PDF files are written only to a fresh temporary directory; no player data, remote app, renderer browser extension or real account is used. Browser PDF output is not native-printer or physical-device validation.

## Private progress summary

From Guide choose **Print private progress summary** for the progress-only A4 layout or **Print the whole guide** for the longer learning reference. Both printed versions omit the local nickname, connected-account row, storage status and signature line; those names and storage information remain on the on-screen report. Actual progress totals can still be personal and the print notice asks that you share only with someone you trust. Printing from the title or another unrelated screen no longer exposes the hidden guide. Print dialogs may add browser headers/footers; a native printer is not tested.

The progress report explains that recorded decision/quiz attempts include retries, per-island quiz best is not an average, and XP/stars reflect exploration/completion too. The no-attempt state is explicitly not an accuracy percentage. A short fictional transfer conversation is deliberately unscored; the game cannot verify real-world competence.
