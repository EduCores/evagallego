/* ==========================================================================
   Cliente IA Directo (Anthropic Claude API + Google Gemini API)
   - En Netlify: autodetecta /api/status y usa /api/chat (keys ocultas en servidor).
   - En local (sin Netlify): modo BYOK en localStorage solo para pruebas.
   ========================================================================== */

window.EG_AI = (function () {
  const STORE_KEY = "eg_ai_config_v2";
  const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
  const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
  const syncChannel = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("eg_ai_config") : null;

  const CLAUDE_MODELS = [
    { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6 · Recomendado (redacción legal)" },
    { id: "claude-opus-4-6", label: "Claude Opus 4.6 · Máximo razonamiento" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5 · Rápido y económico" }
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
    provider: "claude", // "claude" | "gemini"
    enabled: false,
    claudeApiKey: "",
    geminiApiKey: "",
    claudeModel: "claude-sonnet-4-6",
    geminiModel: "gemini-3.8-flash",
    customModel: "",
    temperature: 0.2,
    userPickedModel: false
  };

  let serverStatus = {
    checked: false,
    serverReady: false,
    provider: "none",
    providerLabel: "RAG Local",
    model: null,
    hasClaude: false,
    hasGemini: false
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
    window.dispatchEvent(new CustomEvent("eg:ai-changed", { detail: next }));
    if (syncChannel) {
      try {
        syncChannel.postMessage(next);
      } catch (_) {}
    }
    return next;
  }

  if (syncChannel) {
    syncChannel.onmessage = (e) => {
      window.dispatchEvent(new CustomEvent("eg:ai-changed", { detail: e.data }));
    };
  }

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
      window.dispatchEvent(new CustomEvent("eg:ai-changed", { detail: { serverStatus } }));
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

  async function pushGlobalConfig({ provider, model }) {
    if (!isServerReady()) return null;
    try {
      const res = await fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, model })
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        let msg = `HTTP ${res.status}`;
        try {
          const parsed = JSON.parse(txt);
          if (parsed.error) msg = parsed.error;
        } catch (_) {}
        throw new Error(msg);
      }
      const data = await res.json();
      serverStatus = { checked: true, ...data };
      window.dispatchEvent(new CustomEvent("eg:ai-changed", { detail: { serverStatus } }));
      if (syncChannel) {
        try {
          syncChannel.postMessage({ serverStatus });
        } catch (_) {}
      }
      return data;
    } catch (err) {
      throw err;
    }
  }

  function getActiveProvider(cfg) {
    // En Netlify, el proveedor global guardado por Admin manda siempre para todos
    if (isServerReady() && (serverStatus.provider === "claude" || serverStatus.provider === "gemini")) {
      return serverStatus.provider;
    }
    const c = cfg || getConfig();
    return c.provider === "gemini" ? "gemini" : "claude";
  }

  function getActiveProviderLabel(cfg) {
    return getActiveProvider(cfg) === "gemini" ? "Gemini API" : "Claude API";
  }

  function getModelsForProvider(provider) {
    return provider === "gemini" ? GEMINI_MODELS : CLAUDE_MODELS;
  }

  function getActiveModel(cfg) {
    // En Netlify, el modelo global guardado por Admin manda siempre para todos
    if (isServerReady() && serverStatus.model) {
      return serverStatus.model;
    }
    const c = cfg || getConfig();
    if ((c.customModel || "").trim()) return c.customModel.trim();
    const prov = getActiveProvider(c);
    return prov === "gemini"
      ? c.geminiModel || DEFAULT_CONFIG.geminiModel
      : c.claudeModel || DEFAULT_CONFIG.claudeModel;
  }

  function getActiveApiKey(cfg) {
    const c = cfg || getConfig();
    const raw = getActiveProvider(c) === "gemini" ? c.geminiApiKey : c.claudeApiKey;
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
        ? `\nArchivos referenciados por el usuario: ${attachedFiles.map((f) => f.name).join(", ")}.`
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

  /* Verifica la API key del proveedor seleccionado en pruebas locales */
  async function testConnection(apiKeyOverride, providerOverride) {
    const provider = providerOverride || getActiveProvider();
    const key = (apiKeyOverride !== undefined ? apiKeyOverride : getActiveApiKey()).trim();
    if (!key) {
      throw new Error(
        provider === "gemini"
          ? "Ingresa tu API key de Google Gemini (AI Studio) primero."
          : "Ingresa tu API key de Anthropic Claude primero."
      );
    }

    if (provider === "gemini") {
      const res = await fetch(`${GEMINI_BASE_URL}/models?pageSize=100`, {
        method: "GET",
        headers: { "x-goog-api-key": key }
      });
      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        throw new Error(`Gemini respondió HTTP ${res.status}: ${txt.slice(0, 140) || "key inválida o sin acceso"}`);
      }
      const json = await res.json();
      const models = (json.models || [])
        .filter((m) => (m.supportedGenerationMethods || []).includes("generateContent"))
        .map((m) => m.name.replace(/^models\//, ""));
      return { label: `Gemini API válida (${models.length} modelos disponibles)`, models };
    }

    // Anthropic Claude (test ligero directo desde navegador)
    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model: getConfig().claudeModel || "claude-haiku-4-5",
        max_tokens: 8,
        messages: [{ role: "user", content: "OK" }]
      })
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`Claude respondió HTTP ${res.status}: ${txt.slice(0, 160) || "key inválida o sin créditos"}`);
    }
    return { label: "Claude API válida (Anthropic conectada)" };
  }

  /* Streaming SSE para Anthropic Claude directo (local BYOK) */
  async function streamClaude({ key, model, temperature, mode, systemPrompt, query, onDelta, signal }) {
    const res = await fetch(ANTHROPIC_URL, {
      method: "POST",
      signal,
      headers: {
        "Content-Type": "application/json",
        "x-api-key": key,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      },
      body: JSON.stringify({
        model,
        max_tokens: mode === "redaccion" ? 3072 : mode === "rapido" ? 1024 : 2048,
        temperature: Number(temperature) || 0.2,
        stream: true,
        system: systemPrompt,
        messages: [{ role: "user", content: query }]
      })
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      let msg = `Error Claude (${res.status})`;
      try {
        const parsed = JSON.parse(errText);
        if (parsed.error && parsed.error.message) msg = parsed.error.message;
      } catch (_) {
        if (errText) msg += `: ${errText.slice(0, 160)}`;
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
          if (json.type === "content_block_delta" && json.delta?.type === "text_delta") {
            const delta = json.delta.text || "";
            if (delta) {
              fullText += delta;
              if (onDelta) onDelta(fullText, delta);
            }
          }
        } catch (_) {}
      }
    }

    return { text: fullText, model, providerLabel: "Claude API" };
  }

  /* Streaming SSE para Google Gemini API directo (local BYOK) */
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
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: query }] }],
        generationConfig: { temperature: Number(temperature) || 0.2 }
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
      if (/<html/i.test(errText) || res.status === 504) {
        throw new Error("El proveedor tardó demasiado en responder (timeout). Reintenta.");
      }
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
    let finalMeta = { model, providerLabel: provider === "gemini" ? "Gemini API" : "Claude API" };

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
    return streamClaude({ key, model, temperature: cfg.temperature, mode, systemPrompt, query, onDelta, signal });
  }

  checkServerStatus();

  return {
    CLAUDE_MODELS,
    GEMINI_MODELS,
    getConfig,
    saveConfig,
    pushGlobalConfig,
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
