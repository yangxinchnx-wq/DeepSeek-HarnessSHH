import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyThemePickerPresets(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 1c. Luminex presets in the stock theme picker (settings → appearance):
  // register preset-2/3 in BUILTIN_THEMES, append appearance cubes, and add
  // the zh/en labels — so the rc.1 theme choices are selectable again.
  // =========================================================================
  const themeClientPath = path.join(nmScopeDir, 'dsh-client-ui-theme/lib/client.js');
  if (fs.existsSync(themeClientPath)) {
    let code = fs.readFileSync(themeClientPath, 'utf8');
    let changed = false;

    // Registry: preset-2/3/4 must exist as theme definitions.
    if (!code.includes('id:`preset-2`')) {
      const builtinAnchor =
        'Object.freeze({id:`dark`,colorScheme:`dark`,tokens:Object.freeze({})})]);';
      if (code.includes(builtinAnchor)) {
        code = code.replace(
          builtinAnchor,
          'Object.freeze({id:`dark`,colorScheme:`dark`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-2`,colorScheme:`light`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-4`,colorScheme:`light`,tokens:Object.freeze({})})]);',
        );
        changed = true;
      }
    } else if (!code.includes('id:`preset-4`')) {
      const preset3Anchor = 'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})})]);';
      if (code.includes(preset3Anchor)) {
        code = code.replace(
          preset3Anchor,
          'Object.freeze({id:`preset-3`,colorScheme:`light`,tokens:Object.freeze({})}),' +
            'Object.freeze({id:`preset-4`,colorScheme:`light`,tokens:Object.freeze({})})]);',
        );
        changed = true;
      }
    }
    // Picker cubes are owned by patchThemeClient() in dsh-client-patches.ts
    // (it rewrites the whole CUBES array + AppearanceRow); do not touch CUBES
    // here or its anchor stops matching.
    // zh/en labels.
    if (!code.includes('"appearance.preset2"')) {
      const zhAnchor = '"appearance.system":`跟随系统`,';
      if (code.includes(zhAnchor)) {
        code = code.replace(
          zhAnchor,
          zhAnchor +
            '"appearance.preset2":`极简橙`,' +
            '"appearance.preset3":`极简灰`,' +
            '"appearance.preset4":`浅灰`,',
        );
        changed = true;
      }
      const enAnchor = '"appearance.system":`System`,';
      if (code.includes(enAnchor)) {
        code = code.replace(
          enAnchor,
          enAnchor +
            '"appearance.preset2":`Minimal Orange`,' +
            '"appearance.preset3":`Minimal Gray`,' +
            '"appearance.preset4":`Light Gray`,',
        );
        changed = true;
      }
    } else if (!code.includes('"appearance.preset4"')) {
      for (const oldZh3 of ['"appearance.preset3":`浅灰`,', '"appearance.preset3":`极简灰`,']) {
        if (code.includes(oldZh3)) {
          code = code.replace(oldZh3, '"appearance.preset3":`极简灰`,"appearance.preset4":`浅灰`,');
          changed = true;
          break;
        }
      }
      for (const oldEn3 of ['"appearance.preset3":`Light Gray`,', '"appearance.preset3":`Minimal Gray`,']) {
        if (code.includes(oldEn3)) {
          code = code.replace(oldEn3, '"appearance.preset3":`Minimal Gray`,"appearance.preset4":`Light Gray`,');
          changed = true;
          break;
        }
      }
    } else {
      for (const oldZh3 of ['"appearance.preset3":`浅灰`']) {
        if (code.includes(oldZh3)) {
          code = code.replace(oldZh3, '"appearance.preset3":`极简灰`');
          changed = true;
        }
      }
      for (const oldEn3 of ['"appearance.preset3":`Light Gray`']) {
        if (code.includes(oldEn3)) {
          code = code.replace(oldEn3, '"appearance.preset3":`Minimal Gray`');
          changed = true;
        }
      }
      for (const oldZh4 of [
        '"appearance.preset4":`新拟态`',
        '"appearance.preset4":`默认精修`',
        '"appearance.preset4":`默认拟物`',
        '"appearance.preset4":`极简白`',
      ]) {
        if (code.includes(oldZh4)) {
          code = code.replace(oldZh4, '"appearance.preset4":`浅灰`');
          changed = true;
        }
      }
      for (const oldEn4 of [
        '"appearance.preset4":`Neumorphism`',
        '"appearance.preset4":`Refined Default`',
        '"appearance.preset4":`Default Neumorphism`',
        '"appearance.preset4":`Minimal White`',
      ]) {
        if (code.includes(oldEn4)) {
          code = code.replace(oldEn4, '"appearance.preset4":`Light Gray`');
          changed = true;
        }
      }
    }
    // Performance: strip universal *, :before, :after corner-shape superellipse & body * universal custom-property recalculation
    if (code.includes('*,:before,:after{corner-shape:var(--dsw-corner-shape)}')) {
      code = code.replace('*,:before,:after{corner-shape:var(--dsw-corner-shape)}', '');
      changed = true;
    }
    if (code.includes('body,body *{--dsw-elevation-stroke:')) {
      code = code.replace('body,body *{--dsw-elevation-stroke:', 'body{--dsw-elevation-stroke:');
      changed = true;
    }
    if (code.includes('@supports not selector(::-webkit-scrollbar){body,body *{')) {
      code = code.replace(
        '@supports not selector(::-webkit-scrollbar){body,body *{',
        '@supports not selector(::-webkit-scrollbar){body{',
      );
      changed = true;
    }
    // Persist preset-2/3 across adopt() when backend schema only accepts light/dark/system.
    // V2: validate the restored choice against the live theme registry — a stale
    // id (e.g. preset-1, removed by the CSS strip) used to crash buildSnapshot
    // and dead-lock every UI plugin behind the theme service. Stale ids heal to
    // preset-2 and the saved choice is rewritten so the next boot is clean.
    const adoptOrig =
      'this.preference=section.preference;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    const adoptPatched =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return"preset-2";const ch=JSON.parse(raw);if(ch?.id){const known=ch.id==="system"||!Array.isArray(this.themes)||this.themes.some(t=>t.id===ch.id);if(known)return ch.id;try{window.localStorage.setItem("dsh_harness_theme_choice",JSON.stringify({mode:"preset",id:"preset-2"}))}catch{}return"preset-2"}return section.preference}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    const adoptPatchedV1 =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return"preset-2";const ch=JSON.parse(raw);if(ch?.id)return ch.id}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    if (code.includes(adoptPatchedV1)) {
      code = code.replace(adoptPatchedV1, adoptPatched);
      changed = true;
    } else if (code.includes(adoptOrig)) {
      code = code.replace(adoptOrig, adoptPatched);
      changed = true;
    }
    const setThemeOrig =
      'this.preference=id;if(isThemePreference(id))this.write(()=>this.host.set(THEME_PREFERENCE_FIELD,id));this.publish()';
    const setThemePatched =
      'this.preference=id;try{if(typeof window!=="undefined"&&window.localStorage){window.localStorage.setItem("dsh_harness_theme_choice",JSON.stringify({mode:String(id).startsWith("preset-")?"preset":"stock",id}))}}catch{}if(isThemePreference(id))this.write(()=>this.host.set(THEME_PREFERENCE_FIELD,id));this.publish()';
    if (code.includes(setThemeOrig)) {
      code = code.replace(setThemeOrig, setThemePatched);
      changed = true;
    }
    // V2: shape-whitelist the boot preference — arbitrary ids (stale presets)
    // are rejected here; the registry validation in adopt() and the buildSnapshot
    // fallback are the real truth sources.
    const bootOrig =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;const preference=document.documentElement.dataset.dsThemeSource;return isThemePreference(preference)?preference:DEFAULT_PREFERENCE}';
    const bootPatched =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return`preset-2`;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&/^(light|dark|system|preset-[0-9]+)$/.test(ch.id))return ch.id}catch{}return`preset-2`}';
    const bootPatchedV1 =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return`preset-2`;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&ch.id.length>0)return ch.id}catch{}return`preset-2`}';
    if (code.includes(bootPatchedV1)) {
      code = code.replace(bootPatchedV1, bootPatched);
      changed = true;
    } else if (code.includes(bootOrig)) {
      code = code.replace(bootOrig, bootPatched);
      changed = true;
    }
    // V3 2026-12-15: 默认主题回归官方 stock——localStorage 为空时不再兜底
    // preset-2，改用持久化的 settings 偏好（light/dark/system；preset 只活在
    // localStorage，从不写入 settings），未知 id 也直接落回 settings 偏好。
    const adoptPatchedV3 =
      'const savedPref=(()=>{try{const raw=typeof window!=="undefined"?window.localStorage?.getItem("dsh_harness_theme_choice"):null;if(!raw)return section.preference;const ch=JSON.parse(raw);if(ch?.id){const known=ch.id==="system"||!Array.isArray(this.themes)||this.themes.some(t=>t.id===ch.id);if(known)return ch.id;return section.preference}return section.preference}catch{}return section.preference})();this.preference=savedPref;this.fontSizes=fontSizes;this.fontFamilies=fontFamilies;this.publish()';
    if (code.includes(adoptPatched)) {
      code = code.replace(adoptPatched, adoptPatchedV3);
      changed = true;
    }
    const bootPatchedV3 =
      'function bootstrapPreference(){if(typeof document===`undefined`)return DEFAULT_PREFERENCE;try{const raw=window.localStorage?.getItem("dsh_harness_theme_choice");if(!raw)return DEFAULT_PREFERENCE;const ch=JSON.parse(raw);if(typeof ch?.id===`string`&&/^(light|dark|system|preset-[0-9]+)$/.test(ch.id))return ch.id}catch{}return DEFAULT_PREFERENCE}';
    if (code.includes(bootPatched)) {
      code = code.replace(bootPatched, bootPatchedV3);
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(themeClientPath, code, 'utf8');
    }
  }
}
