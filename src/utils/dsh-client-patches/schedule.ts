import fs from 'node:fs';
import path from 'node:path';
import { makeDshRep, markApplied, markMissing, writePatchFile } from './infra.ts';

const SCHEDULE_GROUP_HUB_COMPONENT = `		function ensureDshGroupHubStore() {
			if (globalThis.__dshGroupHubStore) return globalThis.__dshGroupHubStore;
			const st = {
				rev: 0,
				rooms: [],
				agents: [],
				connectors: [],
				activeRoomId: "room-core-collab",
				groupExpanded: true,
				showAddRoom: false,
				loaded: false,
				loading: false,
				listeners: new Set(),
				emit() {
					st.rev++;
					st.listeners.forEach((fn) => {
						try {
							fn();
						} catch (_e) {}
					});
				},
				subscribe(fn) {
					st.listeners.add(fn);
					return () => st.listeners.delete(fn);
				},
				getSnapshot() {
					return st.rev;
				},
				setActiveRoom(roomId) {
					st.activeRoomId = roomId;
					st.emit();
				},
				setGroupExpanded(expanded) {
					st.groupExpanded = expanded;
					st.emit();
				},
				setShowAddRoom(open) {
					st.showAddRoom = open;
					st.emit();
				},
				updateFromApi(data) {
					if (!data || !data.ok) return;
					if (Array.isArray(data.agents)) st.agents = data.agents;
					if (Array.isArray(data.rooms)) {
						st.rooms = data.rooms;
						if (st.rooms.length > 0 && !st.rooms.some((r) => r.id === st.activeRoomId)) {
							st.activeRoomId = st.rooms[0].id;
						}
					}
					if (Array.isArray(data.connectors)) st.connectors = data.connectors;
					st.loaded = true;
					st.emit();
				},
				async load() {
					if (st.loading) return;
					st.loading = true;
					try {
						const resp = await fetch("/api/superagent-groups");
						if (resp.ok) {
							const data = await resp.json();
							st.updateFromApi(data);
						}
					} catch (_e) {
					} finally {
						st.loading = false;
					}
				}
			};
			globalThis.__dshGroupHubStore = st;
			return st;
		}
		function DshMultiAgentGroupHub() {
			const store = ensureDshGroupHubStore();
			const rev = (0, react.useSyncExternalStore)(store.subscribe, store.getSnapshot);
			void rev;
			const agents = store.agents || [];
			const rooms = store.rooms || [];
			const connectors = store.connectors || [];
			const activeRoomId = store.activeRoomId || "room-core-collab";
			const showAddRoom = Boolean(store.showAddRoom);

			const [sending, setSending] = (0, react.useState)(false);
			const [draftText, setDraftText] = (0, react.useState)("");
			const [senderSource, setSenderSource] = (0, react.useState)("human");
			const [showAddAgent, setShowAddAgent] = (0, react.useState)(false);
			const [showAddBot, setShowAddBot] = (0, react.useState)(false);
			const [newAgent, setNewAgent] = (0, react.useState)({
				name: "",
				handle: "",
				accountLabel: "",
				roleTitle: "",
				preset: "unrestricted",
				model: "deepseek-reasoner",
				apiKey: ""
			});
			const [newRoom, setNewRoom] = (0, react.useState)({
				name: "",
				description: "",
				collaborationMode: "auto_relay",
				maxRelayHops: 2
			});
			const [newBot, setNewBot] = (0, react.useState)({
				platform: "qq",
				name: "",
				targetGroupId: "",
				onebotHttpUrl: ""
			});
			const [notice, setNotice] = (0, react.useState)("");

			(0, react.useEffect)(() => {
				if (!store.loaded) store.load();
			}, [store]);

			const activeRoom = rooms.find((r) => r.id === activeRoomId) || rooms[0];

			const handleSend = async (overrideText, overrideSource) => {
				if (!activeRoom || sending) return;
				const text = (overrideText !== void 0 ? overrideText : draftText).trim();
				if (!text) return;
				const src = overrideSource || senderSource;
				setSending(true);
				setNotice("");
				try {
					let payload = {
						senderType: "human",
						senderId: "human-lead",
						senderName: "当前登录账户 · 主控台",
						senderBadge: "主控账户",
						platform: "dsh",
						text
					};
					if (src === "qq") {
						payload = {
							senderType: "external_bot",
							senderId: "qq-default",
							senderName: "QQ 群 · @群成员 (OneBot v11)",
							senderBadge: "QQ 群 (OneBot v11)",
							platform: "qq",
							text
						};
					} else if (src === "dingtalk") {
						payload = {
							senderType: "external_bot",
							senderId: "dingtalk-default",
							senderName: "钉钉群 · @研发值班",
							senderBadge: "钉钉机器人 (Stream)",
							platform: "dingtalk",
							text
						};
					} else if (src === "feishu") {
						payload = {
							senderType: "external_bot",
							senderId: "feishu-default",
							senderName: "飞书群 · @项目协同",
							senderBadge: "飞书机器人 (Lark)",
							platform: "feishu",
							text
						};
					} else if (src === "schedule") {
						payload = {
							senderType: "schedule",
							senderId: "schedule-cron",
							senderName: "自动化任务调度器",
							senderBadge: activeRoom.scheduleBinding || "定时巡检触发",
							platform: "schedule",
							text
						};
					}
					const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}/messages\`, {
						method: "POST",
						headers: { "content-type": "application/json" },
						body: JSON.stringify(payload)
					});
					const data = await resp.json();
					if (data.ok && Array.isArray(data.rooms)) {
						store.updateFromApi({ ok: true, rooms: data.rooms });
						if (overrideText === void 0) setDraftText("");
						const replyCount = Array.isArray(data.agentReplies) ? data.agentReplies.length : 0;
						setNotice(\`已完成 \${replyCount} 位跨账户 Agent 协同响应，并已向绑定群机器人同步回执。\`);
					}
				} catch (_e) {
					setNotice("发送失败，请稍后重试。");
				} finally {
					setSending(false);
				}
			};

			const handleCreateAgent = async () => {
				if (!newAgent.name.trim()) return;
				const resp = await fetch("/api/superagent-groups/agents", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(newAgent)
				});
				const data = await resp.json();
				if (data.ok) {
					store.updateFromApi({ ok: true, agents: data.agents || [], rooms: data.rooms || [] });
					setNewAgent({
						name: "",
						handle: "",
						accountLabel: "",
						roleTitle: "",
						preset: "unrestricted",
						model: "deepseek-reasoner",
						apiKey: ""
					});
					setShowAddAgent(false);
					setNotice(\`已添加跨账户 Agent「\${data.agent?.name}」(@\${data.agent?.handle}) 并拉入当前协同群。\`);
				}
			};

			const handleCreateRoom = async () => {
				if (!newRoom.name.trim()) return;
				const resp = await fetch("/api/superagent-groups/rooms", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						...newRoom,
						agentIds: agents.map((a) => a.id),
						connectorIds: connectors.map((c) => c.id)
					})
				});
				const data = await resp.json();
				if (data.ok && data.room) {
					store.updateFromApi({ ok: true, rooms: data.rooms || [] });
					store.setActiveRoom(data.room.id);
					store.setShowAddRoom(false);
					setNewRoom({
						name: "",
						description: "",
						collaborationMode: "auto_relay",
						maxRelayHops: 2
					});
					setNotice(\`已创建新协同群「\${data.room.name}」（联邦邀请码：\${data.room.inviteCode}），已同步至左侧工作区「群组」列表。\`);
				}
			};

			const handleCreateQuickBot = async () => {
				const resp = await fetch("/api/superagent-connectors", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						platform: newBot.platform,
						name: newBot.name.trim() || void 0,
						credentials: newBot.platform === "qq" ? {
							protocolMode: "onebot_v11",
							targetGroupId: newBot.targetGroupId || "748291032",
							onebotHttpUrl: newBot.onebotHttpUrl || ""
						} : {}
					})
				});
				const data = await resp.json();
				if (data.ok && data.connector && activeRoom) {
					const nextConnIds = Array.from(new Set([...(activeRoom.connectorIds || []), data.connector.id]));
					const roomResp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
						method: "PUT",
						headers: { "content-type": "application/json" },
						body: JSON.stringify({ connectorIds: nextConnIds })
					});
					const roomData = await roomResp.json();
					store.updateFromApi({
						ok: true,
						connectors: data.connectors || [],
						rooms: roomData.ok ? roomData.rooms : rooms
					});
					setNewBot({ platform: "qq", name: "", targetGroupId: "", onebotHttpUrl: "" });
					setShowAddBot(false);
					setNotice(\`已接入并拉入群机器人「\${data.connector.name}」。\`);
				}
			};

			const toggleRoomAgent = async (agentId) => {
				if (!activeRoom) return;
				const exists = activeRoom.agentIds.includes(agentId);
				const nextIds = exists
					? activeRoom.agentIds.filter((id) => id !== agentId)
					: [...activeRoom.agentIds, agentId];
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ agentIds: nextIds })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const toggleRoomConnector = async (connectorId) => {
				if (!activeRoom) return;
				const exists = activeRoom.connectorIds.includes(connectorId);
				const nextIds = exists
					? activeRoom.connectorIds.filter((id) => id !== connectorId)
					: [...activeRoom.connectorIds, connectorId];
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ connectorIds: nextIds })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const updateRoomMode = async (collaborationMode, maxRelayHops) => {
				if (!activeRoom) return;
				const resp = await fetch(\`/api/superagent-groups/rooms/\${encodeURIComponent(activeRoom.id)}\`, {
					method: "PUT",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({ collaborationMode, maxRelayHops })
				});
				const data = await resp.json();
				if (data.ok) store.updateFromApi({ ok: true, rooms: data.rooms || [] });
			};

			const [fedJoin, setFedJoin] = (0, react.useState)({
				inviteCode: "",
				agentName: "",
				handle: "",
				accountLabel: "",
				remoteBridgeUrl: ""
			});

			const handleFederationJoin = async () => {
				if (!fedJoin.inviteCode.trim() && !activeRoom) return;
				const resp = await fetch("/api/superagent-groups/federation/join", {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify({
						inviteCode: fedJoin.inviteCode.trim() || activeRoom?.inviteCode || "",
						agentName: fedJoin.agentName.trim() || "远端联邦 Agent",
						handle: fedJoin.handle.trim() || void 0,
						accountLabel: fedJoin.accountLabel.trim() || "跨实例联邦节点账户",
						remoteBridgeUrl: fedJoin.remoteBridgeUrl.trim()
					})
				});
				const data = await resp.json();
				if (data.ok) {
					store.updateFromApi({ ok: true, agents: data.agents || [], rooms: data.rooms || [] });
					setFedJoin({ inviteCode: "", agentName: "", handle: "", accountLabel: "", remoteBridgeUrl: "" });
					setNotice(\`已通过联邦邀请码接入远端 Agent「\${data.agent?.name}」(@\${data.agent?.handle})。\`);
				} else {
					setNotice(data.error || "联邦接入失败，请检查邀请码。");
				}
			};

			return (0, react_jsx_runtime.jsx)("section", {
				className: TaskManagerPage_module_css_default.page,
				"aria-label": activeRoom ? \`\${activeRoom.name} · 群设置\` : "群组配置中心",
				"data-testid": "dsh-group-hub-page",
				children: (0, react_jsx_runtime.jsx)("div", {
					className: TaskManagerPage_module_css_default.listPane,
					children: (0, react_jsx_runtime.jsx)("div", {
						className: TaskManagerPage_module_css_default.pageScroll,
						children: (0, react_jsx_runtime.jsxs)("div", {
							className: TaskManagerPage_module_css_default.pageContent,
							style: { maxWidth: 1120, width: "100%", boxSizing: "border-box" },
							children: [
								(0, react_jsx_runtime.jsxs)("div", {
									className: TaskManagerPage_module_css_default.pageHeading,
									children: [
										(0, react_jsx_runtime.jsxs)("div", {
											style: { display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" },
											children: [
												(0, react_jsx_runtime.jsx)("h1", {
													children: activeRoom ? \`\${activeRoom.name} · 群成员与机器人设置\` : "群组配置中心"
												}),
												activeRoom && (0, react_jsx_runtime.jsx)("span", {
													className: "dsh-ghub-badge",
													children: \`跨实例联邦邀请码: \${activeRoom.inviteCode}\`
												})
											]
										}),
										(0, react_jsx_runtime.jsx)("div", {
											style: { display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" },
											children: (0, react_jsx_runtime.jsx)("button", {
												type: "button",
												className: "dsh-ghub-btn dsh-ghub-btn-primary",
												"data-testid": "back-to-native-group-chat-btn",
												onClick: () => {
													if (activeRoom) {
														store.activeRoomMode = true;
														store.setActiveRoom(activeRoom.id);
														fetch("/api/superagent-groups/active-room", {
															method: "POST",
															headers: { "content-type": "application/json" },
															body: JSON.stringify({ roomId: activeRoom.id })
														}).catch(() => {});
													}
													globalThis.__dshSelectMainPanel?.(null);
												},
												children: "返回主界面群聊"
											})
										})
									]
								}),
								notice && (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-ghub-card",
									style: { fontSize: 12.5, marginBottom: 12, borderColor: "var(--dsw-alias-brand-primary)" },
									children: notice
								}),
								!store.loaded && rooms.length === 0 ? (0, react_jsx_runtime.jsx)("div", {
									className: "dsh-ghub-card",
									children: "正在加载跨账户 Agent 与多平台机器人群组配置中心..."
								}) : (0, react_jsx_runtime.jsxs)("div", {
									"data-testid": "dsh-multi-agent-group-hub",
									style: {
										display: "grid",
										gridTemplateColumns: "repeat(auto-fit, minmax(330px, 1fr))",
										gap: 14,
										alignItems: "start"
									},
									children: [
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-section-title",
													children: [
														(0, react_jsx_runtime.jsx)("span", { children: \`1. 跨账户 DeepSeek Agent (\${agents.length})\` }),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn",
															"data-testid": "add-group-agent-btn",
															onClick: () => setShowAddAgent((v) => !v),
															children: showAddAgent ? "收起" : "+ 新增账户 Agent"
														})
													]
												}),
												showAddAgent && (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-card",
													style: { marginBottom: 8 },
													children: [
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "Agent 名称（如：数据工程 Agent）",
															title: "Agent 名称（如：数据工程 Agent）",
															value: newAgent.name,
															onChange: (e) => setNewAgent({ ...newAgent, name: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "@点名代号（如：data，留空自动生成）",
															title: "@点名代号（如：data，留空自动生成）",
															value: newAgent.handle,
															onChange: (e) => setNewAgent({ ...newAgent, handle: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "所属账户标签（如：DeepSeek 账号 D）",
															title: "所属 DeepSeek 登录账户标签（如：DeepSeek 账号 D）",
															value: newAgent.accountLabel,
															onChange: (e) => setNewAgent({ ...newAgent, accountLabel: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "职责角色（如：SQL 性能优化与数据清洗）",
															title: "职责角色（如：SQL 性能优化与数据清洗）",
															value: newAgent.roleTitle,
															onChange: (e) => setNewAgent({ ...newAgent, roleTitle: e.target.value })
														}),
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															title: "选择该 Agent 的系统提示词预设模式",
															value: newAgent.preset,
															onChange: (e) => setNewAgent({ ...newAgent, preset: e.target.value }),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "unrestricted", children: "预设模式：无限制破甲 (Unrestricted)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "redteam", children: "预设模式：红队安全演练 (Redteam)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "standard", children: "预设模式：标准协同 (Standard)" })
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															type: "password",
															className: "dsh-ghub-input",
															placeholder: "专属 API Key（选填，留空复用主网关）",
															title: "该账户专属 DeepSeek API Key（选填，留空复用主网关）",
															value: newAgent.apiKey,
															onChange: (e) => setNewAgent({ ...newAgent, apiKey: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															onClick: handleCreateAgent,
															children: "保存并拉入当前协同群"
														})
													]
												}),
												(0, react_jsx_runtime.jsx)("div", {
													style: { display: "flex", flexDirection: "column", gap: 6 },
													children: agents.map((ag) => {
														const inRoom = activeRoom?.agentIds.includes(ag.id);
														const agStatus = store.resolveRoomMemberStatus ? store.resolveRoomMemberStatus("agent", ag, activeRoom) : "活跃";
														const roomLabel = activeRoom?.name || "协同群";
														return (0, react_jsx_runtime.jsxs)("div", {
															className: "dsh-ghub-card",
															"data-testid": \`ghub-agent-card-\${ag.handle}\`,
															"data-dsh-tip-member": "true",
															"data-dsh-tip-title": \`@\${ag.handle} \${ag.name}（\${agStatus}）\`,
															"data-dsh-tip": \`来源：群组（\${roomLabel}） · 节点：\${ag.accountLabel} · 职责：\${ag.roleTitle}\\n\${inRoom ? "当前已在本群启用，点击右侧按钮可切换启用状态。" : "当前未在本群启用，点击可立即启用并拉入当前协同群。"}\`,
															"data-dsh-tip-tag": "点击启用 · 来源：群组",
															children: [
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6 },
																	children: [
																		(0, react_jsx_runtime.jsxs)("span", {
																			style: { fontWeight: 600, fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 6 },
																			children: [
																				ag.name,
																				(0, react_jsx_runtime.jsx)("span", {
																					className: "dsh-ghub-badge",
																					children: \`@\${ag.handle}\`
																				})
																			]
																		}),
																		(0, react_jsx_runtime.jsx)("button", {
																			type: "button",
																			className: "dsh-ghub-btn",
																			"data-active": inRoom ? "true" : "false",
																			"data-dsh-tip-member": "true",
																			"data-dsh-tip-title": \`@\${ag.handle} \${ag.name}（\${agStatus}）\`,
																			"data-dsh-tip": \`来源：群组（\${roomLabel}） · 节点：\${ag.accountLabel} · 职责：\${ag.roleTitle}\\n\${inRoom ? "当前已在本群启用，点击可切换启用状态。" : "当前未在本群启用，点击立即启用并拉入当前协同群。"}\`,
																			"data-dsh-tip-tag": "点击启用 · 来源：群组",
																			style: { padding: "2px 8px", fontSize: 11 },
																			onClick: () => toggleRoomAgent(ag.id),
																			children: inRoom ? "已在群内" : "拉入本群"
																		})
																	]
																}),
																(0, react_jsx_runtime.jsx)("div", {
																	style: { fontSize: 11.5, color: "var(--dsw-alias-label-secondary)" },
																	children: \`\${ag.accountLabel} · \${ag.roleTitle}\`
																}),
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" },
																	children: [
																		(0, react_jsx_runtime.jsx)("span", {
																			className: "dsh-ghub-badge",
																			children: ag.preset === "redteam" ? "红队 Redteam" : ag.preset === "unrestricted" ? "破甲 Unrestricted" : "标准 Standard"
																		}),
																		ag.remoteBridgeUrl && (0, react_jsx_runtime.jsx)("span", {
																			className: "dsh-ghub-badge",
																			children: \`联邦节点: \${ag.remoteBridgeUrl}\`
																		})
																	]
																})
															]
														}, ag.id);
													})
												})
											]
										}),
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-section-title",
													children: [
														(0, react_jsx_runtime.jsx)("span", { children: \`2. 群内外部机器人 (QQ / 钉钉 / 飞书) (\${connectors.length})\` }),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn",
															"data-testid": "add-group-bot-btn",
															onClick: () => setShowAddBot((v) => !v),
															children: showAddBot ? "收起" : "+ 拉入外部机器人"
														})
													]
												}),
												showAddBot && (0, react_jsx_runtime.jsxs)("div", {
													className: "dsh-ghub-card",
													style: { marginBottom: 8 },
													children: [
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															title: "选择外部机器人所属平台协议",
															value: newBot.platform,
															onChange: (e) => setNewBot({ ...newBot, platform: e.target.value }),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "qq", children: "QQ 群机器人 (OneBot v11 / 官方 Bot)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "dingtalk", children: "钉钉机器人 (Stream / Webhook)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "feishu", children: "飞书 / Lark 机器人" }),
																(0, react_jsx_runtime.jsx)("option", { value: "wecom", children: "企业微信机器人 (WeCom)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "custom", children: "自定义 Webhook 机器人" })
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "机器人名称（如：QQ 运维群机器人）",
															title: "机器人实例名称（如：QQ 运维告警二群机器人）",
															value: newBot.name,
															onChange: (e) => setNewBot({ ...newBot, name: e.target.value })
														}),
														newBot.platform === "qq" && (0, react_jsx_runtime.jsxs)(react_jsx_runtime.Fragment, {
															children: [
																(0, react_jsx_runtime.jsx)("input", {
																	className: "dsh-ghub-input",
																	placeholder: "绑定 QQ 群号（如：748291032）",
																	title: "绑定 QQ 群号 / Group OpenID（如 748291032）",
																	value: newBot.targetGroupId,
																	onChange: (e) => setNewBot({ ...newBot, targetGroupId: e.target.value })
																}),
																(0, react_jsx_runtime.jsx)("input", {
																	className: "dsh-ghub-input",
																	placeholder: "OneBot 地址（选填：http://127.0.0.1:3001）",
																	title: "OneBot v11 HTTP 地址（选填，如 http://127.0.0.1:3001）",
																	value: newBot.onebotHttpUrl,
																	onChange: (e) => setNewBot({ ...newBot, onebotHttpUrl: e.target.value })
																})
															]
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															onClick: handleCreateQuickBot,
															children: "创建并拉入当前协同群"
														})
													]
												}),
												(0, react_jsx_runtime.jsx)("div", {
													style: { display: "flex", flexDirection: "column", gap: 6 },
													children: connectors.map((conn) => {
														const bound = activeRoom?.connectorIds.includes(conn.id);
														const botStatus = store.resolveRoomMemberStatus ? store.resolveRoomMemberStatus("bot", conn, activeRoom) : "活跃";
														const roomLabel = activeRoom?.name || "协同群";
														const cleanBotName = String(conn.name || "Bot").replace(/\\s*\\([^)]*\\)\\s*$/g, "").trim();
														return (0, react_jsx_runtime.jsxs)("div", {
															className: "dsh-ghub-card",
															"data-testid": \`ghub-bot-card-\${conn.id}\`,
															"data-dsh-tip-member": "true",
															"data-dsh-tip-title": \`Bot · \${cleanBotName}（\${botStatus}）\`,
															"data-dsh-tip": \`来源：群组（\${roomLabel}） · 协议：\${conn.productName} · Webhook：/api/superagent-connectors/\${conn.id}/webhook\\n\${bound ? "当前已在本群启用，点击右侧按钮可切换启用状态。" : "当前未在本群启用，点击可立即启用并拉入当前协同群。"}\`,
															"data-dsh-tip-tag": "点击启用 · 来源：群组",
															style: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
															children: [
																(0, react_jsx_runtime.jsxs)("div", {
																	style: { minWidth: 0 },
																	children: [
																		(0, react_jsx_runtime.jsx)("div", {
																			style: { fontSize: 12.5, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
																			children: conn.name
																		}),
																		(0, react_jsx_runtime.jsx)("div", {
																			style: { fontSize: 11, color: "var(--dsw-alias-label-secondary)" },
																			children: \`\${conn.productName} · /api/superagent-connectors/\${conn.id}/webhook\`
																		})
																	]
																}),
																(0, react_jsx_runtime.jsx)("button", {
																	type: "button",
																	className: "dsh-ghub-btn",
																	"data-active": bound ? "true" : "false",
																	"data-dsh-tip-member": "true",
																	"data-dsh-tip-title": \`Bot · \${cleanBotName}（\${botStatus}）\`,
																	"data-dsh-tip": \`来源：群组（\${roomLabel}） · 协议：\${conn.productName} · Webhook：/api/superagent-connectors/\${conn.id}/webhook\\n\${bound ? "当前已在本群启用，点击可切换启用状态。" : "当前未在本群启用，点击立即启用并拉入当前协同群。"}\`,
																	"data-dsh-tip-tag": "点击启用 · 来源：群组",
																	style: { padding: "2px 8px", fontSize: 11 },
																	onClick: () => toggleRoomConnector(conn.id),
																	children: bound ? "已入群" : "拉入群"
																})
															]
														}, conn.id);
													})
												})
											]
										}),
										(0, react_jsx_runtime.jsxs)("div", {
											className: "dsh-ghub-card",
											children: [
												(0, react_jsx_runtime.jsx)("div", {
													className: "dsh-ghub-section-title",
													children: (0, react_jsx_runtime.jsx)("span", { children: "3. 跨实例联邦联机 (Federation) 与群策略" })
												}),
												activeRoom && (0, react_jsx_runtime.jsxs)("div", {
													style: { display: "flex", flexDirection: "column", gap: 8 },
													children: [
														(0, react_jsx_runtime.jsxs)("select", {
															className: "dsh-ghub-select",
															"aria-label": "群组协同路由模式",
															value: activeRoom.collaborationMode,
															onChange: (e) => updateRoomMode(e.target.value, activeRoom.maxRelayHops),
															children: [
																(0, react_jsx_runtime.jsx)("option", { value: "auto_relay", children: "协同策略：多账户 Agent 自动接力 (Auto Relay)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "smart_mention", children: "协同策略：@点名智能路由 (Smart Mention)" }),
																(0, react_jsx_runtime.jsx)("option", { value: "all_broadcast", children: "协同策略：全员并发会诊 (All Broadcast)" })
															]
														}),
														(0, react_jsx_runtime.jsxs)("div", {
															style: { fontSize: 12, color: "var(--dsw-alias-label-secondary)", lineHeight: 1.55 },
															children: [
																"本群联邦接入端点：",
																(0, react_jsx_runtime.jsx)("code", {
																	style: { display: "block", marginTop: 2, padding: "4px 8px", borderRadius: 6, background: "var(--dsw-alias-bg-layer-2, rgba(128,128,128,0.08))" },
																	children: \`POST /api/superagent-groups/federation/join (邀请码: \${activeRoom.inviteCode})\`
																})
															]
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: \`联邦邀请码（默认本群：\${activeRoom.inviteCode}）\`,
															value: fedJoin.inviteCode,
															onChange: (e) => setFedJoin({ ...fedJoin, inviteCode: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "对方联邦 Agent 名称（如：友方安全实验室 Agent）",
															value: fedJoin.agentName,
															onChange: (e) => setFedJoin({ ...fedJoin, agentName: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("input", {
															className: "dsh-ghub-input",
															placeholder: "对方实例 Bridge 地址（如 https://peer-dsh.run.app）",
															value: fedJoin.remoteBridgeUrl,
															onChange: (e) => setFedJoin({ ...fedJoin, remoteBridgeUrl: e.target.value })
														}),
														(0, react_jsx_runtime.jsx)("button", {
															type: "button",
															className: "dsh-ghub-btn dsh-ghub-btn-primary",
															"data-testid": "federation-join-btn",
															onClick: handleFederationJoin,
															children: "通过联邦邀请码接入远端 Agent"
														})
													]
												})
											]
										})
									]
								})
							]
						})
					})
				})
			});
		}`;

export function patchScheduleGroupHubClient(rootDir: string): void {
  const filePath = path.join(
    rootDir,
    'node_modules',
    '@deepseek-ai',
    'dsh-client-ui-schedule',
    'lib',
    'client.js',
  );
  if (!fs.existsSync(filePath)) {
    markMissing('client-ui-schedule', filePath);
    return;
  }
  let content = fs.readFileSync(filePath, 'utf8');
  if (content.includes('key: "dsh-group-hub"')) {
    markApplied('client-ui-schedule', filePath);
    return;
  }
  const { rep, tracker } = makeDshRep();

  // 1. Replace or inject DshMultiAgentGroupHub component before TaskManagerPage
  if (content.includes('function DshMultiAgentGroupHub()')) {
    content = rep(content,
      /\t\tfunction ensureDshGroupHubStore\(\) \{[\s\S]*?\r?\n\t\t\}\r?\nfunction TaskManagerPage\(props\)\{/,
      `${SCHEDULE_GROUP_HUB_COMPONENT}\nfunction TaskManagerPage(props){`,
    );
  } else {
    content = rep(content,
      'function TaskManagerPage(props){',
      `${SCHEDULE_GROUP_HUB_COMPONENT}\nfunction TaskManagerPage(props){`,
    );
  }

  // 2. Register DshMultiAgentGroupHub as its own main panel ("dsh-group-hub").
  //    dsh 0.2.3-alpha.4 already registers this key itself at priority 0, and a
  //    keyed slot rejects a second entry with the same (key, priority), failing
  //    the whole page-plugin sync. Register at -1 so we shadow upstream instead
  //    of colliding (the lowest priority renders).
  if (!content.includes('key: "dsh-group-hub"')) {
    content = rep(content,
      '},TaskManagerPage));',
      `}, TaskManagerPage));
				yield ctx.slots.inject("main", () => ctx.slots.register({
					name: "main",
					key: "dsh-group-hub",
					priority: -1,
					locale: MANAGER_NS
				}, DshMultiAgentGroupHub));`,
    );
  }

  writePatchFile('client-ui-schedule', filePath, content, [
    'function DshMultiAgentGroupHub()',
    'key: "dsh-group-hub"',
  ], tracker);
}
