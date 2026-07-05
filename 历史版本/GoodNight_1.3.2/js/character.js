/**
 * character.js — AI 角色生成
 * ============================
 * 依赖: storage.js (Storage.getCharacters/saveCharacters), api.js (AiApi)
 * 被依赖: app.js (App._bindCharImport / _renderCharacters)
 *
 * 类:
 *   CharacterGenerator — 根据文本描述生成完整角色设定
 *
 * 关键方法:
 *   F3: generateFromDescription (AI 调用 + JSON 解析)
 *   F3: applyToSettings (将角色写入 Storage)
 *   F3: getAll / save / delete
 *
 * 约束:
 *   生成时使用 _maxTokens: 2048 (角色描述可能较长)
 *   JSON 解析前会去除 ```json 包裹标记
 */
class CharacterGenerator {
  constructor() {
    this.characters = Storage.getCharacters();
  }

  getAll() { return this.characters; }

  save(char) {
    char.id = char.id || (Date.now() + "_" + Math.random().toString(36).slice(2, 8));
    var idx = this.characters.findIndex(function(c) { return c.id === char.id; });
    if (idx !== -1) {
      this.characters[idx] = char;
    } else {
      this.characters.push(char);
    }
    Storage.saveCharacters(this.characters);
    return char;
  }

  delete(id) {
    this.characters = this.characters.filter(function(c) { return c.id !== id; });
    Storage.saveCharacters(this.characters);
  }

  async generateFromDescription(description, settings) {
    var apiKey = settings.apiKey;
    if (!apiKey) throw new Error("请先填写 API Key");

    var prompt = {
      role: "system",
      content: "你是一个专业角色设计师。根据用户提供的角色描述，仔细提取信息，生成一个完整的虚拟恋人角色设定。"
        + "请严格按照以下JSON格式返回，每个字段都要尽力填充完整，不要遗漏。如果描述中缺少某字段信息，根据上下文合理推断：\n"
        + "- name: 角色名（必填。如果用户描述中提到了角色名，使用它；否则根据描述起一个合适的中文名）\n"
        + "- personality: 性格特点（必填。综合描述中的性格、对话风格等信息，用2-3句话概括）\n"
        + "- backstory: 背景故事（必填。从描述中提取角色的身份、经历，1-3句话）\n"
        + "- appearance: 外貌描述（必填。提取外貌特征，1-2句话）\n"
        + "- likes: 喜欢的事物（从描述中提取，如果没有则合理推断）\n"
        + "- dislikes: 不喜欢的事物（从描述中提取，如果没有则合理推断）\n"
        + "- occupation: 职业（从描述中提取）\n"
        + "- communicationStyle: 沟通风格（必填。根据描述中的对话风格、语气等来概括，如：温柔体贴、活泼调皮、知性优雅、高冷傲娇、软萌可爱等，可多个组合）\n"
        + "- voiceDesc: 声线描述（必填。根据角色性格、外貌推断适合的声线特点，如：轻柔甜美、慵懒低柔、清亮活泼、成熟磁性等）\n"
        + "- relationship: 与用户的关系（从描述中提取当前关系状态，如：已确立恋人关系、青梅竹马、暗恋等）\n"
        + "仔细阅读用户的描述，提取所有可用信息填入对应字段。只返回JSON，不要有其他文字。确保JSON格式正确、完整。"
    };

    var userMsg = { role: "user", content: description };

    // Use higher max_tokens for character generation (response can be large)
    var genSettings = Object.assign({}, settings, { _maxTokens: 2048 });
    var ai = new AiApi();
    var result = "";
    await ai.sendMessage([prompt, userMsg], genSettings, function(s) { result = s; });

    var clean = result.replace(/```json\s*/g, "").replace(/```\s*/g, "").trim();
    // Try to extract JSON from the response if it's wrapped in other text
    var jsonMatch = clean.match(/\{[\s\S]*\}/);
    if (jsonMatch) clean = jsonMatch[0];
    var charData = JSON.parse(clean);
    // Ensure required fields have defaults
    charData.name = charData.name || "未知角色";
    charData.personality = charData.personality || "";
    charData.backstory = charData.backstory || "";
    charData.appearance = charData.appearance || "";
    charData.likes = charData.likes || "";
    charData.dislikes = charData.dislikes || "";
    charData.occupation = charData.occupation || "";
    charData.communicationStyle = charData.communicationStyle || "温柔体贴";
    charData.voiceDesc = charData.voiceDesc || "";
    if (!charData.relationship) charData.relationship = "虚拟恋人";

    // add metadata
    charData.id = Date.now() + "_" + Math.random().toString(36).slice(2, 8);
    charData.source = description.slice(0, 200);
    charData.created = Date.now();
    charData.avatarData = "";

    this.characters.push(charData);
    Storage.saveCharacters(this.characters);
    return charData;
  }

  applyToSettings(char) {
    var s = Storage.getSettings();
    s.name = char.name || s.name;
    s.personality = char.personality || s.personality;
    s.backstory = char.backstory || s.backstory;
    s.appearance = char.appearance || s.appearance;
    s.likes = char.likes || s.likes;
    s.dislikes = char.dislikes || s.dislikes;
    s.occupation = char.occupation || s.occupation;
    s.communicationStyle = char.communicationStyle || s.communicationStyle;
    s.relationship = char.relationship || s.relationship;
    if (char.avatarData) s.avatarData = char.avatarData;
    if (char.voiceDesc) {
      s.voiceDesc = char.voiceDesc;
    }
    Storage.saveSettings(s);
    return s;
  }
}

