// Only checked-in fixture modules are loaded; no server listens or browser state is read.
// Vite's installed transform pipeline handles native TypeScript 7 and extensionless imports
// consistently with the build. Close the middleware server before starting fixture HTTP servers.
import { createServer } from 'vite'

export async function loadBrowserContent() {
  const vite = await createServer({
    configFile: false,
    appType: 'custom',
    server: { middlewareMode: true, hmr: false, watch: null },
    logLevel: 'error',
  })
  try {
    const ar = await vite.ssrLoadModule('/src/game/content.ar.ts')
    const en = await vite.ssrLoadModule('/src/game/content.en.ts')
    const catalog = await vite.ssrLoadModule('/src/game/practice-catalog.ts')
    return Object.fromEntries([['ar', ar], ['en', en]].map(([locale, content]) => [
      locale, {
        ISLANDS: structuredClone(content.ISLANDS),
        CHALLENGE: structuredClone(content.CHALLENGE),
        practice: structuredClone(catalog.practiceCatalog(content.CHALLENGE, locale).map(card => ({
          ...card, action: catalog.PRACTICE_ACTIONS[card.id][locale],
        }))),
      },
    ]))
  } finally {
    await vite.close()
  }
}
