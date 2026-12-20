// 本地插件管理 CLI：
//   npm run plugins -- list
//   npm run plugins -- enable <id>
//   npm run plugins -- disable <id>
//
// 插件位于 plugins/<id>/，由 plugin.json 描述（见 src/utils/local-plugins.ts）。
// 停用 / 启用后，重启服务（或 npm run desktop）即生效；客户端片段也会在下次
// boot sync 时按启用状态重新拼装。
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const pluginsDir = path.join(root, 'plugins');

function loadAll() {
  if (!fs.existsSync(pluginsDir)) return [];
  const out = [];
  for (const ent of fs.readdirSync(pluginsDir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const manifestPath = path.join(pluginsDir, ent.name, 'plugin.json');
    if (!fs.existsSync(manifestPath)) continue;
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
      out.push({ dir: ent.name, manifestPath, manifest });
    } catch (err) {
      console.warn(`跳过 ${ent.name}：plugin.json 解析失败: ${String(err)}`);
    }
  }
  return out.sort((a, b) => (a.manifest.order ?? 100) - (b.manifest.order ?? 100) || String(a.manifest.id).localeCompare(String(b.manifest.id)));
}

const [command = 'list', target] = process.argv.slice(2);
const all = loadAll();

if (command === 'list') {
  console.log(`${'插件 ID'.padEnd(22)} ${'状态'.padEnd(6)} 名称 / 说明`);
  for (const { manifest } of all) {
    const state = manifest.enabled === false ? '停用' : '启用';
    const hasClient = manifest.client !== '' ? 'client' : '';
    const hasServer = manifest.server !== '' ? 'server' : '';
    const kinds = [hasClient, hasServer].filter(Boolean).join('+');
    console.log(`${String(manifest.id).padEnd(22)} ${state.padEnd(6)} ${manifest.name || ''}${kinds ? `  [${kinds}]` : ''}`);
    if (manifest.description) console.log(`${''.padEnd(29)}${manifest.description}`);
  }
  if (all.length === 0) console.log('（plugins/ 下没有插件）');
} else if (command === 'enable' || command === 'disable') {
  if (!target) {
    console.error(`用法：npm run plugins -- ${command} <插件 ID>`);
    process.exit(1);
  }
  const entry = all.find((p) => p.manifest.id === target || p.dir === target);
  if (!entry) {
    console.error(`未找到插件：${target}`);
    process.exit(1);
  }
  const enabled = command === 'enable';
  entry.manifest.enabled = enabled;
  fs.writeFileSync(entry.manifestPath, `${JSON.stringify(entry.manifest, null, 2)}\n`, 'utf8');
  console.log(`插件 ${entry.manifest.id} 已${enabled ? '启用' : '停用'}。重启服务后生效。`);
} else {
  console.error('用法：npm run plugins -- <list|enable|disable> [id]');
  process.exit(1);
}
