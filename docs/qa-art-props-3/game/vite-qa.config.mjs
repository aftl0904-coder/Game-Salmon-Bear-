// QA wrapper: retain the worktree configuration while isolating Vite's cache.
// Its original config uses __dirname; Vite's runner loader does not inject it.
import path from 'node:path'
globalThis.__dirname = process.cwd()
const { default: original } = await import('../../../vite.config.ts')
delete globalThis.__dirname

export default {
  ...original,
  cacheDir: path.resolve('docs/qa-art-props-3/game/vite-cache'),
}
