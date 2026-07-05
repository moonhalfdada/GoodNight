/**
 * memory.js — 长期记忆管理
 * ==========================
 * 依赖: storage.js (Storage.getMemories/saveMemories), api.js (AiApi)
 * 被依赖: chat.js (ChatManager 在 init 时创建 MemoryManager 实例)
 *
 * 类:
 *   MemoryManager — 记忆 CRUD + AI 自动提取
 *
 * 关键方法:
 *   F6: add / update / remove / clear / getAll
 *   F6: getFormatted (返回 "关于你们的重要记忆:\n- xxx" 格式字符串)
 *   F6: extractFromMessage (AI 回复后自动分析并提取记忆)
 *
 * 约束:
 *   extractFromMessage 需调用 AI API, 会产生 token 消耗
 *   去重策略: 按前 20 个字符匹配
 */
class MemoryManager {
  constructor() {
    this.memories = Storage.getMemories();
  }

  getAll() { return this.memories; }

  add(category, content) {
    this.memories.push({
      id: Date.now() + "_" + Math.random().toString(36).slice(2, 8),
      category: category,
      content: content,
      time: Date.now(),
    });
    this._save();
    return this.memories;
  }

  update(id, category, content) {
    const idx = this.memories.findIndex(function(m) { return m.id === id; });
    if (idx !== -1) {
      this.memories[idx].category = category;
      this.memories[idx].content = content;
      this.memories[idx].time = Date.now();
      this._save();
    }
    return this.memories;
  }

  remove(id) {
    this.memories = this.memories.filter(function(m) { return m.id !== id; });
    this._save();
    return this.memories;
  }

  clear() {
    if (confirm("确定要清除所有长期记忆吗？")) {
      this.memories = [];
      this._save();
    }
    return this.memories;
  }

  getFormatted() {
    if (this.memories.length === 0) return "";
    var lines = this.memories.map(function(m) {
      return "- " + m.content;
    });
    return "关于你们的重要记忆（你必须记住这些）：\n" + lines.join("\n");
  }

  async extractFromMessage(aiReply, settings) {
    var self = this;
    var apiKey = settings.apiKey;
    if (!apiKey) return;

    var prompt = {
      role: "system",
      content: "你是一个记忆提取助手。从以下对话中，提取出任何值得长期记住的'重要事项'。"
        + "这些事项包括：对方的个人信息、喜好、重要经历、约定的事、情感状态等。\n"
        + "如果没有任何值得记忆的新信息，回复空数组[]。\n"
        + "如果有，按JSON格式返回数组，每个元素包含 category 和 content。\n"
        + "category 可以是：个人信息、喜好、经历、约定、情感、习惯、其他\n"
        + "只返回JSON，不要有其他文字。"
    };

    var userMsg = { role: "user", content: "对话内容：" + aiReply };

    try {
      var ai = new AiApi();
      var result = "";
      await ai.sendMessage([prompt, userMsg], settings, function(s) { result = s; });

      var clean = result.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
      var items = JSON.parse(clean);
      if (Array.isArray(items) && items.length > 0) {
        items.forEach(function(item) {
          if (item.content && item.content.length > 5) {
            var exists = self.memories.some(function(m) {
              return m.content.indexOf(item.content.slice(0, 20)) !== -1;
            });
            if (!exists) {
              self.add(item.category || "其他", item.content);
            }
          }
        });
      }
    } catch (e) {
      // silent fail - memory extraction is non-critical
      console.warn("Memory extraction skipped:", e.message);
    }
  }

  _save() {
    Storage.saveMemories(this.memories);
  }
}


