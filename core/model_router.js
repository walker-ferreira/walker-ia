/**
 * Roteador Multimodelos e Modos de Inteligência do WALKER IA 10.1.
 * Classifica modelos por especialidade e seleciona automaticamente o melhor
 * provedor/modelo disponível de acordo com o modo e o tipo de tarefa.
 */

export const INTELLIGENCE_MODES = {
  AUTO: {
    id: 'AUTO',
    label: 'AUTO (Inteligência Adaptativa)',
    description: 'Seleciona automaticamente o melhor modo e modelo conforme a complexidade da tarefa.',
    temperature: 0.25
  },
  FAST: {
    id: 'FAST',
    label: 'FAST (Respostas Rápidas)',
    description: 'Baixa latência para respostas rápidas e tarefas diretas.',
    temperature: 0.2
  },
  SMART: {
    id: 'SMART',
    label: 'SMART (Equilíbrio)',
    description: 'Equilíbrio ideal entre velocidade, custo de tokens e qualidade técnica.',
    temperature: 0.25
  },
  PRO: {
    id: 'PRO',
    label: 'PRO (Programação Avançada)',
    description: 'Focado em engenharia de software, arquitetura e código complexo.',
    temperature: 0.15
  },
  ULTRA: {
    id: 'ULTRA',
    label: 'ULTRA (Raciocínio Profundo)',
    description: 'Raciocínio lógico aprofundado, auditoria crítica e revisão técnica.',
    temperature: 0.1
  },
  AUTONOMOUS: {
    id: 'AUTONOMOUS',
    label: 'AUTONOMOUS (Multi-Etapas)',
    description: 'Planejamento e execução autônoma completa de projetos com checkpoints.',
    temperature: 0.2
  },
  GAME_DEV: {
    id: 'GAME_DEV',
    label: 'GAME DEV (Roblox / Luau / Engines)',
    description: 'Especializado em Roblox, Luau, Rojo, Open Cloud, sistemas de combate, NPCs e otimização.',
    temperature: 0.2
  },
  MULTI_AGENT: {
    id: 'MULTI_AGENT',
    label: 'MULTI-AGENT (Colaboração Paralela)',
    description: 'Coordena múltiplos modelos simultaneamente em sub-tarefas independentes.',
    temperature: 0.2
  },
  AUTOFREE: {
    id: 'AUTOFREE',
    label: 'AUTO FREE (Só Provedores Gratuitos)',
    description: 'Usa apenas provedores gratuitos/local, alternando automaticamente em 429/erro. Sem custo.',
    temperature: 0.2
  }
};

export const MODEL_CATALOG = [
  // OpenAI
  { id: 'gpt-5.4', provider: 'openai', label: 'GPT-5.4 (OpenAI)', specialties: ['code', 'reasoning', 'planning', 'security', 'gamedev', 'ui', 'research'], speedTier: 'medium', qualityTier: 'ultra' },
  { id: 'gpt-5.4-mini', provider: 'openai', label: 'GPT-5.4 Mini (OpenAI)', specialties: ['fast', 'code', 'research', 'ui'], speedTier: 'fast', qualityTier: 'high' },
  { id: 'gpt-5.4-nano', provider: 'openai', label: 'GPT-5.4 Nano (OpenAI)', specialties: ['fast', 'research'], speedTier: 'fast', qualityTier: 'medium' },
  { id: 'gpt-4.1', provider: 'openai', label: 'GPT-4.1 (OpenAI)', specialties: ['code', 'reasoning', 'planning'], speedTier: 'medium', qualityTier: 'high' },
  { id: 'gpt-4.1-mini', provider: 'openai', label: 'GPT-4.1 Mini (OpenAI)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'medium' },
  { id: 'gpt-4o', provider: 'openai', label: 'GPT-4o (OpenAI)', specialties: ['code', 'gamedev', 'ui', 'planning', 'security', 'research'], speedTier: 'medium', qualityTier: 'high' },
  { id: 'gpt-4o-mini', provider: 'openai', label: 'GPT-4o Mini (OpenAI)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'medium' },
  { id: 'o3', provider: 'openai', label: 'o3 (OpenAI Reasoning)', specialties: ['reasoning', 'security', 'code', 'planning'], speedTier: 'slow', qualityTier: 'ultra' },
  // Gemini
  { id: 'gemini-flash-latest', provider: 'gemini', label: 'Gemini Flash (Latest)', specialties: ['fast', 'code', 'research', 'ui', 'gamedev'], speedTier: 'fast', qualityTier: 'high' },
  { id: 'gemini-3.8-flash', provider: 'gemini', label: 'Gemini 3.8 Flash', specialties: ['fast', 'code', 'research', 'ui'], speedTier: 'fast', qualityTier: 'high' },
  { id: 'gemini-3.1-pro-preview', provider: 'gemini', label: 'Gemini 3.1 Pro Preview', specialties: ['reasoning', 'code', 'planning', 'security'], speedTier: 'medium', qualityTier: 'ultra' },
  // Anthropic
  { id: 'claude-sonnet-4-6', provider: 'anthropic', label: 'Claude Sonnet 4.6', specialties: ['code', 'ui', 'security', 'reasoning', 'planning'], speedTier: 'medium', qualityTier: 'ultra' },
  { id: 'claude-sonnet-4-5', provider: 'anthropic', label: 'Claude Sonnet 4.5', specialties: ['code', 'ui', 'security', 'reasoning'], speedTier: 'medium', qualityTier: 'high' },
  { id: 'claude-haiku-4-5', provider: 'anthropic', label: 'Claude Haiku 4.5', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'medium' },
  { id: 'claude-opus-4-6', provider: 'anthropic', label: 'Claude Opus 4.6', specialties: ['reasoning', 'security', 'planning'], speedTier: 'slow', qualityTier: 'ultra' },
  // DeepSeek
  { id: 'deepseek-chat', provider: 'deepseek', label: 'DeepSeek Chat (V3)', specialties: ['code', 'reasoning', 'research'], speedTier: 'medium', qualityTier: 'high' },
  { id: 'deepseek-reasoner', provider: 'deepseek', label: 'DeepSeek Reasoner (R1)', specialties: ['reasoning', 'security', 'planning'], speedTier: 'slow', qualityTier: 'ultra' },
  // GLM
  { id: 'glm-4.5', provider: 'glm', label: 'GLM-4.5', specialties: ['code', 'reasoning', 'research'], speedTier: 'medium', qualityTier: 'high' },
  // Groq (free tier)
  { id: 'llama-3.3-70b-versatile', provider: 'groq', label: 'Llama 3.3 70B (Groq)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'high', free: true },
  { id: 'llama-3.1-8b-instant', provider: 'groq', label: 'Llama 3.1 8B (Groq)', specialties: ['fast', 'research'], speedTier: 'fast', qualityTier: 'medium', free: true },
  { id: 'mixtral-8x7b-32768', provider: 'groq', label: 'Mixtral 8x7B (Groq)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'medium', free: true },
  // OpenRouter (free tier)
  { id: 'openrouter/auto', provider: 'openrouter', label: 'OpenRouter Auto', specialties: ['code', 'research', 'fast'], speedTier: 'medium', qualityTier: 'high', free: true },
  // FreeLLM (free)
  { id: 'freellm-default', provider: 'freellm', label: 'FreeLLM Chat', specialties: ['fast', 'research'], speedTier: 'fast', qualityTier: 'medium', free: true },
  // Cerebras (free tier, OpenAI-compatible)
  { id: 'llama-3.3-70b', provider: 'cerebras', label: 'Llama 3.3 70B (Cerebras)', specialties: ['fast', 'code', 'research'], speedTier: 'instant', qualityTier: 'high', free: true },
  // NVIDIA NIM (free tier, OpenAI-compatible)
  { id: 'meta/llama-3.3-70b-instruct', provider: 'nvidia', label: 'Llama 3.3 70B (NVIDIA NIM)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'high', free: true },
  // Ollama (local, free)
  { id: 'llama3.2', provider: 'ollama', label: 'Llama 3.2 (Ollama local)', specialties: ['fast', 'code', 'research'], speedTier: 'fast', qualityTier: 'medium', free: true },
  { id: 'qwen2.5-coder', provider: 'ollama', label: 'Qwen 2.5 Coder (Ollama local)', specialties: ['code', 'gamedev'], speedTier: 'medium', qualityTier: 'high', free: true },
];

export class ModelRouter {
  constructor() {
    // Circuit breaker state per provider
    this.circuitBreakers = new Map();
    this.CIRCUIT_FAILURE_THRESHOLD = 3;
    this.CIRCUIT_RESET_TIMEOUT_MS = 60_000; // 1 minute
  }

  _getCircuitState(provider) {
    if (!this.circuitBreakers.has(provider)) {
      this.circuitBreakers.set(provider, {
        failures: 0,
        state: 'closed', // closed, open, half-open
        lastFailure: 0,
        nextRetry: 0
      });
    }
    return this.circuitBreakers.get(provider);
  }

  _recordSuccess(provider) {
    const state = this._getCircuitState(provider);
    state.failures = 0;
    state.state = 'closed';
  }

  _recordFailure(provider) {
    const state = this._getCircuitState(provider);
    state.failures += 1;
    state.lastFailure = Date.now();
    if (state.failures >= this.CIRCUIT_FAILURE_THRESHOLD) {
      state.state = 'open';
      state.nextRetry = Date.now() + this.CIRCUIT_RESET_TIMEOUT_MS;
    }
  }

  isCircuitOpen(provider) {
    const state = this._getCircuitState(provider);
    if (state.state === 'open') {
      // Check if we should transition to half-open
      if (Date.now() >= state.nextRetry) {
        state.state = 'half-open';
        return false; // Allow one test request
      }
      return true;
    }
    return false;
  }

  isHalfOpen(provider) {
    const state = this._getCircuitState(provider);
    return state.state === 'half-open';
  }

  /**
   * Detecta automaticamente o melhor modo de operação se mode === 'AUTO'.
   * Se o usuário selecionou explicitamente um modo (incluindo AUTOFREE), respeita a escolha.
   */
  resolveMode(requestedMode = 'AUTO', promptText = '') {
    const upper = String(requestedMode || 'AUTO').toUpperCase().replace(/\s+/g, '_');
    // Se o usuário escolheu explicitamente um modo (não AUTO), respeita a escolha
    if (upper !== 'AUTO' && INTELLIGENCE_MODES[upper]) {
      return upper;
    }

    // Apenas para AUTO: detecta por palavras-chave
    const lower = String(promptText || '').toLowerCase();
    if (/\b(roblox|luau|rojo|unity|unreal|godot|blender|npc|invent[aá]rio|combate|mapa|jogo|game)\b/.test(lower)) {
      return 'GAME_DEV';
    }
    if (/\b(multi[- ]?agente|paralelo|simult[aâ]neo|colabora[cç][aã]o)\b/.test(lower)) {
      return 'MULTI_AGENT';
    }
    if (/\b(auditoria|seguran[cç]a|vulnerabilidade|arquitetura|otimiza[cç][aã]o profunda|refator)\b/.test(lower)) {
      return 'ULTRA';
    }
    if (/\b(crie|implemente|desenvolva|corrija|publique|github|pipeline|projeto completo)\b/.test(lower)) {
      return 'AUTONOMOUS';
    }
    if (/\b(c[oó]digo|fun[cç][aã]o|script|api|backend|frontend|bug)\b/.test(lower)) {
      return 'PRO';
    }
    if (lower.length < 80) {
      return 'FAST';
    }
    return 'SMART';
  }

  /**
   * Infere a especialidade técnica necessária para uma tarefa.
   */
  inferSpecialty(mode, taskHint = '') {
    const lower = String(taskHint || '').toLowerCase();
    if (/\b(imagem|textura|sprite|ícone|logo|arte)\b/.test(lower)) return 'image';
    if (/\b(seguran[cç]a|audit|vulnerab|review)\b/.test(lower)) return 'security';
    if (/\b(ui|interface|html|css|layout|tela|painel)\b/.test(lower)) return 'ui';
    if (/\b(plano|estrat[eé]gia|etapas|planej)\b/.test(lower)) return 'planning';
    if (/\b(pesquis|analis|compar|investigar)\b/.test(lower)) return 'research';

    switch (mode) {
      case 'FAST': return 'fast';
      case 'PRO': return 'code';
      case 'ULTRA': return 'reasoning';
      case 'GAME_DEV': return 'gamedev';
      case 'AUTONOMOUS': return 'planning';
      case 'MULTI_AGENT': return 'code';
      default: return 'code';
    }
  }

  /**
   * Retorna lista ordenada de modelos compatíveis disponíveis (para fallback automático).
   */
  selectCandidates({ mode = 'AUTO', taskHint = '', preferredModel = 'auto', providerStatus = {} }) {
    const resolvedMode = this.resolveMode(mode, taskHint);
    const specialty = this.inferSpecialty(resolvedMode, taskHint);

    const isConfigured = (provider) => {
      if (provider === 'local') return false;
      return Boolean(providerStatus?.[provider]?.configured);
    };

    const isAvailable = (provider) => {
      const status = providerStatus?.[provider];
      if (!status) return false;
      // Se available === null ou undefined, o health check ainda não rodou; considerar como potencialmente disponível
      // Se available === false, falhou explicitamente no health check
      // Se limited, desativado temporariamente
      // Também verifica circuit breaker do model_router
      if (this.isCircuitOpen(provider)) return false;
      return (status.available === true || status.available === null || status.available === undefined) && !status.limited;
    };

    const available = MODEL_CATALOG.filter(m => isConfigured(m.provider) && isAvailable(m.provider));

    // AUTO FREE: só provedores gratuitos/local, priorizados
    if (resolvedMode === 'AUTOFREE') {
      const freeOnly = available.filter(m => m.free === true);
      const fallbacks = freeOnly.filter(m => m.id !== preferredModel);
      if (preferredModel && preferredModel !== 'auto') {
        const exact = freeOnly.find(m => m.id === preferredModel);
        if (exact) return { resolvedMode, specialty, candidates: [exact, ...fallbacks.filter(m => m.id !== exact.id)] };
      }
      // Prioriza provedores com menor latência conhecida (instant > fast > medium)
      const speedRank = { instant: 4, fast: 3, medium: 2, slow: 1 };
      const sorted = freeOnly.sort((a, b) => (speedRank[b.speedTier] || 0) - (speedRank[a.speedTier] || 0));
      return { resolvedMode, specialty, candidates: sorted };
    }

    // Se o usuário escolheu um modelo específico manualmente e ele está disponível, priorizá-lo
    if (preferredModel && preferredModel !== 'auto') {
      const exact = available.find(m => m.id === preferredModel);
      if (exact) {
        const fallbacks = available.filter(m => m.id !== exact.id);
        return {
          resolvedMode,
          specialty,
          candidates: [exact, ...fallbacks]
        };
      }
    }

    const qualityScore = { ultra: 4, high: 3, medium: 2, baseline: 1 };
    const speedScore = { instant: 4, fast: 3, medium: 2, slow: 1 };

    const scored = available.map(m => {
      let score = 0;
      if (m.specialties.includes(specialty)) score += 10;
      if (resolvedMode === 'FAST') {
        score += (speedScore[m.speedTier] || 0) * 3;
      } else if (resolvedMode === 'ULTRA' || resolvedMode === 'PRO') {
        score += (qualityScore[m.qualityTier] || 0) * 3;
      } else {
        score += (qualityScore[m.qualityTier] || 0) * 2 + (speedScore[m.speedTier] || 0);
      }
      // Bonus for free models in AUTO mode
      if (resolvedMode === 'AUTO' && m.free === true) score += 5;
      return { ...m, score };
    }).sort((a, b) => b.score - a.score);

    return {
      resolvedMode,
      specialty,
      candidates: scored
    };
  }

  /**
   * Gets the best available model for a given mode/task, considering provider health.
   */
  getBestModel({ mode = 'AUTO', taskHint = '', preferredModel = 'auto', providerStatus = {} }) {
    const { candidates } = this.selectCandidates({ mode, taskHint, preferredModel, providerStatus });
    return candidates[0] || null;
  }

  /**
   * Gets all available models grouped by provider.
   */
  getAvailableModels(providerStatus = {}) {
    const result = {};
    for (const m of MODEL_CATALOG) {
      const status = providerStatus?.[m.provider];
      if (status?.configured && status?.available) {
        if (!result[m.provider]) result[m.provider] = [];
        result[m.provider].push({
          id: m.id,
          label: m.label,
          specialties: m.specialties,
          speedTier: m.speedTier,
          qualityTier: m.qualityTier,
          free: m.free === true
        });
      }
    }
    return result;
  }

  getModes() {
    return Object.values(INTELLIGENCE_MODES);
  }

  getCatalog(providerStatus = {}) {
    return MODEL_CATALOG.map(m => ({
      ...m,
      available: m.provider === 'local' ? true : Boolean(providerStatus?.[m.provider]?.configured && providerStatus?.[m.provider]?.available)
    }));
  }
}

export const modelRouter = new ModelRouter();