// Netlify Function: GET /api/status
// Indica al frontend si el servidor tiene API key configurada (Claude o Gemini), sin exponer claves.

export default async () => {
  const hasClaude = Boolean((process.env.ANTHROPIC_API_KEY || "").trim());
  const hasGemini = Boolean((process.env.GEMINI_API_KEY || "").trim());

  let provider = (process.env.AI_PROVIDER || "").toLowerCase().trim();
  if (provider !== "claude" && provider !== "gemini") {
    provider = hasClaude ? "claude" : hasGemini ? "gemini" : "none";
  }
  if (provider === "claude" && !hasClaude && hasGemini) provider = "gemini";
  if (provider === "gemini" && !hasGemini && hasClaude) provider = "claude";

  const model =
    provider === "claude"
      ? process.env.ANTHROPIC_MODEL || "claude-sonnet-4-6"
      : provider === "gemini"
        ? process.env.GEMINI_MODEL || "gemini-3.8-flash"
        : null;

  return new Response(
    JSON.stringify({
      serverReady: hasClaude || hasGemini,
      provider,
      providerLabel: provider === "claude" ? "Claude API" : provider === "gemini" ? "Gemini API" : "RAG Local",
      model,
      hasClaude,
      hasGemini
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
