# 更新日志 (Changelog)

> 版本号格式: v主版本.次版本.修订号

---

## v1.3.1 (2026-07-06)

当前版本。Bug 修复 + 功能增强。

### 修复
- 设置按钮无响应: index.html 中 btn-settings 和 btn-speaker 的 HTML 嵌套错误修复, 按钮改为平级兄弟元素
- 聊天页无返回键: app.js:App._goToPage("chat") 中 backBtn 从 display:none 改为 flex
- 重复方法清理: 移除 app.js 中两套重复的 _bindProfiles / _renderProfiles / _switchProfile 等方法

### 新增
- 文件夹同步 (FileSync): storage.js 新增 FileSync 类, 使用 showDirectoryPicker + IndexedDB 持久化句柄, 按存档名创建文件夹, 实时保存 messages.json
- 主页面同步按钮: 同步文件夹/已同步 按钮
- Android 触摸优化: 新增 profile.css, 包含触摸目标 min-height:44px 等适配
- FEATURES.md: 功能到代码精确映射表

### 变更
- manifest.json v1.3.1
- sw.js 缓存新增 profile.css
- 删除存档时同步删除文件系统文件夹

---

## v1.3 (2026-07-05)

### 修复
- 角色名同步: 聊天头部名字跟随设置
- TTS 播报: 新增扬声器按钮, 角色自动朗读回复 (情绪感知 speakWithMood)
- 语音输入: 直接使用 SpeechRecognition API

### 新增
- 多存档系统: 每个存档独立角色/聊天/记忆/角色库
- Token 消耗记录: 按存档统计 tokens + 费用
- 聊天记录导出/导入: JSON 格式

---

## v1.2 (2026-07-05)

### 修复
- 角色导入无响应: character.js 中 generateFromDescription 修复
- API 调用失败: api.js 中 DeepSeek 端点强制为 api.deepseek.com
- 按钮无响应: 修复 app.js 中重复的 DOMContentLoaded 监听器

---

## v1.1 (2026-07-04)

### 新增
- 语音输入/播报
- 长期记忆系统
- 角色自动生成
- 跨提供商支持 (OpenAI / Anthropic / DeepSeek)

---

## v1.0 (2026-07-03)

初始版本。
- 基础聊天功能
- API 配置界面
- 女友设定表单
- 形象设置 (头像/背景)
- PWA 支持
