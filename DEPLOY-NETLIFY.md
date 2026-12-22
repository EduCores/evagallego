# Despliegue seguro en Netlify · Eva Gallegos Abogados

Este proyecto ya incluye **Netlify Functions** (`/api/chat` y `/api/status`) para que tus clientes usen **Claude API (Anthropic)** o **Google Gemini API** sin exponer nunca tus API keys en el navegador.

## Pasos

1. **Sube la carpeta a GitHub** (el `.gitignore` protege `.env` y `.netlify/`).
   - No pegues ninguna API key dentro de los archivos `.js` o `.html`.
2. **En Netlify** → *Add new site* → *Import an existing project* → elige tu repo de GitHub.
   - Netlify detectará automáticamente `netlify.toml` (`publish = "."`, `functions = "netlify/functions"`).
3. **Agrega variables de entorno** en *Site configuration → Environment variables*:
   - `AI_PROVIDER` = `claude` (o `gemini`)
   - `ANTHROPIC_API_KEY` = tu clave de Anthropic (`sk-ant-...`)
   - `ANTHROPIC_MODEL` = `claude-sonnet-4-6`
   - *(Opcional)* `GEMINI_API_KEY` = tu clave de Google AI Studio (`AIza...`)
   - *(Opcional)* `GEMINI_MODEL` = `gemini-3.8-flash`
4. **Deploy / Redeploy** el sitio (*Trigger deploy → Clear cache and deploy site*).
5. **Verifica** abriendo `https://tu-sitio.netlify.app/api/status`:
   - Debe devolver `"serverReady": true` y `"hasClaude": true` (o `"hasGemini": true`).
