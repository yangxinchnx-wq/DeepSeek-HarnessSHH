import fs from 'node:fs';
import path from 'node:path';

/**
 * REA refuses to drive a Kuna binary on native Windows ("Native Windows
 * process-tree ownership for Kuna is not verified"), even though Kuna ships an
 * official `windows-x86_64` build and works as a plain CLI. Its documented
 * workaround is WSL2; this fork widens that single platform gate instead.
 *
 * The gate is a string comparison inside REA's own ESM bundles, duplicated into
 * a few generated files (hashed names change per release), so every `dist`
 * module is scanned rather than a fixed path list. Anchor-checked and
 * idempotent: a reshaped upstream removes the anchor, the files stay untouched,
 * and the provider simply reports `unsupported_host` again.
 */
const GATE_OLD = 'platform !== "darwin" && platform !== "linux"';
const GATE_NEW = 'platform !== "darwin" && platform !== "linux" && platform !== "win32"';

function listJsFiles(dir: string, out: string[] = []): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      listJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

export function applyReaKunaWindowsPatch(rootDir: string): void {
  if (process.platform !== 'win32') {
    return;
  }
  const distDir = path.join(rootDir, 'node_modules', 'rea-agents', 'dist');
  if (!fs.existsSync(distDir)) {
    return;
  }

  // Fast path: the primary gate already widened.
  try {
    const primary = fs.readFileSync(path.join(distDir, 'kuna', 'KunaConfiguration.js'), 'utf8');
    if (primary.includes(GATE_NEW)) {
      return;
    }
  } catch {
    // Bundle moved or missing — fall through to the full scan.
  }

  for (const file of listJsFiles(distDir)) {
    let text: string;
    try {
      text = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    if (!text.includes(GATE_OLD)) {
      continue;
    }
    try {
      fs.writeFileSync(file, text.split(GATE_OLD).join(GATE_NEW), 'utf8');
    } catch {
      // Read-only package tree — the provider stays unsupported, nothing breaks.
    }
  }
}
