// Helper compartido: lee/guarda el proveedor y modelo global en Netlify Blobs
// con fallback automático a variables de entorno si Blobs no está disponible.

import { getStore } from "@netlify/blobs";

const STORE_NAME = "eg-ai-settings";
const CONFIG_KEY = "active-model";

export const ALLOWED_GEMINI_MODELS = new Set([
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-helium"
]);

export function isGeminiModelAllowed(modelId) {
  return ALLOWED_GEMINI_MODELS.has(String(modelId || "").trim());
}

export function getEnvAvailability() {
  const hasClaude = Boolean((process.env.ANTHROPIC_API_KEY || "").trim());
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || "").trim());
  return { hasClaude, hasGemini };
}

export function getDefaultConfig() {
  const { hasClaude, hasGemini } = getEnvAvailability();
  let provider = (process.env.AI_PROVIDER || "").toLowerCase().trim();
  if (provider !== "claude" && provider !== "gemini") {
    provider = hasClaude ? "claude" : hasGemini ? "gemini" : "none";
  }
  if (provider === "claude" && !hasClaude && hasGemini) provider = "gemini";
  if (provider === "gemini" && !hasGemini && hasClaude) provider = "claude";

  const envGeminiModel = String(process.env.GEMINI_MODEL || "").trim();
  const safeGeminiModel = isGeminiModelAllowed(envGeminiModel) ? envGeminiModel : "gemini-3.8-flash";

  const model =
    provider === "claude"
      ? process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6"
      : provider === "gemini"
        ? safeGeminiModel
        : null;

  return { provider, model, updatedAt: null, source: "env" };
}

export async function readGlobalConfig() {
  const { hasClaude, hasGemini } = getEnvAvailability();
  const fallback = getDefaultConfig();

  let saved = null;
  try {
    const store = getStore({ name: STORE_NAME, consistency: "strong" });
    saved = await store.get(CONFIG_KEY, { type: "json", consistency: "strong" });
  } catch (_) {
    // En entorno local sin contexto Blobs, usar env vars
    return { ...fallback, hasClaude, hasGemini, serverReady: hasClaude || hasGemini };
  }

  if (!saved || typeof saved !== "object") {
    return { ...fallback, hasClaude, hasGemini, serverReady: hasClaude || hasGemini };
  }

  let provider = saved.provider === "gemini" ? "gemini" : saved.provider === "claude" ? "claude" : fallback.provider;
  if (provider === "claude" && !hasClaude && hasGemini) provider = "gemini";
  if (provider === "gemini" && !hasGemini && hasClaude) provider = "claude";

  let model = String(saved.model || "").trim() || fallback.model;
  if (provider === "gemini" && !isGeminiModelAllowed(model)) {
    model = fallback.provider === "gemini" && isGeminiModelAllowed(fallback.model) ? fallback.model : "gemini-3.8-flash";
  }

  return {
    provider,
    providerLabel: provider === "claude" ? "Claude API" : provider === "gemini" ? "Gemini API" : "RAG Local",
    model,
    updatedAt: saved.updatedAt || null,
    source: "blobs",
    hasClaude,
    hasGemini,
    serverReady: hasClaude || hasGemini
  };
}

export async function writeGlobalConfig({ provider, model }) {
  const { hasClaude, hasGemini } = getEnvAvailability();
  const cleanProvider = provider === "gemini" ? "gemini" : "claude";
  if (cleanProvider === "claude" && !hasClaude) {
    throw new Error("ANTHROPIC_API_KEY no está configurada en Netlify.");
  }
  if (cleanProvider === "gemini" && !hasGemini) {
    throw new Error("GEMINI_API_KEY no está configurada en Netlify.");
  }
  const cleanModel = String(model || "").trim().slice(0, 120);
  if (!cleanModel) {
    throw new Error("Falta especificar el ID del modelo.");
  }
  if (cleanProvider === "gemini" && !isGeminiModelAllowed(cleanModel)) {
    throw new Error("Modelo Gemini no permitido. Solo se permiten: gemini-3.8-flash, gemini-3.5-flash-lite y gemini-helium.");
  }

  const record = {
    provider: cleanProvider,
    model: cleanModel,
    updatedAt: new Date().toISOString()
  };

  const store = getStore({ name: STORE_NAME, consistency: "strong" });
  await store.setJSON(CONFIG_KEY, record);

  return {
    ...record,
    providerLabel: cleanProvider === "claude" ? "Claude API" : "Gemini API",
    source: "blobs",
    hasClaude,
    hasGemini,
    serverReady: hasClaude || hasGemini
  };
}
