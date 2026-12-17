// Re-run the client boot sync (plugin compile + upstream bundle patches) without
// restarting the server. Used by scripts/dev-watch.mjs for fast dev reloads:
// the dsh web server serves /plugins/ artifacts from disk, so a window reload
// after this script picks up the new bundles.
import { applyDshUpstreamSync } from '../src/utils/dsh-upstream-sync.ts';
import { applyDshClientPatches } from '../src/utils/dsh-client-patches.ts';

const root = process.cwd();
const t0 = Date.now();
applyDshUpstreamSync(root);
applyDshClientPatches(root);
console.log(`[dev-sync] done in ${Date.now() - t0}ms`);
