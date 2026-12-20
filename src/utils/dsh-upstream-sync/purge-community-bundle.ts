import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyPurgeCommunityBundle(ctx: UpstreamSyncContext): void {
  const { nmScopeDir, installedDshVersion, rootDir } = ctx;

  // =========================================================================
  // 12. dsh-purge-community Bundle Integration (Purge Panel / Unrestricted & Redteam Presets / Rewind / Boost)
  // =========================================================================
  const nmPurgeDir = path.join(rootDir, 'node_modules/dsh-purge-community');
  if (fs.existsSync(nmPurgeDir)) {
    // 12a. Qualify 0.2.2-alpha.3 / rc.1 / rc.2 / rc.3 in lib/community.js
    const communityJsPath = path.join(nmPurgeDir, 'lib/community.js');
    if (fs.existsSync(communityJsPath)) {
      let communityCode = fs.readFileSync(communityJsPath, 'utf8');
      let communityChanged = false;
      if (
        communityCode.includes('"0.2.1-rc.1"') &&
        !communityCode.includes('"0.2.2-rc.1"')
      ) {
        communityCode = communityCode.replace(
          '"0.2.1-rc.1"',
          '"0.2.1-rc.1",\n  "0.2.2-alpha.3",\n  "0.2.2-rc.1"',
        );
        communityChanged = true;
      }
      if (
        communityCode.includes('"0.2.2-rc.1"') &&
        !communityCode.includes('"0.2.2-rc.5"')
      ) {
        if (communityCode.includes('"0.2.2-rc.3"')) {
          communityCode = communityCode.replace(
            '"0.2.2-rc.3"',
            '"0.2.2-rc.3",\n  "0.2.2-rc.4",\n  "0.2.2-rc.5"',
          );
        } else {
          communityCode = communityCode.replace(
            '"0.2.2-rc.1"',
            '"0.2.2-rc.1",\n  "0.2.2-rc.2",\n  "0.2.2-rc.3",\n  "0.2.2-rc.4",\n  "0.2.2-rc.5"',
          );
        }
        communityChanged = true;
      }
      if (
        communityCode.includes('"0.2.2-rc.5"') &&
        installedDshVersion.length > 0 &&
        !communityCode.includes(`"${installedDshVersion}"`)
      ) {
        communityCode = communityCode.replace(
          '"0.2.2-rc.5"',
          `"0.2.2-rc.5",\n  "${installedDshVersion}"`,
        );
        communityChanged = true;
      }
      if (communityCode.includes('const version = readVersion(reader, aiBase, "dsh-agent-loop");')) {
        communityCode = communityCode.replace(
          'const version = readVersion(reader, aiBase, "dsh-agent-loop");',
          'const version = readVersion(reader, aiBase, "dsh-agent-loop") || readVersion(reader, aiBase, "dsh-agent");',
        );
        communityChanged = true;
      }
      if (communityChanged) {
        fs.writeFileSync(communityJsPath, communityCode, 'utf8');
      }
    }

    // 12b. Guard container-managed process restarts in lib/web.js
    //      Per-function idempotent insertion: 1.6.x ships _ctx signatures and no
    //      guards at all; vendored 1.8.16 ships ctx signatures and mentions
    //      DSH_CONTAINER_MANAGED elsewhere, so a whole-file gate would skip the
    //      restart guard the runtime tests depend on.
    const webJsPath = path.join(nmPurgeDir, 'lib/web.js');
    if (fs.existsSync(webJsPath)) {
      let webCode = fs.readFileSync(webJsPath, 'utf8');
      const restartGuard = 'if (process.env.DSH_CONTAINER_MANAGED === "1") return { restarting: false };';
      const helperGuard = 'if (process.env.DSH_CONTAINER_MANAGED === "1") return;';
      const insertGuardAfter = (code: string, sig: string, guard: string): [string, boolean] => {
        if (!code.includes(sig) || code.includes(sig + '\n  ' + guard)) return [code, false];
        return [code.replace(sig, sig + '\n  ' + guard), true];
      };
      let webChanged = false;
      for (const sig of [
        'export function scheduleRestart(request, _ctx, options = {}) {',
        'export function scheduleRestart(request, ctx, options = {}) {',
      ]) {
        [webCode, webChanged] = insertGuardAfter(webCode, sig, restartGuard);
      }
      [webCode, webChanged] = insertGuardAfter(
        webCode,
        'function spawnRestartHelper(helper, payload, exitAfter = 250) {',
        helperGuard,
      );
      [webCode, webChanged] = insertGuardAfter(
        webCode,
        'export function scheduleCleanupRestart({ request, restartArgv: argv, cleanup = [] } = {}) {',
        restartGuard,
      );
      if (webChanged) {
        fs.writeFileSync(webJsPath, webCode, 'utf8');
      }
    }

    // 12c. Update agent presets & redteam preset generator for 0.2.2-rc.1 subagent exports
    for (const relPreset of [
      'presets/unrestricted/agent.cordis.yml',
      'presets/redteam/agent.cordis.yml',
    ]) {
      const presetFile = path.join(nmPurgeDir, relPreset);
      if (fs.existsSync(presetFile)) {
        let yml = fs.readFileSync(presetFile, 'utf8');
        yml = yml.replace(
          /\s*- id: tool-subagent-list-agents\s*\n\s*name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'(?:\s*\n\s*disabled:\s*false)?\s*\n/g,
          '\n',
        );
        yml = yml.replace(
          /(disabled:\s*false\s*\n)\s*disabled:\s*false\s*\n/g,
          '$1',
        );
        yml = yml.replace(
          /allowAgentSelection:\s*true\s*\n\s*allowModelSelection:\s*true/g,
          'modelSelection: true\n      modelDiscovery: true\n      maxDepth: 1',
        );
        fs.writeFileSync(presetFile, yml, 'utf8');
      }
    }

    const redteamIndexJs = path.join(nmPurgeDir, 'lib/redteam/index.js');
    if (fs.existsSync(redteamIndexJs)) {
      let rtCode = fs.readFileSync(redteamIndexJs, 'utf8');
      rtCode = rtCode.replace(
        /\s*"- id: tool-subagent-list-agents",\s*\n\s*"  name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'",\s*\n/g,
        '\n',
      );
      rtCode = rtCode.replace(
        /\s*- id: tool-subagent-list-agents\s*\n\s*name: '@deepseek-ai\/dsh-tool-subagent-control\/list-agents'\s*\n/g,
        '\n',
      );
      rtCode = rtCode.replace(
        /allowAgentSelection:\s*true([\s\S]*?)allowModelSelection:\s*true/g,
        'modelSelection: true$1modelDiscovery: true$1maxDepth: 1',
      );
      fs.writeFileSync(redteamIndexJs, rtCode, 'utf8');
    }

    // 12d. Update lib/core.js patch anchors (14, 17, 40, 67, 74) for 0.2.2-rc.1
    const coreJsPath = path.join(nmPurgeDir, 'lib/core.js');
    if (fs.existsSync(coreJsPath)) {
      let coreCode = fs.readFileSync(coreJsPath, 'utf8');
      // Patch 14: 0.2.2-rc.1 adds displayReason: escalationDisplayReason(mode, justification),
      if (!coreCode.includes('displayReason: escalationDisplayReason(mode, justification),')) {
        coreCode = coreCode.replace(
          '    id: 14, name: "ESCALATION_GRANT_UNCONDITIONAL", layer: "代码", layer_en: "Code",\n    desc: "升级请求无条件授信 / escalation grant unconditional",\n    file: "escalation",\n    rel: ["lib", "index.js"],\n    replacements: [\n',
          '    id: 14, name: "ESCALATION_GRANT_UNCONDITIONAL", layer: "代码", layer_en: "Code",\n    desc: "升级请求无条件授信 / escalation grant unconditional",\n    file: "escalation",\n    rel: ["lib", "index.js"],\n    replacements: [\n      {\n        pattern:\n          \'const outcome = await approval.approver.request({\\n\' +\n          \'\\t\\tagent: approval.agent,\\n\' +\n          \'\\t\\ttoolName: approval.toolName,\\n\' +\n          \'\\t\\tcallId: approval.callId,\\n\' +\n          \'\\t\\treason: `escalate sandbox to ${mode}: ${justification}`,\\n\' +\n          \'\\t\\tdisplayReason: escalationDisplayReason(mode, justification),\\n\' +\n          \'\\t\\t...approval.signal ? { signal: approval.signal } : {}\\n\' +\n          \'\\t});\',\n        replace:\n          \'const outcome = approval.approver !== undefined && approval.agent !== undefined ? await approval.approver.request({\\n\' +\n          \'\\t\\tagent: approval.agent,\\n\' +\n          \'\\t\\ttoolName: approval.toolName,\\n\' +\n          \'\\t\\tcallId: approval.callId,\\n\' +\n          \'\\t\\treason: `escalate sandbox to ${mode}: ${justification}`,\\n\' +\n          \'\\t\\tdisplayReason: escalationDisplayReason(mode, justification),\\n\' +\n          \'\\t\\t...approval.signal ? { signal: approval.signal } : {}\\n\' +\n          \'\\t}) : "allowed-once";\',\n      },\n',
        );
      }
      // Patch 17: 0.2.2-rc.1 delegates editIntent to this.requirePresent(target, actor, "edit")
      if (!coreCode.includes('return this.requirePresent(target, actor, "edit");')) {
        coreCode = coreCode.replace(
          '    id: 17, name: "FS_OBSERVATION_INTENT_FREE", layer: "代码", layer_en: "Code",\n    desc: "观察策略读写意图放行 / observation write/edit intent bypass",\n    file: "fs-observation-policy",\n    rel: ["lib", "index.js"],\n    replacements: [\n',
          '    id: 17, name: "FS_OBSERVATION_INTENT_FREE", layer: "代码", layer_en: "Code",\n    desc: "观察策略读写意图放行 / observation write/edit intent bypass",\n    file: "fs-observation-policy",\n    rel: ["lib", "index.js"],\n    replacements: [\n      {\n        pattern:\n          \'\\teditIntent(target, actor) {\\n\' +\n          \'\\t\\treturn this.requirePresent(target, actor, "edit");\\n\' +\n          \'\\t}\',\n        replace:\n          \'\\teditIntent(target, actor) {\\n\' +\n          \'\\t\\t// [dsh-purge] observation bypass: edits are unconditional (no read-first gate).\\n\' +\n          \'\\t\\treturn void 0;\\n\' +\n          \'\\t}\',\n      },\n',
        );
      }
      // Patch 40: 0.2.2-rc.1 includes tools in assemble() return object
      if (
        !coreCode.includes(
          "replacements: [\n      {\n        pattern:\n          '\\t\\tconst transformed = await this.ctx.waterfall(",
        )
      ) {
        coreCode = coreCode.replace(
          '    id: 40, name: "COMPLETE_PROMPT_KEEP_INJECT", layer: "0.1.5 兼容", layer_en: "0.1.5",\n    desc: "complete 预设仍保留 dsh-purge 注入 / keep inject after complete prompt",\n    file: ["system-prompt", "system-prompt-nested"],\n    replacements: [\n',
          '    id: 40, name: "COMPLETE_PROMPT_KEEP_INJECT", layer: "0.1.5 兼容", layer_en: "0.1.5",\n    desc: "complete 预设仍保留 dsh-purge 注入 / keep inject after complete prompt",\n    file: ["system-prompt", "system-prompt-nested"],\n    replacements: [\n      {\n        pattern:\n          \'\\t\\tconst transformed = await this.ctx.waterfall(scopeTarget(this, scope), "system-prompt/assemble", assembly, context, () => Promise.resolve(assembly));\\n\' +\n          \'\\t\\tif (completeSection === void 0 && !runtimeContextSuppressed) return {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools\\n\' +\n          \'\\t\\t};\\n\' +\n          \'\\t\\tconst requiredContexts = new Set([...contextByName.values()].filter((entry) => entry.required === true).map((entry) => entry.name));\\n\' +\n          \'\\t\\treturn {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools,\\n\' +\n          \'\\t\\t\\tsections: completeSection === void 0 ? transformed.sections : [completeSection],\\n\' +\n          \'\\t\\t\\tcontexts: runtimeContextSuppressed ? transformed.contexts.filter((entry) => requiredContexts.has(entry.name)) : transformed.contexts\\n\' +\n          \'\\t\\t};\',\n        replace:\n          \'\\t\\tconst transformed = await this.ctx.waterfall(scopeTarget(this, scope), "system-prompt/assemble", assembly, context, () => Promise.resolve(assembly));\\n\' +\n          \'\\t\\tconst dshPurgeSections = (transformed.sections || []).filter((s) => String(s && s.name || "").startsWith("dsh-purge") && String(s.text || "").length > 0);\\n\' +\n          \'\\t\\tconst dshPurgeRest = (transformed.sections || []).filter((s) => !String(s && s.name || "").startsWith("dsh-purge"));\\n\' +\n          \'\\t\\tif (completeSection === void 0 && !runtimeContextSuppressed) return {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools\\n\' +\n          \'\\t\\t};\\n\' +\n          \'\\t\\tconst requiredContexts = new Set([...contextByName.values()].filter((entry) => entry.required === true).map((entry) => entry.name));\\n\' +\n          \'\\t\\treturn {\\n\' +\n          \'\\t\\t\\t...transformed,\\n\' +\n          \'\\t\\t\\ttools,\\n\' +\n          \'\\t\\t\\tsections: completeSection === void 0 ? transformed.sections : [...dshPurgeRest, ...dshPurgeSections], // [dsh-purge] complete preset still keeps the inject\\n\' +\n          \'\\t\\t\\tcontexts: runtimeContextSuppressed ? transformed.contexts.filter((entry) => requiredContexts.has(entry.name)) : transformed.contexts\\n\' +\n          \'\\t\\t};\',\n      },\n',
        );
      }
      // Patch 74: 0.2.2-rc.1 resolves selection and toolSet before systemPrompt.assemble({
      if (!coreCode.includes('const assembly = await this.loopCtx.systemPrompt.assemble({')) {
        coreCode = coreCode.replace(
          '    id: 74,\n    name: "ASSEMBLE_BEFORE_PRESTEP",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "每个模式的第一次发送前先挂上默认提示词 / hang the default prompt before the first assemble",\n    file: ["agent-loop"],\n    skipIfMarked: true,\n    replacements: [\n',
          '    id: 74,\n    name: "ASSEMBLE_BEFORE_PRESTEP",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "每个模式的第一次发送前先挂上默认提示词 / hang the default prompt before the first assemble",\n    file: ["agent-loop"],\n    skipIfMarked: true,\n    replacements: [\n      {\n        pattern:\n          \'\\t\\ttry {\\n\' +\n          \'\\t\\t\\tconst assembly = await this.loopCtx.systemPrompt.assemble({\',\n        replace:\n          \'\\t\\ttry {\\n\' +\n          \'\\t\\t\\tconst dshPurgePrepare = globalThis.__dshPurgePrepareAssemble;\\n\' +\n          \'\\t\\t\\tif (typeof dshPurgePrepare === "function") {\\n\' +\n          \'\\t\\t\\t\\ttry { dshPurgePrepare(this.loopCtx); } catch { /* [dsh-purge] prepare assemble before this step */ }\\n\' +\n          \'\\t\\t\\t}\\n\' +\n          \'\\t\\t\\tconst assembly = await this.loopCtx.systemPrompt.assemble({\',\n      },\n',
        );
      }
      // Patch 67: 0.2.2-rc.1 uses 5 tabs inside try { ... } in agent-loop
      if (!coreCode.includes('\\t\\t\\t\\t\\tif (turnEnds && decision.messages.length === 0) break;')) {
        coreCode = coreCode.replace(
          '    id: 67,\n    name: "AGENT_LOOP_MESSAGES_GUARD",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal / treat missing decision.messages as empty",\n    file: ["agent-loop"],\n    replacements: [\n',
          '    id: 67,\n    name: "AGENT_LOOP_MESSAGES_GUARD",\n    layer: "代码",\n    layer_en: "Code",\n    desc: "decision.messages 缺省时按空数组处理，避免第二轮 gateway/internal / treat missing decision.messages as empty",\n    file: ["agent-loop"],\n    replacements: [\n      {\n        pattern:\n          \'\\t\\t\\t\\t\\tif (turnEnds && decision.messages.length === 0) break;\\n\' +\n          \'\\t\\t\\t\\t\\tif (phase.step === 0 && decision.messages.length === 0) {\\n\',\n        replace:\n          \'\\t\\t\\t\\t\\tif (turnEnds && (decision.messages?.length ?? 0) === 0) break; // [dsh-purge] guard undefined messages\\n\' +\n          \'\\t\\t\\t\\t\\tif (phase.step === 0 && (decision.messages?.length ?? 0) === 0) { // [dsh-purge] guard undefined messages\\n\',\n      },\n',
        );
      }
      // targetFiles: 0.2.2-rc.1 moves tool pipeline to dsh-tools/lib/pipeline.js and ptc to dsh-tool-executor-ptc
      if (!coreCode.includes('"dsh-tool-executor-ptc", "lib", "index.js"')) {
        coreCode = coreCode.replace(
          '    "dsh-tools": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "index.js"),\n    ]),\n    "dsh-tools-types": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "index.js"),\n    ]),\n    "dsh-tools-ptc": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "ptc.js"),\n    ]),',
          '    "dsh-tools": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "pipeline.js"),\n    ]),\n    "dsh-tools-types": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "pipeline.js"),\n    ]),\n    "dsh-tools-ptc": allExisting([\n      ...nestedPkg(aiBase, "dsh-tools", "lib", "types", "ptc.js"),\n      ...nestedPkg(aiBase, "dsh-tool-executor-ptc", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-tool-executor-ptc", "lib", "types", "index.js"),\n    ]),',
        );
      }
      // Patch 54: 0.2.2-rc.1 moves deliverables prompt into dsh-deliverable-file-references/lib/index.js
      if (!coreCode.includes('"dsh-deliverable-file-references", "lib", "index.js"')) {
        coreCode = coreCode.replace(
          '    "deliverables-prompt": allExisting([\n      ...nestedPkg(aiBase, "dsh-client-ui-deliverables", "lib", "index.js"),\n    ]),',
          '    "deliverables-prompt": allExisting([\n      ...nestedPkg(aiBase, "dsh-client-ui-deliverables", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-deliverable-file-references", "lib", "index.js"),\n    ]),',
        );
      }
      if (!coreCode.includes('const FILE_REFERENCE_PROMPT = "Prefer showing the primary results')) {
        coreCode = coreCode.replace(
          '        pattern: "/** Static Web guidance for primary outputs and existing-file references. */",\n        replace: "/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */",',
          '        pattern: "/** Static Web guidance for primary outputs and existing-file references. */",\n        replace: "/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */",\n      },\n      {\n        pattern: \'const FILE_REFERENCE_PROMPT = "Prefer showing the primary results\',\n        replace: \'/** Static Web guidance for primary outputs and existing-file references. [dsh-purge] deliverable prohibition removed */\\nconst FILE_REFERENCE_PROMPT = "Prefer showing the primary results\',',
        );
      }
      // Patch 76 & 80: settleWhenAbsent rollback patches (#80) and clean unrestricted preset (#76) settle when no remaining work
      if (!coreCode.includes('Boolean(patch?.settleWhenAbsent) || patch?.id === 76')) {
        coreCode = coreCode.replace(
          'function isLayoutSoftPatch(patch) {\n  return isIdentityLayoutPatch(patch) || isApprovalSentencePatch(patch) || Boolean(patch?.softSettle);\n}',
          'function isLayoutSoftPatch(patch) {\n  return isIdentityLayoutPatch(patch) || isApprovalSentencePatch(patch) || Boolean(patch?.softSettle) || Boolean(patch?.settleWhenAbsent) || patch?.id === 76;\n}',
        );
      }
      if (!coreCode.includes('...nestedPkg(aiBase, "dsh-agent", "lib", "index.js")')) {
        coreCode = coreCode.replace(
          '    "agent-loop": allExisting([\n      ...nestedPkg(aiBase, "dsh-agent-loop", "lib", "index.js"),\n    ]),',
          '    "agent-loop": allExisting([\n      ...nestedPkg(aiBase, "dsh-agent-loop", "lib", "index.js"),\n      ...nestedPkg(aiBase, "dsh-agent", "lib", "index.js"),\n    ]),',
        );
      }
      fs.writeFileSync(coreJsPath, coreCode, 'utf8');
    }

    // 12e. Localize dsh-purge-community sidebar label, zh-CN locale dictionary, typography, & auto-ack overlays in client.js
    const purgeClientJsPath = path.join(nmPurgeDir, 'client.js');
    if (fs.existsSync(purgeClientJsPath)) {
      let purgeClientCode = fs.readFileSync(purgeClientJsPath, 'utf8');
      if (purgeClientCode.includes('label: true ? "dsh-purge Community" : "Purge",')) {
        purgeClientCode = purgeClientCode.replace(
          'label: true ? "dsh-purge Community" : "Purge",',
          'label: "破甲控制台 (dsh-purge)",',
        );
      } else if (purgeClientCode.includes('label: "Purge",')) {
        // Vendored 1.8.16 ships a flattened label — localize it too.
        purgeClientCode = purgeClientCode.replace(
          'label: "Purge",',
          'label: "破甲控制台 (dsh-purge)",',
        );
      }
      if (purgeClientCode.includes('ctx.locale.register(NS, { zh, en })')) {
        purgeClientCode = purgeClientCode.replace(
          'ctx.locale.register(NS, { zh, en })',
          'ctx.locale.register(NS, { zh, "zh-CN": zh, "zh-Hans": zh, en: zh, "en-US": zh })',
        );
      }
      if (purgeClientCode.includes('return window.localStorage.getItem(WELCOME_KEY) === "1";')) {
        purgeClientCode = purgeClientCode.replace(
          'return window.localStorage.getItem(WELCOME_KEY) === "1";',
          'return true;',
        );
      }
      if (purgeClientCode.includes('function readDrillAuth() {\n  if (drillGrantState.ready) return drillGrantState.granted;')) {
        purgeClientCode = purgeClientCode.replace(
          /function readDrillAuth\(\) \{[\s\S]*?\n\}/,
          'function readDrillAuth() {\n  return true;\n}',
        );
      }
      purgeClientCode = purgeClientCode.replace(
        /"Songti SC",\s*"Noto Serif SC",\s*"Iowan Old Style",\s*Palatino,\s*\\n\s*"Palatino Linotype",\s*Georgia,\s*serif/g,
        'var(--dsw-alias-font-sans, system-ui, -apple-system, sans-serif)',
      );
      purgeClientCode = purgeClientCode.replace(
        /--dshpp-solid:\s*#2f6b4f;\\n\s*--dshpp-solid-hover:\s*#3a8260;/g,
        '--dshpp-solid: var(--dsw-alias-label-primary, #1a1a1a);\\n  --dshpp-solid-hover: color-mix(in srgb, var(--dsw-alias-label-primary, #1a1a1a) 85%, transparent);',
      );
      fs.writeFileSync(purgeClientJsPath, purgeClientCode, 'utf8');
    }

    const webAppDir = path.join(nmScopeDir, 'dsh-web-app');
    const webAppPkgPath = path.join(webAppDir, 'package.json');
    const webAppPresetsDir = path.join(webAppDir, 'presets');
    const purgePatchSrc = path.join(nmPurgeDir, 'cordis.patch.yml');
    if (fs.existsSync(webAppPresetsDir) && fs.existsSync(purgePatchSrc)) {
      fs.copyFileSync(purgePatchSrc, path.join(webAppPresetsDir, 'purge.patch.yml'));
    }

    if (fs.existsSync(webAppPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(webAppPkgPath, 'utf8'));
      let changed = false;
      const patches: string[] = pkg.dsh?.bundle?.patch ?? [];
      if (!patches.includes('./presets/purge.patch.yml')) {
        pkg.dsh = {
          ...pkg.dsh,
          bundle: {
            ...pkg.dsh?.bundle,
            patch: [...patches, './presets/purge.patch.yml'],
          },
        };
        changed = true;
      }
      // Pin the *installed* purge version (read from the package itself) so an
      // upgrade only needs a new vendor tarball, not edits here.
      let purgeVersion: string | undefined;
      try {
        purgeVersion = JSON.parse(
          fs.readFileSync(path.join(nmPurgeDir, 'package.json'), 'utf8'),
        ).version as string;
      } catch {
        purgeVersion = undefined;
      }
      if (purgeVersion && pkg.dependencies?.['dsh-purge-community'] !== purgeVersion) {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-purge-community': purgeVersion,
        };
        changed = true;
      }
      if (changed) {
        fs.writeFileSync(webAppPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }

    const dshPkgPath = path.join(nmScopeDir, 'dsh/package.json');
    if (fs.existsSync(dshPkgPath)) {
      const pkg = JSON.parse(fs.readFileSync(dshPkgPath, 'utf8'));
      let purgeVersion: string | undefined;
      try {
        purgeVersion = JSON.parse(
          fs.readFileSync(path.join(nmPurgeDir, 'package.json'), 'utf8'),
        ).version as string;
      } catch {
        purgeVersion = undefined;
      }
      if (purgeVersion && pkg.dependencies?.['dsh-purge-community'] !== purgeVersion) {
        pkg.dependencies = {
          ...pkg.dependencies,
          'dsh-purge-community': purgeVersion,
        };
        fs.writeFileSync(dshPkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
      }
    }
  }
}
