// 注入的 store emit 补丁共用：旧版 react_dom.flushSync 调用锚点与替换文本。
// Injected store emits used to call `typeof react_dom?.flushSync`, but the
// injected snippets live inside the upstream bundles, where `react_dom` is not
// declared → `ReferenceError: react_dom is not defined` on every sync emit.
// The plugin glue publishes `globalThis.__dshFlushSync`; upgrade shims rewrite
// already-patched bundles to use it.
export const FLUSH_SYNC_OLD_RE =
  /if \(sync && typeof react_dom\?\.flushSync === "function"\) \{\s*try \{\s*react_dom\.flushSync\(notifyAll\);\s*return;\s*\} catch \(_e\) \{\}\s*\}/g;
export const FLUSH_SYNC_NEW =
  'if (sync) {\n\t\t\t\t\t\t\ttry {\n\t\t\t\t\t\t\t\tvar flushSyncFn = globalThis.__dshFlushSync;\n\t\t\t\t\t\t\t\tif (typeof flushSyncFn === "function") {\n\t\t\t\t\t\t\t\t\tflushSyncFn(notifyAll);\n\t\t\t\t\t\t\t\t\treturn;\n\t\t\t\t\t\t\t\t}\n\t\t\t\t\t\t\t} catch (_e) {}\n\t\t\t\t\t\t}';
