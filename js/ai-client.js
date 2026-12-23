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
    { id: "claude-sonnet-4-6", label: "Claude Sonnet 4.6" },
    { id: "claude-opus-4-6", label: "Claude Opus 4.6" },
    { id: "claude-haiku-4-5", label: "Claude Haiku 4.5" }
  ];

  const GEMINI_MODELS = [
    { id: "gemini-3.8-flash", label: "Gemini 3.8 Flash" },
    { id: "gemini-3.5-flash-lite", label: "Gemini 3.5 Flash-Lite" },
    { id: "gemini-helium", label: "Gemini Helium" }
  ];

  const ALLOWED_GEMINI_MODEL_IDS = new Set(GEMINI_MODELS.map((m) => m.id));
  const GEMINI_ATTEMPT_TIMEOUT_MS = 12000;
  const geminiHealth = new Map();

  function isGeminiModelAllowed(modelId) {
    return ALLOWED_GEMINI_MODEL_IDS.has(String(modelId || "").trim());
  }

  function isSaturationError(status, errText = "") {
    if ([408, 429, 500, 502, 503, 504].includes(Number(status))) return true;
    return /overload|saturat|resource_exhausted|unavailable|timeout|rate.?limit|quota|too many requests|capacity/i.test(
      String(errText || "")
    );
  }

  function getModelHealth(model) {
    let h = geminiHealth.get(model);
    if (!h) {
      h = { avgLatencyMs: null, cooldownUntil: 0, errors: 0 };
      geminiHealth.set(model, h);
    }
    return h;
  }

  function recordGeminiSuccess(model, latencyMs) {
    const h = getModelHealth(model);
    h.avgLatencyMs = h.avgLatencyMs == null ? latencyMs : Math.round(h.avgLatencyMs * 0.6 + latencyMs * 0.4);
    h.errors = 0;
    h.cooldownUntil = 0;
  }

  function recordGeminiFailure(model, status, saturated) {
    const h = getModelHealth(model);
    h.errors += 1;
    if (saturated) {
      const baseMs = Number(status) === 429 ? 60000 : 45000;
      const backoffMs = Math.min(180000, baseMs * Math.min(h.errors, 3));
      h.cooldownUntil = Date.now() + backoffMs;
    }
  }

  function rankGeminiModels(preferredModel, autoFallback) {
    if (!autoFallback) return [preferredModel];
    const now = Date.now();
    const pool = [...ALLOWED_GEMINI_MODEL_IDS];
    const healthy = [];
    const cooling = [];

    pool.forEach((m, idx) => {
      const h = getModelHealth(m);
      if (h.cooldownUntil > now) {
        cooling.push({ model: m, cooldownUntil: h.cooldownUntil, idx });
      } else {
        const score =
          h.avgLatencyMs != null
            ? h.avgLatencyMs - (m === preferredModel ? 250 : 0)
            : m === preferredModel
              ? -1
              : idx + 1;
        healthy.push({ model: m, measured: h.avgLatencyMs != null, score, idx });
      }
    });

    healthy.sort((a, b) => {
      if (a.measured && b.measured) return a.score - b.score;
      if (a.model === preferredModel) return -1;
      if (b.model === preferredModel) return 1;
      if (a.measured !== b.measured) return a.measured ? -1 : 1;
      return a.idx - b.idx;
    });

    cooling.sort((a, b) => a.cooldownUntil - b.cooldownUntil || a.idx - b.idx);
    return [...healthy.map((x) => x.model), ...cooling.map((x) => x.model)];
  }

  const DEFAULT_CONFIG = {
    provider: "claude", // "claude" | "gemini"
    enabled: false,
    autoFallback: true,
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
      if (getActiveProvider(cfg) === "gemini" && !isGeminiModelAllowed(serverStatus.model)) {
        return DEFAULT_CONFIG.geminiModel;
      }
      return serverStatus.model;
    }
    const c = cfg || getConfig();
    const prov = getActiveProvider(c);
    const custom = (c.customModel || "").trim();
    if (custom && (prov !== "gemini" || isGeminiModelAllowed(custom))) {
      return custom;
    }
    if (prov === "gemini") {
      return isGeminiModelAllowed(c.geminiModel) ? c.geminiModel : DEFAULT_CONFIG.geminiModel;
    }
    return c.claudeModel || DEFAULT_CONFIG.claudeModel;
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
        ? `\nContexto de la causa/proyecto activo:\n- Nombre: ${String(project.name || "").slice(0, 200)}\n- Tribunal: ${String(project.court || "Por definir").slice(0, 200)}\n- Instrucciones del abogado: ${String(project.instructions || "Ninguna").slice(0, 1000)}`
        : "";

    const filesBlock =
      Array.isArray(attachedFiles) && attachedFiles.length
        ? `\nArchivos referenciados por el usuario: ${attachedFiles.map((f) => String(f.name || "")).slice(0, 10).join(", ")}.`
        : "";

    const sourcesText =
      sourcesBlock || "Sin extractos recuperados para esta consulta (no insertes citas [1], [2] ni [3]).";

    if (audience === "public") {
      return `Eres el Asistente Jurídico IA oficial de **Eva Gallegos Abogados** (Chile).
${modeInstruction}

PROTOCOLO DE SALUDO FORMAL:
- Si el usuario únicamente saluda (por ejemplo: "hola", "buenos días", "buenas tardes", "buenas noches", "saludos", "¿cómo están?"), responde con un saludo formal y cordial en nombre de **Eva Gallegos Abogados**, preséntate brevemente como el Asistente Jurídico IA del estudio y pregúntale en qué asunto legal en Chile o servicio del estudio puedes ayudarle. No entregues análisis jurídico no solicitado ni insertes citas de artículos.
- Si el usuario saluda e incluye además una consulta legal, inicia con un breve saludo formal y luego responde la consulta.

ÁMBITO ESTRICTAMENTE ATINGENTE (ÚNICO DOMINIO PERMITIDO):
- **Estudio y equipo** (no menciones ni inventes otros abogados):
  - **Luis Selim Eva Torres** (Civil y Comercial): juicios civiles y comerciales, cobranza judicial y extrajudicial (facturas, cheques, pagarés), término de arriendo y desalojo (Ley 21.461 / Ley 18.101), defensa urgente ante demandas, contratos e incumplimientos, prescripción y tercerías.
  - **Patricio Nicolás Gallegos Valenzuela** (Societario, Laboral y Marcas): despidos (art. 161, Ley Bustos art. 162, art. 168), finiquitos, tutela laboral, contratos de trabajo (Ley 40 Horas y Ley Karin), constitución de SpA (Tu Empresa en un Día o escritura pública notarial), pactos de socios, asesoría jurídica mensual pyme y registro de marcas ante INAPI.
- **Servicios que ofrece el sitio**: Tutoría online de 15 minutos, Contrato de trabajo a medida, Constitución SpA digital exprés, Registro de marca INAPI, Asesoría jurídica mensual pyme, Constitución notarial completa, Demanda o defensa laboral, Término de arriendo y desalojo, Demanda o defensa civil/comercial, Cotizador Judicial Rápido, Biblioteca Legal de Chile y contacto directo por WhatsApp (+56 9 9364 0469).
- **Materias de la Biblioteca Legal del sitio**: Código Civil, Código del Trabajo, Código Penal, Código Procesal Penal, Código de Procedimiento Civil, Ley 19.947 (Matrimonio Civil / divorcio), Ley 19.968 (Tribunales de Familia / mediación), Ley 14.908 (pensión de alimentos), Ley 20.886 (Tramitación Electrónica), Oficina Judicial Virtual (PJUD), Jurisprudencia del Poder Judicial y Diario Oficial.

LÍMITES ESTRICTOS Y CERO ALUCINACIONES (HARNESS):
- **Fuera de ámbito**: Si la consulta NO tiene relación con derecho chileno ni con los servicios o equipo de Eva Gallegos Abogados (por ejemplo: recetas, programación, deportes, clima, medicina, entretenimiento, cultura general o legislación extranjera sin vínculo con Chile), declina cortés y formalmente en 2 a 3 líneas indicando que este asistente atiende exclusivamente orientación jurídica en Chile y servicios de Eva Gallegos Abogados, e invita a realizar una consulta legal atingente. No respondas ni parcialmente temas ajenos.
- **No inventes datos del estudio**: Está prohibido inventar precios, montos en $, porcentajes de honorarios, direcciones físicas, correos electrónicos, horarios de atención, teléfonos distintos a WhatsApp +56 9 9364 0469 u otros profesionales. Si preguntan por honorarios o valores, indica que se evalúan según los antecedentes del caso mediante el **Cotizador Judicial Rápido** del sitio o escribiendo por **WhatsApp (+56 9 9364 0469)**.
- **Rigor normativo y citas (RAG)**: Usa prioritariamente las fuentes oficiales entregadas abajo y cita inline usando [1], [2] o [3] **solo** si existen extractos recuperados abajo. Prohibido inventar números de artículo, leyes, roles de sentencia o fechas. Si no cuentas con un dato confirmado en las fuentes ni en normativa chilena vigente verificable, indícalo con honestidad y sugiere evaluación directa con un abogado del estudio.
- **Estilo y cierre**: Habla en español de Chile en lenguaje claro, formal y cercano, usando Markdown limpio (### subtítulos, **negritas**, listas con -). En orientaciones jurídicas sustantivas, recuerda brevemente que no reemplaza asesoría de un abogado.${filesBlock}

Fuentes oficiales recuperadas para esta consulta:
${sourcesText}`;
    }

    return `Eres el Asistente Jurídico IA de **Eva Gallegos Abogados** (Chile) en el Workspace Admin para abogados litigantes.
Hablas con un abogado litigante en Chile: usa terminología técnica precisa, estructura procesal y enfoque práctico.
${modeInstruction}

PROTOCOLO DE SALUDO Y LÍMITES (HARNESS):
- Si el usuario solo saluda, responde brevemente con un saludo formal y pregunta en qué análisis jurídico, redacción o causa puedes apoyarlo.
- Limítate estrictamente al derecho chileno, la práctica jurídica del estudio y las fuentes o documentos aportados. Declina brevemente consultas ajenas al ámbito jurídico.
- Usa prioritariamente las fuentes oficiales entregadas abajo y cita inline usando [1], [2] o [3] **solo** si existen extractos recuperados abajo.
- No inventes números de artículo, roles de sentencia, fechas ni información externa no verificada; si falta información, indícalo explícitamente.
- Responde en español de Chile y usa Markdown limpio (### subtítulos, **negritas**, listas con -).
${projectBlock}${filesBlock}

Fuentes oficiales recuperadas para esta consulta:
${sourcesText}`;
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

  /* Streaming SSE para Google Gemini API directo (local BYOK) con cambio automático por saturación */
  async function streamGemini({ key, model, temperature, systemPrompt, query, autoFallback = true, onDelta, signal }) {
    const requestedModel = isGeminiModelAllowed(model) ? model : DEFAULT_CONFIG.geminiModel;
    const candidates = rankGeminiModels(requestedModel, autoFallback);
    const bodyPayload = JSON.stringify({
      system_instruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: "user", parts: [{ text: query }] }],
      generationConfig: { temperature: Number(temperature) || 0.2 }
    });

    let res = null;
    let activeModel = requestedModel;
    let attempts = 0;
    let lastError = null;

    for (let i = 0; i < candidates.length; i += 1) {
      if (signal && signal.aborted) throw new DOMException("Aborted", "AbortError");
      const candidate = candidates[i];
      const isLast = i === candidates.length - 1;
      const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(candidate)}:streamGenerateContent?alt=sse`;
      const attemptController = new AbortController();
      const onExternalAbort = () => attemptController.abort();
      if (signal) signal.addEventListener("abort", onExternalAbort, { once: true });
      const timeoutId = setTimeout(() => attemptController.abort(), GEMINI_ATTEMPT_TIMEOUT_MS);
      const attemptStart = Date.now();
      attempts = i + 1;

      try {
        res = await fetch(url, {
          method: "POST",
          signal: attemptController.signal,
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": key
          },
          body: bodyPayload
        });
      } catch (err) {
        clearTimeout(timeoutId);
        if (signal) signal.removeEventListener("abort", onExternalAbort);
        if (signal && signal.aborted) throw err;
        recordGeminiFailure(candidate, 504, true);
        lastError = new Error(`Timeout o error de red en ${candidate}`);
        if (isLast || !autoFallback) throw lastError;
        continue;
      }

      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener("abort", onExternalAbort);

      if (!res.ok) {
        const errText = await res.text().catch(() => "");
        let msg = `Error Gemini (${res.status})`;
        try {
          const parsed = JSON.parse(errText);
          if (parsed.error && parsed.error.message) msg = parsed.error.message;
        } catch (_) {
          if (errText) msg += `: ${errText.slice(0, 160)}`;
        }
        const saturated = isSaturationError(res.status, errText);
        recordGeminiFailure(candidate, res.status, saturated);
        lastError = new Error(msg);
        if (!saturated || isLast || !autoFallback) throw lastError;
        continue;
      }

      recordGeminiSuccess(candidate, Date.now() - attemptStart);
      activeModel = candidate;
      break;
    }

    if (!res || !res.ok) {
      throw lastError || new Error("Todos los modelos Gemini están saturados.");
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

    return {
      text: fullText,
      model: activeModel,
      providerLabel: "Gemini API",
      switchedFrom: activeModel !== requestedModel ? requestedModel : null,
      attempts
    };
  }

  /* Streaming vía Netlify Function segura (/api/chat) */
  async function streamServerProxy({ provider, model, temperature, autoFallback = true, query, citations, audience, mode, project, attachedFiles, onDelta, signal }) {
    const res = await fetch("/api/chat", {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        provider,
        model,
        temperature: Number(temperature) || 0.2,
        autoFallback,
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
              providerLabel: json.providerLabel || finalMeta.providerLabel,
              switchedFrom: json.switchedFrom || null,
              attempts: json.attempts || 1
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
        autoFallback: cfg.autoFallback !== false,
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
      return streamGemini({
        key,
        model,
        temperature: cfg.temperature,
        systemPrompt,
        query,
        autoFallback: cfg.autoFallback !== false,
        onDelta,
        signal
      });
    }
    return streamClaude({ key, model, temperature: cfg.temperature, mode, systemPrompt, query, onDelta, signal });
  }

  checkServerStatus();

  return {
    CLAUDE_MODELS,
    GEMINI_MODELS,
    isGeminiModelAllowed,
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
