# 小暖 · 虚拟女友 App — 开发者指引

## 项目概述

纯前端 HTML/JS 单页应用（PWA），无需服务器。用浏览器直接打开 `index.html` 即可运行。

核心功能：
- AI 虚拟女友聊天（支持 OpenAI / Anthropic / DeepSeek）
- 多存档系统（每个存档独立角色设定、聊天记录、记忆）
- 角色自动生成（AI 根据描述填充设定表单）
- 语音输入 / TTS 播报
- 长期记忆自动提取
- Token 用量与费用统计
- 文件夹同步（showDirectoryPicker + IndexedDB）

## 项目结构

```
项目根目录/
├── index.html          ← 入口文件，所有 JS 通过 <script> 加载
├── manifest.json       ← PWA manifest
├── sw.js               ← Service Worker（离线缓存）
├── css/
│   ├── style.css       ← 主样式
│   ├── addons.css      ← 补充样式（图片上传、记忆列表、角色卡片等）
│   └── profile.css     ← 存档列表、安卓触摸优化
├── js/
│   ├── storage.js      ← Storage 类（localStorage 封装）+ FileSync 类（文件夹同步）
│   ├── api.js          ← AiApi (API调用) + SpeechRecognizer + SpeechSynthesizer
│   ├── memory.js       ← MemoryManager（长期记忆管理）
│   ├── character.js    ← CharacterGenerator（AI 角色生成）
│   ├── voice.js        ← VoiceManager（语音输入 + 情绪 TTS 播报）
│   ├── chat.js         ← ChatManager（聊天主逻辑）
│   └── app.js          ← App 类（路由、设置、存档、全局协调）
├── icons/              ← PWA 图标
└── 地址.txt            ← 用户自定义 API 地址记录
```

## JS 加载顺序（index.html 中的顺序）

`storage.js → api.js → memory.js → character.js → voice.js → chat.js → app.js`

**严禁改变此顺序**，后面的类依赖前面的类（例如所有类都依赖 `Storage`，`ChatManager` 依赖 `AiApi` / `MemoryManager` / `VoiceManager` 等）。

## 核心类与职责

| 类 | 文件 | 职责 |
|---|---|---|
| `Storage` | storage.js | localStorage 封装（CRUD settings/messages/memories/characters/profiles），作用域感知（profile-scoped keys） |
| `FileSync` | storage.js | 文件系统同步（showDirectoryPicker → IndexedDB 持久化句柄 → 按存档名创建文件夹 → 保存 messages.json） |
| `AiApi` | api.js | OpenAI / Anthropic / DeepSeek API 调用，流式响应，TTS 语音合成 |
| `MemoryManager` | memory.js | 长期记忆的增删改查 + AI 自动提取 |
| `CharacterGenerator` | character.js | 角色描述 → AI 生成完整设定 → 填充设置表单 |
| `ChatManager` | chat.js | 聊天核心：消息发送/接收、历史加载、提示词构建、Token 记录、主题渲染 |
| `VoiceManager` | voice.js | 语音识别（Web Speech API）+ 情绪感知 TTS 播报（speakWithMood） |
| `App` | app.js | 路由导航、设置双向绑定、图片上传、存档管理、消费记录、导入导出 |

## 数据存储方案

### localStorage 键名约定

所有键名以 `xn_` 开头。Profile 作用域通过 `_{profileId}` 后缀实现：

```
xn_profiles              → 存档列表 [{ id, name, created }]
xn_current_profile       → 当前存档 ID
xn_settings_{pid}        → 女友设定（JS对象 JSON）
xn_messages_{pid}        → 聊天记录（数组 JSON）
xn_memories_{pid}        → 长期记忆（数组 JSON）
xn_characters_{pid}      → 已保存角色（数组 JSON）
xn_usage_{pid}           → Token 用量统计 { totalTokens, totalCost, sessions }
```

### 文件夹同步（FileSync）

- 使用 `window.showDirectoryPicker()` 让用户选择根目录
- 句柄通过 IndexedDB（`XiaoNuanFileSync` 数据库的 `handles` 表）持久化
- 每个存档在根目录下创建同名文件夹，内含 `messages.json`
- 不支持 `showDirectoryPicker` 的浏览器自动降级为仅 localStorage

## 关键约定

1. **所有 JS 用 ES5 风格（`var` / `function`），不用箭头函数除回调外**：保持浏览器兼容性
2. **HTML 中两个按钮的 header-right 区域必须保持平级结构**：`btn-settings` 和 `btn-speaker` 必须是兄弟元素，不能嵌套
3. **添加新功能时同步更新 sw.js 的 URLS 数组**：确保 PWA 离线缓存覆盖新文件
4. **修改 `index.html` 时同步更新 CSS 引用**：全局使用了自定义 CSS 变量（`--primary`, `--bg`, `--text` 等），新样式应复用这些变量
5. **不要在 JS 中添加版权/许可证头部注释**：保持项目简洁

## 聊天提示词（Prompt）结构

`ChatManager._buildSystemPrompt()` 构建 system prompt，格式如下：

1. 角色名 + 关系设定（女友/恋人）
2. 外貌、职业、声线描述
3. 性格核心 + 喜好/厌恶 + 沟通风格
4. 7 条重要规则（不提及自己是 AI、自然亲密的口吻、保持对话节奏等）
5. 背景故事（如有）
6. 用户昵称
7. 长期记忆（由 `MemoryManager.getFormatted()` 注入）

## 测试方式

- 直接在 Chrome 浏览器中打开 `index.html`（`file://` 协议或本地服务器均可）
- 文件夹同步需要 Chrome 86+（桌面和 Android 均可）
- 语音识别/播报需要 HTTPS 或 localhost，`file://` 下 TTS 可能受限
- Service Worker 在 `file://` 下不会注册，不影响核心功能

## 常见陷阱

- **showDirectoryPicker 只在安全上下文（HTTPS/localhost）和 Chrome 86+ 可用**，Android Chrome 同样支持
- **iOS Safari 不支持 showDirectoryPicker**，会优雅降级
- **voice.js 的线级别括号不平衡是正常的**：括号出现在正则字符类 `[^）)]` 中，不是语法错误
- **App 类有两个同名方法被调用**：`init()` 中调用了 `_bindProfiles()`，但早期版本遗留了重复定义。确保始终只保留一份
- **Storage 类的 get/set 方法是重载的**：无参调用使用当前 profile 作用域，传 profileId 则指定作用域
- **修改任何 JS 文件后检查括号平衡**：确保 `{` `}` `(` `)` `[` `]` 数量匹配

## 需求提交流程（重要）

用户提需求时请根据 **FEATURES.txt** 中的功能编号（F1–F10）快速定位代码。

### 用户侧的约定
用户只需说 "改 F3" / "给 F4 加个功能" 等，Agent 根据 FEATURES.md 的精确映射定位代码。

### Agent 执行流程
1. 先读 `FEATURES.md` 定位涉及的文件和函数
2. 再读对应 JS 文件的头部注释确认依赖关系
3. 改完代码后：
   - 同步更新 `CHANGELOG.md`（追加新版本条目）
   - 同步更新 `FEATURES.txt` 中的功能描述（如有变更）
   - 同步更新 `FEATURES.md` 中的代码映射（如有变更）
   - 执行 Git 提交 + 打 tag

### Git 工作流
```bash
git add -A && git commit -m "v1.x.x - 简短说明"
git tag -a v1.x.x -m "v1.x.x (日期)"
```

### 关键约束
- 不要修改 JS 文件的头部注释块（`/** ... */`），除非功能职责有根本变化
- 不要删除 FEATURES.md / FEATURES.txt / CHANGELOG.md
- 每个版本 tag 名称必须唯一且递增
