/* ==========================================================================
   Controlador Versión Pública (index.html)
   Prompteador Clean-Room + Biblioteca Legal (Prompts Rápidos) + Hero2 + Carro
   ========================================================================== */

(function () {
  const {
    LEGAL_LIBRARY,
    DEMAND_TYPES,
    PACKS,
    TARIFF,
    LAWYERS,
    clp,
    waUrl
  } = window.EG_DATA;
  const {
    buildAnswer,
    retrieve,
    isGreeting,
    buildGreetingResponse,
    renderMarkdownLite,
    escapeHtml
  } = window.EG_RAG;
  const OR = window.EG_AI;

  const $ = (id) => document.getElementById(id);

  let attachedFiles = [];
  let lastCitations = [];
  let cart = [];

  function showToast(msg) {
    const t = $("egToast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._timer);
    t._timer = setTimeout(() => t.classList.remove("show"), 2600);
  }

  /* ------------------------------------------------------------------------
     1. Prompteador Público (Agente IA Legal)
     ------------------------------------------------------------------------ */
  function initAgent() {
    const feed = $("pubFeed");
    const input = $("pubPromptInput");
    const sendBtn = $("pubSendBtn");
    const clearBtn = $("pubClearBtn");
    const fileInput = $("pubFileInput");

    function renderWelcome() {
      feed.classList.remove("has-chat");
      feed.innerHTML = `
        <div class="pub-msg assistant">
          <div class="pub-bubble">
            <h4>Asistente Jurídico IA · Eva Gallegos</h4>
            <p>Consulta tu caso legal en Chile con <strong>citas verificables</strong> de la BCN y el Poder Judicial, o usa un prompt rápido abajo.</p>
          </div>
        </div>
      `;
    }

    function renderFileTags() {
      const box = $("pubFileTags");
      box.innerHTML = attachedFiles
        .map(
          (f, i) =>
            `<span class="file-tag"><i class="fi fi-rr-document" aria-hidden="true"></i> ${escapeHtml(f.name)} <button type="button" data-rm-file="${i}" aria-label="Quitar">×</button></span>`
        )
        .join("");
      box.querySelectorAll("[data-rm-file]").forEach((btn) => {
        btn.onclick = () => {
          attachedFiles.splice(Number(btn.dataset.rmFile), 1);
          renderFileTags();
        };
      });
    }

    function submitQuery(rawText) {
      const text = (rawText !== undefined ? rawText : input.value).trim();
      if (!text) return;

      input.value = "";
      input.style.height = "44px";

      const filesSnapshot = [...attachedFiles];
      attachedFiles = [];
      renderFileTags();

      // Mensaje usuario
      feed.classList.add("has-chat");
      const userEl = document.createElement("div");
      userEl.className = "pub-msg user";
      userEl.innerHTML = `<div class="pub-bubble">${escapeHtml(text)}${
        filesSnapshot.length
          ? `<div style="margin-top:6px;font-size:12px;opacity:.85">Adjuntos: ${filesSnapshot.map((f) => escapeHtml(f.name)).join(", ")}</div>`
          : ""
      }</div>`;
      feed.appendChild(userEl);

      // Indicador escribiendo
      const loadingEl = document.createElement("div");
      loadingEl.className = "pub-msg assistant";
      loadingEl.innerHTML = `<div class="pub-bubble"><span class="typing-dots"><span></span><span></span><span></span></span> <span style="margin-left:8px;color:var(--ink-secondary);font-size:13px">Buscando normativa oficial chilena…</span></div>`;
      feed.appendChild(loadingEl);
      feed.scrollTop = feed.scrollHeight;

      const labelEl = $("pubEngineLabel");
      if (labelEl) {
        labelEl.innerHTML = "<strong>Asistente Público</strong>";
      }

      if (isGreeting(text) && filesSnapshot.length === 0) {
        const greet = buildGreetingResponse("public");
        loadingEl.innerHTML = `<div class="pub-bubble">${greet.html}</div>`;
        feed.scrollTop = feed.scrollHeight;
        return;
      }

      const citations = retrieve(text, 3, { allowFallback: false });

      const attachCiteButtons = (container, cites) => {
        container.querySelectorAll("[data-cite-idx]").forEach((btn) => {
          btn.onclick = () => openCitationModal(cites[Number(btn.dataset.citeIdx)]);
        });
      };

      const renderCitesStrip = (cites) =>
        cites
          .map(
            (c, i) =>
              `<button type="button" class="cite-card-mini" data-cite-idx="${i}"><strong>[${i + 1}]</strong> ${escapeHtml(c.source)} · ${escapeHtml(c.ref)}</button>`
          )
          .join("");

      if (OR && OR.isReady()) {
        const bubble = loadingEl.querySelector(".pub-bubble");
        OR.streamChat({
          query: text,
          citations,
          audience: "public",
          mode: "profundo",
          attachedFiles: filesSnapshot,
          onDelta: (fullText) => {
            bubble.innerHTML = renderMarkdownLite(fullText, citations.length);
            feed.scrollTop = feed.scrollHeight;
          }
        })
          .then((res) => {
            lastCitations = citations;
            const pLabel = res.providerLabel || OR.getActiveProviderLabel();
            const switchNote = res.switchedFrom
              ? ` · <em>auto desde ${escapeHtml(res.switchedFrom)}</em>`
              : "";
            loadingEl.innerHTML = `
              <div class="pub-bubble">${renderMarkdownLite(res.text, citations.length)}
                <p style="margin-top:10px;font-size:11.5px;color:var(--ink-muted)">Respondido con <strong>${escapeHtml(pLabel)}</strong> · <code>${escapeHtml(res.model)}</code>${switchNote}</p>
                <div class="ai-cta-box">
                  <span>¿Necesitas revisar tu caso concreto o presentar un escrito?</span>
                  <div class="ai-cta-actions">
                    <a class="eg-btn sm primary" href="#inicio">Cotizar caso abajo ↓</a>
                    <a class="eg-btn sm wa" href="${waUrl("Hola, hice una consulta en el Asistente IA de Eva Gallegos sobre: " + text.slice(0, 120))}" target="_blank" rel="noopener">Hablar con un abogado</a>
                  </div>
                </div>
              </div>
              ${citations.length > 0 ? `<div class="cite-strip">${renderCitesStrip(citations)}</div>` : ""}
            `;
            attachCiteButtons(loadingEl, citations);
            feed.scrollTop = feed.scrollHeight;
          })
          .catch((err) => {
            const res = buildAnswer(text, {
              audience: "public",
              mode: "profundo",
              attachedFiles: filesSnapshot
            });
            lastCitations = res.citations;
            loadingEl.innerHTML = `
              <div class="pub-bubble"><p style="color:var(--danger);font-size:13px"><strong>Error ${escapeHtml(OR.getActiveProviderLabel())}:</strong> ${escapeHtml(err.message)} — mostrando orientación RAG local.</p>${res.html}</div>
              ${res.citations.length > 0 ? `<div class="cite-strip">${renderCitesStrip(res.citations)}</div>` : ""}
            `;
            attachCiteButtons(loadingEl, res.citations);
            feed.scrollTop = feed.scrollHeight;
          });
        return;
      }

      setTimeout(() => {
        const res = buildAnswer(text, {
          audience: "public",
          mode: "profundo",
          attachedFiles: filesSnapshot
        });
        lastCitations = res.citations;

        loadingEl.innerHTML = `
          <div class="pub-bubble">${res.html}</div>
          ${res.citations.length > 0 ? `<div class="cite-strip">${renderCitesStrip(res.citations)}</div>` : ""}
        `;
        attachCiteButtons(loadingEl, res.citations);
        feed.scrollTop = feed.scrollHeight;
      }, 420);
    }

    sendBtn.onclick = () => submitQuery();
    clearBtn.onclick = () => {
      renderWelcome();
      showToast("Conversación reiniciada");
    };

    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        submitQuery();
      }
    });

    input.addEventListener("input", () => {
      input.style.height = "44px";
      input.style.height = Math.min(input.scrollHeight, 150) + "px";
    });

    fileInput.addEventListener("change", (e) => {
      const incoming = [...e.target.files].slice(0, 5);
      incoming.forEach((f) => attachedFiles.push({ name: f.name, size: f.size }));
      fileInput.value = "";
      renderFileTags();
    });

    document.querySelectorAll("[data-quick-prompt]").forEach((btn) => {
      btn.onclick = () => submitQuery(btn.dataset.quickPrompt);
    });

    renderWelcome();

    // Exponer para que la Biblioteca Legal inyecte prompts rápidos
    window.EG_PUBLIC_ASK = function (promptText) {
      const stage = $("agente-ia");
      if (stage) stage.scrollIntoView({ behavior: "smooth", block: "start" });
      setTimeout(() => submitQuery(promptText), 240);
    };
  }

  function openCitationModal(cite) {
    if (!cite) return;
    $("citeModalTitle").textContent = `${cite.source} — ${cite.ref}`;
    $("citeModalMeta").textContent = `${cite.origin} · ${cite.date}`;
    $("citeModalExcerpt").textContent = cite.excerpt;
    $("citeModalLink").href = cite.url;
    $("citeBackdrop").classList.add("open");
  }

  /* ------------------------------------------------------------------------
     2. Biblioteca Legal (de PG-Panel-Abogado_1.html) como Prompts Rápidos
     ------------------------------------------------------------------------ */
  function initLibrary() {
    const grid = $("legalLibraryGrid");
    grid.innerHTML = LEGAL_LIBRARY.map(
      (item) => `
      <article class="lib-card">
        <div>
          <div class="lib-card-head">
            <span class="lib-card-ico" aria-hidden="true"><i class="fi ${escapeHtml(item.icon || "fi-rr-book-alt")}"></i></span>
            <small>${escapeHtml(item.kind)}</small>
          </div>
          <h3>${escapeHtml(item.title)}</h3>
          <p>${escapeHtml(item.subtitle)}</p>
        </div>
        <div class="lib-card-actions">
          <button type="button" class="eg-btn xs ghost-gold" data-lib-prompt="${escapeHtml(item.quickPrompt)}">
            <i class="fi fi-rr-bolt" aria-hidden="true"></i> Prompt rápido
          </button>
          <a class="lib-link" href="${item.url}" target="_blank" rel="noopener">Fuente oficial ↗</a>
        </div>
      </article>
    `
    ).join("");

    grid.querySelectorAll("[data-lib-prompt]").forEach((btn) => {
      btn.onclick = () => {
        if (window.EG_PUBLIC_ASK) window.EG_PUBLIC_ASK(btn.dataset.libPrompt);
      };
    });

    // Buscador oficial en Ley Chile + botón para consultar al agente
    const form = $("leyChileForm");
    const qInput = $("leyChileInput");
    const resBox = $("leyChileResult");

    form.onsubmit = (e) => {
      e.preventDefault();
      const q = qInput.value.trim();
      if (!q) return;
      const url = "https://www.bcn.cl/leychile/consulta/listaresultadosimple?cadena=" + encodeURIComponent(q);
      resBox.hidden = false;
      resBox.innerHTML = `
        Resultado oficial: <a href="${url}" target="_blank" rel="noopener">Abrir «${escapeHtml(q)}» en BCN Ley Chile ↗</a>
        &nbsp;·&nbsp;
        <button type="button" class="eg-btn xs primary" id="askFromSearchBtn">Consultar al Agente IA</button>
      `;
      $("askFromSearchBtn").onclick = () => {
        window.EG_PUBLIC_ASK(`Explícame qué regula la normativa chilena sobre: ${q}`);
      };
    };
  }

  /* ------------------------------------------------------------------------
     3. Formulario de Contacto y Evaluación en 4 pasos (#cotizar)
     ------------------------------------------------------------------------ */
  function initCotizador() {
    const body = $("cotizadorBody");
    if (!body) return;

    const STEP_META = [
      { label: "Materia" },
      { label: "Contexto" },
      { label: "Tus datos" },
      { label: "Envío" }
    ];

    const URGENCY_OPTIONS = [
      "Plazo urgente (esta semana)",
      "Pronto (este mes)",
      "Preventivo / evaluación"
    ];

    const CHANNEL_OPTIONS = [
      "WhatsApp",
      "Llamada",
      "Videollamada (15 min)"
    ];

    const state = {
      step: 0,
      maxStepReached: 0,
      demandId: null,
      choice: "",
      urgency: "Pronto (este mes)",
      docs: [],
      name: "",
      phone: "",
      email: "",
      channel: "WhatsApp",
      details: "",
      sent: false,
      folio: ""
    };

    const getDemand = () => DEMAND_TYPES.find((d) => d.id === state.demandId) || null;

    function generateFolio() {
      const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
      let code = "EG-";
      for (let i = 0; i < 4; i++) {
        code += chars[Math.floor(Math.random() * chars.length)];
      }
      return code;
    }

    function resetWizard() {
      state.step = 0;
      state.maxStepReached = 0;
      state.demandId = null;
      state.choice = "";
      state.urgency = "Pronto (este mes)";
      state.docs = [];
      state.name = "";
      state.phone = "";
      state.email = "";
      state.channel = "WhatsApp";
      state.details = "";
      state.sent = false;
      state.folio = "";
      render();
    }

    function buildLeadMessage() {
      const demand = getDemand();
      if (!demand) return "Hola, necesito evaluación legal en Eva Gallegos Abogados.";
      const lawyer = LAWYERS[demand.lawyer];
      const lines = [
        `Hola, envío solicitud de evaluación legal en Eva Gallegos Abogados${state.folio ? ` (Folio ${state.folio})` : ""}.`,
        "",
        `• Materia: ${demand.title}`,
        state.choice ? `• Situación: ${state.choice}` : null,
        `• Urgencia: ${state.urgency}`,
        `• Abogado asignado: ${lawyer.name} (${lawyer.role})`,
        "",
        `• Nombre: ${state.name.trim()}`,
        `• Teléfono / WhatsApp: ${state.phone.trim()}`,
        state.email.trim() ? `• Correo: ${state.email.trim()}` : null,
        `• Contacto preferido: ${state.channel}`,
        state.docs.length ? `• Documentos disponibles: ${state.docs.join(", ")}` : null,
        state.details.trim() ? `• Resumen del caso: ${state.details.trim()}` : null
      ].filter((line) => line !== null);
      return lines.join("\n");
    }

    function renderStepperHtml() {
      return `
        <nav class="cot-stepper" aria-label="Progreso de solicitud">
          ${STEP_META.map((s, i) => {
            const isActive = i === state.step;
            const isDone = i < state.step || (state.sent && i === 3);
            const isReachable = i <= state.maxStepReached && (i === 0 || Boolean(state.demandId));
            const cls = [
              "cot-step-item",
              isActive ? "is-active" : "",
              isDone && !isActive ? "is-done" : "",
              isReachable ? "is-reachable" : ""
            ].filter(Boolean).join(" ");
            return `
              <button type="button" class="${cls}" data-step-nav="${i}" ${isReachable ? "" : "disabled"} ${isActive ? 'aria-current="step"' : ""}>
                <span class="cot-step-num">${isDone && !isActive ? '<i class="fi fi-rr-check" aria-hidden="true"></i>' : String(i + 1).padStart(2, "0")}</span>
                <span class="cot-step-label">${escapeHtml(s.label)}</span>
              </button>
            `;
          }).join("")}
        </nav>
      `;
    }

    function bindStepper() {
      body.querySelectorAll("[data-step-nav]").forEach((btn) => {
        btn.onclick = () => {
          const target = Number(btn.dataset.stepNav);
          if (target <= state.maxStepReached && (target === 0 || Boolean(state.demandId))) {
            state.step = target;
            render();
          }
        };
      });
    }

    function renderStep0() {
      const selected = getDemand();
      const lawyer = selected ? LAWYERS[selected.lawyer] : null;
      return `
        <div class="cot-panel" id="cotStep0">
          <p class="cot-panel-intro">Selecciona tu situación para asignarte al abogado especialista y preparar tu auditoría inicial sin costo.</p>
          <div class="cot-case-grid" role="radiogroup" aria-label="Tipo de caso legal">
            ${DEMAND_TYPES.map((d) => {
              const active = state.demandId === d.id;
              return `
                <button type="button" class="cot-case-btn${active ? " is-selected" : ""}" data-select-demand="${escapeHtml(d.id)}" role="radio" aria-checked="${active}">
                  <div class="cot-case-top">
                    <span class="cot-case-ico" aria-hidden="true"><i class="fi ${escapeHtml(d.icon || "fi-rr-scale")}"></i></span>
                    <span class="cot-case-check" aria-hidden="true"><i class="fi fi-rr-check"></i></span>
                  </div>
                  <div class="cot-case-meta">
                    <b>${escapeHtml(d.title)}</b>
                    <small>${escapeHtml(d.subtitle)}</small>
                  </div>
                  ${d.urgent ? `<span class="eg-pill ok cot-case-tag">Urgente</span>` : ""}
                </button>
              `;
            }).join("")}
          </div>
          ${lawyer ? `
            <div class="cot-lawyer-preview">
              <span class="cot-lp-dot" aria-hidden="true"></span>
              <div>
                <strong>${escapeHtml(lawyer.name)}</strong>
                <span>Área ${escapeHtml(lawyer.role)} · Auditoría inicial gratis</span>
              </div>
            </div>
          ` : ""}
          <p class="cot-inline-err" id="cotStep0Err" hidden>Selecciona una materia para continuar.</p>
          <div class="cot-nav-bar">
            <span class="cot-nav-hint">Paso 1 de 4 · Auditoría sin costo</span>
            <button type="button" class="eg-btn primary sm" id="cotNext0">Continuar <i class="fi fi-rr-arrow-small-right" aria-hidden="true"></i></button>
          </div>
        </div>
      `;
    }

    function renderStep1() {
      const demand = getDemand();
      const choices =
        demand.kind === "amount"
          ? ["Cuantía menor", "Cuantía media", "Cuantía alta", "Gran cuantía / corporativa"]
          : demand.choices;

      return `
        <div class="cot-panel" id="cotStep1">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap">
            <span class="eg-pill">${escapeHtml(demand.title)}</span>
            <span style="font-size:12px;color:var(--ink-muted)">${escapeHtml(LAWYERS[demand.lawyer].role)}</span>
          </div>

          <div class="cot-group">
            <h4 class="cot-panel-title">${escapeHtml(demand.question)}</h4>
            <div class="cot-choice-grid" role="radiogroup" aria-label="${escapeHtml(demand.question)}">
              ${choices.map((ch) => {
                const active = state.choice === ch;
                return `
                  <button type="button" class="cot-choice-btn${active ? " is-selected" : ""}" data-select-choice="${escapeHtml(ch)}" role="radio" aria-checked="${active}">
                    <span>${escapeHtml(ch)}</span>
                    ${active ? `<i class="fi fi-rr-check" aria-hidden="true"></i>` : ""}
                  </button>
                `;
              }).join("")}
            </div>
          </div>

          <div class="cot-group">
            <span class="cot-group-label">Urgencia del caso</span>
            <div class="cot-urgency-row" role="radiogroup" aria-label="Urgencia del caso">
              ${URGENCY_OPTIONS.map((urg) => {
                const active = state.urgency === urg;
                const shortLabel =
                  urg.startsWith("Plazo") ? "Plazo urgente" :
                  urg.startsWith("Pronto") ? "Este mes" : "Preventivo";
                return `<button type="button" class="cot-urgency-btn${active ? " is-selected" : ""}" data-select-urgency="${escapeHtml(urg)}" role="radio" aria-checked="${active}" title="${escapeHtml(urg)}">${escapeHtml(shortLabel)}</button>`;
              }).join("")}
            </div>
          </div>

          ${Array.isArray(demand.docs) && demand.docs.length ? `
            <div class="cot-group">
              <span class="cot-group-label">¿Qué antecedentes tienes a mano? (opcional)</span>
              <div class="cot-docs-wrap">
                ${demand.docs.map((doc) => {
                  const active = state.docs.includes(doc);
                  return `
                    <button type="button" class="cot-doc-chip${active ? " is-selected" : ""}" data-toggle-doc="${escapeHtml(doc)}" aria-pressed="${active}">
                      <i class="fi ${active ? "fi-rr-check" : "fi-rr-plus"}" aria-hidden="true"></i>
                      <span>${escapeHtml(doc)}</span>
                    </button>
                  `;
                }).join("")}
              </div>
            </div>
          ` : ""}

          <p class="cot-inline-err" id="cotStep1Err" hidden>Elige una opción para describir tu situación.</p>

          <div class="cot-nav-bar">
            <button type="button" class="eg-btn sm" id="cotBack1"><i class="fi fi-rr-arrow-small-left" aria-hidden="true"></i> Volver</button>
            <button type="button" class="eg-btn primary sm" id="cotNext1">Continuar <i class="fi fi-rr-arrow-small-right" aria-hidden="true"></i></button>
          </div>
        </div>
      `;
    }

    function renderStep2() {
      return `
        <form class="cot-panel" id="cotDataForm" novalidate>
          <p class="cot-panel-intro">Indícanos tus datos para enviarte la evaluación inicial y coordinar con el abogado del área.</p>

          <div class="cot-form-grid">
            <div class="cot-field full">
              <label class="cot-label" for="cotName">Nombre completo *</label>
              <input class="cot-input" id="cotName" type="text" autocomplete="name" placeholder="Ej: Camila Morales Pérez" value="${escapeHtml(state.name)}" required>
              <span class="cot-field-err" id="cotNameErr" hidden></span>
            </div>

            <div class="cot-field">
              <label class="cot-label" for="cotPhone">WhatsApp / Teléfono *</label>
              <input class="cot-input" id="cotPhone" type="tel" autocomplete="tel" placeholder="+56 9 1234 5678" value="${escapeHtml(state.phone)}" required>
              <span class="cot-field-err" id="cotPhoneErr" hidden></span>
            </div>

            <div class="cot-field">
              <label class="cot-label" for="cotEmail">Correo electrónico (opcional)</label>
              <input class="cot-input" id="cotEmail" type="email" autocomplete="email" placeholder="nombre@correo.cl" value="${escapeHtml(state.email)}">
              <span class="cot-field-err" id="cotEmailErr" hidden></span>
            </div>

            <div class="cot-field full">
              <span class="cot-label">¿Cómo prefieres que te contactemos?</span>
              <div class="cot-channel-row" role="radiogroup" aria-label="Canal de contacto preferido">
                ${CHANNEL_OPTIONS.map((ch) => {
                  const active = state.channel === ch;
                  return `<button type="button" class="cot-channel-btn${active ? " is-selected" : ""}" data-select-channel="${escapeHtml(ch)}" role="radio" aria-checked="${active}">${escapeHtml(ch)}</button>`;
                }).join("")}
              </div>
            </div>

            <div class="cot-field full">
              <label class="cot-label" for="cotDetails">Breve resumen de tu caso (opcional)</label>
              <textarea class="cot-textarea" id="cotDetails" maxlength="400" placeholder="Cuéntanos fechas clave, contraparte o qué necesitas resolver...">${escapeHtml(state.details)}</textarea>
              <div class="cot-char-row">
                <span>Confidencial · uso exclusivo para revisión del abogado.</span>
                <span id="cotCharCount">${state.details.length} / 400</span>
              </div>
            </div>
          </div>

          <div class="cot-nav-bar">
            <button type="button" class="eg-btn sm" id="cotBack2"><i class="fi fi-rr-arrow-small-left" aria-hidden="true"></i> Volver</button>
            <button type="submit" class="eg-btn primary sm">Revisar solicitud <i class="fi fi-rr-arrow-small-right" aria-hidden="true"></i></button>
          </div>
        </form>
      `;
    }

    function renderStep3() {
      const demand = getDemand();
      const lawyer = LAWYERS[demand.lawyer];
      return `
        <div class="cot-panel" id="cotStep3">
          ${state.sent ? `
            <div class="cot-sent-banner" role="status">
              <strong><i class="fi fi-rr-check" aria-hidden="true"></i> Solicitud preparada · Folio ${escapeHtml(state.folio)}</strong>
              <span>Tu resumen quedó listo para envío directo. ${escapeHtml(lawyer.name)} revisará tus antecedentes y te responderá por ${escapeHtml(state.channel)}.</span>
            </div>
          ` : ""}

          <div class="cot-assigned-card">
            <img class="cot-assigned-avatar" src="${escapeHtml(lawyer.photo || "")}" alt="${escapeHtml(lawyer.name)}">
            <div class="cot-assigned-info">
              <span class="eg-pill" style="align-self:flex-start">${escapeHtml(lawyer.role)}</span>
              <strong>${escapeHtml(lawyer.name)}</strong>
              <small>Auditoría inicial gratis · Valor por escrito antes de iniciar</small>
            </div>
          </div>

          <div class="cot-final-summary">
            <div class="cot-summary-head">
              <span>Resumen de tu solicitud</span>
              <div class="cot-summary-edit-links">
                <button type="button" class="cot-link-btn" data-jump-step="0">Editar caso</button>
                <button type="button" class="cot-link-btn" data-jump-step="2">Editar datos</button>
              </div>
            </div>
            <div class="cot-summary-grid">
              <div class="cot-summary-item">
                <small>Materia</small>
                <strong>${escapeHtml(demand.title)}</strong>
              </div>
              <div class="cot-summary-item">
                <small>Situación</small>
                <strong>${escapeHtml(state.choice)}</strong>
              </div>
              <div class="cot-summary-item">
                <small>Urgencia</small>
                <strong>${escapeHtml(state.urgency)}</strong>
              </div>
              <div class="cot-summary-item">
                <small>Contacto preferido</small>
                <strong>${escapeHtml(state.channel)}</strong>
              </div>
              <div class="cot-summary-item">
                <small>Nombre</small>
                <strong>${escapeHtml(state.name)}</strong>
              </div>
              <div class="cot-summary-item">
                <small>Teléfono / WhatsApp</small>
                <strong>${escapeHtml(state.phone)}</strong>
              </div>
              ${state.email.trim() ? `
                <div class="cot-summary-item full">
                  <small>Correo</small>
                  <strong>${escapeHtml(state.email)}</strong>
                </div>
              ` : ""}
              ${state.docs.length ? `
                <div class="cot-summary-item full">
                  <small>Antecedentes disponibles</small>
                  <strong>${escapeHtml(state.docs.join(" · "))}</strong>
                </div>
              ` : ""}
              ${state.details.trim() ? `
                <div class="cot-summary-item full">
                  <small>Resumen</small>
                  <strong>${escapeHtml(state.details)}</strong>
                </div>
              ` : ""}
            </div>
          </div>

          <details class="cot-includes-box">
            <summary>
              <span>Qué incluye la revisión de este servicio</span>
              <i class="fi fi-rr-angle-small-down" aria-hidden="true"></i>
            </summary>
            <ul>
              ${demand.includes.map((inc) => `<li>${escapeHtml(inc)}</li>`).join("")}
            </ul>
          </details>

          <div class="cot-final-actions">
            <button type="button" class="eg-btn primary" id="cotSendWaBtn">
              <i class="fi fi-rr-comment" aria-hidden="true"></i>
              ${state.sent ? "Abrir WhatsApp nuevamente" : "Enviar solicitud por WhatsApp"}
            </button>
            <div class="cot-final-secondary">
              <button type="button" class="eg-btn sm" id="cotCopyBtn">Copiar resumen</button>
              <button type="button" class="eg-btn ghost-gold sm" id="cotAddTutoria">Agendar tutoría ($30.000)</button>
            </div>
          </div>

          <div class="cot-nav-bar">
            <button type="button" class="eg-btn sm" id="cotBack3"><i class="fi fi-rr-arrow-small-left" aria-hidden="true"></i> Volver</button>
            <button type="button" class="eg-btn xs" id="cotReset">Nueva consulta</button>
          </div>
        </div>
      `;
    }

    function render() {
      if (state.step > 0 && !getDemand()) state.step = 0;

      const content =
        state.step === 0 ? renderStep0() :
        state.step === 1 ? renderStep1() :
        state.step === 2 ? renderStep2() :
        renderStep3();

      body.innerHTML = `<div class="cot-wizard">${renderStepperHtml()}${content}</div>`;
      bindStepper();

      if (state.step === 0) {
        body.querySelectorAll("[data-select-demand]").forEach((btn) => {
          btn.onclick = () => {
            const nextId = btn.dataset.selectDemand;
            if (state.demandId !== nextId) {
              const d = DEMAND_TYPES.find((x) => x.id === nextId);
              state.demandId = nextId;
              state.choice = "";
              state.docs = [];
              state.urgency = d && d.urgent ? "Plazo urgente (esta semana)" : "Pronto (este mes)";
              state.sent = false;
            }
            render();
          };
        });
        $("cotNext0").onclick = () => {
          if (!state.demandId) {
            const err = $("cotStep0Err");
            if (err) err.hidden = false;
            return;
          }
          state.step = 1;
          state.maxStepReached = Math.max(state.maxStepReached, 1);
          render();
        };
      }

      if (state.step === 1) {
        body.querySelectorAll("[data-select-choice]").forEach((btn) => {
          btn.onclick = () => {
            state.choice = btn.dataset.selectChoice;
            if (/urgente/i.test(state.choice)) {
              state.urgency = "Plazo urgente (esta semana)";
            }
            render();
          };
        });
        body.querySelectorAll("[data-select-urgency]").forEach((btn) => {
          btn.onclick = () => {
            state.urgency = btn.dataset.selectUrgency;
            render();
          };
        });
        body.querySelectorAll("[data-toggle-doc]").forEach((btn) => {
          btn.onclick = () => {
            const doc = btn.dataset.toggleDoc;
            const idx = state.docs.indexOf(doc);
            if (idx >= 0) state.docs.splice(idx, 1);
            else state.docs.push(doc);
            render();
          };
        });
        $("cotBack1").onclick = () => {
          state.step = 0;
          render();
        };
        $("cotNext1").onclick = () => {
          if (!state.choice) {
            const err = $("cotStep1Err");
            if (err) err.hidden = false;
            return;
          }
          state.step = 2;
          state.maxStepReached = Math.max(state.maxStepReached, 2);
          render();
        };
      }

      if (state.step === 2) {
        const form = $("cotDataForm");
        const nameEl = $("cotName");
        const phoneEl = $("cotPhone");
        const emailEl = $("cotEmail");
        const detailsEl = $("cotDetails");
        const charCount = $("cotCharCount");

        nameEl.addEventListener("input", () => {
          state.name = nameEl.value;
          nameEl.classList.remove("is-invalid");
          $("cotNameErr").hidden = true;
        });
        phoneEl.addEventListener("input", () => {
          state.phone = phoneEl.value;
          phoneEl.classList.remove("is-invalid");
          $("cotPhoneErr").hidden = true;
        });
        emailEl.addEventListener("input", () => {
          state.email = emailEl.value;
          emailEl.classList.remove("is-invalid");
          $("cotEmailErr").hidden = true;
        });
        detailsEl.addEventListener("input", () => {
          state.details = detailsEl.value;
          charCount.textContent = `${state.details.length} / 400`;
        });

        body.querySelectorAll("[data-select-channel]").forEach((btn) => {
          btn.onclick = () => {
            state.channel = btn.dataset.selectChannel;
            body.querySelectorAll("[data-select-channel]").forEach((b) => {
              const active = b.dataset.selectChannel === state.channel;
              b.classList.toggle("is-selected", active);
              b.setAttribute("aria-checked", String(active));
            });
          };
        });

        $("cotBack2").onclick = () => {
          state.step = 1;
          render();
        };

        form.onsubmit = (e) => {
          e.preventDefault();
          const nameVal = state.name.trim();
          const phoneDigits = state.phone.replace(/\D/g, "");
          const emailVal = state.email.trim();
          let firstInvalid = null;

          if (nameVal.length < 2) {
            const err = $("cotNameErr");
            err.textContent = "Ingresa tu nombre completo (mínimo 2 caracteres).";
            err.hidden = false;
            nameEl.classList.add("is-invalid");
            firstInvalid = firstInvalid || nameEl;
          }
          if (phoneDigits.length < 8) {
            const err = $("cotPhoneErr");
            err.textContent = "Ingresa un teléfono válido (al menos 8 dígitos).";
            err.hidden = false;
            phoneEl.classList.add("is-invalid");
            firstInvalid = firstInvalid || phoneEl;
          }
          if (emailVal && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailVal)) {
            const err = $("cotEmailErr");
            err.textContent = "Revisa el formato del correo electrónico.";
            err.hidden = false;
            emailEl.classList.add("is-invalid");
            firstInvalid = firstInvalid || emailEl;
          }

          if (firstInvalid) {
            firstInvalid.focus();
            return;
          }

          state.step = 3;
          state.maxStepReached = Math.max(state.maxStepReached, 3);
          render();
        };
      }

      if (state.step === 3) {
        body.querySelectorAll("[data-jump-step]").forEach((btn) => {
          btn.onclick = () => {
            state.step = Number(btn.dataset.jumpStep);
            render();
          };
        });

        $("cotSendWaBtn").onclick = () => {
          if (!state.folio) state.folio = generateFolio();
          state.sent = true;
          const url = waUrl(buildLeadMessage());
          window.open(url, "_blank", "noopener");
          showToast("Solicitud lista para enviar por WhatsApp");
          render();
        };

        const copyBtn = $("cotCopyBtn");
        copyBtn.onclick = () => {
          const text = buildLeadMessage();
          const markCopied = () => {
            copyBtn.textContent = "Copiado";
            showToast("Resumen copiado al portapapeles");
            setTimeout(() => {
              if (copyBtn.isConnected) copyBtn.textContent = "Copiar resumen";
            }, 1800);
          };
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(markCopied).catch(() => {
              const ta = document.createElement("textarea");
              ta.value = text;
              ta.style.position = "fixed";
              ta.style.opacity = "0";
              document.body.appendChild(ta);
              ta.select();
              try { document.execCommand("copy"); } catch (_) {}
              document.body.removeChild(ta);
              markCopied();
            });
          } else {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand("copy"); } catch (_) {}
            document.body.removeChild(ta);
            markCopied();
          }
        };

        $("cotAddTutoria").onclick = () => {
          const demand = getDemand();
          addToCart({ id: "tutoria", name: `Tutoría 15 min · ${demand.title}`, price: 30000 });
          openCart();
        };

        $("cotBack3").onclick = () => {
          state.step = 2;
          render();
        };

        $("cotReset").onclick = resetWizard;
      }
    }

    document.querySelectorAll("[data-cot-preset]").forEach((link) => {
      link.addEventListener("click", () => {
        const presetId = link.dataset.cotPreset;
        const match = DEMAND_TYPES.find((d) => d.id === presetId);
        if (!match) return;
        state.demandId = presetId;
        state.choice = "";
        state.docs = [];
        state.urgency = match.urgent ? "Plazo urgente (esta semana)" : "Pronto (este mes)";
        state.sent = false;
        state.step = 0;
        render();
        showToast("Área preseleccionada · continúa en el formulario");
      });
    });

    render();
  }

  /* ------------------------------------------------------------------------
     4. Paquetes (Ofertas), Tarifario y Carro
     ------------------------------------------------------------------------ */
  function initPacksAndTariff() {
    const packsGrid = $("packsGrid");
    if (packsGrid) {
      packsGrid.innerHTML = PACKS.map(
        (p) => `
      <article class="pack-card ${p.featured ? "featured" : ""}">
        <div>
          <span class="eg-pill">${escapeHtml(p.badge)}</span>
          <h3 style="margin:12px 0 6px;font-family:var(--font-serif);font-size:22px">${escapeHtml(p.name)}</h3>
          <p style="margin:0;color:var(--ink-secondary);font-size:14px">${escapeHtml(p.desc)}</p>
          <div class="pack-price">
            <strong>${clp(p.price)}</strong>
            <s>${clp(p.oldPrice)}</s>
          </div>
          <ul class="pack-list">
            ${p.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}
          </ul>
          <p style="margin:12px 0 0;font-size:12px;color:var(--ink-muted)">${escapeHtml(p.note)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="eg-btn ${p.featured ? "primary" : "ghost-gold"} sm" data-add-pack="${p.id}">Agregar al carro</button>
          <a class="eg-btn wa sm" href="${waUrl(`Hola, me interesa el ${p.name} (${clp(p.price)}).`)}" target="_blank" rel="noopener">WhatsApp</a>
        </div>
      </article>
    `
      ).join("");

      document.querySelectorAll("[data-add-pack]").forEach((btn) => {
        btn.onclick = () => {
          const pk = PACKS.find((x) => x.id === btn.dataset.addPack);
          if (pk) {
            addToCart({ id: pk.id, name: pk.name, price: pk.price });
            openCart();
          }
        };
      });
    }

    // Tarifario en tarjetas estilo Ofertas (sin precios $, 3 columnas en notebook/desktop)
    const tList = $("tariffList");
    function renderTariff() {
      tList.innerHTML = TARIFF.map((item) => `
        <article class="pack-card">
          <div>
            <div class="lib-card-head">
              <span class="lib-card-ico" aria-hidden="true"><i class="fi ${escapeHtml(item.icon || "fi-rr-briefcase")}"></i></span>
              <span class="eg-pill">${escapeHtml(item.area)}</span>
            </div>
            <h3 style="margin:12px 0 6px;font-family:var(--font-serif);font-size:21px">${escapeHtml(item.name)}</h3>
            <p style="margin:0;color:var(--ink-secondary);font-size:14px">${escapeHtml(item.desc || item.note)}</p>
            ${Array.isArray(item.features) && item.features.length
              ? `<ul class="pack-list" style="margin-top:14px">${item.features.map((f) => `<li>${escapeHtml(f)}</li>`).join("")}</ul>`
              : ""}
            <p style="margin:12px 0 0;font-size:12px;color:var(--ink-muted)">${escapeHtml(item.note)}</p>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="eg-btn primary sm" data-tariff-ask="${escapeHtml(`Necesito asesoría sobre ${item.name} (${item.area}) en Chile. ¿Qué requisitos, plazos y pasos debo considerar?`)}">Asesoría</button>
            <a class="eg-btn wa sm" href="${waUrl(`Hola, necesito asesoría sobre: ${item.name} (${item.area}).`)}" target="_blank" rel="noopener">WhatsApp</a>
          </div>
        </article>
      `).join("");

      tList.querySelectorAll("[data-tariff-ask]").forEach((btn) => {
        btn.onclick = () => {
          if (window.EG_PUBLIC_ASK) window.EG_PUBLIC_ASK(btn.dataset.tariffAsk);
        };
      });
    }

    renderTariff();
  }

  function addToCart(item) {
    cart.push(item);
    renderCart();
    showToast(`Agregado: ${item.name}`);
  }

  function renderCart() {
    if ($("cartCount")) $("cartCount").textContent = String(cart.length);
    const body = $("cartBody");
    const total = cart.reduce((s, x) => s + x.price, 0);
    $("cartTotal").textContent = clp(total);

    if (!cart.length) {
      body.innerHTML = `<p style="color:var(--ink-muted)">Tu carro está vacío. Agrega una tutoría, paquete o servicio del tarifario.</p>`;
      $("cartWaCheckout").href = waUrl("Hola, quiero consultar por servicios de Eva Gallegos Abogados.");
      return;
    }

    body.innerHTML = cart
      .map(
        (item, idx) => `
      <div class="cart-line">
        <div>
          <div style="font-weight:600;font-size:14px">${escapeHtml(item.name)}</div>
          <div style="font-family:var(--font-mono);font-size:13px;color:var(--gold-bright)">${clp(item.price)}</div>
        </div>
        <button type="button" class="eg-btn xs" data-rm-cart="${idx}">Quitar</button>
      </div>
    `
      )
      .join("");

    body.querySelectorAll("[data-rm-cart]").forEach((b) => {
      b.onclick = () => {
        cart.splice(Number(b.dataset.rmCart), 1);
        renderCart();
      };
    });

    $("cartWaCheckout").href = waUrl(
      `Hola, quiero contratar desde la web:\n${cart.map((c) => `- ${c.name}: ${clp(c.price)}`).join("\n")}\nTotal referencial: ${clp(total)}`
    );
  }

  function openCart() {
    $("cartDrawer").classList.add("open");
  }

  function closeCart() {
    $("cartDrawer").classList.remove("open");
  }

  /* Init */
  document.addEventListener("DOMContentLoaded", () => {
    initAgent();
    initLibrary();
    initCotizador();
    initPacksAndTariff();
    renderCart();

    const syncEngineLabel = () => {
      const labelEl = $("pubEngineLabel");
      if (labelEl) {
        labelEl.innerHTML = "<strong>Asistente Público</strong>";
      }
    };
    const refreshGlobal = () => {
      if (OR && OR.checkServerStatus) OR.checkServerStatus().then(syncEngineLabel);
      else syncEngineLabel();
    };
    syncEngineLabel();
    window.addEventListener("storage", syncEngineLabel);
    window.addEventListener("eg:ai-changed", syncEngineLabel);
    window.addEventListener("focus", refreshGlobal);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshGlobal();
    });

    if ($("cartBtn")) $("cartBtn").onclick = openCart;
    $("cartCloseBtn").onclick = closeCart;
    $("citeCloseBtn").onclick = () => $("citeBackdrop").classList.remove("open");
    $("citeBackdrop").onclick = (e) => {
      if (e.target === $("citeBackdrop")) $("citeBackdrop").classList.remove("open");
    };
  });
})();
