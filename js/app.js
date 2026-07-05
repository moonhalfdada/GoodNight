/** * app.js — 应用主控制器 * ====================== * 依赖: 所有其他 JS 文件 (storage, api, memory, character, voice, chat) * 被依赖: 无 (入口文件, 通过 index.html 加载) * * 类: *   App — 路由导航, 设置双向绑定, 图片上传, 存档管理, 消费记录, 导入导出 * * 关键方法: *   F1/F10: _goToPage / _renderProfiles / _bindProfiles / _switchProfile *   F2/F7: _bindSettings / _loadSettings / _loadVoiceList *   F3: _bindCharImport / _renderCharacters *   F6: _bindMemory / _renderMemories *   F7: _bindImageUpload *   F8: _bindProfiles 中的 btn-file-sync 按钮逻辑 *   F9: _showCostRecords * * 约束: *   不要重复定义同名方法 (JS class 中后定义的会覆盖先定义的) *   修改路由时确保 backBtn 在所有页面正确显示/隐藏 */class App {
  constructor() {
    this.currentPage = "home";
    this.chat = null;
    this.voice = null;
  }

  init() {
    this.chat = new ChatManager();
    this.voice = new VoiceManager(this.chat);
    window.appVoice = this.voice;
    this.chat.init();

    this._bindNavigation();
    this._bindSettings();
    this._bindImageUpload();
    this._bindMemory();
    this._bindCharImport();
    this._bindProfiles();
    this._loadSettings();
    this._loadVoiceList();

    // Restore file sync session
    FileSync.init();
  }

  _bindNavigation() {
    document.getElementById("btn-start-chat").addEventListener("click", () => this._goToPage("chat"));
    document.getElementById("btn-settings").addEventListener("click", () => this._goToPage("settings"));
    document.getElementById("btn-back").addEventListener("click", () => {
      // Save messages to file before leaving chat
      if (this.currentPage === "chat" && FileSync.isReady()) {
        var pid = Storage.getCurrentProfileId();
        var msgs = Storage.getMessages();
        FileSync.saveMessages(pid, msgs);
      }
      this._goToPage("home");
    });

    document.getElementById("btn-clear-history").addEventListener("click", () => {
      if (confirm("确定要清除所有聊天记录吗？")) {
        this.chat.clearHistory();
      }
    });
  }

  _goToPage(page) {
    document.querySelectorAll(".page").forEach(function(p) { p.classList.remove("active"); });
    document.getElementById("page-" + page).classList.add("active");

    var backBtn = document.getElementById("btn-back");
    var titleEl = document.getElementById("header-title");

    if (page === "home") {
      backBtn.style.display = "none";
      titleEl.textContent = Storage.getSettings().name || "小暖";
      this._renderProfiles();
      var homeTitle = document.querySelector(".home-title");
      if (homeTitle) homeTitle.textContent = Storage.getSettings().name || "小暖";
   } else if (page === "chat") {
      backBtn.style.display = "flex";
     titleEl.textContent = Storage.getSettings().name || "小暖";
      var chatInput = document.getElementById("chat-input");
      if (chatInput) chatInput.placeholder = "发消息给" + (Storage.getSettings().name || "小暖") + "...";
      if (this.chat) this.chat._applyTheme();
      var self = this;
      setTimeout(function() { self.chat._scrollToBottom(); }, 100);
    } else if (page === "settings") {
      backBtn.style.display = "flex";
      titleEl.textContent = "设置";
      this._renderMemories();
      this._renderCharacters();
    }
    this.currentPage = page;
  }

  _getSettingsFromUI() {
    return {
      provider: document.getElementById("setting-provider").value,
      apiKey: document.getElementById("setting-api-key").value,
      model: document.getElementById("setting-model").value,
      apiUrl: document.getElementById("setting-api-url").value,
      name: document.getElementById("setting-name").value,
      userName: document.getElementById("setting-user-name").value,
      personality: document.getElementById("setting-personality").value,
      backstory: document.getElementById("setting-backstory").value,
      appearance: document.getElementById("setting-appearance").value,
      likes: document.getElementById("setting-likes").value,
      dislikes: document.getElementById("setting-dislikes").value,
      occupation: document.getElementById("setting-occupation").value,
      communicationStyle: document.getElementById("setting-comm-style").value,
      voiceDesc: document.getElementById("setting-voice-desc").value,
      autoTts: document.getElementById("setting-auto-tts").checked,
      sttLang: document.getElementById("setting-stt-lang").value,
      contextCount: document.getElementById("setting-context-count").value,
      ttsProvider: document.getElementById("setting-tts-provider").value,
      ttsVoice: document.getElementById("setting-tts-voice").value,
      systemVoice: document.getElementById("setting-system-voice").value,
      ttsPitch: parseFloat(document.getElementById("setting-tts-pitch").value),
      ttsRate: parseFloat(document.getElementById("setting-tts-rate").value),
      ttsApiKey: document.getElementById("setting-tts-api-key").value,
      ttsApiUrl: document.getElementById("setting-tts-api-url").value,
      bgBrightness: parseFloat(document.getElementById("setting-bg-brightness").value),
    };
  }

  _bindSettings() {
    var self = this;
    var saveTimer = null;

    function autoSave() {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function() {
        var s = self._getSettingsFromUI();
        // preserve image data
        var existing = Storage.getSettings();
        s.avatarData = existing.avatarData;
        s.bgData = existing.bgData;
        s.voiceDesc = existing.voiceDesc;
        s.relationship = existing.relationship;
        Storage.saveSettings(s);
      }, 500);
    }

    function loadModelsForProvider(provider) {
      var select = document.getElementById("setting-model");
      select.innerHTML = "";
      var options = [];
      if (provider === "openai") {
        options = [
          { value: "gpt-4o", text: "GPT-4o" },
          { value: "gpt-4o-mini", text: "GPT-4o Mini" },
          { value: "gpt-3.5-turbo", text: "GPT-3.5 Turbo" },
        ];
      } else if (provider === "anthropic") {
        options = [
          { value: "claude-sonnet-4-20250514", text: "Claude Sonnet 4" },
          { value: "claude-3-5-haiku-20241022", text: "Claude 3.5 Haiku" },
          { value: "claude-3-haiku-20240307", text: "Claude 3 Haiku" },
        ];
      } else if (provider === "deepseek") {
        options = [
        { value: "deepseek-chat", text: "DeepSeek Chat (V3)" },
        { value: "deepseek-reasoner", text: "DeepSeek Reasoner (R1)" },
        { value: "deepseek-v3", text: "DeepSeek V3 (新版)" },
        { value: "deepseek-r1", text: "DeepSeek R1 (新版)" },
        ];
      }
      options.forEach(function(o) {
        var opt = document.createElement("option");
        opt.value = o.value;
        opt.textContent = o.text;
        select.appendChild(opt);
      });
    }

    document.getElementById("setting-provider").addEventListener("change", function() {
      loadModelsForProvider(this.value);
      // Clear API URL when switching (each provider has its own default)
      if (this.value === "deepseek") {
        document.getElementById("setting-api-url").value = "";
      }
      autoSave();
    });

    // TTS provider toggle
    document.getElementById("setting-tts-provider").addEventListener("change", function() {
      var show = this.value !== "system";
      document.getElementById("tts-api-section").style.display = show ? "block" : "none";
      document.getElementById("tts-api-url-section").style.display = show ? "block" : "none";
      autoSave();
    });

    // Range sliders
    document.getElementById("setting-tts-rate").addEventListener("input", function() {
      document.getElementById("tts-rate-val").textContent = this.value;
      autoSave();
    });
    document.getElementById("setting-tts-pitch").addEventListener("input", function() {
      document.getElementById("tts-pitch-val").textContent = this.value;
      autoSave();
    });
    document.getElementById("setting-bg-brightness").addEventListener("input", function() {
      document.getElementById("bg-brightness-val").textContent = this.value;
      var s = Storage.getSettings();
      s.bgBrightness = parseFloat(this.value);
      Storage.saveSettings(s);
      if (self.chat) self.chat._applyTheme();
    });

    // Various inputs auto-save
    var inputIds = [
      "setting-api-key", "setting-api-url", "setting-name", "setting-user-name",
      "setting-personality", "setting-backstory", "setting-appearance",
      "setting-likes", "setting-dislikes", "setting-occupation"
    ];
    inputIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("input", autoSave);
    });

    var selectIds = [
      "setting-model", "setting-stt-lang", "setting-context-count",
      "setting-tts-voice", "setting-system-voice", "setting-comm-style"
    ];
    selectIds.forEach(function(id) {
      var el = document.getElementById(id);
      if (el) el.addEventListener("change", autoSave);
    });

    document.getElementById("setting-auto-tts").addEventListener("change", autoSave);

    document.getElementById("btn-toggle-key").addEventListener("click", function() {
      var input = document.getElementById("setting-api-key");
      if (input.type === "password") {
        input.type = "text";
        this.textContent = "隐藏";
      } else {
        input.type = "password";
        this.textContent = "显示";
      }
    });
  }

  _bindImageUpload() {
    var self = this;

    function handleFileUpload(inputId, previewId, settingsKey) {
      var input = document.getElementById(inputId);
      var preview = document.getElementById(previewId);

      input.addEventListener("change", async function() {
        var file = this.files[0];
        if (!file) return;
        try {
          var dataUrl = await Storage.imageToDataUrl(file);
          preview.innerHTML = '<img src="' + dataUrl + '">';
          var s = Storage.getSettings();
          s[settingsKey] = dataUrl;
          Storage.saveSettings(s);
          if (settingsKey === "avatarData" && self.chat) self.chat._applyTheme();
          if (settingsKey === "bgData") {
            document.getElementById("bg-options").style.display = "block";
            if (self.chat) self.chat._applyTheme();
          }
        } catch (e) {
          alert("图片加载失败：" + e.message);
        }
      });
    }

    document.getElementById("btn-upload-avatar").addEventListener("click", function() {
      document.getElementById("avatar-upload").click();
    });
    document.getElementById("btn-upload-bg").addEventListener("click", function() {
      document.getElementById("bg-upload").click();
    });

    handleFileUpload("avatar-upload", "avatar-preview", "avatarData");
    handleFileUpload("bg-upload", "bg-preview", "bgData");

    document.getElementById("btn-clear-avatar").addEventListener("click", function() {
      document.getElementById("avatar-preview").innerHTML = "";
      var s = Storage.getSettings();
      s.avatarData = "";
      Storage.saveSettings(s);
      if (self.chat) self.chat._applyTheme();
    });

    document.getElementById("btn-clear-bg").addEventListener("click", function() {
      document.getElementById("bg-preview").innerHTML = "";
      document.getElementById("bg-options").style.display = "none";
      var s = Storage.getSettings();
      s.bgData = "";
      Storage.saveSettings(s);
      if (self.chat) self.chat._applyTheme();
    });
  }

  _bindMemory() {
    var self = this;

    document.getElementById("btn-add-memory").addEventListener("click", function() {
      var category = document.getElementById("memory-category").value;
      var content = document.getElementById("memory-input").value.trim();
      if (!content) return;
      if (self.chat && self.chat.memoryManager) {
        self.chat.memoryManager.add(category, content);
      }
      document.getElementById("memory-input").value = "";
      self._renderMemories();
    });

    document.getElementById("memory-input").addEventListener("keydown", function(e) {
      if (e.key === "Enter") {
        e.preventDefault();
        document.getElementById("btn-add-memory").click();
      }
    });

    document.getElementById("btn-clear-memories").addEventListener("click", function() {
      if (self.chat && self.chat.memoryManager) {
        self.chat.memoryManager.clear();
        self._renderMemories();
      }
    });
  }

  _renderMemories() {
    var container = document.getElementById("memory-list");
    if (!container) return;
    var memories = this.chat && this.chat.memoryManager ? this.chat.memoryManager.getAll() : [];
    var self = this;

    if (memories.length === 0) {
      container.innerHTML = '<p style="color:var(--text-muted);font-size:13px;text-align:center;padding:20px 0">暂无长期记忆，聊天中会自动记录</p>';
      return;
    }

    var html = "";
    for (var i = 0; i < memories.length; i++) {
      var m = memories[i];
      html += '<div class="memory-item" data-id="' + m.id + '">'
        + '<span class="memory-tag">' + m.category + '</span>'
  this._escapeHtml(m.content) + '</span>'
        + '<div class="memory-actions">'
        + '<button class="edit" data-id="' + m.id + '" title="编辑">&#9998;</button>'
        + '<button class="del" data-id="' + m.id + '" title="删除">&times;</button>'
        + '</div></div>';
    }
    container.innerHTML = html;

    // Bind edit/delete
    container.querySelectorAll(".edit").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var id = this.dataset.id;
        var mem = memories.find(function(m) { return m.id === id; });
        if (!mem) return;
        var newContent = prompt("编辑记忆内容：", mem.content);
        if (newContent && newContent.trim()) {
          if (self.chat && self.chat.memoryManager) {
            self.chat.memoryManager.update(id, mem.category, newContent.trim());
            self._renderMemories();
          }
        }
      });
    });

    container.querySelectorAll(".del").forEach(function(btn) {
      btn.addEventListener("click", function() {
        if (confirm("确定删除这条记忆？")) {
          if (self.chat && self.chat.memoryManager) {
            self.chat.memoryManager.remove(this.dataset.id);
            self._renderMemories();
          }
        }
      });
    });
  }

  _bindCharImport() {
    var self = this;

    document.getElementById("btn-import-char").addEventListener("click", async function() {
      var text = document.getElementById("char-import-text").value.trim();
      if (!text) { alert("请先输入角色描述"); return; }

      var settings = Storage.getSettings();
      if (!settings.apiKey) { alert("请先在 API 配置中填写 API Key"); return; }

      this.textContent = "正在生成...";
      this.classList.add("loading");
      this.disabled = true;

      try {
        var gen = new CharacterGenerator();
        var charData = await gen.generateFromDescription(text, settings);
        self._renderCharacters();
        // auto-apply
        gen.applyToSettings(charData);
        self._loadSettings();
        document.getElementById("char-import-text").value = "";
        alert("角色设定已生成并应用！\n\n角色名：" + charData.name);
      } catch (e) {
        alert("生成失败：" + e.message);
      } finally {
        this.textContent = "AI 自动生成角色设定";
        this.classList.remove("loading");
        this.disabled = false;
      }
    });
  }

  _renderCharacters() {
    var container = document.getElementById("generated-chars");
    if (!container) return;

    var gen = new CharacterGenerator();
    var chars = gen.getAll();
    var self = this;

    if (chars.length === 0) { container.innerHTML = ""; return; }

    var html = '<h3 style="font-size:14px;color:var(--text-secondary);margin-bottom:10px">已保存的角色</h3>';
    for (var i = 0; i < chars.length; i++) {
      var c = chars[i];
      html += '<div class="char-card">'
        + '<div class="char-card-header">'
  this._escapeHtml(c.name) + '</span>'
        + '<div class="char-card-actions">'
        + '<button class="del-char" data-id="' + c.id + '" title="删除">&times;</button>'
        + '<div class="char-card-detail">' + this._escapeHtml(c.personality || "")
        + (c.occupation ? ' | ' + this._escapeHtml(c.occupation) : "") + '</div>'
        + '<button class="char-card-apply" data-id="' + c.id + '">应用此角色</button>'
        + '</div>';
    }
    container.innerHTML = html;

    container.querySelectorAll(".char-card-apply").forEach(function(btn) {
      btn.addEventListener("click", function() {
        var char = chars.find(function(ch) { return ch.id === this.dataset.id; }.bind(this));
        if (!char) return;
        var gen = new CharacterGenerator();
        gen.applyToSettings(char);
        self._loadSettings();
        if (self.chat) self.chat._applyTheme();
        alert("已应用角色：" + char.name);
      });
    });

    container.querySelectorAll(".del-char").forEach(function(btn) {
      btn.addEventListener("click", function() {
        if (confirm("确定删除此角色？")) {
          var gen = new CharacterGenerator();
          gen.delete(this.dataset.id);
          self._renderCharacters();
        }
      });
    });
  }

  _loadSettings() {
    var settings = Storage.getSettings();

    function setVal(id, val) {
      var el = document.getElementById(id);
      if (el) el.value = val;
    }

    setVal("setting-provider", settings.provider);
    setVal("setting-api-key", settings.apiKey);
    setVal("setting-api-url", settings.apiUrl);
    setVal("setting-name", settings.name);
    setVal("setting-user-name", settings.userName);
    setVal("setting-personality", settings.personality);
    setVal("setting-backstory", settings.backstory);
    setVal("setting-appearance", settings.appearance || "");
    setVal("setting-likes", settings.likes || "");
    setVal("setting-dislikes", settings.dislikes || "");
    setVal("setting-occupation", settings.occupation || "");
    setVal("setting-comm-style", settings.communicationStyle || "温柔体贴、爱撒娇");
    setVal("setting-voice-desc", settings.voiceDesc || "");
    setVal("setting-auto-tts", settings.autoTts);
    document.getElementById("setting-auto-tts").checked = settings.autoTts;
    setVal("setting-stt-lang", settings.sttLang);
    setVal("setting-context-count", settings.contextCount);
    setVal("setting-tts-provider", settings.ttsProvider || "system");
    setVal("setting-tts-voice", settings.ttsVoice || "alloy");
    setVal("setting-system-voice", settings.systemVoice || "");
    setVal("setting-tts-pitch", settings.ttsPitch || 1.0);
    document.getElementById("tts-pitch-val").textContent = settings.ttsPitch || 1.0;
    setVal("setting-tts-rate", settings.ttsRate || 1.0);
    document.getElementById("tts-rate-val").textContent = settings.ttsRate || 1.0;
    setVal("setting-tts-api-key", settings.ttsApiKey || "");
    setVal("setting-tts-api-url", settings.ttsApiUrl || "");

    // Background brightness
    var bgBright = document.getElementById("setting-bg-brightness");
    if (bgBright) {
      bgBright.value = settings.bgBrightness || 0.6;
      document.getElementById("bg-brightness-val").textContent = settings.bgBrightness || 0.6;
    }

    // Load models
    var provider = settings.provider || "openai";
    var select = document.getElementById("setting-model");
    select.innerHTML = "";
    var options = [];
    if (provider === "openai") {
      options = [
        { value: "gpt-4o", text: "GPT-4o" },
        { value: "gpt-4o-mini", text: "GPT-4o Mini" },
        { value: "gpt-3.5-turbo", text: "GPT-3.5 Turbo" },
      ];
    } else if (provider === "anthropic") {
      options = [
        { value: "claude-sonnet-4-20250514", text: "Claude Sonnet 4" },
        { value: "claude-3-5-haiku-20241022", text: "Claude 3.5 Haiku" },
        { value: "claude-3-haiku-20240307", text: "Claude 3 Haiku" },
      ];
    } else if (provider === "deepseek") {
      options = [
        { value: "deepseek-chat", text: "DeepSeek Chat (V3)" },
        { value: "deepseek-reasoner", text: "DeepSeek Reasoner (R1)" },
        { value: "deepseek-v3", text: "DeepSeek V3 (新版)" },
        { value: "deepseek-r1", text: "DeepSeek R1 (新版)" },
      ];
    }
    options.forEach(function(o) {
      var opt = document.createElement("option");
      opt.value = o.value;
      opt.textContent = o.text;
      select.appendChild(opt);
    });
    select.value = settings.model || options[0].value;

    // Avatar preview
    var avatarPreview = document.getElementById("avatar-preview");
    if (avatarPreview && settings.avatarData) {
      avatarPreview.innerHTML = '<img src="' + settings.avatarData + '">';
    }

    // BG preview
    var bgPreview = document.getElementById("bg-preview");
    if (bgPreview && settings.bgData) {
      bgPreview.innerHTML = '<img src="' + settings.bgData + '">';
      document.getElementById("bg-options").style.display = "block";
    }

    // TTS section visibility
    var ttsProvider = settings.ttsProvider || "system";
    document.getElementById("tts-api-section").style.display = ttsProvider !== "system" ? "block" : "none";
    document.getElementById("tts-api-url-section").style.display = ttsProvider !== "system" ? "block" : "none";
  }

  _loadVoiceList() {
    var self = this;
    var synth = window.speechSynthesis;
    if (!synth) return; // speechSynthesis not available
    var select = document.getElementById("setting-system-voice");
    if (!select) return;

    function populate() {
      select.innerHTML = '<option value="">默认语音</option>';
      var voices = synth.getVoices();
      if (voices.length === 0) return;

      var chineseVoices = voices.filter(function(v) { return v.lang.startsWith("zh"); });
      var otherVoices = voices.filter(function(v) { return !v.lang.startsWith("zh"); });

      function addGroup(arr, label) {
        if (arr.length === 0) return;
        var group = document.createElement("optgroup");
        group.label = label;
        arr.forEach(function(v) {
          var opt = document.createElement("option");
          opt.value = v.name;
          opt.textContent = v.name + " (" + v.lang + ")";
          group.appendChild(opt);
        });
        select.appendChild(group);
      }

      addGroup(chineseVoices, "中文语音");
      addGroup(otherVoices, "其他语音");

      // restore selected
      var settings = Storage.getSettings();
      if (settings.systemVoice) select.value = settings.systemVoice;
    }

    if (synth.getVoices().length > 0) {
      populate();
    } else {
      synth.onvoiceschanged = populate;
    }

    select.addEventListener("change", function() {
      var s = Storage.getSettings();
      s.systemVoice = this.value;
      Storage.saveSettings(s);
    });
  }

  _bindProfiles() {
    var self = this;
    document.getElementById("btn-create-profile").addEventListener("click", async function() {
      var input = document.getElementById("profile-name-input");
      var name = input.value.trim();
      if (!name) { alert("请输入存档名称"); return; }
      var id = Storage.createProfile(name);
      input.value = "";
      if (FileSync.isReady()) {
        await FileSync.createProfileFolder(id, name);
        await FileSync.saveMessages(id, []);
      }
      self._switchProfile(id);
      self._renderProfiles();
    });
    document.getElementById("btn-cost-records").addEventListener("click", function() { self._showCostRecords(); });
    document.getElementById("btn-file-sync").addEventListener("click", async function() {
      if (FileSync.isReady()) {
        if (confirm("已连接同步文件夹。是否断开连接？")) {
          await FileSync.disconnect();
          self._renderProfiles();
          alert("已断开文件夹同步连接。");
        }
      } else {
        var ok = await FileSync.setup();
        if (ok) {
          var profiles = Storage.getProfiles();
          for (var i = 0; i < profiles.length; i++) {
            await FileSync.createProfileFolder(profiles[i].id, profiles[i].name);
            var msgs = Storage.getMessages(profiles[i].id);
            if (msgs.length > 0) {
              await FileSync.saveMessages(profiles[i].id, msgs);
            }
          }
          self._renderProfiles();
          alert("文件夹同步已开启！聊天记录将自动保存到所选文件夹。");
        }
      }
    });
    document.getElementById("btn-export-chat").addEventListener("click", function() { self._exportChatHistory(); });
    document.getElementById("btn-import-chat").addEventListener("click", function() { self._importChatHistory(); });
  }

  _renderProfiles() {
    var container = document.getElementById("profile-list");
    if (!container) return;
    var profiles = Storage.getProfiles();
    var currentId = Storage.getCurrentProfileId();
    var self = this;
    var html = '<div style="font-size:13px;color:var(--text-secondary);margin-bottom:6px;font-weight:600">📁 存档列表</div>';
    for (var i = 0; i < profiles.length; i++) {
      var p = profiles[i];
      var usage = Storage.getUsage(p.id);
      var isActive = p.id === currentId;
      var fileIndicator = FileSync.isReady() ? ' <span style="font-size:11px;color:var(--text-muted)">📁</span>' : '';
      html += '<div class="profile-item' + (isActive ? ' active' : '') + '" data-id="' + p.id + '">'
        + '<div class="profile-info">'
      var charName = (Storage.getSettings(p.id).name) || '未设定角色';
        + '<div class="profile-name">' + self._escapeHtml(charName) + fileIndicator
        + '<div class="profile-subname">存档: ' + self._escapeHtml(p.name) + '</div>' + (isActive ? ' <span style="font-size:11px;color:var(--primary)">✓ 当前</span>' : '') + '</div>'
        + '<div class="profile-stats">ⓘ ' + (usage.totalTokens || 0) + ' Tokens | ¥' + (usage.totalCost * 7.3).toFixed(3) + '</div>'
    var existing = Storage.getSettings();
    s.avatarData = existing.avatarData;
        + '</div>' + '</div>';
    }
    container.innerHTML = html;

    // Update sync button label
    var syncBtn = document.getElementById("btn-file-sync");
    if (syncBtn) {
      syncBtn.textContent = FileSync.isReady() ? "🔗 已同步" : "💾 同步文件夹";
    }

    // Click to switch
    container.querySelectorAll(".profile-item").forEach(function(el) {
      el.addEventListener("click", function(e) {
        if (e.target.classList.contains("profile-del")) return;
        var id = this.dataset.id;
        if (id !== currentId) self._switchProfile(id);
      });
    });

    // Delete profile
    container.querySelectorAll(".profile-del").forEach(function(btn) {
      btn.addEventListener("click", async function(e) {
        e.stopPropagation();
        if (!confirm("确定删除此存档？存档数据将永久丢失。")) return;
        var pid = this.dataset.id;
        // Delete file folder if present
        if (FileSync.isReady()) {
          await FileSync.deleteProfileFolder(pid);
        }
        Storage.deleteProfile(pid);
        self._renderProfiles();
      })
    // Rename profile
    container.querySelectorAll(".profile-edit").forEach(function(btn) {
      btn.addEventListener("click", function(e) {
        e.stopPropagation();
        var pid = this.dataset.id;
        var profiles = Storage.getProfiles();
        var profile = profiles.find(function(p) { return p.id === pid; });
        if (!profile) return;
        var newName = prompt("请输入新的存档名称：", profile.name);
        if (newName && newName.trim()) {
          profile.name = newName.trim();
          Storage.saveProfiles(profiles);
          self._renderProfiles();
        }
      });
    });;
    });
  }

  _switchProfile(newId) {
    if (newId === Storage.getCurrentProfileId()) return;
    var s = this._getSettingsFromUI();
    var existing = Storage.getSettings();
    s.avatarData = existing.avatarData;
    s.bgData = existing.bgData;
    s.voiceDesc = existing.voiceDesc;
    s.relationship = existing.relationship;
    Storage.saveSettings(s);
    Storage.setCurrentProfileId(newId);
    this.chat = new ChatManager();
    this.chat.init();
    this._loadSettings();
    this._renderProfiles();
    this._renderMemories();
    this._renderCharacters();
    alert("已切换到存档：" + (Storage.getProfiles().find(function(p) { return p.id === newId; }) || {}).name);
  }

  _showCostRecords() {
    var profiles = Storage.getProfiles();
    var msg = "📊 消费记录\n" + "=".repeat(30) + "\n";
    var charName = (Storage.getSettings(p.id).name) || '未设定';
      var totalCost = 0;
    var totalTokens = 0;
    for (var i = 0; i < profiles.length; i++) {
      var p = profiles[i];
      var usage = Storage.getUsage(p.id);
      var costYuan = (usage.totalCost || 0) * 7.3;
      msg += "\n📁 " + charName + " (存档: " + p.name + ")\n";
      msg += "   Tokens: " + (usage.totalTokens || 0) + "\n";
      msg += "   费用: ¥" + costYuan.toFixed(4) + "\n";
      msg += "   会话: " + (usage.sessions || 0) + " 次\n";
      totalCost += costYuan;
      totalTokens += usage.totalTokens || 0;
    }
    msg += "\n" + "=".repeat(30) + "\n";
    msg += "总计 Tokens: " + totalTokens + "\n";
    msg += "总计费用: ¥" + totalCost.toFixed(4);
    alert(msg);
  }

  _exportChatHistory() {
    var settings = Storage.getSettings();
    var messages = Storage.getMessages();
    var pid = Storage.getCurrentProfileId();
    var profile = Storage.getProfiles().find(function(p) { return p.id === pid; });
    var name = profile ? profile.name : "存档";
    var data = {
      exportTime: new Date().toISOString(),
      profile: name,
      character: settings.name || "小暖",
      messages: messages
    };
    var blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "聊天记录_" + name + "_" + new Date().toISOString().slice(0, 10) + ".json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  _importChatHistory() {
    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".json";
    var self = this;
    input.addEventListener("change", function() {
      var file = this.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function(e) {
        try {
          var data = JSON.parse(e.target.result);
          if (data.messages && Array.isArray(data.messages)) {
            Storage.saveMessages(data.messages);
            self.chat = new ChatManager();
            self.chat.init();
            self._loadSettings();
            alert("导入成功！共 " + data.messages.length + " 条消息。");
          } else {
            alert("无效的聊天记录文件");
          }
        } catch(err) {
          alert("导入失败：" + err.message);
        }
      };
      reader.readAsText(file);
    });
    input.click();
  }

  _escapeHtml(text) {
    var div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }
}

document.addEventListener("DOMContentLoaded", function() {
  try {
    var app = new App();
    app.init();
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("sw.js").catch(function() {});
    }
  } catch (e) {
    console.error("App init error:", e);
    alert("应用初始化失败：" + e.message + "\n\n请查看浏览器控制台了解更多信息。");
  }
});














