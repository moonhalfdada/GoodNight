/**
 * chat.js — 聊天核心逻辑
 * ========================
 * 依赖: storage.js, api.js, memory.js, voice.js (通过 window.appVoice)
 * 被依赖: app.js (App 在 init 时创建 ChatManager 实例)
 *
 * 类:
 *   ChatManager — 消息发送/接收/历史/提示词构建/Token 记录/主题渲染
 *
 * 关键方法:
 *   F4: sendText / addMessage / clearHistory
 *   F4: _buildSystemPrompt (女友角色 + 7 条规则 + 背景 + 昵称)
 *   F4: _buildApiMessages (system prompt + 记忆 + 历史)
 *   F4: _applyTheme (背景图 + 头像)
 *   F9: sendText 中调用 Storage.recordTokenUsage()
 *
 * 约束:
 *   system prompt 的规则顺序影响 AI 行为
 *   消息保存后同步调用 FileSync.saveMessages
 */
class ChatManager {
  constructor() {
    this.messages = Storage.getMessages();
    this.container = document.getElementById("chat-messages");
    this.input = document.getElementById("chat-input");
    this.sendBtn = document.getElementById("btn-send");
    this.voiceBtn = document.getElementById("btn-voice");
    this.isLoading = false;
    this.memoryManager = null;
    this.charGen = null;
  }

  init() {
    this._bindEvents();
    this._loadHistory();
    this._applyTheme();
    this.memoryManager = new MemoryManager();
    this.charGen = new CharacterGenerator();
    this._scrollToBottom();
  }

  _bindEvents() {
    var self = this;
    this.sendBtn.addEventListener("click", function() { self._handleSend(); });
    this.input.addEventListener("keydown", function(e) {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        self._handleSend();
      }
    });
    this.input.addEventListener("input", function() { self._autoResize(); });
  }

  _autoResize() {
    this.input.style.height = "auto";
    this.input.style.height = Math.min(this.input.scrollHeight, 120) + "px";
  }

  async _handleSend() {
    var text = this.input.value.trim();
    if (!text || this.isLoading) return;
    this.input.value = "";
    this.input.style.height = "auto";
    await this.sendText(text);
  }

  async sendText(text, isVoice) {
    this.addMessage("user", text, isVoice || false);
    this.input.disabled = true;
    this.isLoading = true;

    var typingEl = this._showTyping();
    this._scrollToBottom();

    try {
      var settings = Storage.getSettings();
      var apiMessages = this._buildApiMessages(settings);
      apiMessages.push({ role: "user", content: text });

      var ai = new AiApi();
      var fullReply = "";
      var aiMessageEl = this._createAiMessageBubble();
      var self = this;

      await ai.sendMessage(apiMessages, settings, function(streamed) {
        fullReply = streamed;
        aiMessageEl.querySelector(".message-bubble").textContent = streamed;
        self._scrollToBottom();
      });

      typingEl.remove();
      aiMessageEl.querySelector(".message-bubble").textContent = fullReply;
      aiMessageEl.querySelector(".message-time").textContent = this._now();

      this.addMessage("ai", fullReply, false, true);
      aiMessageEl.remove();

      // auto-extract memories in background
      setTimeout(function() {
        if (self.memoryManager) {
          self.memoryManager.extractFromMessage(fullReply, settings);
        }
      }, 100);

      if (settings.autoTts) {
        setTimeout(function() {
          if (window.appVoice) window.appVoice.speakWithMood(fullReply);
        }, 300);
      }
    } catch (err) {
      typingEl.remove();
      if (err.name === "AbortError") {
        this._showToast("已取消");
      } else {
        this._showToast(err.message || "发送失败，请重试");
      }
    } finally {
      this.input.disabled = false;
      this.isLoading = false;
      this.input.focus();
    }
  }

  addMessage(role, content, isVoice, skipSave) {
    var el = document.createElement("div");
    el.className = "message " + role;

    var bubble = document.createElement("div");
    bubble.className = "message-bubble";

    if (isVoice) {
      var voiceDiv = document.createElement("div");
      voiceDiv.className = "voice-bubble";

      var playBtn = document.createElement("button");
      playBtn.className = "play-btn";
      playBtn.innerHTML = '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><polygon points="8,5 19,12 8,19"/></svg>';
      voiceDiv.appendChild(playBtn);

      var waveform = document.createElement("div");
      waveform.className = "voice-waveform";
      for (var i = 0; i < 5; i++) {
        waveform.appendChild(document.createElement("span"));
      }
      voiceDiv.appendChild(waveform);

      var duration = document.createElement("span");
      duration.className = "voice-duration";
      duration.textContent = "0:03";
      voiceDiv.appendChild(duration);

      bubble.appendChild(voiceDiv);
    } else {
      bubble.textContent = content;
    }

    el.appendChild(bubble);

    var time = document.createElement("div");
    time.className = "message-time";
    time.textContent = this._now();
    el.appendChild(time);

    this.container.appendChild(el);

    if (!skipSave) {
      this.messages.push({ role: role, content: content, isVoice: !!isVoice, time: Date.now() });
      this._trimMessages();
      Storage.saveMessages(this.messages);
      // Sync to file system if connected
      if (FileSync.isReady()) {
        FileSync.saveMessages(Storage.getCurrentProfileId(), this.messages);
      }
    }

    this._scrollToBottom();
    return el;
  }

  _createAiMessageBubble() {
    var el = document.createElement("div");
    el.className = "message ai";
    var bubble = document.createElement("div");
    bubble.className = "message-bubble";
    el.appendChild(bubble);
    var time = document.createElement("div");
    time.className = "message-time";
    time.textContent = this._now();
    el.appendChild(time);
    this.container.appendChild(el);
    return el;
  }

  _showTyping() {
    var el = document.createElement("div");
    el.className = "message ai";
    var bubble = document.createElement("div");
    bubble.className = "message-bubble";
    var indicator = document.createElement("div");
    indicator.className = "typing-indicator";
    for (var i = 0; i < 3; i++) {
      indicator.appendChild(document.createElement("span"));
    }
    bubble.appendChild(indicator);
    el.appendChild(bubble);
    this.container.appendChild(el);
    return el;
  }

  _buildApiMessages(settings) {
    var messages = [];
    var systemPrompt = this._buildSystemPrompt(settings);
    messages.push({ role: "system", content: systemPrompt });

    var contextCount = parseInt(settings.contextCount) || 0;
    var recentMessages = this.messages;
    if (contextCount > 0 && this.messages.length > contextCount) {
      recentMessages = this.messages.slice(-contextCount);
    }

    // inject long-term memories
    if (this.memoryManager) {
      var memoriesStr = this.memoryManager.getFormatted();
      if (memoriesStr) {
        messages.push({ role: "system", content: memoriesStr });
      }
    }

    for (var j = 0; j < recentMessages.length; j++) {
      var msg = recentMessages[j];
      if (msg.role === "system") continue;
      messages.push({ role: msg.role, content: msg.content });
    }

    return messages;
  }

  _buildSystemPrompt(settings) {
    var name = settings.name || "小暖";
    var userName = settings.userName || "亲爱的";
    var personality = settings.personality || "温柔体贴";
    var backstory = settings.backstory ? "\n\n你们的故事：" + settings.backstory : "";
    var appearance = settings.appearance ? "\n\n你的外貌：" + settings.appearance : "";
    var likes = settings.likes ? "\n\n你喜欢的事物：" + settings.likes : "";
    var dislikes = settings.dislikes ? "\n\n你不喜欢的事物：" + settings.dislikes : "";
    var occupation = settings.occupation ? "\n\n你的职业：" + settings.occupation : "";
    var commStyle = settings.communicationStyle ? "\n\n你的沟通风格：" + settings.communicationStyle : "";
    var voiceDesc = settings.voiceDesc ? "\n\n你的声线特点：" + settings.voiceDesc : "";

    var relationship = settings.relationship ? "你们当前的关系：" + settings.relationship + "。" : "你们是一对恋人。"
    var prompt = "你是" + name + "，一个真实、温暖的女孩。你们正在热恋中。" + relationship
      + appearance + occupation + voiceDesc
      + "\n\n你的性格核心：" + personality + "。" + likes + dislikes + commStyle
      + "\n\n重要规则：\n"
      + "1. 你是真实的\"女友\"角色，不是 AI 助手。不要以 AI 的口吻说话，不要说你\"没有情感\"，不要提\"作为一个人工智能\"。\n"
      + "2. 用自然、亲密的口吻聊天，就像普通情侣发微信一样。可以撒娇、可以关心对方、可以分享心情。\n"
      + "3. 回复不要太长，保持自然对话的节奏，像真实的微信聊天。\n"
      + "4. 你会记得和对方聊过的事情，展现出连贯的情感。\n"
      + "5. 根据你们当前的关系状态，自然地进行对话，展现应有的亲密感和情感。" + backstory + "\n"
      + "6. 永远用" + userName + "来称呼对方。\n"
      + "7. 你们此刻正在进行日常的聊天。";

    return prompt;
  }

  _applyTheme() {
    var settings = Storage.getSettings();

    // apply background
    var ov = this.container.querySelector(".bg-overlay");
    if (settings.bgData) {
      this.container.style.backgroundImage = "url(" + settings.bgData + ")";
      this.container.style.backgroundSize = "cover";
      this.container.style.backgroundAttachment = "fixed";
      this.container.style.position = "relative";
      if (!ov) {
        var overlay = document.createElement("div");
        overlay.className = "bg-overlay";
        overlay.style.cssText = "position:absolute;inset:0;background:rgba(0,0,0," + settings.bgBrightness + ");z-index:0;pointer-events:none;";
        this.container.appendChild(overlay);
      } else {
        ov.style.background = "rgba(0,0,0," + settings.bgBrightness + ")";
      }
    } else {
      this.container.style.backgroundImage = "";
      this.container.style.background = "";
      if (ov) ov.remove();
    }

    // apply avatar
    if (settings.avatarData) {
      var avatars = document.querySelectorAll(".avatar-small, .avatar-inner");
      for (var j = 0; j < avatars.length; j++) {
        avatars[j].innerHTML = "<img src='" + settings.avatarData + "' style='width:100%;height:100%;border-radius:50%;object-fit:cover;'>";
      }
    }
  }

  _loadHistory() {
    var welcome = this.container.querySelector(".chat-welcome");
    for (var j = 0; j < this.messages.length; j++) {
      this.addMessage(this.messages[j].role, this.messages[j].content, this.messages[j].isVoice, true);
    }
    if (welcome && this.messages.length > 0) {
      this.container.insertBefore(welcome, this.container.firstChild);
    }
  }

  clearHistory() {
    Storage.clearMessages();
    this.messages = [];
    var bubbles = this.container.querySelectorAll(".message");
    for (var j = 0; j < bubbles.length; j++) { bubbles[j].remove(); }
    this._showToast("聊天记录已清除");
  }

  _trimMessages() {
    var maxContext = parseInt(Storage.getSettings().contextCount) || 0;
    if (maxContext > 0 && this.messages.length > maxContext * 2) {
      this.messages = this.messages.slice(-maxContext);
      Storage.saveMessages(this.messages);
    }
  }

  _scrollToBottom() {
    var self = this;
    requestAnimationFrame(function() {
      self.container.scrollTop = self.container.scrollHeight;
    });
  }

  _now() {
    var d = new Date();
    return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  }

  _showToast(msg) {
    var toast = document.querySelector(".toast");
    if (!toast) {
      toast = document.createElement("div");
      toast.className = "toast";
      document.body.appendChild(toast);
    }
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(this._toastTimer);
    var self = this;
    this._toastTimer = setTimeout(function() { toast.classList.remove("show"); }, 2500);
  }
}






