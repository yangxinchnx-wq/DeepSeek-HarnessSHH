import fs from 'node:fs';
import path from 'node:path';
import { makeDshRep, markApplied, markMissing, writePatchFile } from './infra.ts';

export function patchAgentPresetClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-agent-preset',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-agent-preset', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('.dsh-preset-oval-thumb:active{cursor:grabbing!important}')) {
    markApplied('client-ui-agent-preset', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // 1. Keep AgentPresetSeat mounted across session retain transitions while preserving hook call order
  content = rep(content,
    /const main=useSessionRetainInfo\(info=>sessionId===void 0\|\|\(info\?\.retainedBy\.mainView\?\?0\)>0\);/,
    `useSessionRetainInfo((info) => sessionId === void 0 || (info?.retainedBy.mainView ?? 0) > 0);\n\t\t\tconst main = true;`,
  );

  // 1b. Attach custom oval warm-orange-accented scrollbar inside the AgentPresetSeat dropdown menu when open
  content = rep(content,
    // alpha.4 native form has no `sessionId` in the deps array, but
    // applyDshUpstreamSync (which runs before these patches) rewrites the same
    // line to re-add it. Accept both so order never matters.
    /\(0,react\.useEffect\)\(\(\)=>\{setOpen\(false\)\},\[developerTools,options\.length(?:,sessionId)?\]\);/,
    // 2026-12-16（0.3.0 升级）：0.3.0 的 PresetPicker 作用域没有 sessionId 变量
    // （旧 alpha.4 同步层曾把它加进依赖数组），依赖数组去掉 sessionId 防止
    // ReferenceError 崩掉 hero 的 preset 槽位。
    `(0, react.useEffect)(() => {
				setOpen(false);
			}, [developerTools, options.length]);
			(0, react.useEffect)(() => {
				if (!open || options.length === 0 || typeof document === "undefined") return;
				let cleanups = [];
				const rafId = window.requestAnimationFrame(() => {
					// 2026-12-16（0.3.0 升级）：菜单类名从 cubgiG_* 换成 hRNjzW_*，
					// 旧选择器失配导致椭圆滚动条静默失效；追加带 viewport 的 menu 兜底。
					const menu = document.querySelector('div[role="menu"]:has(.cubgiG_item)')
						|| document.querySelector('div[role="menu"]:has([role="presentation"])');
					const vp = menu ? menu.querySelector('[role="presentation"]') : null;
					if (!menu || !vp) return;
					let rail = menu.querySelector(".dsh-preset-oval-scrollbar");
					if (!rail) {
						rail = document.createElement("div");
						rail.className = "dsh-preset-oval-scrollbar";
						rail.setAttribute("data-testid", "preset-oval-scrollbar");
						const thumbEl = document.createElement("div");
						thumbEl.className = "dsh-preset-oval-thumb";
						thumbEl.setAttribute("data-testid", "preset-oval-thumb");
						rail.appendChild(thumbEl);
						menu.appendChild(rail);
					}
					const thumb = rail.querySelector(".dsh-preset-oval-thumb");
					if (!thumb) return;
					const syncThumb = () => {
						const { scrollTop, scrollHeight, clientHeight } = vp;
						if (scrollHeight <= clientHeight + 2) {
							rail.style.opacity = "0";
							rail.style.pointerEvents = "none";
							return;
						}
						rail.style.opacity = "1";
						rail.style.pointerEvents = "auto";
						const trackH = rail.clientHeight || Math.max(80, clientHeight - 20);
						const ratio = clientHeight / Math.max(1, scrollHeight);
						const thumbH = Math.max(40, Math.min(trackH - 8, Math.round(trackH * ratio)));
						const maxScroll = Math.max(1, scrollHeight - clientHeight);
						const maxTop = Math.max(0, trackH - thumbH);
						const top = Math.round((scrollTop / maxScroll) * maxTop);
						thumb.style.height = thumbH + "px";
						thumb.style.transform = "translateY(" + top + "px)";
					};
					syncThumb();
					vp.addEventListener("scroll", syncThumb, { passive: true });
					let dragState = null;
					const onPointerDown = (e) => {
						e.preventDefault();
						e.stopPropagation();
						const rect = rail.getBoundingClientRect();
						const thumbRect = thumb.getBoundingClientRect();
						if (e.target === thumb) {
							dragState = { startY: e.clientY, startScroll: vp.scrollTop };
							try { thumb.setPointerCapture(e.pointerId); } catch (_e) {}
						} else {
							const clickOffset = e.clientY - rect.top - thumbRect.height / 2;
							const maxTop = Math.max(1, rect.height - thumbRect.height);
							const ratio = Math.max(0, Math.min(1, clickOffset / maxTop));
							vp.scrollTop = ratio * (vp.scrollHeight - vp.clientHeight);
							dragState = { startY: e.clientY, startScroll: vp.scrollTop };
						}
					};
					const onPointerMove = (e) => {
						if (!dragState) return;
						const rect = rail.getBoundingClientRect();
						const thumbRect = thumb.getBoundingClientRect();
						const maxTop = Math.max(1, rect.height - thumbRect.height);
						const maxScroll = Math.max(1, vp.scrollHeight - vp.clientHeight);
						const dy = e.clientY - dragState.startY;
						vp.scrollTop = dragState.startScroll + (dy / maxTop) * maxScroll;
					};
					const onPointerUp = () => {
						dragState = null;
					};
					rail.addEventListener("pointerdown", onPointerDown);
					window.addEventListener("pointermove", onPointerMove);
					window.addEventListener("pointerup", onPointerUp);
					cleanups.push(() => {
						vp.removeEventListener("scroll", syncThumb);
						rail.removeEventListener("pointerdown", onPointerDown);
						window.removeEventListener("pointermove", onPointerMove);
						window.removeEventListener("pointerup", onPointerUp);
					});
				});
				return () => {
					window.cancelAnimationFrame(rafId);
					cleanups.forEach((fn) => fn());
				};
			}, [open, options.length]);`,
  );

  // 2. Seed AgentPresetSeatController synchronously from a shared roster cache so switching tabs never unmounts/flashes "标准模式"
  content = rep(content,
    /const INITIAL\$1=\{options:\[\],current:``,error:null,busy:false,introduce:false\};const UNCHANGED=\{kind:`unchanged`\};var AgentPresetSeatController=class\{[\s\S]*?\}\};(?=function presetOf\()/,
    `function getDshAgentPresetSeatCache() {
			if (!globalThis.__dshAgentPresetSeatCache) {
				globalThis.__dshAgentPresetSeatCache = {
					options: [{ id: "standard" }, { id: "ptc" }, { id: "minimal" }, { id: "cordis" }],
					fallback: "standard"
				};
			}
			return globalThis.__dshAgentPresetSeatCache;
		}
		const INITIAL$1 = {
			options: [{ id: "standard" }, { id: "ptc" }, { id: "minimal" }, { id: "cordis" }],
			current: "standard",
			error: null,
			busy: false,
			introduce: false
		};
		const UNCHANGED = { kind: "unchanged" };
		/** Stages the next session's preset and applies it when one appears. */
		var AgentPresetSeatController = class {
			ctx;
			currentSession;
			staged;
			/** Chip snapshot the renderer subscribes to. */
			store;
			/**
			* The Host-effective default, so a consumed stage can fall back to it without
			* re-reading the roster.
			*/
			fallback = "standard";
			/** Only the newest roster read may publish after overlapping refreshes. */
			loadGeneration = 0;
			/** Completion of the active Host selection; Settings choices wait before staging. */
			pendingSelection;
			constructor(ctx, currentSession, staged = {
				id: void 0,
				introduce: false
			}) {
				this.ctx = ctx;
				this.currentSession = currentSession;
				this.staged = staged;
				const cache = getDshAgentPresetSeatCache();
				this.fallback = cache.fallback || "standard";
				let initialSession;
				try {
					initialSession = this.currentSession?.();
				} catch (_e) {}
				const initialCurrent = this.staged.id ?? (initialSession === void 0 ? this.fallback : presetOf(initialSession) ?? this.fallback);
				this.store = (0, _deepseek_ai_dsh_client_store.createSnapshotStore)({
					options: cache.options,
					current: initialCurrent || "standard",
					error: null,
					busy: false,
					introduce: false
				});
			}
			set(patch) {
				this.store.set({
					...this.store.getSnapshot(),
					...patch
				});
			}
			clearStage() {
				this.staged.id = void 0;
				this.staged.introduce = false;
			}
			async load() {
				const generation = ++this.loadGeneration;
				const roster = await readRoster(this.ctx);
				if (generation !== this.loadGeneration) return;
				const error = this.store.getSnapshot().error;
				if (!roster.ok) {
					if (typeof error !== "object" || error === null) this.set({ error: roster.error });
					return;
				}
				const { presets } = roster.value;
				const nextOptions = presetOptions(presets);
				const nextFallback = presets.find((preset) => preset.isDefault)?.id ?? presets[0]?.id ?? "standard";
				const cache = getDshAgentPresetSeatCache();
				if (nextOptions.length > 0) cache.options = nextOptions;
				if (nextFallback) cache.fallback = nextFallback;
				this.fallback = cache.fallback || "standard";
				const session = this.currentSession();
				const snap = this.store.getSnapshot();
				const nextCurrent = this.staged.id ?? (session === void 0 ? this.fallback : presetOf(session) ?? (snap.current || this.fallback));
				const nextError = typeof error === "object" ? error : null;
				const nextIntroduce = this.staged.introduce;
				const effectiveOptions = nextOptions.length > 0 ? nextOptions : cache.options;
				const sameOptions = snap.options.length === effectiveOptions.length && snap.options.every((opt, i) => opt.id === effectiveOptions[i]?.id && opt.name === effectiveOptions[i]?.name && opt.description === effectiveOptions[i]?.description);
				if (!sameOptions || snap.current !== nextCurrent || snap.error !== nextError || snap.introduce !== nextIntroduce) {
					this.set({
						options: effectiveOptions,
						current: nextCurrent,
						error: nextError,
						introduce: nextIntroduce
					});
				}
				await this.apply();
			}
			async select(id) {
				if (this.store.getSnapshot().busy) return UNCHANGED;
				this.stage(id);
				return await this.apply();
			}
			stage(id, introduce = false) {
				this.staged.id = id;
				this.staged.introduce = introduce;
				this.set({
					current: id,
					error: null,
					introduce
				});
			}
			dismissRefusal(refusal) {
				if (refusal !== null && typeof refusal === "object" && this.store.getSnapshot().error === refusal) this.set({ error: refusal.reason });
			}
			blankSessionId() {
				const session = this.currentSession();
				return session?.blank === true ? session.id : void 0;
			}
			async syncBlankSession(expectedSessionId, id) {
				while (this.pendingSelection !== void 0) await this.pendingSelection;
				const session = this.currentSession();
				if (session === void 0 || !session.blank || session.id !== expectedSessionId) return void 0;
				this.stage(id);
				const outcome = await this.apply();
				return outcome.kind === "refused" ? outcome.reason : void 0;
			}
			introduced() {
				if (!this.store.getSnapshot().introduce) return;
				this.staged.introduce = false;
				this.set({ introduce: false });
			}
			async apply() {
				if (this.store.getSnapshot().busy) return UNCHANGED;
				const staged = this.staged.id;
				const session = this.currentSession();
				const fallbackId = this.fallback || getDshAgentPresetSeatCache().fallback || "standard";
				if (staged === void 0) {
					const snapCurrent = this.store.getSnapshot().current;
					const current = session === void 0 ? (snapCurrent || fallbackId) : (presetOf(session) ?? (snapCurrent || fallbackId));
					if (current && current !== snapCurrent) this.set({ current });
					return UNCHANGED;
				}
				if (session === void 0) return { kind: "staged" };
				if (!session.blank || presetOf(session) === staged) {
					this.clearStage();
					return UNCHANGED;
				}
				const completion = Promise.withResolvers();
				this.pendingSelection = completion.promise;
				this.clearStage();
				const refuse = (reason) => {
					this.set({
						error: {
							reason,
							preset: this.store.getSnapshot().options.find((option) => option.id === staged) ?? { id: staged }
						},
						current: this.staged.id ?? presetOf(session) ?? fallbackId
					});
					return {
						kind: "refused",
						reason
					};
				};
				try {
					this.set({
						busy: true,
						error: null
					});
					const result = await this.ctx.remote.agentPresets.select(session.id, staged);
					if (!result.ok) {
						const { error } = result;
						return refuse("reason" in error.details && typeof error.details.reason === "string" ? error.details.reason : error.message);
					}
					this.set({ current: this.staged.id ?? result.value });
					return result.value === staged ? { kind: "applied" } : UNCHANGED;
				} catch (error) {
					return refuse(error instanceof Error ? error.message : String(error));
				} finally {
					this.pendingSelection = void 0;
					this.set({ busy: false });
					completion.resolve(void 0);
				}
			}
		};`,
  );

  content = rep(content,
    /ctx\.sessions\.retainInfo\(binding\.sessionId\)\.getSnapshot\(\)\.retainedBy\.mainView\?\?0/,
    '(ctx.sessions.retainInfo?.(binding.sessionId)?.getSnapshot?.()?.retainedBy?.mainView ?? summary.retainedBy?.mainView ?? (globalThis.__dshMainRetainedSessionId === binding.sessionId ? 1 : 0))',
  );

  const agentPresetScrollCss =
    'div[role="menu"]:has(.cubgiG_item){position:fixed!important;max-height:min(280px,var(--dsh-anchored-max-height,280px))!important;width:320px!important;max-width:min(320px,calc(100vw - 24px))!important;overflow:hidden!important;display:flex!important;flex-direction:column!important;border-radius:18px!important;padding:6px 4px 6px 6px!important}' +
    'div[role="menu"]:has(.cubgiG_item) > [role="presentation"]{flex:1 1 auto!important;min-height:0!important;max-height:calc(min(280px,var(--dsh-anchored-max-height,280px)) - 12px)!important;overflow-y:auto!important;overflow-x:hidden!important;overscroll-behavior:contain!important;scrollbar-width:none!important;-ms-overflow-style:none!important;padding-right:14px!important}' +
    'div[role="menu"]:has(.cubgiG_item) > [role="presentation"]::-webkit-scrollbar{display:none!important;width:0!important;height:0!important}' +
    '.dsh-preset-oval-scrollbar{position:absolute!important;top:10px!important;bottom:10px!important;right:5px!important;width:8px!important;border-radius:9999px!important;background:rgba(255,106,43,0.08)!important;box-shadow:inset 0 1px 2px rgba(255,106,43,0.10),inset 0 0 0 0.5px rgba(255,106,43,0.14)!important;z-index:10!important;cursor:pointer!important;user-select:none!important;transition:background .18s ease,box-shadow .18s ease!important}' +
    '.dsh-preset-oval-thumb{position:absolute!important;top:0!important;left:0!important;width:100%!important;min-height:36px!important;border-radius:9999px!important;background-color:rgba(255,106,43,0.34)!important;background-image:linear-gradient(180deg,rgba(255,158,108,0.48) 0%,rgba(255,106,43,0.68) 50%,rgba(255,158,108,0.48) 100%)!important;border:1px solid rgba(255,255,255,0.72)!important;box-shadow:0 2px 6px rgba(255,106,43,0.24),inset 0 1px 1.5px rgba(255,255,255,0.75)!important;box-sizing:border-box!important;cursor:grab!important;transition:background .15s ease,box-shadow .15s ease,border-color .15s ease!important}' +
    '.dsh-preset-oval-scrollbar:hover .dsh-preset-oval-thumb,.dsh-preset-oval-thumb:hover{background-color:rgba(255,106,43,0.55)!important;background-image:linear-gradient(180deg,rgba(255,150,96,0.65) 0%,rgba(255,106,43,0.85) 50%,rgba(255,150,96,0.65) 100%)!important;box-shadow:0 3px 8px rgba(255,106,43,0.36),inset 0 1px 1.5px rgba(255,255,255,0.85)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-scrollbar{background:rgba(255,255,255,0.06)!important;box-shadow:inset 0 1px 2px rgba(0,0,0,0.42),inset 0 0 0 0.5px rgba(255,255,255,0.09)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-thumb{background-color:rgba(148,163,184,0.34)!important;background-image:linear-gradient(180deg,rgba(203,213,225,0.42) 0%,rgba(148,163,184,0.28) 100%)!important;border:1px solid rgba(255,255,255,0.18)!important;box-shadow:0 2px 5px rgba(0,0,0,0.38),inset 0 1px 1px rgba(255,255,255,0.24)!important}' +
    'body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-scrollbar:hover .dsh-preset-oval-thumb,body[data-ds-dark-theme]:not([data-dsh-theme-id="preset-2"]) .dsh-preset-oval-thumb:hover{background-color:rgba(203,213,225,0.48)!important;background-image:linear-gradient(180deg,rgba(226,232,240,0.56) 0%,rgba(148,163,184,0.42) 100%)!important;box-shadow:0 3px 7px rgba(0,0,0,0.45),inset 0 1px 1.5px rgba(255,255,255,0.32)!important}' +
    '.dsh-preset-oval-thumb:active{cursor:grabbing!important}' +
    '.cubgiG_itemDesc{display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}';

  if (!content.includes('.dsh-preset-oval-thumb:active{cursor:grabbing!important}')) {
    content = rep(content,
      /("src\/client\/AgentPresetSeat\.module\.css":\{text:context=>`)([^`]*)(`\})/,
      (_m: string, p1: string, p2: string, p3: string) => p1 + p2 + agentPresetScrollCss + p3,
    );
  }

  writePatchFile('client-ui-agent-preset', filePath, content, [
    '.dsh-preset-oval-thumb:active{cursor:grabbing!important}',
    '.cubgiG_itemDesc{display:-webkit-box!important;-webkit-line-clamp:2!important;-webkit-box-orient:vertical!important;overflow:hidden!important}',
  ], tracker);
}
