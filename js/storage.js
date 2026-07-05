/**
 * storage.js — 数据持久层
 * ==========================
 * 依赖: 无 (最底层模块)
 * 被依赖: api.js, memory.js, character.js, voice.js, chat.js, app.js
 *
 * 类:
 *   Storage  — localStorage 封装, 支持 profile-scoped 键名 (xn_xxx_{profileId})
 *   FileSync — 文件系统同步 (showDirectoryPicker + IndexedDB 句柄持久化)
 *
 * 关键方法 (详见 FEATURES.md):
 *   F1: getProfiles / createProfile / deleteProfile / getCurrentProfileId
 *   F2: getSettings / saveSettings (重载: 无参=当前profile, 传参=指定profile)
 *   F3: (被 character.js 通过 getCharacters/saveCharacters 调用)
 *   F9: recordTokenUsage / getUsage
 *   F8: FileSync.init / setup / disconnect / createProfileFolder / saveMessages / deleteProfileFolder
 *
 * 约束:
 *   所有键名以 xn_ 开头, profile 作用域通过 _{profileId} 后缀
 *   不要直接修改 _profileKey() 的拼接逻辑 — 会影响所有数据读写
 */
class Storage {
  static KEYS = {
        PROFILES: 'xn_profiles',
    CURRENT_PROFILE: 'xn_current_profile',
    SETTINGS: 'xn_settings',
    MESSAGES: 'xn_messages',
    MEMORIES: 'xn_memories',
    CHARACTERS: 'xn_characters',
  };

  static defaultSettings() {
    return {
      provider: 'openai',
      apiKey: '',
      model: 'gpt-4o',
      apiUrl: '',
      name: '小暖',
      userName: '',
      personality: '温柔体贴、有点小调皮、很会关心人、偶尔撒个娇',
      backstory: '',
      appearance: '',
      likes: '',
      dislikes: '',
      occupation: '',
      communicationStyle: '自然亲密',
      voiceDesc: '',
      relationship: '',
      speakerOn: true,
      autoTts: false,
      sttLang: 'zh-CN',
      contextCount: '20',
      ttsProvider: 'system',
      ttsVoice: '',
      ttsPitch: 1.0,
      ttsRate: 1.0,
      ttsApiKey: '',
      ttsApiUrl: '',
      avatarData: '',
      bgData: '',
      bgBlur: 0,
      bgBrightness: 0.6,
    };
  }

  static getSettings() {
    try {
      const raw = localStorage.getItem(this.KEYS.SETTINGS);
      if (!raw) return this.defaultSettings();
      return { ...this.defaultSettings(), ...JSON.parse(raw) };
    } catch {
      return this.defaultSettings();
    }
  }

  static saveSettings(settings) {
    try {
      localStorage.setItem(this.KEYS.SETTINGS, JSON.stringify(settings));
    } catch (e) {
      console.warn('Failed to save settings:', e);
    }
  }

  static getMessages() {
    try {
      const raw = localStorage.getItem(this.KEYS.MESSAGES);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  }

  static saveMessages(messages) {
    try {
      localStorage.setItem(this.KEYS.MESSAGES, JSON.stringify(messages));
    } catch (e) {
      console.warn('Failed to save messages:', e);
    }
  }

  static clearMessages() {
    try {
      localStorage.removeItem(this.KEYS.MESSAGES);
    } catch (e) {
      console.warn('Failed to clear messages:', e);
    }
  }

  static getMemories() {
    try {
      const raw = localStorage.getItem(this.KEYS.MEMORIES);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  static saveMemories(memories) {
    try {
      localStorage.setItem(this.KEYS.MEMORIES, JSON.stringify(memories));
    } catch (e) { console.warn('Failed to save memories:', e); }
  }

  static getCharacters() {
    try {
      const raw = localStorage.getItem(this.KEYS.CHARACTERS);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  static saveCharacters(chars) {
    try {
      localStorage.setItem(this.KEYS.CHARACTERS, JSON.stringify(chars));
    } catch (e) { console.warn('Failed to save characters:', e); }
  }

  
  // === Profile Management ===
  static getProfiles() {
    try {
      const raw = localStorage.getItem(this.KEYS.PROFILES);
      return raw ? JSON.parse(raw) : [{ id: 'default', name: '默认存档', created: Date.now() }];
    } catch { return [{ id: 'default', name: '默认存档', created: Date.now() }]; }
  }

  static saveProfiles(profiles) {
    try { localStorage.setItem(this.KEYS.PROFILES, JSON.stringify(profiles)); } catch (e) { console.warn(e); }
  }

  static getCurrentProfileId() {
    try { return localStorage.getItem(this.KEYS.CURRENT_PROFILE) || 'default'; } catch { return 'default'; }
  }

  static setCurrentProfileId(id) {
    try { localStorage.setItem(this.KEYS.CURRENT_PROFILE, id); } catch (e) { console.warn(e); }
  }

  static createProfile(name) {
    var profiles = this.getProfiles();
    var id = 'profile_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
    profiles.push({ id: id, name: name, created: Date.now() });
    this.saveProfiles(profiles);
    return id;
  }

  static deleteProfile(id) {
    if (id === 'default') return false; // can't delete default
    var profiles = this.getProfiles().filter(function(p) { return p.id !== id; });
    this.saveProfiles(profiles);
    // Clean up profile data
    try {
      Object.keys(localStorage).forEach(function(k) {
        if (k.endsWith('_' + id)) localStorage.removeItem(k);
      });
    } catch(e) {}
    return true;
  }

  // Profile-scoped data access
  static _profileKey(baseKey, profileId) {
    var pid = profileId || this.getCurrentProfileId();
    return baseKey + '_' + pid;
  }

  static getSettings(profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.SETTINGS, profileId);
      const raw = localStorage.getItem(key);
      if (!raw) return this.defaultSettings();
      return { ...this.defaultSettings(), ...JSON.parse(raw) };
    } catch { return this.defaultSettings(); }
  }

  static saveSettings(settings, profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.SETTINGS, profileId);
      localStorage.setItem(key, JSON.stringify(settings));
    } catch (e) { console.warn('Failed to save settings:', e); }
  }

  static getMessages(profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.MESSAGES, profileId);
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  static saveMessages(messages, profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.MESSAGES, profileId);
      localStorage.setItem(key, JSON.stringify(messages));
    } catch (e) { console.warn('Failed to save messages:', e); }
  }

  static clearMessages(profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.MESSAGES, profileId);
      localStorage.removeItem(key);
    } catch (e) { console.warn('Failed to clear messages:', e); }
  }

  static getMemories(profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.MEMORIES, profileId);
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  static saveMemories(memories, profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.MEMORIES, profileId);
      localStorage.setItem(key, JSON.stringify(memories));
    } catch (e) { console.warn('Failed to save memories:', e); }
  }

  static getCharacters(profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.CHARACTERS, profileId);
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : [];
    } catch { return []; }
  }

  static saveCharacters(chars, profileId) {  // override
    try {
      const key = this._profileKey(this.KEYS.CHARACTERS, profileId);
      localStorage.setItem(key, JSON.stringify(chars));
    } catch (e) { console.warn('Failed to save characters:', e); }
  }

  // === Cost Tracking ===
  static recordTokenUsage(tokens, model) {
    var pid = this.getCurrentProfileId();
    var key = 'xn_usage_' + pid;
    try {
      var usage = JSON.parse(localStorage.getItem(key)) || { totalTokens: 0, totalCost: 0, sessions: 0 };
      usage.totalTokens += tokens || 0;
      // Approximate cost: ~static imageToDataUrl.15/M tokens for GPT-4o-mini, $2.5/M for GPT-4o, adjust as needed
      var ratePerM = 0.15;
      if (model && model.includes('gpt-4o-mini')) ratePerM = 0.15;
      else if (model && model.includes('gpt-4o')) ratePerM = 2.5;
      else if (model && model.includes('claude-sonnet')) ratePerM = 3.0;
      else if (model && model.includes('deepseek-chat')) ratePerM = 0.5;
      else if (model && model.includes('deepseek-reasoner')) ratePerM = 2.0;
      usage.totalCost += (tokens / 1000000) * ratePerM;
      usage.sessions += 1;
      usage.lastUpdated = Date.now();
      localStorage.setItem(key, JSON.stringify(usage));
    } catch(e) {}
  }

  static getUsage(profileId) {
    var pid = profileId || this.getCurrentProfileId();
    var key = 'xn_usage_' + pid;
    try {
      return JSON.parse(localStorage.getItem(key)) || { totalTokens: 0, totalCost: 0, sessions: 0 };
    } catch { return { totalTokens: 0, totalCost: 0, sessions: 0 }; }
  }

  static imageToDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
}





// === File System Sync (auto-save chat to external folder) ===
class FileSync {
  static rootHandle = null;
  static ready = false;

  static async init() {
    try {
      const saved = await this._getSavedHandle();
      if (saved) {
        try {
          const permission = await saved.queryPermission({ mode: 'readwrite' });
          if (permission === 'granted') {
            this.rootHandle = saved;
            this.ready = true;
            return;
          }
        } catch(e) {}
        try {
          const permission = await saved.requestPermission({ mode: 'readwrite' });
          if (permission === 'granted') {
            this.rootHandle = saved;
            this.ready = true;
            return;
          }
        } catch(e) {}
      }
    } catch(e) {}
    this.ready = false;
  }

  static isReady() { return this.ready; }

  static async setup() {
    if (!window.showDirectoryPicker) {
      alert('您的浏览器不支持文件系统访问功能。\n请使用最新版 Chrome 浏览器。\n（当前将使用本地存储保存数据）');
      return false;
    }
    try {
      this.rootHandle = await window.showDirectoryPicker();
      await this._saveHandle(this.rootHandle);
      this.ready = true;
      return true;
    } catch(e) {
      if (e.name !== 'AbortError' && e.name !== 'SecurityError') {
        alert('选择文件夹失败: ' + e.message);
      }
      return false;
    }
  }

  static async disconnect() {
    try {
      const db = await this._getDB();
      const tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').delete('rootDir');
      await new Promise(function(resolve) {
        tx.oncomplete = function() { resolve(); };
        tx.onerror = function() { resolve(); };
      });
    } catch(e) {}
    this.ready = false;
    this.rootHandle = null;
  }

  static async createProfileFolder(profileId, name) {
    if (!this.ready) return false;
    try {
      var folderName = this._sanitizeFolderName(name);
      await this.rootHandle.getDirectoryHandle(folderName, { create: true });
      return true;
    } catch(e) {
      console.warn('FileSync: create folder failed:', e);
      return false;
    }
  }

  static async saveMessages(profileId, messages) {
    if (!this.ready) return;
    try {
      var profiles = Storage.getProfiles();
      var profile = profiles.find(function(p) { return p.id === profileId; });
      if (!profile) return;
      var folderName = this._sanitizeFolderName(profile.name);
      var folderHandle = await this.rootHandle.getDirectoryHandle(folderName, { create: true });
      var fileHandle = await folderHandle.getFileHandle('messages.json', { create: true });
      var writable = await fileHandle.createWritable();
      await writable.write(JSON.stringify(messages, null, 2));
      await writable.close();
    } catch(e) {
      console.warn('FileSync: save failed:', e);
    }
  }

  static async loadMessages(profileId) {
    if (!this.ready) return null;
    try {
      var profiles = Storage.getProfiles();
      var profile = profiles.find(function(p) { return p.id === profileId; });
      if (!profile) return null;
      var folderName = this._sanitizeFolderName(profile.name);
      var folderHandle = await this.rootHandle.getDirectoryHandle(folderName);
      var fileHandle = await folderHandle.getFileHandle('messages.json');
      var file = await fileHandle.getFile();
      var text = await file.text();
      return JSON.parse(text);
    } catch(e) {
      return null;
    }
  }

  static async deleteProfileFolder(profileId) {
    if (!this.ready) return;
    try {
      var profiles = Storage.getProfiles();
      var profile = profiles.find(function(p) { return p.id === profileId; });
      if (!profile) return;
      var folderName = this._sanitizeFolderName(profile.name);
      await this.rootHandle.removeEntry(folderName, { recursive: true });
    } catch(e) {
      console.warn('FileSync: delete folder failed:', e);
    }
  }

  static _sanitizeFolderName(name) {
    return (name || '存档').replace(/[<>:"\/\\|?*]/g, '_').trim() || '存档';
  }

  static _getDB() {
    return new Promise(function(resolve, reject) {
      var req = indexedDB.open('XiaoNuanFileSync', 1);
      req.onupgradeneeded = function(e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains('handles')) {
          db.createObjectStore('handles');
        }
      };
      req.onsuccess = function(e) { resolve(e.target.result); };
      req.onerror = function(e) { reject(e.target.error); };
    });
  }

  static async _saveHandle(handle) {
    try {
      var db = await this._getDB();
      var tx = db.transaction('handles', 'readwrite');
      tx.objectStore('handles').put(handle, 'rootDir');
      await new Promise(function(resolve, reject) {
        tx.oncomplete = function() { resolve(); };
        tx.onerror = function(e) { reject(e.target.error); };
      });
    } catch(e) {
      console.warn('FileSync: save handle failed:', e);
    }
  }

  static async _getSavedHandle() {
    try {
      var db = await this._getDB();
      var tx = db.transaction('handles', 'readonly');
      var req = tx.objectStore('handles').get('rootDir');
      return await new Promise(function(resolve) {
        req.onsuccess = function() { resolve(req.result); };
        req.onerror = function() { resolve(null); };
      });
    } catch(e) {
      return null;
    }
  }
}

