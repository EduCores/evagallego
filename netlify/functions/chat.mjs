// Netlify Function: POST /api/chat
// Proxy seguro con streaming SSE para Google Gemini API y OpenRouter.
// Las API keys viven SOLO en variables de entorno de Netlify.

const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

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

  const hasGemini = Boolean((process.env.GEMINI_API_KEY || "").trim());
  const hasOpenRouter = Boolean((process.env.OPENROUTER_API_KEY || "").trim());
  if (!hasGemini && !hasOpenRouter) {
    return jsonError(503, "Falta configurar GEMINI_API_KEY o OPENROUTER_API_KEY en Netlify.");
  }

  let provider = String(body.provider || process.env.AI_PROVIDER || "").toLowerCase().trim();
  if (provider !== "gemini" && provider !== "openrouter") {
    provider = hasGemini ? "gemini" : "openrouter";
  }
  if (provider === "gemini" && !hasGemini) provider = "openrouter";
  if (provider === "openrouter" && !hasOpenRouter) provider = "gemini";

  const temperature = Math.min(1, Math.max(0, Number(body.temperature ?? 0.2) || 0.2));
  const systemPrompt = buildSystemPrompt(body);

  if (provider === "gemini") {
    const key = process.env.GEMINI_API_KEY.trim();
    const model = String(body.model || process.env.GEMINI_MODEL || "gemini-3.8-flash").trim();
    const url = `${GEMINI_BASE_URL}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;

    const upstream = await fetch(url, {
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

    if (!upstream.ok) {
      const txt = await upstream.text().catch(() => "");
      return jsonError(upstream.status, txt.slice(0, 240) || `Error Gemini HTTP ${upstream.status}`);
    }

    return pipeUpstreamSSE(
      upstream.body,
      (json) => (json.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join(""),
      { model, provider: "gemini", providerLabel: "Gemini API" }
    );
  }

  // OpenRouter
  const key = process.env.OPENROUTER_API_KEY.trim();
  const model = String(body.model || process.env.OPENROUTER_MODEL || "openrouter/free").trim();

  const upstream = await fetch(OPENROUTER_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${key}`,
      "HTTP-Referer": process.env.SITE_URL || "https://netlify.app",
      "X-Title": process.env.APP_NAME || "Eva Gallegos Abogados"
    },
    body: JSON.stringify({
      model,
      temperature,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: query }
      ]
    })
  });

  if (!upstream.ok) {
    const txt = await upstream.text().catch(() => "");
    return jsonError(upstream.status, txt.slice(0, 240) || `Error OpenRouter HTTP ${upstream.status}`);
  }

  return pipeUpstreamSSE(
    upstream.body,
    (json) => json.choices?.[0]?.delta?.content || "",
    { model, provider: "openrouter", providerLabel: "OpenRouter" }
  );
};
