// Netlify Function: GET /api/status
// Indica al frontend si el servidor tiene API key configurada (sin exponer la clave).

export default async () => {
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || "").trim());
  const hasOpenRouter = Boolean((process.env.OPENROUTER_API_KEY || "").trim());

  let provider = (process.env.AI_PROVIDER || "").toLowerCase().trim();
  if (provider !== "gemini" && provider !== "openrouter") {
    provider = hasGemini ? "gemini" : hasOpenRouter ? "openrouter" : "none";
  }
  if (provider === "gemini" && !hasGemini && hasOpenRouter) provider = "openrouter";
  if (provider === "openrouter" && !hasOpenRouter && hasGemini) provider = "gemini";

  const model =
    provider === "gemini"
      ? process.env.GEMINI_MODEL || "gemini-3.8-flash"
      : provider === "openrouter"
        ? process.env.OPENROUTER_MODEL || "openrouter/free"
        : null;

  return new Response(
    JSON.stringify({
      serverReady: hasGemini || hasOpenRouter,
      provider,
      providerLabel: provider === "gemini" ? "Gemini API" : provider === "openrouter" ? "OpenRouter" : "RAG Local",
      model,
      hasGemini,
      hasOpenRouter
    }),
    {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "Cache-Control": "no-store"
      }
    }
  );
};
