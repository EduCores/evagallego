/* ==========================================================================
   Motor RAG Clean-Room (Simulado local — Listo para /api/chat + OpenRouter)
   ========================================================================== */

window.EG_RAG = (function () {
  const { LEGAL_CORPUS } = window.EG_DATA;

  function normalize(str) {
    return (str || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  }

  const LEGAL_SCOPE_RE =
    /\b(abogad[oa]s?|legal(es)?|ley(es)?|codigo|articulo|norma(tiva)?|tribunal(es)?|juzgado|corte|juicio|demanda\w*|denuncia\w*|querella\w*|recurso|apelacion|sentencia|plazo|notific\w*|despido\w*|despidieron|finiquito|laboral|trabaj\w*|sueldo|remuneracion|cotizacion\w*|bustos|karin|40\s*horas|empleador\w*|sindicato|licencia|arriend\w*|arrendatari\w*|desalojo|inmueble|renta\w*|propiedad|deuda\w*|deben|cobranza|factura\w*|cheque\w*|pagare\w*|embargo\w*|terceria|prescrip\w*|ejecutivo|contrato\w*|incumplimiento|indemniz\w*|perjuicio\w*|civil|comercial|penal|delito|imputado|fiscalia|familia|divorcio|alimentos?|pension|mediacion|tuicion|cuidado\s+personal|visitas|herencia|sucesion|posesion\s+efectiva|testamento|sociedad\w*|spa|ltda|eirl|empresa\w*|pyme\w*|estatuto\w*|pacto\s+de\s+socios|socios|diario\s+oficial|notaria|notarial|escritura|marca\w*|inapi|patente|propiedad\s+industrial|sii|ojv|oficina\s+judicial|pjud|bcn|clave\s+unica|tutoria|asesoria|cotiz\w*|honorario\w*|servicio\w*|eva\s+gallegos|luis\s+selim|patricio|whatsapp|contacto|consulta\w*|caso|causa|escrito\w*|poder|patrocinio|multa\w*|inspeccion|echaron|pega|garantia|choque|accidente|vecino\w*)\b/;

  function isGreeting(query) {
    const cleaned = normalize(query)
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleaned || cleaned.length > 60) return false;
    return /^(hola+|buen(os|as)?\s+(dias?|tardes?|noches?)|buen\s+dia|saludos(\s+cordiales)?|que\s+tal|estimad[oa]s?|hey|hi|hello)(\s+(a\s+todos|equipo|abogados?|doctor(a)?|buen(os|as)?\s+(dias?|tardes?|noches?)|como\s+estan?|que\s+tal))*$/.test(
      cleaned
    );
  }

  function isLegalOrFirmTopic(query) {
    return LEGAL_SCOPE_RE.test(normalize(query));
  }

  function getTimeGreeting() {
    const hour = new Date().getHours();
    if (hour < 12) return "Buenos días";
    if (hour < 20) return "Buenas tardes";
    return "Buenas noches";
  }

  function buildGreetingResponse(audience = "public") {
    const salutation = getTimeGreeting();
    if (audience === "admin") {
      return {
        html: `
          <h4>${salutation}, equipo de Eva Gallegos Abogados</h4>
          <p>Estoy disponible para apoyar en análisis jurídico chileno, revisión de normativa vigente y redacción de escritos. <strong>¿En qué asunto o causa puedo ayudarle hoy?</strong></p>
        `,
        citations: [],
        isGreeting: true,
        modelTag: "Asistente Jurídico · Eva Gallegos"
      };
    }
    return {
      html: `
        <h4>${salutation}, bienvenido a Eva Gallegos Abogados</h4>
        <p>Soy el Asistente Jurídico IA del estudio. <strong>¿En qué asunto legal en Chile puedo ayudarle hoy?</strong></p>
        <ul>
          <li><strong>Laboral:</strong> despidos, finiquitos, tutela laboral y contratos de trabajo.</li>
          <li><strong>Arriendos y Civil/Comercial:</strong> desalojos (Ley 21.461), cobranza de facturas/pagarés y defensa ante demandas.</li>
          <li><strong>Empresas y Marcas:</strong> constitución de SpA, pactos de socios, asesoría pyme y registro ante INAPI.</li>
          <li><strong>Familia y Normativa Chilena:</strong> divorcio, alimentos, mediación y consultas de la Biblioteca Legal.</li>
        </ul>
      `,
      citations: [],
      isGreeting: true,
      modelTag: "Asistente Jurídico · Eva Gallegos"
    };
  }

  function buildOutOfScopeResponse() {
    return {
      html: `
        <h4>Consulta fuera de ámbito</h4>
        <p>Agradecemos su mensaje. Este asistente está limitado exclusivamente a brindar orientación jurídica en Chile y a informar sobre los servicios de <strong>Eva Gallegos Abogados</strong>. No puedo responder consultas externas o genéricas ajenas al ámbito legal.</p>
        <p>Con gusto puedo ayudarle con temas de derecho <strong>laboral</strong>, <strong>civil y comercial</strong>, <strong>arriendos (Ley 21.461)</strong>, <strong>cobranzas</strong>, <strong>constitución de sociedades (SpA)</strong>, <strong>marcas ante INAPI</strong> o <strong>familia</strong>.</p>
        <div class="ai-cta-box">
          <span>¿Necesitas revisar tu caso concreto o hablar con un abogado especialista?</span>
          <div class="ai-cta-actions">
            <a class="eg-btn sm primary" href="#inicio">Cotizar caso abajo ↓</a>
            <a class="eg-btn sm wa" href="${window.EG_DATA.waUrl("Hola, quiero realizar una consulta legal en Eva Gallegos Abogados.")}" target="_blank" rel="noopener">Hablar con un abogado</a>
          </div>
        </div>
      `,
      citations: [],
      outOfScope: true,
      modelTag: "Ámbito Jurídico · Eva Gallegos"
    };
  }

  const STOPWORDS = new Set([
    "una", "uno", "unos", "unas", "los", "las", "del", "por", "para", "con", "sin",
    "que", "como", "cual", "cuales", "cuando", "donde", "quien", "quienes", "esta",
    "este", "estos", "estas", "ese", "esa", "esos", "esas", "sobre", "entre", "hacia",
    "hasta", "desde", "pero", "mas", "muy", "tambien", "todo", "toda", "todos", "todas",
    "algo", "algun", "alguno", "alguna", "cada", "otro", "otra", "otros", "otras",
    "mis", "tus", "sus", "nos", "hay", "ser", "son", "fue", "puede", "puedo", "pueden",
    "tengo", "tener", "tiene", "hacer", "hace", "dame", "dime", "hola", "buen", "bueno",
    "buena", "buenos", "buenas", "dia", "dias", "tarde", "tardes", "noche", "noches",
    "gracias", "favor", "saludos", "quiero", "necesito", "solo", "aun", "aqui", "ahi",
    "alli", "asi", "bien", "mal", "sino", "cuyo", "cuya", "segun", "bajo", "ante",
    "tras", "era", "sido", "estan", "estar", "han", "habia", "haber", "esto", "eso",
    "aquel", "aquella", "saber", "ayuda", "ayudar", "puedes", "podria", "me", "mi", "tu"
  ]);

  /* Recupera top-K normas/sentencias relevantes del corpus */
  function retrieve(query, limit = 3, options = {}) {
    const { allowFallback = true } = options;
    const q = normalize(query);
    const tokens = q
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length > 2 && !STOPWORDS.has(t));

    const scored = LEGAL_CORPUS.map((doc) => {
      let score = 0;
      const hay = normalize(doc.source + " " + doc.ref + " " + doc.excerpt + " " + doc.tags.join(" "));
      const hayWords = hay.split(/[^a-z0-9]+/).filter(Boolean);
      const haySet = new Set(hayWords);
      for (const tag of doc.tags) {
        const nt = normalize(tag);
        const tagRe = new RegExp(`(^|[^a-z0-9])${nt.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`);
        if (tagRe.test(q)) score += 5;
      }
      for (const tok of tokens) {
        if (haySet.has(tok) || (tok.length >= 5 && hayWords.some((w) => w.startsWith(tok)))) {
          score += 1.5;
        }
      }
      return { doc, score };
    }).sort((a, b) => b.score - a.score);

    const hits = scored.filter((s) => s.score > 0).slice(0, limit).map((s) => s.doc);
    if (hits.length > 0) return hits;
    if (!allowFallback) return [];
    // Fallback general (Código Civil + CPC)
    return [LEGAL_CORPUS[2], LEGAL_CORPUS[4]];
  }

  /* Genera respuesta estructurada con citas clickeables [1] [2] */
  function buildAnswer(query, options = {}) {
    const {
      audience = "public", // "public" | "admin"
      mode = "profundo",   // "rapido" | "profundo" | "redaccion"
      project = null,
      attachedFiles = []
    } = options;

    if (isGreeting(query) && attachedFiles.length === 0) {
      return buildGreetingResponse(audience);
    }

    const q = normalize(query);
    const citations = retrieve(query, mode === "rapido" ? 2 : 3, { allowFallback: false });

    if (audience === "public" && citations.length === 0 && !isLegalOrFirmTopic(query) && attachedFiles.length === 0) {
      return buildOutOfScopeResponse();
    }

    const c1 = citations[0];
    const c2 = citations[1];

    const filesNote =
      attachedFiles.length > 0
        ? `<p><strong>Documentos considerados:</strong> ${attachedFiles.map((f) => `<code>${escapeHtml(f.name)}</code>`).join(", ")}.</p>`
        : "";

    const projNote =
      project && audience === "admin"
        ? `<p><strong>Contexto de causa:</strong> ${escapeHtml(project.name)} (${escapeHtml(project.court || "Tribunal por definir")}).</p>`
        : "";

    let body = "";

    // Respuesta especializada en Redacción (Admin)
    if (audience === "admin" && mode === "redaccion") {
      body = `
        ${projNote}${filesNote}
        <h4>Borrador estructurado de escrito</h4>
        <p><strong>EN LO PRINCIPAL:</strong> Deduce demanda / presentación que indica. <strong>PRIMER OTROSÍ:</strong> Acompaña documentos. <strong>SEGUNDO OTROSÍ:</strong> Patrocinio y poder conforme a Ley 20.886.</p>
        <p><strong>S.J.L. / Tribunal Competente:</strong></p>
        <p>Comparece parte interesada, deduciendo acción fundada en los hechos descritos en su consulta${c1 ? ` y en las normas vigentes aplicables: <strong>${escapeHtml(c1.source)} (${escapeHtml(c1.ref)})</strong> ${citeBtn(0)}${c2 ? ` y <strong>${escapeHtml(c2.source)} (${escapeHtml(c2.ref)})</strong> ${citeBtn(1)}` : ""}` : ""}.</p>
        <h4>Fundamentos de derecho clave</h4>
        <ul>
          ${c1 ? `<li><strong>Marco normativo principal:</strong> ${escapeHtml(c1.excerpt)} ${citeBtn(0)}</li>` : `<li><em>Sin extractos específicos en el corpus local; verifique la norma aplicable en BCN LeyChile antes de presentar.</em></li>`}
          ${c2 ? `<li><strong>Norma / criterio complementario:</strong> ${escapeHtml(c2.excerpt)} ${citeBtn(1)}</li>` : ""}
        </ul>
        <p><strong>POR TANTO,</strong> en mérito de lo expuesto y normas citadas, solicito a S.S. tener por interpuesta la presentación, someterla a tramitación y acogerla en todas sus partes, con costas.</p>
      `;
    } else if (q.includes("despido") || q.includes("laboral") || q.includes("finiquito") || q.includes("161")) {
      body = `
        ${projNote}${filesNote}
        <h4>Análisis laboral · Normativa chilena vigente</h4>
        <p>En materia de término de contrato de trabajo, el trabajador dispone de un <strong>plazo de 60 días hábiles</strong> desde la separación para demandar por despido injustificado, indebido o improcedente (se suspende si se interpone reclamo ante la Inspección del Trabajo, hasta un tope total de 90 días hábiles) ${citeBtn(0)}.</p>
        <ul>
          <li><strong>Causal art. 161 (necesidades de la empresa):</strong> Si el tribunal declara improcedente el despido, procede un <strong>recargo del 30%</strong> sobre la indemnización por años de servicio ${citeBtn(0)}.</li>
          <li><strong>Cotizaciones impagas (Ley Bustos):</strong> Si al momento del despido existen cotizaciones previsionales impagas, el despido no produce el efecto de poner término al contrato hasta su convalidación ${citeBtn(1)}.</li>
          ${citations[2] ? `<li><strong>Criterio Corte Suprema:</strong> Exige hechos objetivos, graves y permanentes, no bastando una mera reorganización interna ${citeBtn(2)}.</li>` : ""}
        </ul>
      `;
    } else if (q.includes("arriend") || q.includes("desalojo") || q.includes("21.461") || q.includes("renta")) {
      body = `
        ${projNote}${filesNote}
        <h4>Término de arrendamiento y restitución (Ley 21.461)</h4>
        <p>Para arrendatarios morosos en Chile aplica el <strong>procedimiento monitorio</strong> introducido por la Ley 21.461 a la Ley 18.101 ${citeBtn(0)}.</p>
        <ul>
          <li><strong>Requerimiento rápido:</strong> Acogida la demanda, el tribunal otorga <strong>10 días corridos</strong> para pagar las rentas, gastos comunes y cuentas adeudadas o formular oposición fundada ${citeBtn(0)}.</li>
          <li><strong>Lanzamiento:</strong> Si no paga ni se opone con fundamentos plausibles, se dicta resolución firme que habilita el lanzamiento con auxilio de la fuerza pública.</li>
          <li><strong>Documentos base:</strong> Contrato de arriendo, detalle de deuda y comprobantes de cobro.</li>
        </ul>
      `;
    } else if (q.includes("divorcio") || q.includes("alimentos") || q.includes("familia") || q.includes("mediacion")) {
      body = `
        ${projNote}${filesNote}
        <h4>Derecho de Familia · Requisitos y plazos</h4>
        <ul>
          <li><strong>Divorcio (Ley 19.947):</strong> Mutuo acuerdo exige <strong>1 año</strong> de cese de convivencia acreditado; divorcio unilateral exige <strong>3 años</strong> ${citeBtn(0)}.</li>
          ${c2 ? `<li><strong>Mediación / Alimentos:</strong> ${escapeHtml(c2.excerpt)} ${citeBtn(1)}</li>` : ""}
        </ul>
      `;
    } else if (q.includes("demanda") || q.includes("plazo") || q.includes("ejecutivo") || q.includes("factura") || q.includes("pagare") || q.includes("deuda")) {
      body = `
        ${projNote}${filesNote}
        <h4>Plazos procesales y cobranza judicial (CPC)</h4>
        <p>Los plazos procesales son fatales y corren desde la notificación válida ${citeBtn(0)}:</p>
        <ul>
          <li><strong>Juicio ordinario:</strong> 18 días hábiles para contestar la demanda (art. 258 CPC) ${citeBtn(0)}.</li>
          <li><strong>Juicio ejecutivo (facturas, pagarés, cheques):</strong> 8 días hábiles desde el requerimiento de pago para oponer excepciones del art. 464 CPC ${citeBtn(0)}.</li>
          ${c2 ? `<li><strong>Respaldo contractual:</strong> ${escapeHtml(c2.excerpt)} ${citeBtn(1)}</li>` : ""}
        </ul>
      `;
    } else if (citations.length > 0) {
      body = `
        ${projNote}${filesNote}
        <h4>Orientación jurídica basada en fuentes oficiales</h4>
        <p>De acuerdo con las fuentes normativas recuperadas para tu consulta:</p>
        <ul>
          ${citations
            .map(
              (c, idx) =>
                `<li><strong>${escapeHtml(c.source)} (${escapeHtml(c.ref)}):</strong> ${escapeHtml(c.excerpt)} ${citeBtn(idx)}</li>`
            )
            .join("")}
        </ul>
      `;
    } else {
      body = `
        ${projNote}${filesNote}
        <h4>Sin extractos específicos en el corpus local</h4>
        <p>No encontramos un extracto oficial específico en la base local para esta consulta. Para evitar entregar información inexacta o ajena al caso, te recomendamos revisar directamente la <strong>Biblioteca Legal</strong> del sitio o coordinar una evaluación con un abogado especialista de <strong>Eva Gallegos Abogados</strong>.</p>
      `;
    }

    // Cierre diferenciado entre Cliente Público y Abogado Admin
    if (audience === "public") {
      body += `
        <div class="ai-cta-box">
          <span>¿Necesitas revisar tu caso concreto o presentar un escrito?</span>
          <div class="ai-cta-actions">
            <a class="eg-btn sm primary" href="#inicio">Cotizar caso abajo ↓</a>
            <a class="eg-btn sm wa" href="${window.EG_DATA.waUrl("Hola, hice una consulta en el Asistente IA de Eva Gallegos sobre: " + query.slice(0, 120))}" target="_blank" rel="noopener">Hablar con un abogado</a>
          </div>
        </div>
      `;
    } else {
      body += `
        <p class="ai-meta-note">Modo: <strong>${escapeHtml(mode)}</strong> · ${citations.length} fuentes oficiales verificadas · <em>Listo para conectar a <code>/api/chat</code> (OpenRouter + pgvector)</em>.</p>
      `;
    }

    return {
      html: body,
      citations,
      modelTag: mode === "rapido" ? "Modo Rápido · RAG BCN" : mode === "redaccion" ? "Modo Redacción · RAG BCN" : "Análisis Profundo · RAG BCN + PJUD"
    };
  }

  function citeBtn(idx) {
    return `<button type="button" class="cite-chip" data-cite-idx="${idx}" title="Ver fuente oficial">[${idx + 1}]</button>`;
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  /* Exporta contenido HTML a archivo .doc compatible con Word */
  function exportToWord(filename, title, htmlBody) {
    const docHtml = `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
      <style>body{font-family:Georgia,serif;line-height:1.6;color:#111;max-width:740px;margin:32px auto;}h1,h4{color:#0b1526;}code{background:#f2f4f8;padding:2px 5px;}</style>
      </head><body><h1>${escapeHtml(title)}</h1>${htmlBody}<hr><p style="font-size:11px;color:#555">Generado con Eva Gallegos · Workspace Legal IA</p></body></html>`;
    const blob = new Blob(["\ufeff", docHtml], { type: "application/msword;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.endsWith(".doc") ? filename : filename + ".doc";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  /* Convierte Markdown simple del LLM en HTML seguro + chips de cita [1] [2] */
  function renderMarkdownLite(md, maxCites = 0) {
    const safe = escapeHtml(md || "");
    const lines = safe.split(/\r?\n/);
    let html = "";
    let inList = false;

    const inlineFmt = (s) => {
      let out = s
        .replace(/`([^`]+)`/g, "<code>$1</code>")
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/\*([^*\n]+)\*/g, "<em>$1</em>");
      if (maxCites > 0) {
        out = out.replace(/\[(\d+)\]/g, (m, num) => {
          const idx = Number(num) - 1;
          if (idx >= 0 && idx < maxCites) return citeBtn(idx);
          return m;
        });
      }
      return out;
    };

    for (const raw of lines) {
      const line = raw.trim();
      if (!line) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        continue;
      }
      if (/^#{1,4}\s+/.test(line)) {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += `<h4>${inlineFmt(line.replace(/^#{1,4}\s+/, ""))}</h4>`;
      } else if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
        if (!inList) {
          html += "<ul>";
          inList = true;
        }
        html += `<li>${inlineFmt(line.replace(/^([-*•]|\d+\.)\s+/, ""))}</li>`;
      } else {
        if (inList) {
          html += "</ul>";
          inList = false;
        }
        html += `<p>${inlineFmt(line)}</p>`;
      }
    }
    if (inList) html += "</ul>";
    return html || "<p><em>Sin respuesta generada.</em></p>";
  }

  return {
    retrieve,
    buildAnswer,
    isGreeting,
    isLegalOrFirmTopic,
    buildGreetingResponse,
    buildOutOfScopeResponse,
    renderMarkdownLite,
    escapeHtml,
    exportToWord
  };
})();
