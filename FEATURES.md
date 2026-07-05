
> 📄 **快速索引见 FEATURES.txt**（纯文本格式，可直接双击打开）
> 提需求时说 "改 F3" / "给 F4 加功能" 即可。
> Agent 修改功能后会自动同步更新所有文档。

---
# 功能代码映射表 (Feature Map)

> 每次提需求时引用功能名称或编号，Agent 可据此直接定位代码。
> 格式：`文件名:行号` → `类名.方法名` / `函数名`

---

## F1. 多存档系统 (Profiles)

**核心文件**：`js/storage.js` + `js/app.js` + `js/chat.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 创建存档 | `storage.js:Storage.createProfile()` | 生成 ID，推入 profiles 数组 |
| 删除存档 | `storage.js:Storage.deleteProfile()` | 过滤掉指定 ID，清理 localStorage |
| 切换存档 | `app.js:App._switchProfile()` | 保存当前设置 → 切换 profileId → 重建 ChatManager |
| 当前存档读取 | `storage.js:Storage._profileKey()` + `Storage.getCurrentProfileId()` | 所有数据读写都基于 profileId 拼接 key |
| 存档列表渲染 | `app.js:App._renderProfiles()` | 从 Storage.getProfiles() 读取并渲染 DOM |
| 存档按钮绑定 | `app.js:App._bindProfiles()` | 绑定 "新建存档"、"消费记录"、"同步文件夹"、"导出/导入" |
| 存档文件夹同步 | `storage.js:FileSync.createProfileFolder()` / `.saveMessages()` / `.deleteProfileFolder()` | showDirectoryPicker → 按存档名建文件夹 |

**⚠️ 风险区域**：修改 `Storage._profileKey()` 会影响**所有**数据读写

---

## F2. API 配置与 AI 调用

**核心文件**：`js/api.js` + `js/app.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 提供商切换 | `app.js:App._bindSettings()` 内的 `loadModelsForProvider()` | 切换 OpenAI / Anthropic / DeepSeek 时更新模型下拉 |
| API 请求 | `api.js:AiApi.sendMessage()` | 路由到 `_callOpenAI()` / `_callAnthropic()` |
| 流式响应 | `api.js:AiApi._readStream()` | SSE 流式读取，逐块调用 onStream 回调 |
| DeepSeek 地址 | `api.js:AiApi.sendMessage()` 中 `provider === 'deepseek'` | 强制使用 `https://api.deepseek.com` |
| 设置双向绑定 | `app.js:App._bindSettings()` 内 autoSave + `_loadSettings()` | UI 输入自动写入 localStorage |

**⚠️ 风险区域**：`AiApi.sendMessage()` 中有 provider 路由逻辑，修改时确保覆盖所有分支

---

## F3. 角色自动生成 (Character Import)

**核心文件**：`js/character.js` + `js/app.js` + `js/storage.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| AI 生成角色 | `character.js:CharacterGenerator.generateFromDescription()` | 构建提示词 → 调用 AiApi → 解析 JSON |
| 应用角色到设置 | `character.js:CharacterGenerator.applyToSettings()` | 把生成的角色设定写入 Storage |
| 角色列表管理 | `character.js:CharacterGenerator.getAll()` / `.save()` / `.delete()` | 增删改查本地角色库 |
| 角色列表渲染 | `app.js:App._renderCharacters()` | 在设置页底部显示已保存的角色卡片 |
| 导入按钮绑定 | `app.js:App._bindCharImport()` | btn-import-char 点击 → 调用 generateFromDescription |

**⚠️ 风险区域**：`generateFromDescription()` 的 prompt 结构变更会影响 AI 返回的 JSON 格式

---

## F4. 聊天功能

**核心文件**：`js/chat.js` + `js/app.js` + `js/voice.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 消息发送 | `chat.js:ChatManager._handleSend()` → `.sendText()` | 用户输入 → 显示气泡 → 构建 API 消息 → 流式回复 |
| 消息气泡渲染 | `chat.js:ChatManager.addMessage()` | 根据 role 渲染用户/AI 气泡 |
| 提示词构建 | `chat.js:ChatManager._buildSystemPrompt()` | 女友设定 → 7 条规则 → 背景故事 → 昵称 |
| API 消息构建 | `chat.js:ChatManager._buildApiMessages()` | system prompt + 长期记忆 + 历史消息 |
| 历史加载 | `chat.js:ChatManager._loadHistory()` | 从 Storage.getMessages() 恢复聊天记录 |
| 消息持久化 | `chat.js:ChatManager.addMessage()` 中的 `Storage.saveMessages()` | 每次消息保存 + FileSync 同步 |
| Token 记录 | `storage.js:Storage.recordTokenUsage()` | 每次 AI 回复后记录 tokens 和费用 |
| 主题渲染 | `chat.js:ChatManager._applyTheme()` | 背景图 + 头像 |

**⚠️ 风险区域**：`_buildSystemPrompt()` 的规则顺序影响 AI 行为；`_buildApiMessages()` 的消息注入顺序影响上下文

---

## F5. 语音功能

**核心文件**：`js/voice.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 语音输入 | `voice.js:VoiceManager._startRecording()` | Web Speech API 录音 → result 回调 → 文字输入 |
| 语音发送 | `voice.js:VoiceManager._sendRecognizedText()` | 识别文字 → chat.sendText(text, isVoice=true) |
| TTS 播报 | `voice.js:VoiceManager.speakWithMood()` | 剥离括号内容 → 根据关键词调整音高/语速 |
| 系统语音合成 | `api.js:SpeechSynthesizer._speakSystem()` | SpeechSynthesisUtterance |
| AI TTS | `api.js:SpeechSynthesizer._speakAi()` + `AiApi.synthesizeSpeech()` | OpenAI TTS API |
| 语音引擎切换 | `app.js:App._loadSettings()` 中的 ttsProvider | system / openai-tts / deepseek-tts |

**⚠️ 风险区域**：`speakWithMood()` 中的正则 `/[(（][^）)]*[）)]/` 匹配括号内容；Web Speech API 在不同浏览器行为不同

---

## F6. 长期记忆 (Memory)

**核心文件**：`js/memory.js` + `js/app.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 记忆 CRUD | `memory.js:MemoryManager.add()` / `.update()` / `.remove()` / `.clear()` | 增删改查 |
| AI 自动提取 | `memory.js:MemoryManager.extractFromMessage()` | AI 回复后 → 调用 AI 提取关键信息 → 去重添加 |
| 记忆格式化 | `memory.js:MemoryManager.getFormatted()` | 转为 "关于你们的重要记忆：\n- xxx" 格式 |
| 记忆列表渲染 | `app.js:App._renderMemories()` | 设置页显示记忆列表 + 编辑/删除按钮 |
| 记忆按钮绑定 | `app.js:App._bindMemory()` | btn-add-memory 等事件绑定 |

**⚠️ 风险区域**：`extractFromMessage()` 调用 AI 会产生额外 token 消耗

---

## F7. 设置页面

**核心文件**：`js/app.js` + `index.html`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 女友设定表单 | `index.html` settings-section 1-3 | 名字、性格、外貌、喜好等 |
| 形象设置 | `index.html` + `app.js:App._bindImageUpload()` | 头像/背景上传 + 预览 |
| 语音设置 | `index.html` 语音设置区 + `app.js:App._loadSettings()` | TTS 引擎、语速、音高等 |
| 聊天管理 | `app.js:App._bindNavigation()` 中的 btn-clear-history | 清除聊天记录 |
| 角色导入 | `index.html` 角色导入区 + `app.js:App._bindCharImport()` | 参考 F3 |

---

## F8. 文件夹同步 (FileSync)

**核心文件**：`js/storage.js` (FileSync 类) + `js/app.js` + `js/chat.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 初始化 | `storage.js:FileSync.init()` | 从 IndexedDB 恢复句柄 |
| 设置同步 | `storage.js:FileSync.setup()` | showDirectoryPicker → 句柄存入 IndexedDB |
| 断开同步 | `storage.js:FileSync.disconnect()` | 从 IndexedDB 删除句柄 |
| 创建存档文件夹 | `storage.js:FileSync.createProfileFolder()` | 根目录下按存档名建文件夹 |
| 保存聊天文件 | `storage.js:FileSync.saveMessages()` + `chat.js` 中调用 | 每次消息后写入 messages.json |
| 读取聊天文件 | `storage.js:FileSync.loadMessages()` | 从文件夹读取 messages.json |
| 删除文件夹 | `storage.js:FileSync.deleteProfileFolder()` + `app.js` 中调用 | 删除存档时同步删除文件夹 |

**⚠️ 风险区域**：`showDirectoryPicker` 仅在安全上下文 (HTTPS/localhost) 和 Chrome 86+ 可用

---

## F9. 消费记录

**核心文件**：`js/storage.js` + `js/app.js`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 记录消耗 | `storage.js:Storage.recordTokenUsage()` | 每次 AI 回复后累加 tokens + 费用 |
| 查看记录 | `app.js:App._showCostRecords()` | 弹窗展示所有存档的 tokens/费用/会话数 |
| 费用换算 | `storage.js` 中 `ratePerM` 表 | 不同模型单位价格不同 (gpt-4o-mini: $0.15/M) |

---

## F10. 页面路由与导航

**核心文件**：`js/app.js` + `index.html`

| 子功能 | 位置 | 说明 |
|---|---|---|
| 页面切换 | `app.js:App._goToPage()` | home / chat / settings 三页切换 |
| 返回键 | `app.js:App._goToPage()` 中 backBtn 逻辑 | chat/settings 显示返回键，home 隐藏 |
| 标题更新 | `app.js:App._goToPage()` 中 titleEl 逻辑 | 不同页面显示不同标题 |
| 底部导航 | `index.html` 中 #app-header | 纯 CSS 头部，无底部导航栏 |

---
_最后更新: 2026-07-06 · 对应 v1.3.2_

