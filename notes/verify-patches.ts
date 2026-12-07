// Upgrade-verification dry-run for the dsh client patches.
// Run after updating upstream @deepseek-ai/* packages:
//   npx tsx notes/verify-patches.ts
// Reports per-patch anchor status WITHOUT writing anything. Any ✗ MISMATCH
// line means that patch's anchors no longer match the new upstream bundle and
// need re-deriving before the app will apply it for real.
process.env.DSH_PATCH_VERIFY = '1';

const { applyDshClientPatches } = await import('../src/utils/dsh-client-patches.ts');
applyDshClientPatches(process.cwd());
