/* ==========================================================================
   Cliente Multi-Proveedor IA (OpenRouter + Google Gemini API directa)
   IMPORTANTE: En producción, mover las llamadas a un backend (/api/chat)
   para NO exponer las API keys en el navegador.
   ========================================================================== */

window.EG_OPENROUTER = (function () {
  const STORE_KEY = "eg_openrouter_v1";
  const OR_API_URL = "https://openrouter.ai/api/v1/chat/completions";
  const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("eg_ai_config") : null;

  const CURATED_MODELS = [
    /* Modelos gratuitos ($0) para pruebas sin créditos */
    { id: "openrouter/free", label: "GRATIS · Auto Router (elige modelo libre disponible)" },
    { id: "google/gemma-4-31b-it:free", label: "GRATIS · Google Gemma 4 31B (recomendado español)" },
    { id: "google/gemma-4-26b-a4b-it:free", label: "GRATIS · Google Gemma 4 26B A4B" },
    { id: "z-ai/glm-5.3:free", label: "GRATIS · Z.ai GLM 5.3 (1M contexto)" },
    { id: "nvidia/nemotron-3-ultra-550b-a55b:free", label: "GRATIS · NVIDIA Nemotron 3 Ultra 550B" },
    { id: "nvidia/nemotron-3.5-lightning:free", label: "GRATIS · NVIDIA Nemotron 3.5 Lightning (rápido)" },
    { id: "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free", label: "GRATIS · NVIDIA Nemotron 3 Nano Reasoning" },
    /* Modelos de pago (requieren créditos en OpenRouter) */
    { id: "openai/gpt-5-mini", label: "PAGO · GPT-5 Mini ($0.25/$2)" },
    { id: "openai/gpt-5", label: "PAGO · GPT-5 ($1.25/$10)" },
    { id: "anthropic/claude-sonnet-4.6", label: "PAGO · Claude Sonnet 4.6 ($3/$15)" },
    { id: "anthropic/claude-haiku-4.5", label: "PAGO · Claude Haiku 4.5 ($1/$5)" },
    { id: "anthropic/claude-opus-4.6", label: "PAGO · Claude Opus 4.6 ($5/$25)" },
    { id: "google/gemini-3.8-flash", label: "PAGO · Gemini 3.8 Flash ($0.83/$4.13)" },
    { id: "deepseek/deepseek-chat", label: "PAGO · DeepSeek Chat ($0.26/$1.03)" },
    { id: "openai/gpt-4.1-mini", label: "PAGO · GPT-4.1 Mini ($0.40/$1.60)" },
    { id: "openai/gpt-4.1", label: "PAGO · GPT-4.1 ($2/$8)" }
  ];

  const GEMINI_MODELS = [
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash · Recomendado (rápido + capaz)" },
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite · Ultra rápido" },
    { id: "gemini-helium", label: "Gemini Helium · Ligero general" },
    { id: "gemini-4-hydrogen", label: "Gemini 4 Hydrogen · Balanceado" },
    { id: "gemini-4-neon", label: "Gemini 4 Neon · Razonamiento avanzado" },
    { id: "gemini-4-carbon", label: "Gemini 4 Carbon · Máxima inteligencia" }
  ];

  const DEFAULT_CONFIG = {
    provider: "openrouter", // "openrouter" | "gemini"
    enabled: false,
    apiKey: "",
    geminiApiKey: "",
    model: "openrouter/free",
    geminiModel: "gemini-3.8-flash",
    customModel: "",
    temperature: 0.2
  };

  function getConfig() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_CONFIG, ...parsed };
    } catch (_) {
      return { ...DEFAULT_CONFIG };
    }
  }

  function saveConfig(partial) {
    const next = { ...getConfig(), ...partial };
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(next));
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("eg:openrouter-changed", { detail: next }));
    if (syncChannel) {
      try {
        syncChannel.postMessage(next);
      } catch (_) {}
    }
    return next;
  }

  if (syncChannel) {
    syncChannel.onmessage = (e) => {
      window.dispatchEvent(new CustomEvent("eg:openrouter-changed", { detail: e.data }));
    };
  }

  let serverStatus = {
    checked: false,
    serverReady: false,
    provider: "none",
    providerLabel: "RAG Local",
    model: null,
    hasGemini: false,
    hasOpenRouter: false
  };

  /* Detecta automáticamente si corre sobre Netlify Functions (/api/status) */
  async function checkServerStatus() {
    if (window.location.protocol === "file:") {
      serverStatus.checked = true;
      return serverStatus;
    }
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (!res.ok) throw new Error("no backend");
      const ct = res.headers.get("content-type") || "";
      if (!ct.includes("application/json")) throw new Error("not json");
      const data = await res.json();
      serverStatus = { checked: true, ...data };
      window.dispatchEvent(new CustomEvent("eg:openrouter-changed", { detail: { serverStatus } }));
    } catch (_) {
      serverStatus.checked = true;
      serverStatus.serverReady = false;
    }
    return serverStatus;
  }

  function isServerReady() {
    return Boolean(serverStatus.serverReady);
  }

  function getServerStatus() {
    return { ...serverStatus };
  }

  function getActiveProvider(cfg) {
    const c = cfg || getConfig();
    if (c.provider === "gemini" || c.provider === "openrouter") {
      if (isServerReady()) {
        if (c.provider === "gemini" && !serverStatus.hasGemini && serverStatus.hasOpenRouter) return "openrouter";
        if (c.provider === "openrouter" && !serverStatus.hasOpenRouter && serverStatus.hasGemini) return "gemini";
      }
      return c.provider;
    }
    if (isServerReady() && (serverStatus.provider === "gemini" || serverStatus.provider === "openrouter")) {
      return serverStatus.provider;
    }
    return "openrouter";
  }

  function getActiveProviderLabel(cfg) {
    return getActiveProvider(cfg) === "gemini" ? "Gemini API" : "OpenRouter";
  }

  function getModelsForProvider(provider) {
    return provider === "gemini" ? GEMINI_MODELS : CURATED_MODELS;
  }

  function getActiveModel(cfg) {
    const c = cfg || getConfig();
    if ((c.customModel || "").trim()) return c.customModel.trim();
    const prov = getActiveProvider(c);
    if (isServerReady() && prov === serverStatus.provider && serverStatus.model && !c.userPickedModel) {
      return serverStatus.model;
    }
    return prov === "gemini"
      ? c.geminiModel || DEFAULT_CONFIG.geminiModel
      : c.model || DEFAULT_CONFIG.model;
  }

  function getActiveApiKey(cfg) {
    const c = cfg || getConfig();
    const raw = getActiveProvider(c) === "gemini" ? c.geminiApiKey : c.apiKey;
    return (raw || "").trim();
  }

  function isReady() {
    if (isServerReady()) return true;
    const c = getConfig();
    return Boolean(c.enabled && getActiveApiKey(c).length > 8);
  }

  function buildSystemPrompt({ audience, mode, project, citations, attachedFiles }) {
    const sourcesBlock = (citations || [])
      .map(
        (c, i) =>
          `[${i + 1}] ${c.source} (${c.ref}) | ${c.origin} · ${c.date}\nExtracto: ${c.excerpt}\nURL: ${c.url}`
      )
      .join("\n\n");

    const modeInstruction =
      mode === "redaccion"
        ? "Redacta un borrador jurídico formal chileno estructurado (EN LO PRINCIPAL, OTROSÍES, hechos, fundamentos de derecho y POR TANTO)."
        : mode === "rapido"
          ? "Entrega una respuesta directa, concisa y accionable con foco en plazos y normas clave."
          : "Entrega un análisis jurídico profundo y estructurado con fundamentos normativos, jurisprudencia y pasos recomendados.";

    const audienceInstruction =
      audience === "public"
        ? "Hablas con un cliente público en Chile: explica en lenguaje claro y cercano, sin perder precisión legal, y recuerda que esta orientación no reemplaza asesoría de un abogado."
        : "Hablas con un abogado litigante en Chile (Workspace Admin): usa terminología técnica precisa, estructura procesal y enfoque práctico.";

    const projectBlock =
      project && audience === "admin"
        ? `\nContexto de la causa/proyecto activo:\n- Nombre: ${project.name}\n- Tribunal: ${project.court || "Por definir"}\n- Instrucciones del abogado: ${project.instructions || "Ninguna"}`
        : "";

    const filesBlock =
      attachedFiles && attachedFiles.length
        ? `\nArchivos referenciados por el usuario (solo metadata en prototipo local): ${attachedFiles.map((f) => f.name).join(", ")}.`
        : "";

    return `Eres el asistente jurídico de Eva Gallegos Abogados (Chile).
${audienceInstruction}
${modeInstruction}

Reglas estrictas de citas (RAG):
- Usa prioritariamente las fuentes oficiales entregadas abajo y cita inline usando [1], [2] o [3] según corresponda.
- No inventes números de artículo, roles de sentencia ni fechas que no estén confirmados en las fuentes o en normativa chilena conocida.
- Responde en español de Chile y usa Markdown limpio (### subtítulos, **negritas**, listas con -).
${projectBlock}${filesBlock}

Fuentes oficiales recuperadas para esta consulta:
${sourcesBlock || "Sin extractos previos."}`;
  }

  /* Verifica la API key del proveedor seleccionado */
  async function testConnection(apiKeyOverride, providerOverride) {
    const provider = providerOverride || getActiveProvider();
    const key = (apiKeyOverride !== undefined ? apiKeyOverride : getActiveApiKey()).trim();
    if (!key) {
      throw new Error(
        provider === "gemini"
          ? "Ingresa tu API key de Google Gemini (AI Studio) primero."
          : "Ingresa tu API key de OpenRouter primero."
      );
    }

    if (provider === "gemini") {
      const res = await fetch(`${GEMINI_BASE_URL}/models?pageSize=100`, {
        method: "GET",
        headers: {
          "x-goog-api-key": key
        }
      });

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Gemini respondió HTTP ${res.status}: ${txt.slice(0, 140) || "key inválida o sin acceso"}`);
      }

      const json = await res.json();
      const models = (json.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""));
      return {
        label: `Gemini API válida (${models.length} modelos disponibles)`,
        usage: null,
        models
      };
    }

    const res = await fetch("https://openrouter.ai/api/v1/key", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${key}`
      }
    });

    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`OpenRouter respondió HTTP ${res.status}: ${txt.slice(0, 140) || "key inválida o sin acceso"}`);
    }

    const json = await res.json();
    const d = json.data || {};
    return {
      label: d.label || "API Key válida",
      usage: typeof d.usage === "number" ? d.usage : null,
      limit: typeof d.limit === "number" ? d.limit : null
    };
  }

  /* Streaming SSE para Google Gemini API directa */
  async function streamGemini({ key, model, temperature, systemPrompt, query, onDelta, signal }) {
    const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
    const res = await fetch(url, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemPrompt }]
        },
        contents: [
          {
            role: "user",
            parts: [{ text: query }]
          }
        ],
        generationConfig: {
          temperature: Number(temperature) || 0.2
        }
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let msg = `Error Gemini (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error && parsed.error.message) msg = parsed.error.message;
      } catch (_) {
        if (errText) msg += `: ${errText.slice(0, 160)}`;
      }
      if (res.status === 429) {
        msg += " — Cuota gratuita momentáneamente excedida; espera unos segundos o elige `gemini-3.5-flash-lite`.";
      } else if (res.status === 404) {
        msg += " — Modelo no disponible en tu cuenta; haz clic en 'Probar conexión' o prueba `gemini-3.8-flash`.";
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let fullText = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload || payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload);
          const parts = json.candidates?.[0]?.content?.parts || [];
          const delta = parts.map((p) => p.text || "").join("");
          if (delta) {
            fullText += delta;
            if (onDelta) onDelta(fullText, delta);
          }
        } catch (_) {}
      }
    }

    return { text: fullText, model, providerLabel: "Gemini API" };
  }

  /* Streaming SSE para OpenRouter */
  async function streamOpenRouter({ key, model, temperature, systemPrompt, query, onDelta, signal }) {
    const res = await fetch(OR_API_URL, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        "HTTP-Referer": window.location.origin || "http://localhost",
        "X-Title": "Eva Gallegos Abogados"
      },
      body: JSON.stringify({
        model,
        temperature: Number(temperature) || 0.2,
        stream: true,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: query }
        ]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let msg = `Error OpenRouter (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error && parsed.error.message) msg = parsed.error.message;
      } catch (_) {
        if (errText) msg += `: ${errText.slice(0, 160)}`;
      }
      if (res.status === 429) {
        msg += " — Límite de tasa del modelo gratuito alcanzado; prueba otro modelo GRATIS o `openrouter/free`.";
      } else if (res.status === 402) {
        msg += " — Sin créditos: cambia el selector arriba a un modelo `GRATIS` (ej. `openrouter/free` o `google/gemma-4-31b-it:free`).";
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let fullText = "";

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;
        try {
          const json = JSON.parse(payload);
          const delta = json.choices?.[0]?.delta?.content;
          if (delta) {
            fullText += delta;
            if (onDelta) onDelta(fullText, delta);
          }
        } catch (_) {}
      }
    }

    return { text: fullText, model, providerLabel: "OpenRouter" };
  }

  /* Streaming vía Netlify Function segura (/api/chat) */
  async function streamServerProxy({ provider, model, temperature, query, citations, audience, mode, project, attachedFiles, onDelta, signal }) {
    const res = await fetch("/api/chat", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        model,
        temperature: Number(temperature) || 0.2,
        query,
        citations,
        audience,
        mode,
        project,
        attachedFiles
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let msg = `Error servidor IA (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error) msg = parsed.error;
      } catch (_) {
        if (errText) msg += `: ${errText.slice(0, 160)}`;
      }
      throw new Error(msg);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let fullText = "";
    let finalMeta = { model, providerLabel: provider === "gemini" ? "Gemini API" : "OpenRouter" };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const raw of lines) {
        const line = raw.trim();
        if (!line.startsWith("data:")) continue;
        const payload = line.slice(5).trim();
        if (!payload) continue;
        try {
          const json = JSON.parse(payload);
          if (json.error) throw new Error(json.error);
          if (json.delta) {
            fullText += json.delta;
            if (onDelta) onDelta(fullText, json.delta);
          }
          if (json.done) {
            finalMeta = {
              model: json.model || finalMeta.model,
              providerLabel: json.providerLabel || finalMeta.providerLabel
            };
          }
        } catch (err) {
          if (err && err.message && !err.message.includes("JSON")) throw err;
        }
      }
    }

    return { text: fullText, ...finalMeta };
  }

  /* Entrada unificada de chat streaming (Netlify seguro primero, BYOK local después) */
  async function streamChat({ query, citations, audience, mode, project, attachedFiles, onDelta, signal }) {
    const cfg = getConfig();
    const provider = getActiveProvider(cfg);
    const model = getActiveModel(cfg);

    if (isServerReady()) {
      return streamServerProxy({
        provider,
        model,
        temperature: cfg.temperature,
        query,
        citations,
        audience,
        mode,
        project,
        attachedFiles,
        onDelta,
        signal
      });
    }

    const key = getActiveApiKey(cfg);
    if (!key) {
      throw new Error(`Falta la API key de ${getActiveProviderLabel(cfg)}.`);
    }

    const systemPrompt = buildSystemPrompt({ audience, mode, project, citations, attachedFiles });

    if (provider === "gemini") {
      return streamGemini({ key, model, temperature: cfg.temperature, systemPrompt, query, onDelta, signal });
    }
    return streamOpenRouter({ key, model, temperature: cfg.temperature, systemPrompt, query, onDelta, signal });
  }

  // Chequear backend Netlify apenas carga el script
  checkServerStatus();

  return {
    CURATED_MODELS,
    GEMINI_MODELS,
    getConfig,
    saveConfig,
    checkServerStatus,
    isServerReady,
    getServerStatus,
    getActiveProvider,
    getActiveProviderLabel,
    getModelsForProvider,
    getActiveModel,
    getActiveApiKey,
    isReady,
    testConnection,
    streamChat
  };
})();
