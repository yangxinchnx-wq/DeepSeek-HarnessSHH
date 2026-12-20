import fs from 'node:fs';
import path from 'node:path';

// --- Controlled-patch guard ---------------------------------------------------
// Each client patch rewrites an official @deepseek-ai bundle with regex
// replacements tuned to one upstream build. When upstream updates, applying a
// half-matched patch silently corrupts the file, and silently skipping means
// features vanish without a trace. So every write goes through writePatchFile:
// the patch declares marker strings that exist ONLY in a fully-patched file,
// and a write missing any marker is refused and loudly reported. An upstream
// upgrade therefore surfaces as an explicit [dsh-patch] mismatch report — a
// checklist of anchors to re-derive — instead of mystery breakage.
// DSH_PATCH_VERIFY=1 runs everything in dry-run: anchors are checked and
// reported but nothing is written (used by notes/verify-patches.ts).
export const DSH_PATCH_VERIFY_ONLY = process.env.DSH_PATCH_VERIFY === '1';
export type DshPatchStatus = {
  name: string;
  file: string;
  status: 'applied' | 'written' | 'verify-ok' | 'MISMATCH' | 'missing';
  missingMarkers?: string[];
};
const dshPatchStatuses: DshPatchStatus[] = [];

// --- Stepped replacement (rep) -----------------------------------------------
// String.replace and regex.replace silently no-op when their anchor is absent —
// which is exactly how an upstream upgrade used to produce a half-applied patch
// whose only symptom was "features quietly vanish". The marker check in
// writePatchFile catches most of that, but a marker can survive while some
// intermediate replace step was silently skipped. rep() makes every step
// explicit: the anchor MUST match (or the step must be declared optional).
// The first hard miss freezes the content (later steps are skipped) and the
// patch is refused at write time with a per-step report naming the exact
// anchor that no longer exists in the new upstream bundle.
export type DshPatchStepReport = { label: string; hit: boolean; optional: boolean };
export type DshRepTracker = { steps: DshPatchStepReport[]; frozen: boolean };

export function makeDshRep(): {
  rep: (
    content: string,
    anchor: string | RegExp,
    replacement: any,
    opts?: { label?: string; optional?: boolean; all?: boolean },
  ) => string;
  tracker: DshRepTracker;
} {
  const tracker: DshRepTracker = { steps: [], frozen: false };
  const rep = (
    content: string,
    anchor: string | RegExp,
    replacement: any,
    opts: { label?: string; optional?: boolean; all?: boolean } = {},
  ): string => {
    const label = opts.label ?? (typeof anchor === 'string' ? anchor : String(anchor)).slice(0, 80);
    if (tracker.frozen) return content;
    let after: string;
    try {
      if (typeof anchor === 'string') {
        after = opts.all ? content.replaceAll(anchor, replacement) : content.replace(anchor, replacement);
      } else {
        after = content.replace(anchor, replacement);
      }
    } catch {
      tracker.steps.push({ label, hit: false, optional: !!opts.optional });
      tracker.frozen = true;
      return content;
    }
    if (after === content) {
      // Anchor not found (or replacement was a no-op) — same failure mode as a
      // silently-skipped replace on an upgraded bundle.
      tracker.steps.push({ label, hit: false, optional: !!opts.optional });
      if (!opts.optional) tracker.frozen = true;
      return content;
    }
    tracker.steps.push({ label, hit: true, optional: !!opts.optional });
    return after;
  };
  return { rep, tracker };
}

export function writePatchFile(
  name: string,
  filePath: string,
  content: string,
  markers: string[],
  tracker?: DshRepTracker,
): void {
  const missing = markers.filter((m) => !content.includes(m));
  const missedSteps = (tracker?.steps ?? []).filter((s) => !s.hit && !s.optional);
  if (missing.length > 0 || (tracker?.frozen ?? false)) {
    const shown = missing.length > 0
      ? missing
      : missedSteps.map((s) => s.label);
    dshPatchStatuses.push({ name, file: filePath, status: 'MISMATCH', missingMarkers: shown });
    console.warn(
      `[dsh-patch] ✗ REFUSED ${name} — ` +
        (missing.length > 0
          ? `${missing.length}/${markers.length} marker(s) missing in ${path.basename(filePath)}`
          : `${missedSteps.length} replace step(s) missed in ${path.basename(filePath)}`) +
        `; upstream bundle likely changed, patch NOT written. Missing: ` +
        shown.map((m) => JSON.stringify(m.length > 70 ? m.slice(0, 70) + '…' : m)).join(' | '),
    );
    for (const s of tracker?.steps ?? []) {
      if (!s.hit) {
        console.warn(
          `[dsh-patch]   · step MISS${s.optional ? ' (optional, skipped)' : ''}: ${JSON.stringify(s.label)}`,
        );
      }
    }
    return;
  }
  if (DSH_PATCH_VERIFY_ONLY) {
    dshPatchStatuses.push({ name, file: filePath, status: 'verify-ok' });
    console.log(`[dsh-patch] ✓ verify-ok ${name} (dry-run, nothing written)`);
    return;
  }
  fs.writeFileSync(filePath, content, 'utf8');
  dshPatchStatuses.push({ name, file: filePath, status: 'written' });
  console.log(`[dsh-patch] ✓ applied ${name} -> ${path.basename(filePath)}`);
}

export function markApplied(name: string, filePath: string): void {
  dshPatchStatuses.push({ name, file: filePath, status: 'applied' });
  console.log(`[dsh-patch] ✓ already-applied ${name}`);
}

export function markMissing(name: string, filePath: string): void {
  dshPatchStatuses.push({ name, file: filePath, status: 'missing' });
  console.warn(`[dsh-patch] ✗ MISSING ${name} — target file not found: ${filePath}`);
}

export function reportPatchSummary(): void {
  const bad = dshPatchStatuses.filter((s) => s.status === 'MISMATCH' || s.status === 'missing');
  if (bad.length === 0) {
    console.log(
      `[dsh-patch] summary: ${dshPatchStatuses.length} patch file(s) all ok${DSH_PATCH_VERIFY_ONLY ? ' (verify-only run)' : ''}`,
    );
    return;
  }
  console.warn(
    `[dsh-patch] summary: ${bad.length}/${dshPatchStatuses.length} patch(es) FAILED -> ${bad.map((b) => b.name).join(', ')}. ` +
      'Features carried by those patches are NOT active; re-derive their anchors against the new upstream bundle.',
  );
}
