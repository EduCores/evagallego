// Netlify Function: POST /api/chat
// Proxy seguro con streaming SSE para Anthropic Claude API y Google Gemini API.
// Las API keys viven SOLO en variables de entorno de Netlify.

import { ALLOWED_GEMINI_MODELS, isGeminiModelAllowed, readGlobalConfig } from "./lib/ai-config.mjs";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const GEMINI_ATTEMPT_TIMEOUT_MS = 12000;

// Estado en memoria por instancia para evitar modelos saturados y priorizar los más rápidos.
const geminiHealth = new Map();

function isSaturationError(status, errText = "") {
  if ([408, 429, 500, 502, 503, 504].includes(Number(status))) return true;
  return /overload|saturat|resource_exhausted|unavailable|timeout|rate.?limit|quota|too many requests|capacity/i.test(
    String(errText || "")
  );
}

function getModelHealth(model) {
  let h = geminiHealth.get(model);
  if (!h) {
    h = { avgLatencyMs: null, cooldownUntil: 0, errors: 0, lastErrorStatus: null };
    geminiHealth.set(model, h);
  }
  return h;
}

function recordGeminiSuccess(model, latencyMs) {
  const h = getModelHealth(model);
  h.avgLatencyMs = h.avgLatencyMs == null ? latencyMs : Math.round(h.avgLatencyMs * 0.6 + latencyMs * 0.4);
  h.errors = 0;
  h.cooldownUntil = 0;
  h.lastErrorStatus = null;
}

function recordGeminiFailure(model, status, saturated) {
  const h = getModelHealth(model);
  h.errors += 1;
  h.lastErrorStatus = status;
  if (saturated) {
    const baseMs = Number(status) === 429 ? 60000 : 45000;
    const backoffMs = Math.min(180000, baseMs * Math.min(h.errors, 3));
    h.cooldownUntil = Date.now() + backoffMs;
  }
}

function rankGeminiModels(preferredModel, autoFallback) {
  if (!autoFallback) return [preferredModel];
  const now = Date.now();
  const pool = [...ALLOWED_GEMINI_MODELS];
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
    // Si ambos tienen latencia medida, elige el más rápido; si no, respeta el preferido primero.
    if (a.measured && b.measured) return a.score - b.score;
    if (a.model === preferredModel) return -1;
    if (b.model === preferredModel) return 1;
    if (a.measured !== b.measured) return a.measured ? -1 : 1;
    return a.idx - b.idx;
  });

  cooling.sort((a, b) => a.cooldownUntil - b.cooldownUntil || a.idx - b.idx);
  return [...healthy.map((x) => x.model), ...cooling.map((x) => x.model)];
}

function buildSystemPrompt({ audience, mode, project, citations, attachedFiles }) {
  const sourcesBlock = (Array.isArray(citations) ? citations : [])
    .slice(0, 6)
    .map(
      (c, i) =>
        `[${i + 1}] ${c.source || "Fuente"} (${c.ref || ""}) | ${c.origin || ""} · ${c.date || ""}\nExtracto: ${c.excerpt || ""}\nURL: ${c.url || ""}`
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

function cleanErrorMessage(status, rawText) {
  const txt = String(rawText || "").trim();
  if (/<html/i.test(txt) || status === 504) {
    return "El proveedor tardó demasiado en responder (timeout). Reintenta o cambia a un modelo más rápido.";
  }
  try {
    const parsed = JSON.parse(txt);
    if (parsed.error && typeof parsed.error === "object" && parsed.error.message) {
      return parsed.error.message;
    }
    if (typeof parsed.error === "string") return parsed.error;
  } catch (_) {}
  return txt.slice(0, 220) || `Error proveedor IA (HTTP ${status})`;
}

function jsonError(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { "Content-Type": "application/json" }
  });
}

function sseLine(obj) {
  return `data: ${JSON.stringify(obj)}\n\n`;
}

async function pipeUpstreamSSE(upstreamBody, parseChunk, meta) {
  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8");

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstreamBody.getReader();
      let buffer = "";
      try {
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
              const delta = parseChunk(JSON.parse(payload));
              if (delta) {
                controller.enqueue(encoder.encode(sseLine({ delta })));
              }
            } catch (_) {}
          }
        }
        controller.enqueue(encoder.encode(sseLine({ done: true, ...meta })));
      } catch (err) {
        controller.enqueue(encoder.encode(sseLine({ error: err.message || "Error leyendo stream" })));
      } finally {
        controller.close();
      }
    }
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive"
    }
  });
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }
  if (req.method !== "POST") {
    return jsonError(405, "Usa POST para /api/chat.");
  }

  let body;
  try {
    body = await req.json();
  } catch (_) {
    return jsonError(400, "JSON inválido.");
  }

  const query = String(body.query || "").trim();
  if (!query) return jsonError(400, "Falta la consulta (query).");
  if (query.length > 12000) return jsonError(400, "Consulta demasiado larga.");

  const globalCfg = await readGlobalConfig();
  const hasClaude = globalCfg.hasClaude;
  const hasGemini = globalCfg.hasGemini;
  if (!hasClaude && !hasGemini) {
    return jsonError(503, "Falta configurar ANTHROPIC_API_KEY o GEMINI_API_KEY en Netlify.");
  }

  let provider = String(body.provider || globalCfg.provider || "").toLowerCase().trim();
  if (provider !== "claude" && provider !== "gemini") {
    provider = hasClaude ? "claude" : "gemini";
  }
  if (provider === "claude" && !hasClaude) provider = "gemini";
  if (provider === "gemini" && !hasGemini) provider = "claude";

  const temperature = Math.min(1, Math.max(0, Number(body.temperature ?? 0.2) || 0.2));
  const systemPrompt = buildSystemPrompt(body);

  if (provider === "claude") {
    const key = process.env.ANTHROPIC_API_KEY.trim();
    const fallbackModel = globalCfg.provider === "claude" && globalCfg.model ? globalCfg.model : process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6";
    const model = String(body.model || fallbackModel).trim();

    let upstream;
    try {
      upstream = await fetch(ANTHROPIC_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-api-key": key,
          "anthropic-version": "2023-06-01"
        },
        body: JSON.stringify({
          model,
          max_tokens: body.mode === "redaccion" ? 3072 : body.mode === "rapido" ? 1024 : 2048,
          temperature,
          stream: true,
          system: systemPrompt,
          messages: [{ role: "user", content: query }]
        })
      });
    } catch (err) {
      return jsonError(504, cleanErrorMessage(504, err.message));
    }

    if (!upstream.ok) {
      const txt = await upstream.text().catch(() => "");
      return jsonError(upstream.status, cleanErrorMessage(upstream.status, txt));
    }

    return pipeUpstreamSSE(
      upstream.body,
      (json) => {
        if (json.type === "content_block_delta" && json.delta?.type === "text_delta") {
          return json.delta.text || "";
        }
        return "";
      },
      { model, provider: "claude", providerLabel: "Claude API" }
    );
  }

  // Google Gemini API con cambio automático al modelo menos congestionado
  const key = process.env.GEMINI_API_KEY.trim();
  const fallbackGemini =
    globalCfg.provider === "gemini" && globalCfg.model && isGeminiModelAllowed(globalCfg.model)
      ? globalCfg.model
      : isGeminiModelAllowed(process.env.GEMINI_MODEL)
        ? process.env.GEMINI_MODEL.trim()
        : "gemini-3.8-flash";
  const requestedModel = String(body.model || fallbackGemini).trim();
  if (!isGeminiModelAllowed(requestedModel)) {
    return jsonError(400, "Modelo Gemini no permitido. Solo se permiten: gemini-3.8-flash, gemini-3.5-flash-lite y gemini-helium.");
  }

  const autoFallback = body.autoFallback !== false;
  const candidates = rankGeminiModels(requestedModel, autoFallback);
  const requestBody = JSON.stringify({
    system_instruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: query }] }],
    generationConfig: { temperature }
  });

  let lastStatus = 504;
  let lastMessage = "Todos los modelos Gemini están temporalmente saturados.";

  for (let i = 0; i < candidates.length; i += 1) {
    const candidate = candidates[i];
    const isLast = i === candidates.length - 1;
    const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(candidate)}:streamGenerateContent?alt=sse`;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), GEMINI_ATTEMPT_TIMEOUT_MS);
    const attemptStart = Date.now();

    let upstream;
    try {
      upstream = await fetch(url, {
        method: "POST",
        signal: controller.signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": key
        },
        body: requestBody
      });
    } catch (err) {
      clearTimeout(timeoutId);
      const isTimeout = err && err.name === "AbortError";
      lastStatus = 504;
      lastMessage = cleanErrorMessage(504, isTimeout ? `Timeout en ${candidate}` : err.message);
      recordGeminiFailure(candidate, 504, true);
      if (isLast || !autoFallback) {
        return jsonError(504, lastMessage);
      }
      continue;
    }

    clearTimeout(timeoutId);

    if (!upstream.ok) {
      const txt = await upstream.text().catch(() => "");
      const saturated = isSaturationError(upstream.status, txt);
      lastStatus = upstream.status;
      lastMessage = cleanErrorMessage(upstream.status, txt);
      recordGeminiFailure(candidate, upstream.status, saturated);
      if (!saturated || isLast || !autoFallback) {
        return jsonError(upstream.status, lastMessage);
      }
      continue;
    }

    recordGeminiSuccess(candidate, Date.now() - attemptStart);

    return pipeUpstreamSSE(
      upstream.body,
      (json) => (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(""),
      {
        model: candidate,
        provider: "gemini",
        providerLabel: "Gemini API",
        switchedFrom: candidate !== requestedModel ? requestedModel : null,
        attempts: i + 1
      }
    );
  }

  return jsonError(lastStatus, lastMessage);
};
