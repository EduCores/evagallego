// Netlify Function: GET /api/status
// Indica al frontend el proveedor y modelo global activo (desde Netlify Blobs o env vars).

import { readGlobalConfig } from "./lib/ai-config.mjs";

export default async () => {
  const cfg = await readGlobalConfig();
  return new Response(JSON.stringify(cfg), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store"
    }
  });
};
