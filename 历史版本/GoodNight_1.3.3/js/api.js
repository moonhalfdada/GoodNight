/**
 * api.js — AI API 调用 + 语音合成/识别
 * ======================================
 * 依赖: storage.js (通过 Storage.getSettings() 读取配置)
 * 被依赖: memory.js, character.js, chat.js, voice.js
 *
 * 类:
 *   AiApi              — OpenAI / Anthropic / DeepSeek API 调用 (流式响应)
 *   SpeechRecognizer   — Web Speech API 语音识别
 *   SpeechSynthesizer  — TTS 合成 (系统语音 / OpenAI TTS / DeepSeek TTS)
 *
 * 关键方法:
 *   F2: sendMessage() / _callOpenAI / _callAnthropic / _readStream
 *   F5: synthesizeSpeech()
 *   F5: SpeechSynthesizer.speak() / stop()
 *
 * 约束:
 *   DeepSeek 强制使用 https://api.deepseek.com (忽略用户设置的 apiUrl)
 *   AiApi.sendMessage() 的 provider 路由包含 fallback 逻辑 (按 model 名猜测)
 */
class AiApi {
  constructor() {
    this.controller = null;
  }

  async sendMessage(messages, settings, onStream, maxTokens) {
    if (!maxTokens && settings._maxTokens) maxTokens = settings._maxTokens;
    this.controller = new AbortController();
    const { provider, apiKey, model, apiUrl } = settings;

    if (!apiKey) {
      throw new Error('请先在设置中填写 API Key');
    }

    if (provider === 'openai') {
      return this._callOpenAI(messages, apiKey, model, apiUrl, onStream, maxTokens);
    } else if (provider === 'anthropic') {
      return this._callAnthropic(messages, apiKey, model, apiUrl, onStream, maxTokens);
    } else if (provider === 'deepseek' || provider?.toLowerCase() === 'deepseek') {
      // Always use DeepSeek's official endpoint regardless of apiUrl setting
      return this._callOpenAI(messages, apiKey, model, 'https://api.deepseek.com', onStream, maxTokens);
    }
    // Fallback: if model name suggests DeepSeek, use DeepSeek endpoint
    if (model?.toLowerCase().includes('deepseek')) {
      return this._callOpenAI(messages, apiKey, model, 'https://api.deepseek.com', onStream, maxTokens);
    }
    // Fallback: if model name suggests Anthropic, use Anthropic
    if (model?.toLowerCase().includes('claude')) {
      return this._callAnthropic(messages, apiKey, model, apiUrl, onStream, maxTokens);
    }
    throw new Error('不支持的 API 提供商');
  }

  abort() {
    if (this.controller) {
      this.controller.abort();
      this.controller = null;
    }
  }

  async _callOpenAI(messages, apiKey, model, apiUrl, onStream, maxTokens) {
    const baseUrl = apiUrl || 'https://api.openai.com/v1';
    const url = `${baseUrl.replace(/\/$/, '')}/chat/completions`;

    const body = {
      model: model || 'gpt-4o',
      // Note: default model used only when model is empty
      messages: messages,
      stream: true,
      temperature: 0.8,
      max_tokens: maxTokens || 1024,
    };

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify(body),
      signal: this.controller.signal,
    });

    if (!response.ok) {
      let errMsg = `API 请求失败 (${response.status})`;
      try {
        const err = await response.json();
        errMsg = err.error?.message || errMsg;
      } catch {}
      throw new Error(errMsg);
    }

    return this._readStream(response, onStream);
  }

  async _callAnthropic(messages, apiKey, model, apiUrl, onStream, maxTokens) {
    const baseUrl = apiUrl || 'https://api.anthropic.com/v1';
    const url = `${baseUrl.replace(/\/$/, '')}/messages`;

    const systemMsg = messages.find(m => m.role === 'system');
    const chatMessages = messages.filter(m => m.role !== 'system');

    const body = {
      model: model || 'claude-3-haiku-20240307',
      messages: chatMessages,
      max_tokens: maxTokens || 1024,
      stream: true,
    };

    if (systemMsg) {
      body.system = systemMsg.content;
    }

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(body),
      signal: this.controller.signal,
    });

    if (!response.ok) {
      let errMsg = `API 请求失败 (${response.status})`;
      try {
        const err = await response.json();
        errMsg = err.error?.message || errMsg;
      } catch {}
      throw new Error(errMsg);
    }

    return this._readStream(response, onStream, 'anthropic');
  }

  async _readStream(response, onStream, type = 'openai') {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let fullContent = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const data = trimmed.slice(6);
          if (data === '[DONE]') continue;

          try {
            const parsed = JSON.parse(data);
            let content = '';

            if (type === 'anthropic') {
              if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                content = parsed.delta.text;
              }
            } else {
              content = parsed.choices?.[0]?.delta?.content || '';
            }

            if (content) {
              fullContent += content;
              onStream(fullContent);
            }
          } catch {}
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') throw err;
      throw err;
    } finally {
      reader.releaseLock();
    }

    return fullContent;
  }

  // TTS via AI API (OpenAI / DeepSeek compatible)
  async synthesizeSpeech(text, settings) {
    const ttsProvider = settings.ttsProvider || 'system';
    if (ttsProvider !== 'openai-tts' && ttsProvider !== 'deepseek-tts') {
      throw new Error('not-ai-tts');
    }

    const apiKey = settings.ttsApiKey || settings.apiKey;
    if (!apiKey) throw new Error('TTS 需要 API Key');

    let baseUrl, model;
    if (ttsProvider === 'openai-tts') {
      baseUrl = 'https://api.openai.com/v1';
      model = 'tts-1';
    } else {
      baseUrl = settings.ttsApiUrl || 'https://api.deepseek.com/v1';
      model = 'deepseek-tts';
    }

    const voice = settings.ttsVoice || 'alloy';

    const response = await fetch(`${baseUrl}/audio/speech`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: model,
        input: text,
        voice: voice,
        response_format: 'mp3',
        speed: settings.ttsRate || 1.0,
      }),
    });

    if (!response.ok) {
      const err = await response.text().catch(() => '');
      throw new Error(`TTS 请求失败: ${err}`);
    }

    return response.blob();
  }
}

// simple STT via Web Speech API
class SpeechRecognizer {
  constructor() {
    this.recognition = null;
    this.isListening = false;
  }

  start(lang = 'zh-CN') {
    return new Promise((resolve, reject) => {
      const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!SpeechRecognition) {
        reject(new Error('该浏览器不支持语音识别'));
        return;
      }

      this.recognition = new SpeechRecognition();
      this.recognition.lang = lang;
      this.recognition.continuous = false;
      this.recognition.interimResults = false;
      this.recognition.maxAlternatives = 1;

      this.recognition.onresult = (event) => {
        const text = event.results[0][0].transcript;
        resolve(text);
      };

      this.recognition.onerror = (event) => {
        reject(new Error(`语音识别错误: ${event.error}`));
      };

      this.recognition.onend = () => {
        this.isListening = false;
      };

      this.isListening = true;
      this.recognition.start();
    });
  }

  stop() {
    if (this.recognition) {
      try { this.recognition.stop(); } catch {}
      this.isListening = false;
    }
  }
}

// TTS via Web Speech API
class SpeechSynthesizer {
  constructor() {
    this.synth = window.speechSynthesis;
    this.currentUtterance = null;
    this.audioContext = null;
    this.audioPlayer = null;
  }

  speak(text, lang = 'zh-CN', settings = {}, onEnd) {
    const provider = settings.ttsProvider || 'system';

    if (provider === 'openai-tts' || provider === 'deepseek-tts') {
      return this._speakAi(text, settings, onEnd);
    }
    return this._speakSystem(text, lang, settings, onEnd);
  }

  _speakSystem(text, lang, settings, onEnd) {
    this.stop();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;

    utterance.rate = settings.ttsRate || 1.0;
    utterance.pitch = settings.ttsPitch || 1.0;

    // try to match the selected voice
    if (settings.ttsVoice) {
      const voices = this.synth.getVoices();
      const match = voices.find(v => v.name === settings.ttsVoice || v.voiceURI === settings.ttsVoice);
      if (match) utterance.voice = match;
    }

    utterance.onend = () => {
      this.currentUtterance = null;
      if (onEnd) onEnd();
    };

    utterance.onerror = () => {
      this.currentUtterance = null;
    };

    this.currentUtterance = utterance;
    this.synth.speak(utterance);
  }

  async _speakAi(text, settings, onEnd) {
    this.stop();
    try {
      const ai = new AiApi();
      const blob = await ai.synthesizeSpeech(text, settings);
      const url = URL.createObjectURL(blob);

      if (this.audioPlayer) {
        this.audioPlayer.pause();
        URL.revokeObjectURL(this.audioPlayer.dataset.url || '');
      }

      const audio = new Audio(url);
      audio.dataset.url = url;
      this.audioPlayer = audio;

      audio.onended = () => {
        URL.revokeObjectURL(url);
        this.currentUtterance = null;
        if (onEnd) onEnd();
      };

      audio.onerror = () => {
        this.currentUtterance = null;
      };

      this.currentUtterance = audio;
      await audio.play();
    } catch (err) {
      if (err.message === 'not-ai-tts') {
        // fall back to system TTS
        return this._speakSystem(text, 'zh-CN', settings, onEnd);
      }
      console.warn('AI TTS failed:', err);
    }
  }

  stop() {
    if (this.synth.speaking) {
      this.synth.cancel();
    }
    if (this.audioPlayer) {
      this.audioPlayer.pause();
      if (this.audioPlayer.dataset.url) {
        URL.revokeObjectURL(this.audioPlayer.dataset.url);
      }
      this.audioPlayer = null;
    }
    this.currentUtterance = null;
  }

  get isSpeaking() {
    return this.synth.speaking || (this.audioPlayer && !this.audioPlayer.paused);
  }
}







