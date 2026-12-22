# Despliegue seguro en Netlify · Eva Gallegos Abogados

Este proyecto ya incluye **Netlify Functions** (`/api/chat` y `/api/status`) para que tus clientes usen **Gemini API** u **OpenRouter** sin exponer nunca tus API keys en el navegador.

## Pasos

1. **Sube la carpeta a GitHub** (el `.gitignore` protege `.env` y `.netlify/`).
   - No pegues ninguna API key dentro de los archivos `.js` o `.html`.
2. **En Netlify** → *Add new site* → *Import an existing project* → elige tu repo de GitHub.
   - Netlify detectará automáticamente `netlify.toml` (`publish = "."`, `functions = "netlify/functions"`).
3. **Agrega variables de entorno** en *Site configuration → Environment variables*:
   - `AI_PROVIDER` = `gemini` (o `openrouter`)
   - `GEMINI_API_KEY` = tu clave de Google AI Studio (`AIza...`)
   - `GEMINI_MODEL` = `gemini-3.8-flash`
   - *(Opcional)* `OPENROUTER_API_KEY` = tu clave `sk-or-v1-...`
   - *(Opcional)* `OPENROUTER_MODEL` = `openrouter/free`
4. **Deploy / Redeploy** el sitio.
5. **Verifica** abriendo `https://tu-sitio.netlify.app/api/status`:
   - Debe devolver `"serverReady": true`.
   - Desde ese momento **todos los visitantes** de `index.html` y `admin.html` usarán la IA real con streaming.
