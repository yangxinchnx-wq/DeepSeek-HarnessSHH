import fs from 'node:fs';
import path from 'node:path';
import type { UpstreamSyncContext } from './context.ts';

export function applyOpenInAppMenu(ctx: UpstreamSyncContext): void {
  const { nmScopeDir } = ctx;

  // =========================================================================
  // 5. 0.2.2-rc.1 / master Update 2: Move Open in App into Session Menu (#7569)
  // =========================================================================
  const openInAppClient = path.join(nmScopeDir, 'dsh-client-ui-open-in-app/lib/client.js');
  if (fs.existsSync(openInAppClient)) {
    let code = fs.readFileSync(openInAppClient, 'utf8');
    if (!code.includes('registerSessionOpenWith')) {
      code = code.replace(
        `		function ContextMenuApplicationIcon({ icon }) {
			return icon.src ? (0, react_jsx_runtime.jsx)("img", {
				src: icon.src,
				width: 14,
				height: 14,
				alt: ""
			}) : (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, {});
		}`,
        `		function ContextMenuApplicationIcon({ icon }) {
			const [failedSource, setFailedSource] = (0, react.useState)();
			return icon.src && failedSource !== icon.src ? (0, react_jsx_runtime.jsx)("img", {
				src: icon.src,
				width: 14,
				height: 14,
				alt: "",
				draggable: false,
				onError: () => {
					setFailedSource(icon.src);
				}
			}) : (0, react_jsx_runtime.jsx)(_deepseek_ai_dsh_client_ui_primitives.IconRightUpOutlineRegular, {});
		}`,
      );

      code = code.replace(
        `		function registerSessionReveal(ctx, controller, t, report) {
			ctx.effect(() => ctx.contextMenus.register({
				id: "open-in-app.reveal",
				target: "session",
				order: 500,
				observe: () => [
					controller.apps,
					ctx.sessions.list,
					ctx.locale
				],
				resolve: ({ sessionId }) => {
					const directory = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd;
					const applications = controller.apps.getSnapshot();
					const manager = applications?.find((id) => [
						"finder",
						"explorer",
						"filemanager"
					].includes(id));
					return [{
						id: "reveal",
						label: t(applications?.includes("finder") ? "menu.finder" : "menu.reveal"),
						icon: { key: "open-in-app.reveal" },
						disabled: !directory || manager === void 0,
						failureLabel: t("path.revealError"),
						...directory && manager !== void 0 ? { run: async () => {
							const outcome = await controller.launch(manager, directory);
							report(outcome.kind === "failed" ? {
								kind: "failed",
								failure: "revealError"
							} : outcome);
						} } : {}
					}];
				}
			}), "open-in-app: Session directory menu");
		}`,
        `		function registerSessionOpenWith(ctx, controller, t, report) {
			const resolve = ({ sessionId }) => {
				const directory = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd;
				const applications = (controller.apps.getSnapshot() ?? []).flatMap((id) => {
					const key = APP_LABEL_KEY[id];
					return key === void 0 ? [] : [{
						id,
						label: t(key),
						icon: \`\${OPEN_IN_APP_ICON_PREFIX_ROUTE}/\${id}\`
					}];
				});
				if (!directory || applications.length === 0) return [];
				const busy = controller.operation.getSnapshot().phase === "busy";
				return [{
					id: "openWith",
					label: t("path.open"),
					icon: { key: "open-in-app.reveal" },
					disabled: busy,
					children: applications.map((app) => ({
						id: \`app:\${app.id}\`,
						label: app.label,
						icon: {
							key: "open-in-app.application",
							src: app.icon
						},
						disabled: busy,
						run: async () => {
							const outcome = await controller.launch(app.id, directory);
							if (outcome.kind === "opened") controller.choose(app.id);
							report(outcome);
						}
					}))
				}];
			};
			for (const target of ["session", "sessionHeader"]) ctx.effect(() => ctx.contextMenus.register({
				id: "open-in-app.openWith",
				target,
				order: 500,
				...target === "sessionHeader" ? { separatorBefore: true } : {},
				observe: () => [
					controller.apps,
					controller.operation,
					ctx.sessions.list,
					ctx.locale
				],
				resolve
			}), \`open-in-app: \${target} directory menu\`);
		}`,
      );

      code = code.replace(
        'registerSessionReveal(ctx, controller, t, announcement.report);',
        'registerSessionOpenWith(ctx, controller, t, announcement.report);',
      );

      code = code.replace(
        `			function SessionOpenInAppAction(props) {
				const { sessionId, useSessions } = props;
				const cwd = useSessions((state) => state.byId[sessionId]?.cwd);
				return cwd ? (0, react.createElement)(OpenInAppAction, {
					...props,
					absolutePath: cwd
				}) : null;
			}
			ctx.slots.inject("conversation.session.header.utilities", () => ctx.slots.register({
				name: "conversation.session.header.utilities",
				id: "open-in-app",
				order: -10,
				locale: NS,
				inject: directoryInjected
			}, SessionOpenInAppAction));`,
        '',
      );
      fs.writeFileSync(openInAppClient, code, 'utf8');
    }
  }
}
