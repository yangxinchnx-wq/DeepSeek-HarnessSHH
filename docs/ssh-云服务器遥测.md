# SSH 云服务器遥测 — 功能说明

> 更新：2026-12-15。状态：真实 SSH 连接 + 远端遥测（ssh2），功能全景闭环。

## 功能概览

每个 harness 会话可通过输入框的 **SSH** 控件连接一台云服务器（Linux）。连接成功后：

- 会话左上角滑出**遥测抽屉**（「服务器」拉手可折叠），实时显示远端 CPU / GPU / 内存 / 硬盘占用率与硬盘读写速度；
- 输入框 SSH 徽标显示绿点（已连接）/ 红点（连接失败或断开）；
- 连接状态与凭据跨服务重启保留（自动重连）。

数据全部来自**远端真实采样**（2.5 秒一次），指标不可用时显示「—」，不编造数值。

## 使用方法

1. 点击输入框上的 **SSH** 控件，弹出连接面板；
2. 填写主机名、用户名、端口（可选，默认 22）；
3. 选择认证方式：
   - **密码登录**：输入密码；
   - **密钥登录**：粘贴私钥（OpenSSH / RSA / EC / PKCS#8），加密私钥可填口令；
4. 点击连接。首次连接自动记录服务器指纹（TOFU）；指纹变更时会提示并给出「信任新指纹并重连」；
5. 连接后 SSH 控件再次打开可「断开连接」。

同一会话同一时间一条连接；同一主机+端口全局唯一（不同端口可共存）。

## 架构（数据流）

```
UI (ssh/client-ui.ts, 注入 conversation bundle)
  │  /api/ssh/connect  →  ssh/index.ts (API 路由)
  │                        └→ SshSessionManager (ssh/ssh-manager.ts)
  │                             ├→ SshCredentialVault (ssh/crypto-vault.ts)   凭据加密存储
  │                             ├→ KnownHostsStore (ssh/known-hosts.ts)       TOFU 指纹
  │                             └→ RemoteHostConnection (ssh/remote-host.ts)  ssh2 真实握手
  │                                  └→ 2.5s 采样循环：cat /proc/stat、/proc/meminfo、
  │                                     df -kP /、/proc/diskstats、nvidia-smi
  ←  /api/ssh/status   ← 管理器状态 + 最新指标
```

- 文件位置：`ssh/` 目录（5 个模块 + 测试）；UI 组件经 `dsh-client-patches.ts` 注入；
- CPU 占用率 = /proc/stat 跨采样差分（首个采样周期显示「—」）；
- 内存 = MemTotal/MemAvailable 口径；硬盘占用 = `df -kP /`；
- 磁盘 IO = /proc/diskstats 物理盘扇区差分；GPU = nvidia-smi（无 GPU 时「—」）。

## 持久化与安全

| 文件（默认 `~/.dsh/ssh/`，可用 `DSH_SSH_VAULT_DIR` 重定向） | 内容 |
|---|---|
| `.vault.enc` | 凭据（AES-256-GCM + scrypt 加密，含端口、认证模式、私钥），零明文落盘 |
| `.pepper` | 主密钥种子（32 字节随机，首次运行生成）。**勿删**——删除后已存凭据全部无法解密 |
| `known_hosts.json` | TOFU 主机指纹（键 `host:port`） |

- 服务重启后从金库**自动重连**全部可解密记录（串行、失败静默跳过）；
- **认证失败**（密码/私钥错误）自动清除该条凭据——无翻案错误不重试；**网络失败**保留凭据（临时断网可重试）；
- 主机指纹变更（服务器重装 / 中间人）会被拒绝并展示双方指纹，确认安全后可一键重新信任。

## 配置（环境变量）

见 [.env.example](<../.env.example>)：`DSH_SSH_KEY_PATH`（默认私钥文件）、`DSH_SSH_KEY_PASSPHRASE`、`DSH_SSH_VAULT_DIR`。

## API

| 端点 | 说明 |
|---|---|
| `POST /api/ssh/connect` | 连接：`sessionId/host/username/password/port?/authMode?/privateKey?/passphrase?` |
| `POST /api/ssh/disconnect` | 断开并删除凭据 |
| `GET /api/ssh/status?sessionId=` | 状态与最新指标（缺省全量） |
| `POST /api/ssh/trust-host` | 重新信任服务器指纹 `{host, fingerprint, port?}` |

## 安全边界（如实说明）

- API 随主服务绑定 `0.0.0.0:3000`（局域网多设备访问需求）：局域网内设备可直接调用 `/api/ssh/*`（connect 请求含明文密码）。TOFU 只防「连错服务器」，**不防局域网内的调用者**；
- 简单 token 门控会挡掉其他设备的浏览器 UI（UI fetch 无法携带 token），正确方案是完整登录/会话认证系统——如需可作独立任务；
- TOFU 固有局限：首次连接记录的指纹本身无法防中间人（第一次连接若被劫持则记录的是攻击者指纹）。

## 故障排查

| 现象 | 原因与处理 |
|---|---|
| `connect ECONNREFUSED` | 主机/端口不通：检查服务器是否在线、sshd 端口 |
| `All configured authentication methods failed` | 密码/私钥错误（凭据已自动清除，改对后重连即可） |
| `私钥格式无效` | 私钥不完整：确保包含完整 BEGIN/END 行 |
| `服务器主机指纹变更` | 服务器重装或中间人；确认安全后点「信任新指纹并重连」 |
| 指标显示「—」 | 首个采样周期（CPU/磁盘 IO 需第二次采样）；或远端无 nvidia-smi（GPU） |
| 服务重启后连接自动恢复 | 正常行为；恢复失败的条目（远端不可达/指纹变更）静默跳过 |

## 测试

`npm test` 中 ssh 套件（25 项）：解析器单测、ssh2 协议级 mock 服务器（真握手/认证/exec）、TOFU 换指纹、金库加密与重启往返、自动重连、端口传递、API HTTP 往返、认证失败清理。
