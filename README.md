# doraemon-be

「家用百宝箱」的后端服务（微信小程序与 Android 客户端共用）。当前功能是**微信登录 + 用户资料**、**每月回办公室比例统计（WIO Tracker）**、**每日打卡的云端备份**、**番茄钟设置与专注记录的云端备份**，以及**零知识加密日记**；其余小工具以模块方式继续加入。

- **技术栈**：NestJS 12（TypeScript，ESM）+ Mongoose 9 + JWT
- **数据库**：Azure DocumentDB（MongoDB vCore，原 Azure Cosmos DB for MongoDB vCore）
- **部署**：Azure App Service（Linux，Node 24 LTS）+ Bicep + GitHub Actions（OIDC）
- **本地**：Node.js 24 LTS（≥ 22.22.3，见 `.nvmrc`）、npm；可选 Docker（本地 MongoDB）

## 架构

```
微信小程序
  │  wx.login() -> code
  ▼
POST /api/auth/wechat-login         ← 默认：静默登录，个人主体小程序可用
  │
  ├─ jscode2session(code)           -> openid / unionid
  ├─ users 集合按 openid find-or-create（无需手机号）
  └─ 签发 JWT (7d)
  ▼
NestJS on Azure App Service ──► Azure DocumentDB (MongoDB vCore)
                                mongodb+srv://...mongocluster.cosmos.azure.com

可选：POST /api/auth/login（组织主体 + 已开通「获取手机号」权限）
  code + phoneCode -> stable_token + getuserphonenumber -> 服务端换取真实手机号
                    -> 按手机号 find-or-create 并绑定 openid

Android / iOS（小程序未发布时的统一账号入口）
  POST /api/auth/register       邀请码 + 手机号 + 密码
  POST /api/auth/password-login 手机号 + 密码
```

**为什么默认走 openid 静默登录**：微信的 `getPhoneNumber` 能力只对完成认证的组织主体开放，个人主体小程序无法调用。个人自用场景下 openid 已足够作为账号标识。手机号登录接口保留给后续升级为企业主体时使用。

**为什么微信登录的手机号必须由服务端获取**：小程序前端能拿到用户输入的任意内容，只有 `phoneCode` + 后端调用微信 `getuserphonenumber` 才能得到微信验证过的手机号。微信登录流程不接受前端直接上传的手机号。

**手机号 + 密码账号**：Android（以及以后的 iOS）没有微信开放平台 App 登录权限，也暂时没有短信验证码签名来源，因此用**一次性邀请码**作为准入门槛：持有邀请码的人可以用自填手机号 + 自设密码注册一个账号，之后用手机号 + 密码登录。这里的手机号是**自填的账号标识，未经短信验证**；邀请码的持有关系就是信任门槛。这套账号以后可被发布上线的小程序直接复用。

## 目录结构

```
src/
  main.ts                      启动、全局前缀、Swagger、trust proxy
  app.module.ts                全局守卫 / 响应包装 / 异常过滤器
  config/env.validation.ts     环境变量校验（Joi，启动即失败）
  database/database.module.ts  MongoDB 连接（全局）
  common/
    decorators/                @Public()、@CurrentUser()
    guards/jwt-auth.guard.ts   全局 JWT 守卫
    interceptors/              统一响应 { code, message, data, requestId }
    filters/                   统一异常响应
    middleware/request-id      X-Request-Id 透传/生成
  modules/
    auth/                      微信登录、手机号+密码、access_token 缓存、JWT 策略
    invites/                   一次性邀请码（注册门槛）
    users/                     用户资料、User Schema
    attendance/                每月出勤日历与回办公室比例统计
    checkin/                   每日打卡（本地优先，整份账号数据云端备份）
    pomodoro/                  番茄钟设置与专注记录的云端备份
    diary/                     零知识加密日记（仅存密文）
    health/                    /api/health（含 Mongo ping）、/api/health/live
  scripts/create-invites.ts    本地生成邀请码（不暴露成 HTTP 接口）
deploy/
  main.bicep                   资源组级入口
  modules/                     App Service、DocumentDB 集群
  params/dev.bicepparam        从环境变量读取密钥
  scripts/deploy.ps1           一键创建资源 + 可选部署代码
  scripts/create-free-mongo.ps1 创建 DocumentDB Free Tier 集群并保存连接串
  scripts/install-bicep.ps1    从 NuGet 安装 Bicep CLI（GitHub 不可达时可用）
  scripts/setup-oidc.ps1       配置 GitHub Actions OIDC
.github/workflows/             CI（lint/test/build）与部署
```

## 本地开发

```powershell
# 1. 依赖
npm ci

# 2. 配置环境变量
Copy-Item .env.example .env
# 编辑 .env：JWT_SECRET（≥32 字符）、WECHAT_APP_ID、WECHAT_APP_SECRET
# 本地无 Azure 数据库时，启动 MongoDB：
docker compose up -d

# 3. 启动
npm run start:dev
```

- Swagger：<http://localhost:3000/docs>（需 `SWAGGER_ENABLED=true`）
- 健康检查：`GET /api/health/live`、`GET /api/health`

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run start:dev` | 开发模式（watch） |
| `npm run build` | 编译到 `dist/` |
| `npm start` | 运行编译产物（App Service 使用） |
| `npm test` | 单元测试（Vitest，不需要数据库） |
| `npm run test:e2e` | e2e（需要 `MONGODB_URI`，否则自动跳过） |
| `npm run lint` | oxlint（类型感知） |
| `npm run invite:create -- --count 3 --note "亲戚"` | 生成一次性邀请码（需先 `npm run build`） |

## API

所有响应统一包装：

```json
// 成功
{ "code": 0, "message": "ok", "data": { }, "requestId": "...", "timestamp": "..." }
// 失败：code 等于 HTTP 状态码
{ "code": 401, "message": "Unauthorized", "data": null, "requestId": "...", "timestamp": "..." }
```

| 方法 | 路径 | 鉴权 | 说明 |
| --- | --- | --- | --- |
| GET | `/api` | 否 | 服务信息 |
| POST | `/api/auth/wechat-login` | 否 | **默认**：openid 静默登录/注册，返回 JWT |
| POST | `/api/auth/login` | 否 | 可选：手机号登录/注册（需组织主体 + 手机号权限） |
| POST | `/api/auth/register` | 否 | 邀请码 + 手机号 + 密码注册（Android/iOS 共用） |
| POST | `/api/auth/password-login` | 否 | 手机号 + 密码登录 |
| GET | `/api/users/me` | Bearer | 当前用户资料 |
| PATCH | `/api/users/me` | Bearer | 更新昵称、头像、自填微信号 |
| GET | `/api/attendance/{month}` | Bearer | 某月出勤日历与统计（`month` 如 `2026-11`） |
| PUT | `/api/attendance/{date}` | Bearer | 设置某天状态，返回整月日历与统计 |
| DELETE | `/api/attendance/{date}` | Bearer | 清除某天标记，恢复默认 |
| GET | `/api/checkin` | Bearer | 获取当前账号的打卡数据备份 |
| PUT | `/api/checkin` | Bearer | 上传/覆盖当前账号的打卡数据备份 |
| GET | `/api/pomodoro` | Bearer | 获取当前账号的番茄钟设置与专注记录备份 |
| PUT | `/api/pomodoro` | Bearer | 上传/覆盖当前账号的番茄钟设置与专注记录 |
| GET | `/api/diary` | Bearer | 获取加密日记全量与密钥校验块 |
| PUT | `/api/diary/vault` | Bearer | 初始化日记密钥校验块（每个用户仅一次） |
| PUT | `/api/diary/entries` | Bearer | 批量上传加密日记（每批最多 20 条） |
| PUT | `/api/diary/entries/{clientId}` | Bearer | 上传/更新一条加密日记 |
| DELETE | `/api/diary/entries/{clientId}` | Bearer | 删除一条加密日记 |
| GET | `/api/health/live` | 否 | 存活检查（不查库） |
| GET | `/api/health` | 否 | 就绪检查（Mongo ping，失败返回 503） |

### 登录请求（默认：静默登录）

```json
POST /api/auth/wechat-login
{
  "code": "wx.login() 返回的 code",
  "nickname": "可选",
  "avatarUrl": "可选",
  "wechatId": "可选，用户自填"
}
```

后端用 `jscode2session` 换取 openid，按 openid find-or-create，不依赖任何手机号能力，个人主体小程序可用。

### 登录请求（可选：手机号登录）

```json
POST /api/auth/login
{
  "code": "wx.login() 返回的 code",
  "phoneCode": "getPhoneNumber 回调返回的 code",
  "nickname": "可选",
  "avatarUrl": "可选，微信返回的是临时链接，建议前端及时转存",
  "wechatId": "可选，用户自填；微信接口不提供微信号"
}
```

所有登录/注册接口响应 `data` 一致：`accessToken`、`tokenType`、`expiresIn`、`isNewUser`、`user`（`user.phone` 与 `user.openid` 都可能为 `null`）。后续请求带上 `Authorization: Bearer <accessToken>`。

### 注册 / 密码登录（Android、iOS、以后的小程序）

```json
POST /api/auth/register
{
  "inviteCode": "一次性邀请码",
  "phone": "13800138000",
  "password": "至少 8 位",
  "nickname": "可选"
}
```

```json
POST /api/auth/password-login
{
  "phone": "13800138000",
  "password": "注册时设置的密码"
}
```

- 注册需要有效的、未使用、未过期的邀请码；注册失败（手机号已存在等）会自动释放邀请码。
- 密码使用 Node 内置 `scrypt` 加盐哈希，只存 `passwordHash`，默认查询不返回该字段。
- 手机号是自填账号标识，未经短信验证；邀请码的持有关系是信任门槛。
- 若手机号已存在但没有密码（例如组织主体通过微信手机号登录创建的账号），注册会为该账号**补充密码**而不是报冲突；已有密码的账号返回 409。
- 密码登录默认 5 次失败 / 15 分钟（按手机号）与 30 次 / 15 分钟（按 IP）限流，超限返回 429。限流为单实例内存实现。

邀请码只在本机生成，不暴露成 HTTP 接口：

```powershell
npm run build
npm run invite:create -- --count 3 --note "亲戚" --days 30
```

连接串依次读取 `--mongo-uri`、`MONGODB_URI`、`.env.local`/`.env`、`.secrets/mongo-connection-string.txt`；脚本只打印脱敏后的目标主机与库名。

### WIO Tracker（回办公室统计）

按天记录状态，服务端按自然月统计（包含尚未到来的日期）：

| 状态值 | 含义 | Android 颜色 |
| --- | --- | --- |
| `office` | 办公室（整天） | 绿色 |
| `home` | 居家办公（整天）；**工作日默认值** | 蓝色 |
| `holiday` | 周末/节假日；**周末默认值**，也可手动把工作日标为假期、把周末标为调休上班 | 灰色 |
| `leave_full` | 请假全天 | 灰色 |
| `leave_half_office` | 请假半天，另半天在办公室 | 黄色 |
| `leave_half_home` | 请假半天，另半天居家 | 黄色 |

计算规则：

```
工作日 = 办公室整天 + 居家整天 + 0.5 × 请假半天
WIO（办公室等效天数）= 办公室整天 + 0.5 × 请假半天且另半天在办公室
WIO 比例 = WIO / 工作日
```

- 只有与默认值不同的日期才写入 `attendance_days`；选择默认值会删除该天记录。
- 所有查询按 JWT 中的用户隔离，唯一索引为 `(userId, date)`。
- `GET`/`PUT`/`DELETE` 都返回整月 `{ month, days, summary }`；`summary` 含各状态天数、`workDays`、`officeEquivalentDays`（即 WIO）与 `ratio`（当月无工作日时为 `null`）。
- Android 端统计卡显示「WIO比例」与「WIO X / 工作日 Y 天」；日历格中的 `司`/`家` 表示办公室/居家，黄色表示请假半天。
- Android 端会把整月响应缓存到本机（按用户 + 月份），先展示缓存再刷新。因缓存直接反序列化 `AttendanceMonth`，修改响应结构时应保持向后兼容：新增字段可以，尽量不要删除或改名已有字段。

```json
PUT /api/attendance/2026-11-03
{ "status": "leave_half_office" }
```

### 每日打卡（本地优先 + 云端备份）

Android 端的儿童任务打卡：小朋友 → 任务 → 每日打卡 → 积分流水 → 兑换游戏时间。数据以手机本地 JSON 为准，每次修改后把整份账号快照上传到 `checkin_backups`（每个用户一条）作为灾备；换机或重装且本地为空时自动从云端恢复。

- 服务端不拆解业务字段，只校验基本形状（至少一个小朋友、`data` 为对象），其余原样保存，客户端可自行演进字段。
- 上传是整份覆盖（last-write-wins）；唯一索引 `(userId)`，所有查询按 JWT `userId` 隔离。
- 首次启动如果离线，客户端会先建本地种子并标记“待对账”，在成功确认云端状态前不会上传，避免覆盖已有备份。
- 客户端还保留剪贴板备份（导出/导入），字段与旧微信小程序 `kid-checkin` 备份格式兼容。

```json
PUT /api/checkin
{
  "exportedAt": 1764489600000,
  "data": {
    "activeId": "kid_...",
    "settings": { "pointsPerBlock": 10, "minutesPerBlock": 15 },
    "kids": [{ "id": "kid_...", "name": "宝贝", "avatar": "🐻", "color": "#FF8A3D", "createdAt": 1 }],
    "data": { "kid_...": { "tasks": [], "checkins": [], "ledger": [], "redemptions": [] } }
  }
}
```

`GET /api/checkin` 返回 `{ "exists": boolean, "data": {...} | null, "updatedAt": "..." | null }`。

### 番茄钟（本地优先 + 云端备份）

Android 端的专注计时工具只备份**设置**和**已完成的专注记录**；正在进行的倒计时状态保存在手机本机，不上传。

- `GET|PUT /api/pomodoro`；每个用户一条 `pomodoro_backups` 文档，唯一索引 `userId`。
- 上传是整份覆盖（steady-state last-write-wins）。客户端在“云端暂时不可用”时先保存本地，之后恢复时按专注记录 `id` 合并，并选择 `settingsUpdatedAt` 较新的设置，再把合并结果上传。
- 服务端只做基本形状校验（`settings` 为对象、`sessions` 为数组、每条 session 有非空 `id`，最多 1000 条），不解释嵌套字段。
- 该数据是明文灾备，不具备日记那样的零知识加密。

```json
PUT /api/pomodoro
{
  "exportedAt": 1764576000000,
  "data": {
    "settings": {
      "focusMinutes": 25,
      "shortBreakMinutes": 5,
      "longBreakMinutes": 15,
      "longBreakInterval": 4,
      "autoStartBreaks": true,
      "autoStartFocus": false,
      "soundEnabled": true,
      "vibrationEnabled": true
    },
    "sessions": [
      {
        "id": "ps_...",
        "startedAt": 1764570000000,
        "completedAt": 1764571500000,
        "durationMinutes": 25,
        "label": "写周报"
      }
    ],
    "settingsUpdatedAt": 1764575000000
  }
}
```

`GET /api/pomodoro` 返回 `{ "exists": boolean, "data": {...} | null, "updatedAt": "..." | null }`。

### 日记（零知识加密）

服务端只保存客户端用 **AES-256-GCM** 生成的 Base64 `iv` / `payload`，不接触明文内容、标签或日期；也没有任何接收或返回密钥的接口。

- **密钥**：客户端首次启用时随机生成 256-bit 密钥，使用 Android Keystore 中“需指纹/锁屏密码认证”的密钥包裹；用户必须自行备份。密钥丢失后，服务器上的密文无法恢复。
- **本地**：客户端把日记和草稿分别写入 AES-GCM 加密的 JSON 文件；编辑时 600ms 防抖落盘，退后台或离开编辑页时立即保存草稿；退后台/离开日记页自动锁定。
- **密钥校验**：`diary_vaults` 存的是固定标记的密文（`keyCheck`）。导入密钥时先用它验证是否匹配。`PUT /api/diary/vault` 每个用户只能初始化一次，已存在返回 **409**；客户端应改为“导入已有密钥”。
- **同步**：本地优先。保存先写本地再增量上传；解锁后对账：本地为空则从服务器恢复，否则推送本地数据并删除服务器上多出的条目。密钥与服务器不匹配时客户端拒绝写入，避免把两种密钥的数据混在一起。
- **迁移**：旧日记 App 的 SQLCipher + Keystore 数据无法被新 App 直接读取。请在旧 App 菜单选择“导出备份”，再在新 App「设置与密钥 → 迁移旧日记」选择该 JSON；旧备份是明文，导入后请删除。
- **限制**：请求体上限提升到 2mb；批量接口每批最多 20 条（客户端按 10 条一批上传）。

```json
PUT /api/diary/entries/8d2f6c1e-...
{ "iv": "base64-iv", "payload": "base64-ciphertext" }
```

`GET /api/diary` 返回 `{ "keyCheck": { "iv", "payload" } | null, "entries": [{ "clientId", "iv", "payload", "updatedAt" }] }`。

### 账号规则

- 默认账号标识是 **openid**（sparse unique），来自服务端 `jscode2session`，前端无法伪造。
- `phone` 可选（sparse unique，索引名 `phone_sparse_unique`）。微信手机号登录时由 `getuserphonenumber` 验证后写入；邀请码注册时为用户自填。
- `passwordHash` 可选（`select: false`），仅手机号 + 密码账号使用；不会出现在 `UserProfile` 或任何响应里。
- 启动时 `UserIndexService.syncIndexes()` 会把旧版本非 sparse 的 `phone_1` 索引迁移掉，避免多个无手机号账号互相冲突。
- 同一 openid 静默登录始终命中同一账号；手机号登录时，openid 会从旧手机号账号解绑并绑到新账号。
- 微信号（WeChat ID）微信官方接口不返回，只能由用户自填，不能作为身份依据。
- 手机号属于个人敏感信息，生产环境建议评估加密存储、日志脱敏与合规要求。密码账号的手机号未经短信验证，不能当作已验证身份使用。

## 环境变量

| 变量 | 必填 | 默认 | 说明 |
| --- | --- | --- | --- |
| `NODE_ENV` | 否 | `development` | `development` / `test` / `production` |
| `PORT` | 否 | `3000` | App Service 会自动注入 |
| `MONGODB_URI` | 是 | – | `mongodb://` 或 `mongodb+srv://` |
| `MONGO_DB_NAME` | 否 | `doraemon` | 数据库名 |
| `JWT_SECRET` | 是 | – | ≥ 32 字符，`openssl rand -base64 48` |
| `JWT_EXPIRES_IN_SECONDS` | 否 | `604800` | JWT 有效期 |
| `WECHAT_APP_ID` | 是 | – | 小程序 AppID |
| `WECHAT_APP_SECRET` | 是 | – | 小程序 AppSecret |
| `WECHAT_API_TIMEOUT_MS` | 否 | `5000` | 微信接口超时 |
| `SWAGGER_ENABLED` | 否 | `false` | 生产务必关闭 |

## 部署到 Azure

### 0. 前置

- Azure 订阅；`az login` 已登录。
- 安装 Azure CLI：

```powershell
winget install --id Microsoft.AzureCLI -e
```

- 安装 Bicep CLI（部署脚本在本地编译 Bicep，不依赖 `az bicep`）：

```powershell
.\deploy\scripts\install-bicep.ps1
```

- 准备微信小程序 `AppID` / `AppSecret`。可以写入 `.secrets/weixin.txt`（已 gitignore，支持 `KEY: VALUE`、`KEY=VALUE` 或 JSON 对象）：

  ```
  WECHAT_APP_ID: wx...
  WECHAT_APP_SECRET: ...
  ```

  部署脚本的读取优先级：环境变量 > `.secrets/weixin.txt` > 交互输入（AppSecret 隐藏）。
- **区域选择**：应用和数据库放在同一区域。面向中国大陆用户的微信接口，`eastasia`（香港）或 `japaneast` 延迟通常更低。Azure 全球版到 `api.weixin.qq.com` 可直连；Azure 中国区是独立订阅/云环境，需单独评估。
- **Free Tier 区域限制**：DocumentDB 免费层目前仅支持部分区域，亚太区为 **East Asia、Japan East、Japan West**（另有澳洲、印度等）。**Southeast Asia 不在免费层支持列表中**；如果坚持部署到 Southeast Asia，数据库必须使用付费档。

### 1. 部署（选择一种方式）

#### 方式 A：复用 DocumentDB Free Tier 连接串（当前推荐）

1. 创建免费层集群（二选一，每订阅一个，32 GB，免费层 60 天无活动会暂停）：

```powershell
# 自动创建（East Asia，禁用 HA，开放 Azure 服务防火墙）
# 需要先运行 install-bicep.ps1；连接串会写入 .secrets/mongo-connection-string.txt
.\deploy\scripts\create-free-mongo.ps1 -ResourceGroup rg-doraemon-be-dev -Location eastasia
```

也可以在 Azure 门户创建 **Azure DocumentDB Free Tier**，Networking 中允许 Azure 服务访问（`0.0.0.0` 规则），然后复制完整 `mongodb+srv://...` 串。

2. 运行：

```powershell
# 默认：应用 + 复用已有数据库。存在 .secrets/mongo-connection-string.txt 时自动使用，否则隐藏输入。
# 微信凭据优先读取 .secrets/weixin.txt，找不到才交互输入。
.\deploy\scripts\deploy.ps1 -DeployCode -Location eastasia
```

脚本会：
1. 创建资源组（默认 `rg-doraemon-be-dev`）
2. 部署 Bicep：App Service Plan（默认 B1，可用 `-UseFreeAppServicePlan` 换成 F1）、Web App（Node 24 LTS），不创建数据库
3. 把外部连接串、JWT 密钥、微信凭据写入 App Service 配置
4. `-DeployCode` 时打包并通过 Zip 部署；App Service 的 Oryx 构建会执行 `npm install && npm run build`，然后由平台默认执行 `npm start` 启动 `dist/main.js`。模板已设置 `NPM_CONFIG_PRODUCTION=false`，确保构建阶段安装 devDependencies（否则 `nest build` 会报 `nest: not found`）。

脚本先用本地 Bicep CLI 把 `.bicep`/`.bicepparam` 编译成 ARM JSON，再交给 `az`，因此不依赖 `az bicep`（后者会从 GitHub Releases 下载，某些网络下不可达）。部署前可先做一次预检（不部署资源；资源组不存在时会先创建）：

```powershell
.\deploy\scripts\deploy.ps1 -ValidateOnly -UseFreeAppServicePlan -Location eastasia
```

#### 方式 B：Bicep 创建付费 DocumentDB 集群

```powershell
# 创建 M10 / 32GB 付费集群（可加 -Location southeastasia）
.\deploy\scripts\deploy.ps1 -CreateMongoCluster -DeployCode -Location eastasia
```

`JWT_SECRET` 与 `MONGO_ADMIN_PASSWORD` 未设置时会自动生成并打印一次；微信凭据按「环境变量 > `.secrets/weixin.txt` > 交互输入」读取。也可以提前设置同名环境变量，或直接传 `-MongoConnectionString '<url>'`（会进入命令行历史，不推荐）。

#### 方式 C：App Service 也用 Free（F1）

```powershell
# 复用免费层数据库 + 免费层 App Service（当前阶段最省钱）
.\deploy\scripts\deploy.ps1 -DeployCode -Location eastasia -UseFreeAppServicePlan
```

F1 的关键限制：

- **60 CPU 分钟/天**，用完后当天不再提供服务；1 GB 内存，单实例，无自动伸缩。
- **不支持 Always On**：闲置约 20 分钟后应用会卸载，下一次请求触发冷启动（Nest 启动 + Mongo 连接通常数秒）。
- **自定义域名为 0**：只能访问 `*.azurewebsites.net`。小程序正式版要求已备案的合法域名，而 `azurewebsites.net` 无法完成大陆备案，所以 **上架前必须升级**（开发/调试阶段可在开发者工具里临时勾选“不校验合法域名”）。
- Health check 在 Free 档可用，但没有实例替换能力；本模板在 F1 下会自动关闭 `healthCheckPath`，避免每分钟探测反复唤醒应用、消耗 CPU 配额。
- 免费层的「WP stop requests」约为 **15 次/天**；反复部署失败或站点反复重启会触发 `QuotaExceeded`，此时可等待 UTC 零点重置，或删除重建 App Service（数据库不受影响）。
- 无备份、无部署槽位、无 VNet 集成。

适合开发、体验版调试和小流量自用。正式发布前去掉 `-UseFreeAppServicePlan` 重新执行一次部署即可原地升级到 B1，数据库连接串和代码都不用变。

资源命名默认 `<appName>-<env>-<hash>`；可用参数文件覆盖。费用参考：App Service B1（约 $13/月）+ M10 DocumentDB 是最低付费组合；F1 + DocumentDB Free Tier 可做到零费用。

### 2. 验证

```powershell
curl https://<app>.azurewebsites.net/api/health/live
curl https://<app>.azurewebsites.net/api/health
```

健康检查接口始终可用：`/api/health` 在数据库不可用时返回 503。B1 及以上档位会把 `/api/health` 配置为 App Service 健康探测；F1 下不配置，避免探测反复唤醒应用、消耗 CPU 配额。

### 3. 配置 GitHub Actions（OIDC，无长期密钥）

先把代码推到 GitHub 仓库，然后：

```powershell
.\deploy\scripts\setup-oidc.ps1 -GitHubRepository <owner/repo> -ResourceGroup rg-doraemon-be-dev
```

脚本创建 Entra 应用 + 服务主体 + 联合凭据（分支 `main` 与环境 `production`），并授予资源组级 **Website Contributor**。

> GitHub 自 2026-07-15 起对新仓库使用**不可变 OIDC subject**（`repo:OWNER@OWNER-ID/REPO@REPO-ID:...`）。脚本会通过 GitHub API 自动获取 owner/repo ID；私有仓库需先设置 `GITHUB_TOKEN`，或显式传 `-GitHubOwnerId` / `-GitHubRepositoryId`。2026-07-15 之前创建且未启用不可变 subject 的仓库，加 `-LegacySubject`。

然后按输出设置 GitHub：

- Secrets：`AZURE_CLIENT_ID`、`AZURE_TENANT_ID`、`AZURE_SUBSCRIPTION_ID`
- Variable：`AZURE_WEBAPP_NAME`（deploy.ps1 输出）

之后推送 `main` 且改动命中 `src/**`、`package*.json`、`tsconfig*.json`、`nest-cli.json` 或 `.github/workflows/deploy.yml` 时会自动部署。纯文档/部署脚本的推送只跑 CI，不会重启应用（F1 的 CPU 与停止配额有限）；需要时可在 GitHub Actions 页面手动运行 **Deploy to Azure App Service → Run workflow**。

部署流程：安装依赖 + lint + 单测 + 构建 → 上传产物 → 检查 secrets/variables → OIDC 登录 → Zip 部署 → 轮询 `/api/health`，3 分钟内未就绪则 workflow 失败。`AZURE_WEBAPP_NAME` 未配置时会在部署前给出明确报错。

### 4. 小程序侧配置

- `wx.request` 的合法域名必须是 **HTTPS**，不能带端口；把它指向 App Service 的域名或绑定到 App Service 的自定义域名。
- 若使用默认的 `*.azurewebsites.net` 域名，中国大陆主体的小程序域名备案通常无法通过；建议在 App Service 绑定自有域名并完成备案。
- 登录页调用 `wx.login()`，把 code 发给 `/api/auth/wechat-login`（静默登录）。若后续升级为组织主体并开通手机号权限，可切到 `/api/auth/login` + `getPhoneNumber`。

### 5. 常见部署问题

- **`QuotaExceeded`（F1）**：通常是「WP stop requests」超限（约 15 次/天），由反复部署失败/重启导致。等待 UTC 零点重置，或删除重建 App Service；数据库不受影响。
- **Oryx 报 `nest: not found`**：构建阶段没有安装 devDependencies。保持 App Service 配置 `NPM_CONFIG_PRODUCTION=false`（模板已设置）。
- **部署成功后短暂返回 404 / 默认欢迎页**：F1 冷启动或站点重启中，等待 10–60 秒再请求 `/api/health/live`。若持续如此，查看部署日志确认 `src/` 是否进入 wwwroot。
- **`az` 报 `Status_NoNetwork`**：本机 Azure CLI 登录态需要刷新，重新执行 `az login`；用 `curl https://management.azure.com/` 可区分网络问题。
- **小程序调用失败**：确认 App Service 的 `WECHAT_APP_ID` / `WECHAT_APP_SECRET` 是真实值（占位值会让 `/api/auth/login` 返回 502），以及 DocumentDB 防火墙允许 Azure 服务访问。

## 新增一个工具模块

参考现有的 `src/modules/checkin/`：

1. `src/modules/<tool>/` 下创建 module / controller / service / types，以及 `schemas/` 和 `dto/`。
2. 在模块里 `MongooseModule.forFeature([{ name: Model.name, schema: ModelSchema }])`；需要唯一约束时在 schema 上建索引（例如 `checkin_backups` 的 `userId` 唯一索引）。
3. Controller 用 `@CurrentUser()` 取当前用户 `userId`，作为所有业务数据的归属字段。
4. 在 `AppModule.imports` 注册模块。
5. 写针对 service 的 Vitest 单元测试（mock Model），不需要真实数据库。
6. 默认所有路由都需要 Bearer Token；只有明确公开的接口才加 `@Public()`。

## 已知限制 / 后续工作

- **密钥管理**：生产初期密钥存放在 App Service 配置（门户可读）。下一步建议迁到 Azure Key Vault，用系统分配托管标识访问。
- **限流**：`/api/auth/login` 未限流，上线前建议加 `@nestjs/throttler` 或 App Service 前端限制。
- **索引迁移**：当前依赖 Mongoose 启动时 `autoIndex` 建索引；数据量变大后改为迁移脚本，并关闭 `autoIndex`。
- **日志与监控**：尚未接 Application Insights；App Service 日志流可先用。
- **手机号合规**：如需加密存储/脱敏，可在 User Schema 层用字段级加密或应用层加密。
- **多实例**：微信 access_token 目前按实例内存缓存（`stable_token` 已避免互相踢掉），多实例下只是多取几次 token，可后续换 Redis/分布式缓存。