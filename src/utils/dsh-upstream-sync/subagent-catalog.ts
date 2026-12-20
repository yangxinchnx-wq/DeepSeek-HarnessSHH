import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applySubagentCatalog(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 7. 0.2.2-rc.1 / master Update 4: Subagent Catalog Names (#7697) &
  //    Repeated Fork Title Suffixes (#7472)
  // =========================================================================
  const subagentDir = path.join(nmScopeDir, 'dsh-subagent');
  const subagentIndex = path.join(subagentDir, 'lib/index.js');
  if (fs.existsSync(subagentIndex)) {
    let code = fs.readFileSync(subagentIndex, 'utf8');
    let changed = false;
    if (!code.includes('SiblingNameReservations')) {
      const namingHelpers = `//#region lib/types/names.js
const ROOT_AGENT_NAME = "lead";
const AGENT_NAME_PATTERN = /^[a-z][a-z0-9-]{0,31}$/u;
function isAgentName(value) {
\treturn AGENT_NAME_PATTERN.test(value) && value !== ROOT_AGENT_NAME;
}
function joinAgentPath(parentPath, childName) {
\treturn \`\${parentPath}/\${childName}\`;
}
function agentAddress(path, sessionId) {
\treturn \`\${path}@\${sessionId}\`;
}
function parentAgentPath(childPath) {
\tconst slash = childPath.lastIndexOf("/");
\treturn slash <= 0 ? ROOT_AGENT_NAME : childPath.slice(0, slash);
}
const subagentNameSchema = z$1.string().regex(AGENT_NAME_PATTERN).refine((value) => value !== ROOT_AGENT_NAME, { message: 'subagent name "lead" is reserved' });
var SiblingNameReservations = class {
\treservedByParent = /* @__PURE__ */ new Map();
\ttryReserve(parentSessionId, name) {
\t\tif (!isAgentName(name)) return void 0;
\t\tlet set = this.reservedByParent.get(parentSessionId);
\t\tif (set === void 0) {
\t\t\tset = /* @__PURE__ */ new Set();
\t\t\tthis.reservedByParent.set(parentSessionId, set);
\t\t}
\t\tif (set.has(name)) return void 0;
\t\tset.add(name);
\t\tlet released = false;
\t\treturn () => {
\t\t\tif (released) return;
\t\t\treleased = true;
\t\t\tset.delete(name);
\t\t\tif (set.size === 0) this.reservedByParent.delete(parentSessionId);
\t\t};
\t}
};
function catalogNames(entries) {
\tconst names = /* @__PURE__ */ new Set();
\tfor (const entry of entries) if ((entry.mode === "continuable" || entry.mode === "external") && typeof entry.name === "string") names.add(entry.name);
\treturn names;
}
//#endregion\n`;

      code = code.replace(
        'const sessionIdSchema = z$1.string();',
        namingHelpers + 'const sessionIdSchema = z$1.string();',
      );
      code = code.replace(
        'const continuableCatalogSchema = z$1.object({\n\tversion: z$1.union([z$1.literal(0), z$1.literal(1)]),\n\tchildId: sessionIdSchema,\n\tchildCreatedAt: z$1.number().int().nonnegative(),\n\tmode: z$1.literal("continuable"),\n\tlabel: z$1.string()\n}).strict();',
        'const continuableCatalogSchema = z$1.object({\n\tversion: z$1.union([z$1.literal(0), z$1.literal(1)]),\n\tchildId: sessionIdSchema,\n\tchildCreatedAt: z$1.number().int().nonnegative(),\n\tmode: z$1.literal("continuable"),\n\tlabel: z$1.string(),\n\tname: subagentNameSchema.optional()\n}).strict();',
      );
      code = code.replace(
        'const externalCatalogSchema = oneShotCatalogSchema.extend({\n\tversion: z$1.literal(2),\n\tmode: z$1.literal("external")\n});',
        'const externalCatalogSchema = oneShotCatalogSchema.extend({\n\tversion: z$1.literal(2),\n\tmode: z$1.literal("external"),\n\tname: subagentNameSchema.optional()\n});',
      );
      code = code.replace(
        'function establishCatalogChild(parent, child, descriptor) {\n\tparent.append("subagent/catalog", {\n\t\tversion: 0,\n\t\tchildId: child.id,\n\t\tchildCreatedAt: child.createdAt,\n\t\tmode: descriptor.mode,\n\t\tlabel: descriptor.label\n\t});\n}',
        'function establishCatalogChild(parent, child, descriptor, name) {\n\tparent.append("subagent/catalog", {\n\t\tversion: 0,\n\t\tchildId: child.id,\n\t\tchildCreatedAt: child.createdAt,\n\t\tmode: descriptor.mode,\n\t\tlabel: descriptor.label,\n\t\t...name === void 0 ? {} : { name }\n\t});\n}',
      );
      code = code.replace(
        'function establishExternalCatalogChild(parent, childId, label) {\n\tparent.append("subagent/catalog", {\n\t\tversion: EXTERNAL_SUBAGENT_CATALOG_VERSION,\n\t\tchildId,\n\t\tchildCreatedAt: Date.now(),\n\t\tmode: "external",\n\t\tlabel\n\t});\n}',
        'function establishExternalCatalogChild(parent, childId, label, name) {\n\tparent.append("subagent/catalog", {\n\t\tversion: EXTERNAL_SUBAGENT_CATALOG_VERSION,\n\t\tchildId,\n\t\tchildCreatedAt: Date.now(),\n\t\tmode: "external",\n\t\tlabel,\n\t\t...name === void 0 ? {} : { name }\n\t});\n}',
      );
      code = code.replace(
        'establishCatalogChild(parent.session, childHeader, descriptor);',
        'establishCatalogChild(parent.session, childHeader, descriptor, spec.name);',
      );
      code = code.replace(
        'if (spec.delivery === "parent") establishExternalCatalogChild(parent.session, activation.childId, spec.label);',
        'if (spec.delivery === "parent") establishExternalCatalogChild(parent.session, activation.childId, spec.label, spec.name);',
      );
      changed = true;
    }

    // 0.2.2-rc.3 compatibility: ensure tryReserve, agentAddress("lead/...", id), and named exports exist
    const rc3AgentAddrOrig = `function agentAddress(path, id) {\n\tif (path === "") return ROOT_AGENT_NAME;\n\treturn path ?? id;\n}`;
    const rc3AgentAddrPatched = `function agentAddress(path, id) {\n\tif (path === "") return ROOT_AGENT_NAME;\n\tif (typeof path === "string" && path.startsWith(ROOT_AGENT_NAME + "/") && typeof id === "string" && id.length > 0) return \`\${path}@\${id}\`;\n\treturn path ?? id;\n}`;
    if (code.includes(rc3AgentAddrOrig)) {
      code = code.replace(rc3AgentAddrOrig, rc3AgentAddrPatched);
      changed = true;
    }

    const rc3SiblingOrig = `var SiblingNameReservations = class {\n\tpending = /* @__PURE__ */ new Map();`;
    const rc3SiblingPatched = `var SiblingNameReservations = class {\n\tpending = /* @__PURE__ */ new Map();\n\treservedByParent = /* @__PURE__ */ new Map();\n\ttryReserve(parentSessionId, name) {\n\t\tif (!isAgentName(name)) return void 0;\n\t\tlet set = this.reservedByParent.get(parentSessionId);\n\t\tif (set === void 0) {\n\t\t\tset = /* @__PURE__ */ new Set();\n\t\t\tthis.reservedByParent.set(parentSessionId, set);\n\t\t}\n\t\tif (set.has(name)) return void 0;\n\t\tset.add(name);\n\t\tlet released = false;\n\t\treturn () => {\n\t\t\tif (released) return;\n\t\t\treleased = true;\n\t\t\tset.delete(name);\n\t\t\tif (set.size === 0) this.reservedByParent.delete(parentSessionId);\n\t\t};\n\t}`;
    if (code.includes(rc3SiblingOrig) && !code.includes('tryReserve(parentSessionId, name)')) {
      code = code.replace(rc3SiblingOrig, rc3SiblingPatched);
      changed = true;
    }

    // Deduplicate any accidental repeated export block from earlier runs
    const dupExportPrefix =
      'ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,';
    if (code.includes(dupExportPrefix)) {
      code = code.replace(
        dupExportPrefix,
        'ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
      );
      changed = true;
    }

    if (!code.includes('ROOT_AGENT_NAME, SiblingNameReservations,')) {
      if (code.includes('export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME,')) {
        code = code.replace(
          'export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME,',
          'export { AssistantOutputFold, NO_START_CAPABILITIES, ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
        );
        changed = true;
      } else if (code.includes('export { AssistantOutputFold,')) {
        code = code.replace(
          'export { AssistantOutputFold,',
          'export { AssistantOutputFold, ROOT_AGENT_NAME, SiblingNameReservations, agentAddress, catalogNames, establishCatalogChild, establishExternalCatalogChild, isAgentName, joinAgentPath, parentAgentPath,',
        );
        changed = true;
      }
    }

    if (changed) {
      fs.writeFileSync(subagentIndex, code, 'utf8');
    }

    // Ensure @deepseek-ai/dsh-subagent/internal exists for @deepseek-ai/dsh-agent-team
    const subagentInternalPath = path.join(subagentDir, 'lib/internal.js');
    if (!fs.existsSync(subagentInternalPath)) {
      fs.writeFileSync(
        subagentInternalPath,
        `export async function steerHostSubagentPrompt(subagents, _root, targetId, content, source, signal) {\n\tif (typeof subagents?.requireManager === "function") {\n\t\treturn subagents.requireManager().deliverPrompt(targetId, content, {\n\t\t\tsource,\n\t\t\tsignal,\n\t\t\tdelivery: "steer"\n\t\t});\n\t}\n\treturn void 0;\n}\n`,
        'utf8',
      );
    }
    const subagentPkgPath = path.join(subagentDir, 'package.json');
    if (fs.existsSync(subagentPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(subagentPkgPath, 'utf8'));
      if (!pkg.exports?.['./internal']) {
        pkg.exports = {
          ...pkg.exports,
          './internal': {
            default: './lib/internal.js',
          },
        };
        fs.writeFileSync(subagentPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }

  const subagentClient = path.join(nmScopeDir, 'dsh-client-ui-subagent/lib/client.js');
  if (fs.existsSync(subagentClient)) {
    let code = fs.readFileSync(subagentClient, 'utf8');
    if (!code.includes('function entryName(entry)')) {
      code = code.replace(
        'const MENU_VIEWPORT_MARGIN = 16;',
        'function entryName(entry) {\n\t\t\treturn entry.mode === "continuable" || entry.mode === "external" ? entry.name ?? entry.id : entry.id;\n\t\t}\n\t\tconst MENU_VIEWPORT_MARGIN = 16;',
      );
      code = code.replace(
        `					const summary = summaries[entry.id];
					const label = entry.label ?? entry.id;
					const mode = external ? t("mode.external") : entry.mode === "unknown" ? t("mode.unknown") : entry.mode === "one-shot" ? t("mode.oneShot") : t("mode.continuable");
					const completed = !external && entry.activity === "inactive" && summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true;
					const activity = external ? void 0 : entry.activity === "running" ? t("activity.running") : completed ? t("activity.completed") : t("activity.inactive");
					const secondary = [
						summary?.title,
						requiresOpening ? t("catalog.migrationRequired") : mode,
						activity
					].filter((value) => value !== void 0).join(" · ");`,
        `					const summary = summaries[entry.id];
					const name = entryName(entry);
					const label = entry.label || summary?.title || name;
					const mode = external ? t("mode.external") : entry.mode === "unknown" ? t("mode.unknown") : entry.mode === "one-shot" ? t("mode.oneShot") : t("mode.continuable");
					const completed = !external && entry.activity === "inactive" && summary?.projectionValues?.subagentTiming?.lastTurnCompleted === true;
					const activity = external ? void 0 : entry.activity === "running" ? t("activity.running") : completed ? t("activity.completed") : t("activity.inactive");
					const secondary = [
						entry.label ? summary?.title : void 0,
						label === name ? void 0 : name,
						requiresOpening ? t("catalog.migrationRequired") : mode,
						activity
					].filter((value) => value !== void 0).join(" · ");`,
      );
      code = code.replace(
        'const switcherDisplayTitle = currentEntry !== void 0 ? currentEntry.label ?? currentEntry.id : displayTitle;',
        'const switcherDisplayTitle = currentEntry !== void 0 ? currentEntry.label || entryName(currentEntry) : displayTitle;',
      );
      fs.writeFileSync(subagentClient, code, 'utf8');
    }
  }

  const sessionControllerClient = path.join(nmScopeDir, 'dsh-api-session-controller/lib/client.js');
  if (fs.existsSync(sessionControllerClient)) {
    let code = fs.readFileSync(sessionControllerClient, 'utf8');
    if (!code.includes('function incrementedTitle(title)')) {
      code = code.replace(
        `		function increasedForkTitle(title) {
			const ascii = /^(.*?)\\((\\d+)\\)$/u.exec(title);
			if (ascii?.[1] !== void 0 && ascii[2] !== void 0) return \`\${ascii[1]}(\${BigInt(ascii[2]) + 1n})\`;
			const fullWidth = /^(.*?)（(\\d+)）$/u.exec(title);
			if (fullWidth?.[1] !== void 0 && fullWidth[2] !== void 0) return \`\${fullWidth[1]}（\${BigInt(fullWidth[2]) + 1n}）\`;
			return \`\${title} (1)\`;
		}`,
        `		function increasedForkTitle(title, taken) {
			let next = incrementedTitle(title);
			if (taken) {
				while (taken.has(next)) next = incrementedTitle(next);
			}
			return next;
		}
		function incrementedTitle(title) {
			const ascii = /^(.*?)\\((\\d+)\\)$/u.exec(title);
			if (ascii?.[1] !== void 0 && ascii[2] !== void 0) return \`\${ascii[1]}(\${BigInt(ascii[2]) + 1n})\`;
			const fullWidth = /^(.*?)（(\\d+)）$/u.exec(title);
			if (fullWidth?.[1] !== void 0 && fullWidth[2] !== void 0) return \`\${fullWidth[1]}（\${BigInt(fullWidth[2]) + 1n}）\`;
			return \`\${title} (1)\`;
		}`,
      );
      code = code.replace(
        `				if (sourceTitle !== void 0) {
					const renamed = await this.manager.rename(childId, increasedForkTitle(sourceTitle));
					if (!renamed.ok) throw new Error(\`fork child rename failed: \${renamed.error.code}: \${renamed.error.message}\`);
				}`,
        `				if (sourceTitle !== void 0) {
					const list = this.list.getSnapshot();
					const taken = new Set(list.ids.flatMap((id) => list.byId[id]?.title ?? []));
					const renamed = await this.manager.rename(childId, increasedForkTitle(sourceTitle, taken));
					if (!renamed.ok) throw new Error(\`fork child rename failed: \${renamed.error.code}: \${renamed.error.message}\`);
				}`,
      );
      if (!code.includes('exports.increasedForkTitle = increasedForkTitle;')) {
        code = code.replace(
          'exports.scopeOf = scopeOf;',
          'exports.increasedForkTitle = increasedForkTitle;\n\t\texports.scopeOf = scopeOf;',
        );
      }
      fs.writeFileSync(sessionControllerClient, code, 'utf8');
    }
  }
}
