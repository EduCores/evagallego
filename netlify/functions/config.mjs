// Netlify Function: GET/POST /api/config
// Lee o actualiza globalmente el proveedor y modelo IA usado por Admin y Público.

import { readGlobalConfig, writeGlobalConfig } from "./lib/ai-config.mjs";

function json(status, data) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
}

export default async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204 });
  }

  if (req.method === "GET") {
    const cfg = await readGlobalConfig();
    return json(200, cfg);
  }

  if (req.method === "POST") {
    // Protección opcional si ADMIN_TOKEN está definido en Netlify
    const requiredToken = (process.env.ADMIN_TOKEN || "").trim();
    if (requiredToken) {
      const provided = (req.headers.get("x-admin-token") || "").trim();
      if (provided !== requiredToken) {
        return json(401, { error: "Token de administrador inválido." });
      }
    }

    let body;
    try {
      body = await req.json();
    } catch (_) {
      return json(400, { error: "JSON inválido." });
    }

    try {
      const saved = await writeGlobalConfig({
        provider: body.provider,
        model: body.model
      });
      return json(200, saved);
    } catch (err) {
      return json(400, { error: err.message || "No se pudo guardar el modelo global." });
    }
  }

  return json(405, { error: "Usa GET o POST para /api/config." });
};
