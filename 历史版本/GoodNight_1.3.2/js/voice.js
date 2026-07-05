/**
 * voice.js — 语音输入 + TTS 播报
 * ================================
 * 依赖: storage.js (Storage.getSettings), api.js (SpeechSynthesizer)
 * 被依赖: app.js (App 在 init 时创建 VoiceManager 实例)
 *
 * 类:
 *   VoiceManager — 语音识别 + 情绪感知 TTS 播报
 *
 * 关键方法:
 *   F5: _startRecording (Web Speech API 录音)
 *   F5: speakWithMood (剥离括号内容, 根据关键词调音高/语速)
 *   F5: _toggleSpeaker (扬声器开关)
 *
 * 约束:
 *   speakWithMood 的正则 /[(（][^）)]*[）)]/ 用于匹配括号内容
 *   括号不平衡是正则字符类中的括号造成的, 不是语法错误
 */
class VoiceManager {
  constructor(chatManager) {
    this.chat = chatManager;
    this.recognizer = null;
    this.recognitionText = "";
    this.recordingTimer = null;
    this.recordingSeconds = 0;

    this.btnVoice = document.getElementById('btn-voice');
    this.btnSpeaker = document.getElementById('btn-speaker');
    this.overlay = document.getElementById('voice-recording-overlay');
    this.timerEl = document.getElementById('voice-timer');
    this.statusEl = document.querySelector('.voice-status');
    this.btnCancel = document.getElementById('btn-cancel-voice');
    this.btnSend = document.getElementById('btn-send-voice');

    this.synthesizer = new SpeechSynthesizer();
    this.speakerOn = Storage.getSettings().speakerOn !== false; // default on

    this._bindEvents();
    this._updateSpeakerUI();
  }

  _bindEvents() {
    this.btnVoice.addEventListener('click', () => this._startRecording());
    this.btnCancel.addEventListener('click', () => this._cancelRecording());
    this.btnSend.addEventListener('click', () => this._sendRecording());
    if (this.btnSpeaker) {
      this.btnSpeaker.addEventListener('click', () => this._toggleSpeaker());
    }
  }

  _toggleSpeaker() {
    this.speakerOn = !this.speakerOn;
    var s = Storage.getSettings();
    s.speakerOn = this.speakerOn;
    Storage.saveSettings(s);
    this._updateSpeakerUI();
    this.chat._showToast(this.speakerOn ? '语音播报已开启' : '语音播报已关闭');
  }

  _updateSpeakerUI() {
    if (!this.btnSpeaker) return;
    if (this.speakerOn) {
      this.btnSpeaker.style.opacity = '1';
      this.btnSpeaker.classList.add('active');
    } else {
      this.btnSpeaker.style.opacity = '0.5';
      this.btnSpeaker.classList.remove('active');
    }
  }

  async _startRecording() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      this.chat._showToast('该浏览器不支持语音识别');
      return;
    }

    try {
      // Just test permission - don't keep the stream
      await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      this.chat._showToast('无法访问麦克风，请在浏览器中允许麦克风权限');
      return;
    }

    this.recognitionText = "";
    this.recordingSeconds = 0;
    this.recognizer = new SpeechRecognition();
    this.recognizer.lang = Storage.getSettings().sttLang || 'zh-CN';
    this.recognizer.continuous = true;
    this.recognizer.interimResults = true;
    this.recognizer.maxAlternatives = 1;

    this.recognizer.onresult = (event) => {
      var text = "";
      for (var i = event.resultIndex; i < event.results.length; i++) {
        text += event.results[i][0].transcript;
      }
      this.recognitionText = text;
      if (this.statusEl) {
        this.statusEl.textContent = text || '正在录音...';
      }
    };

        this.recognizer.onerror = (event) => {
      if (event.error === 'not-allowed') {
        this.chat._showToast('????????');
        this._cancelRecording();
      } else if (event.error === 'language-not-supported') {
        if (this._langFallbackDone) {
          this.chat._showToast('?????????????????"??????"??');
          this._cancelRecording();
        } else {
          this._langFallbackDone = true;
          this.chat._showToast('??????????...');
          this._stopRecording();
          this.overlay.style.display = 'none';
          var s = Storage.getSettings();
          s.sttLang = 'zh';
          Storage.saveSettings(s);
          var self = this;
          setTimeout(() => {
            self.recognizer = null;
            self._startRecording();
          }, 500);
        }
      } else if (event.error !== 'no-speech' && event.error !== 'aborted') {
        this.chat._showToast('??????: ' + event.error);
        this._cancelRecording();
      } else {
        this._cancelRecording();
      }
    };this.recognizer.onend = () => {
      // Auto-send if we got text
      if (this.recognitionText && this.recognitionText.trim()) {
        this._sendRecognizedText();
      }
    };

    try {
      this.recognizer.start();
      this.overlay.style.display = 'block';
      if (this.statusEl) this.statusEl.textContent = '正在录音...';
      if (this.overlay.offsetHeight > 0) {
        this.overlay.style.animation = 'none';
        void this.overlay.offsetHeight;
        this.overlay.style.animation = 'slideUp 0.3s ease';
      }

      this.recordingTimer = setInterval(() => {
        this.recordingSeconds++;
        var m = Math.floor(this.recordingSeconds / 60);
        var s = this.recordingSeconds % 60;
        this.timerEl.textContent = m + ':' + (s < 10 ? '0' : '') + s;
        if (this.recordingSeconds >= 30) {
          this._sendRecording();
        }
      }, 1000);
    } catch (err) {
      this.chat._showToast('语音启动失败');
    }
  }

  _stopRecording() {
    if (this.recognizer) {
      try { this.recognizer.stop(); } catch(e) {}
      this.recognizer = null;
    }
    clearInterval(this.recordingTimer);
  }

  _cancelRecording() {
    this._stopRecording();
    this.overlay.style.display = 'none';
    this.recognitionText = "";
  }

  _sendRecording() {
    this._stopRecording();
    this.overlay.style.display = 'none';
    if (this.recognitionText && this.recognitionText.trim()) {
      this._sendRecognizedText();
    }
  }

  _sendRecognizedText() {
    var text = this.recognitionText.trim();
    if (text) {
      this.chat.sendText(text, true);
    }
  }

  // Mood-based TTS: strip parenthetical content, adjust tone
  speakWithMood(text) {
    var settings = Storage.getSettings();
    if (!this.speakerOn && !settings.autoTts) return;

    // Extract mood hints from parentheses and strip them for speech
    var speechText = text;
    var mood = 'neutral';
    var moodMatch = text.match(/[（(]([^）)]*)[）)]/);
    if (moodMatch) {
      var hint = moodMatch[1];
      if (hint.includes('笑') || hint.includes('哈哈') || hint.includes('嘻嘻')) mood = 'happy';
      else if (hint.includes('温柔') || hint.includes('轻声')) mood = 'gentle';
      else if (hint.includes('调皮') || hint.includes('坏笑')) mood = 'playful';
      else if (hint.includes('低') || hint.includes('耳语') || hint.includes('悄悄')) mood = 'whisper';
      else if (hint.includes('叹气') || hint.includes('无奈')) mood = 'sigh';
      else if (hint.includes('撒') || hint.includes('娇')) mood = 'cute';
      // Remove all parenthetical content from speech text
      speechText = text.replace(/[（(][^）)]*[）)]/g, '').trim();
    }

    if (!speechText) speechText = text;

    // Adjust TTS parameters based on mood
    var ttsSettings = Object.assign({}, settings);
    switch (mood) {
      case 'happy':
        ttsSettings.ttsRate = Math.min((settings.ttsRate || 1.0) * 1.2, 2.0);
        ttsSettings.ttsPitch = Math.min((settings.ttsPitch || 1.0) * 1.15, 2.0);
        break;
      case 'gentle':
        ttsSettings.ttsRate = Math.max((settings.ttsRate || 1.0) * 0.85, 0.5);
        ttsSettings.ttsPitch = (settings.ttsPitch || 1.0);
        break;
      case 'playful':
        ttsSettings.ttsRate = Math.min((settings.ttsRate || 1.0) * 1.1, 2.0);
        ttsSettings.ttsPitch = Math.min((settings.ttsPitch || 1.0) * 1.2, 2.0);
        break;
      case 'whisper':
        ttsSettings.ttsRate = Math.max((settings.ttsRate || 1.0) * 0.7, 0.5);
        ttsSettings.ttsPitch = Math.max((settings.ttsPitch || 1.0) * 0.8, 0.5);
        break;
      case 'sigh':
        ttsSettings.ttsRate = Math.max((settings.ttsRate || 1.0) * 0.75, 0.5);
        ttsSettings.ttsPitch = Math.max((settings.ttsPitch || 1.0) * 0.85, 0.5);
        break;
      case 'cute':
        ttsSettings.ttsRate = Math.min((settings.ttsRate || 1.0) * 1.15, 2.0);
        ttsSettings.ttsPitch = Math.min((settings.ttsPitch || 1.0) * 1.3, 2.0);
        break;
    }
    this.synthesizer.speak(speechText, settings.sttLang || 'zh-CN', ttsSettings);
  }

  speak(text) {
    this.speakWithMood(text);
  }

  stopSpeaking() {
    this.synthesizer.stop();
  }

  get isSpeaking() {
    return this.synthesizer.isSpeaking;
  }

  populateVoiceSelect(selectEl) {
    var synth = window.speechSynthesis;
    if (!synth) return;
    var voices = synth.getVoices();
    if (!voices || !selectEl) return;
    selectEl.innerHTML = "";

    var defaultOpt = document.createElement("option");
    defaultOpt.value = "";
    defaultOpt.textContent = "默认语音";
    selectEl.appendChild(defaultOpt);

    var chineseVoices = voices.filter(function(v) { return v.lang.startsWith("zh"); });
    var otherVoices = voices.filter(function(v) { return !v.lang.startsWith("zh"); });

    function addVoices(arr) {
      arr.forEach(function(v) {
        var opt = document.createElement("option");
        opt.value = v.name;
        opt.textContent = v.name + " (" + v.lang + ")";
        selectEl.appendChild(opt);
      });
    }

    addVoices(chineseVoices);
    addVoices(otherVoices);
  }
}

