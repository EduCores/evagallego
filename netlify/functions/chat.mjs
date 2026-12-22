// Netlify Function: POST /api/chat
// Proxy seguro con streaming SSE para Anthropic Claude API y Google Gemini API.
// Las API keys viven SOLO en variables de entorno de Netlify.

import { readGlobalConfig } from "./lib/ai-config.mjs";

const ANTHROPIC_URL = "https://api.anthropic.com/v1/messages";
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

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

  // Google Gemini API
  const key = process.env.GEMINI_API_KEY.trim();
  const fallbackGemini = globalCfg.provider === "gemini" && globalCfg.model ? globalCfg.model : process.env.GEMINI_MODEL || "gemini-3.8-flash";
  const model = String(body.model || fallbackGemini).trim();
  const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

  let upstream;
  try {
    upstream = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key
      },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: query }] }],
        generationConfig: { temperature }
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
    (json) => (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(""),
    { model, provider: "gemini", providerLabel: "Gemini API" }
  );
};
