/* ==========================================================================
   Controlador Workspace Abogados (admin.html)
   Chat Legal Completo + Proyectos/Causas + Jurisprudencia + Documentos + Redactor
   ========================================================================== */

(function () {
  const {
    LEGAL_LIBRARY,
    LEGAL_CORPUS,
    ADMIN_TEMPLATES,
    DEFAULT_PROJECTS
  } = window.EG_DATA;
  const { buildAnswer, retrieve, renderMarkdownLite, escapeHtml, exportToWord } = window.EG_RAG;
  const OR = window.EG_AI;

  const $ = (id) => document.getElementById(id);

  const STORE_KEY = "eg_admin_workspace_v1";

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return {
      projects: JSON.parse(JSON.stringify(DEFAULT_PROJECTS)),
      activeProjectId: DEFAULT_PROJECTS[0].id,
      conversations: [
        {
          id: "conv-demo-1",
          title: "Despido art. 161 · Recargo 30% y Ley Bustos",
          projectId: DEFAULT_PROJECTS[0].id,
          updatedAt: "Hoy",
          messages: []
        }
      ],
      activeConvId: "conv-demo-1",
      mode: "profundo",
      queriesUsed: 34
    };
  }

  let state = loadState();
  let activeView = "chat";
  let inspectorTab = "sources";
  let currentCitations = [];
  let pendingFiles = [];

  function saveState() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (_) {}
  }

  function showToast(msg) {
    const t = $("egToast");
    if (!t) return;
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove("show"), 2600);
  }

  function getActiveProject() {
    return state.projects.find((p) => p.id === state.activeProjectId) || null;
  }

  function getActiveConv() {
    let c = state.conversations.find((x) => x.id === state.activeConvId);
    if (!c && state.conversations.length) {
      c = state.conversations[0];
      state.activeConvId = c.id;
    }
    return c;
  }

  /* ------------------------------------------------------------------------
     Render Sidebar (Proyectos + Historial + Cuota)
     ------------------------------------------------------------------------ */
  function renderSidebar() {
    // Proyectos
    const pList = $("wsProjectList");
    pList.innerHTML = state.projects
      .map(
        (p) => `
      <button type="button" class="ws-nav-item ${p.id === state.activeProjectId ? "active" : ""}" data-proj-id="${p.id}">
        <span class="ws-chat-title"><i class="fi fi-rr-folder" aria-hidden="true"></i> ${escapeHtml(p.name)}</span>
        <span class="meta-badge">${p.files.length}</span>
      </button>
    `
      )
      .join("");

    pList.querySelectorAll("[data-proj-id]").forEach((btn) => {
      btn.onclick = () => {
        state.activeProjectId = btn.dataset.projId;
        saveState();
        renderAll();
        showToast("Proyecto activo cambiado");
      };
    });

    // Selector superior de proyecto
    const sel = $("wsProjectSelect");
    sel.innerHTML =
      `<option value="">Sin proyecto (consulta libre)</option>` +
      state.projects
        .map(
          (p) =>
            `<option value="${p.id}" ${p.id === state.activeProjectId ? "selected" : ""}>${escapeHtml(p.name)}</option>`
        )
        .join("");

    // Historial filtrado
    const q = ($("wsHistorySearch").value || "").toLowerCase().trim();
    const filtered = state.conversations.filter((c) => !q || c.title.toLowerCase().includes(q));
    const hList = $("wsHistoryList");
    hList.innerHTML = filtered
      .map(
        (c) => `
      <div class="ws-chat-item">
        <button type="button" class="ws-nav-item ${c.id === state.activeConvId && activeView === "chat" ? "active" : ""}" data-conv-id="${c.id}">
          <span class="ws-chat-title"><i class="fi fi-rr-comment" aria-hidden="true"></i> ${escapeHtml(c.title)}</span>
        </button>
        <button type="button" class="ws-del-btn" data-del-conv="${c.id}" title="Eliminar"><i class="fi fi-rr-cross-small" aria-hidden="true"></i></button>
      </div>
    `
      )
      .join("");

    hList.querySelectorAll("[data-conv-id]").forEach((btn) => {
      btn.onclick = () => {
        state.activeConvId = btn.dataset.convId;
        switchView("chat");
        saveState();
        renderAll();
      };
    });

    hList.querySelectorAll("[data-del-conv]").forEach((btn) => {
      btn.onclick = () => {
        const id = btn.dataset.delConv;
        state.conversations = state.conversations.filter((c) => c.id !== id);
        if (!state.conversations.length) createNewConversation(false);
        else if (state.activeConvId === id) state.activeConvId = state.conversations[0].id;
        saveState();
        renderAll();
      };
    });

    // Cuota semanal
    const pct = Math.min(100, Math.round((state.queriesUsed / 150) * 100));
    $("wsQuotaText").textContent = `${state.queriesUsed} / 150 consultas semanales`;
    $("wsQuotaFill").style.width = pct + "%";
  }

  function createNewConversation(switchToChat = true) {
    const id = "conv-" + Date.now();
    state.conversations.unshift({
      id,
      title: "Nueva consulta jurídica",
      projectId: state.activeProjectId,
      updatedAt: "Ahora",
      messages: []
    });
    state.activeConvId = id;
    currentCitations = [];
    if (switchToChat) switchView("chat");
    saveState();
    renderAll();
  }

  /* ------------------------------------------------------------------------
     Cambio de Vistas (Chat / Jurisprudencia / Documentos / Redactor / Biblioteca)
     ------------------------------------------------------------------------ */
  function switchView(viewName) {
    activeView = viewName;
    document.querySelectorAll("[data-ws-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.wsView === viewName);
    });
    document.querySelectorAll(".ws-view").forEach((v) => {
      v.hidden = v.id !== "view-" + viewName;
    });
    $("wsSidebar").classList.remove("mobile-open");
    syncPanelButtons();

    const titles = {
      chat: getActiveConv()?.title || "Chat Legal IA",
      jurisprudencia: "Buscador de Jurisprudencia & Normativa",
      documentos: "Análisis de Documentos & Contratos (OCR)",
      redactor: "Redactor de Escritos Judiciales",
      biblioteca: "Biblioteca Legal Oficial"
    };
    $("wsTopTitle").textContent = titles[viewName] || "Workspace Legal";
  }

  /* ------------------------------------------------------------------------
     Render Chat Principal
     ------------------------------------------------------------------------ */
  function renderChat() {
    const conv = getActiveConv();
    const proj = getActiveProject();
    const feed = $("wsChatFeed");

    $("wsContextProject").textContent = proj
      ? `Proyecto: ${proj.name} · ${proj.files.length} archivo(s) indexados`
      : "Consulta libre (sin proyecto asignado)";

    if (!conv || !conv.messages.length) {
      feed.innerHTML = `
        <div class="ws-empty">
          <span class="eg-pill">Workspace Jurídico</span>
          <h1>Investigación jurídica, documentos y escritos</h1>
          <p>Trabaja con citas verificables de BCN, Poder Judicial, Contraloría, DT y SII, combinadas con los archivos del proyecto activo.</p>
          <div class="tpl-grid">
            ${ADMIN_TEMPLATES.map(
              (t) => `
              <button type="button" class="tpl-card" data-admin-tpl="${escapeHtml(t.prompt)}">
                <small>${escapeHtml(t.category)}</small>
                <strong>${escapeHtml(t.label)}</strong>
                <span>${escapeHtml(t.prompt)}</span>
              </button>
            `
            ).join("")}
          </div>
        </div>
      `;
      feed.querySelectorAll("[data-admin-tpl]").forEach((btn) => {
        btn.onclick = () => sendAdminMessage(btn.dataset.adminTpl);
      });
      return;
    }

    feed.innerHTML = conv.messages
      .map((m, idx) => {
        if (m.role === "user") {
          return `
            <div class="ws-msg user">
              <div class="ws-bubble">
                ${escapeHtml(m.text)}
                ${
                  m.files && m.files.length
                    ? `<div style="margin-top:6px;font-size:12px;color:var(--gold-bright)">📎 ${m.files.map((f) => escapeHtml(f.name)).join(", ")}</div>`
                    : ""
                }
              </div>
            </div>
          `;
        }
        return `
          <div class="ws-msg assistant" data-msg-idx="${idx}">
            <div class="ws-bubble">${m.html}</div>
            <div class="ws-msg-actions">
              <span class="eg-pill" style="font-size:10px">${escapeHtml(m.modelTag || "RAG BCN")}</span>
              <button type="button" class="eg-btn xs" data-copy-msg="${idx}">Copiar</button>
              <button type="button" class="eg-btn xs" data-export-msg="${idx}">Exportar Word (.doc)</button>
              <button type="button" class="eg-btn xs ghost-gold" data-show-cites="${idx}">Ver ${m.citations?.length || 0} fuentes</button>
            </div>
          </div>
        `;
      })
      .join("");

    // Bind botones de citas y acciones
    feed.querySelectorAll(".ws-msg.assistant").forEach((el) => {
      const mIdx = Number(el.dataset.msgIdx);
      const msg = conv.messages[mIdx];

      el.querySelectorAll("[data-cite-idx]").forEach((btn) => {
        btn.onclick = () => {
          currentCitations = msg.citations || [];
          inspectorTab = "sources";
          renderInspector(Number(btn.dataset.citeIdx));
          openInspectorOnNarrow();
        };
      });
    });

    feed.querySelectorAll("[data-copy-msg]").forEach((btn) => {
      btn.onclick = () => {
        const msg = conv.messages[Number(btn.dataset.copyMsg)];
        const tmp = document.createElement("div");
        tmp.innerHTML = msg.html;
        navigator.clipboard?.writeText(tmp.textContent || "");
        showToast("Respuesta copiada al portapapeles");
      };
    });

    feed.querySelectorAll("[data-export-msg]").forEach((btn) => {
      btn.onclick = () => {
        const msg = conv.messages[Number(btn.dataset.exportMsg)];
        exportToWord("borrador-legal-eva-gallegos.doc", conv.title, msg.html);
        showToast("Documento .doc descargado");
      };
    });

    feed.querySelectorAll("[data-show-cites]").forEach((btn) => {
      btn.onclick = () => {
        const msg = conv.messages[Number(btn.dataset.showCites)];
        currentCitations = msg.citations || [];
        inspectorTab = "sources";
        renderInspector();
        openInspectorOnNarrow();
      };
    });

    feed.scrollTop = feed.scrollHeight;
  }

  function sendAdminMessage(rawText) {
    const input = $("wsPromptInput");
    const text = (rawText !== undefined ? rawText : input.value).trim();
    if (!text) return;

    const conv = getActiveConv();
    const proj = getActiveProject();
    if (!conv.messages.length) {
      conv.title = text.slice(0, 46) + (text.length > 46 ? "…" : "");
    }

    const filesUsed = [...pendingFiles];
    pendingFiles = [];
    renderPendingFiles();
    input.value = "";
    input.style.height = "52px";

    conv.messages.push({ role: "user", text, files: filesUsed });
    state.queriesUsed += 1;
    renderAll();

    // Simular latencia de RAG + streaming o llamar OpenRouter en vivo
    const feed = $("wsChatFeed");
    const loader = document.createElement("div");
    loader.className = "ws-msg assistant";
    loader.innerHTML = `<div class="ws-bubble"><span class="typing-dots"><span></span><span></span><span></span></span> <span style="margin-left:8px;color:var(--ink-secondary);font-size:13px">${OR && OR.isReady() ? "Consultando " + escapeHtml(OR.getActiveProviderLabel()) + " (" + escapeHtml(OR.getActiveModel()) + ")…" : "Recuperando normativa, jurisprudencia y contexto de causa…"}</span></div>`;
    feed.appendChild(loader);
    feed.scrollTop = feed.scrollHeight;

    const citations = retrieve(text, state.mode === "rapido" ? 2 : 3);
    const filesForPrompt = filesUsed.concat(proj ? proj.files.slice(0, 2) : []);

    if (OR && OR.isReady()) {
      const bubble = loader.querySelector(".ws-bubble");
      OR.streamChat({
        query: text,
        citations,
        audience: "admin",
        mode: state.mode,
        project: proj,
        attachedFiles: filesForPrompt,
        onDelta: (fullText) => {
          bubble.innerHTML = renderMarkdownLite(fullText, citations.length);
          feed.scrollTop = feed.scrollHeight;
        }
      })
        .then((res) => {
          const pLabel = res.providerLabel || OR.getActiveProviderLabel();
          const switchNote = res.switchedFrom
            ? ` · <em>cambio automático desde ${escapeHtml(res.switchedFrom)} por saturación</em>`
            : "";
          const finalHtml =
            renderMarkdownLite(res.text, citations.length) +
            `<p class="ai-meta-note">Modelo: <strong>${escapeHtml(res.model)}</strong> (${escapeHtml(pLabel)})${switchNote} · Modo: <strong>${escapeHtml(state.mode)}</strong> · ${citations.length} fuentes RAG.</p>`;
          conv.messages.push({
            role: "assistant",
            html: finalHtml,
            citations,
            modelTag: res.model
          });
          currentCitations = citations;
          saveState();
          renderAll();
        })
        .catch((err) => {
          const fallback = buildAnswer(text, {
            audience: "admin",
            mode: state.mode,
            project: proj,
            attachedFiles: filesForPrompt
          });
          conv.messages.push({
            role: "assistant",
            html: `<p style="color:var(--danger);font-size:13px"><strong>Error ${escapeHtml(OR.getActiveProviderLabel())}:</strong> ${escapeHtml(err.message)} — mostrando respaldo RAG local.</p>` + fallback.html,
            citations: fallback.citations,
            modelTag: "Fallback RAG Local"
          });
          currentCitations = fallback.citations;
          saveState();
          renderAll();
          showToast(`Error en ${OR.getActiveProviderLabel()}; revisa tu API key o modelo`);
        });
      return;
    }

    setTimeout(() => {
      const ans = buildAnswer(text, {
        audience: "admin",
        mode: state.mode,
        project: proj,
        attachedFiles: filesForPrompt
      });
      conv.messages.push({
        role: "assistant",
        html: ans.html,
        citations: ans.citations,
        modelTag: ans.modelTag
      });
      currentCitations = ans.citations;
      saveState();
      renderAll();
    }, 450);
  }

  function renderPendingFiles() {
    const box = $("wsPendingFiles");
    box.innerHTML = pendingFiles
      .map(
        (f, i) =>
          `<span class="file-tag"><i class="fi fi-rr-document" aria-hidden="true"></i> ${escapeHtml(f.name)} <button type="button" data-rm-pf="${i}">×</button></span>`
      )
      .join("");
    box.querySelectorAll("[data-rm-pf]").forEach((b) => {
      b.onclick = () => {
        pendingFiles.splice(Number(b.dataset.rmPf), 1);
        renderPendingFiles();
      };
    });
  }

  /* ------------------------------------------------------------------------
     Inspector Derecho (Fuentes Verificables + Proyecto/Archivos)
     ------------------------------------------------------------------------ */
  function isSidebarVisible() {
    if (window.innerWidth <= 820) return $("wsSidebar").classList.contains("mobile-open");
    return !$("wsApp").classList.contains("sidebar-hidden");
  }

  function isInspectorVisible() {
    if (window.innerWidth <= 1140) return $("wsApp").classList.contains("inspector-force-open");
    return !$("wsApp").classList.contains("inspector-hidden");
  }

  function syncPanelButtons() {
    const sbBtn = $("wsToggleSidebarBtn");
    const inspBtn = $("wsToggleInspectorBtn");
    const backdrop = $("wsDrawerBackdrop");
    const sbOpen = isSidebarVisible();
    const inspOpen = isInspectorVisible();

    if (sbBtn) {
      sbBtn.setAttribute("aria-expanded", String(sbOpen));
      sbBtn.innerHTML = sbOpen
        ? '<i class="fi fi-rr-sidebar" aria-hidden="true"></i> Ocultar menú'
        : '<i class="fi fi-rr-sidebar" aria-hidden="true"></i> Mostrar menú';
      sbBtn.title = sbOpen ? "Ocultar columna izquierda" : "Mostrar columna izquierda";
    }
    if (inspBtn) {
      inspBtn.setAttribute("aria-expanded", String(inspOpen));
      inspBtn.innerHTML = inspOpen
        ? '<i class="fi fi-rr-sidebar-flip" aria-hidden="true"></i> Ocultar panel'
        : '<i class="fi fi-rr-sidebar-flip" aria-hidden="true"></i> Mostrar panel';
      inspBtn.title = inspOpen ? "Ocultar columna derecha (Fuentes / Proyecto)" : "Mostrar columna derecha (Fuentes / Proyecto)";
    }
    if (backdrop) {
      backdrop.classList.toggle("open", window.innerWidth <= 820 && (sbOpen || inspOpen));
    }
  }

  function closeMobileDrawers() {
    const app = $("wsApp");
    const sb = $("wsSidebar");
    if (sb) sb.classList.remove("mobile-open");
    if (app && window.innerWidth <= 820) app.classList.remove("inspector-force-open");
    syncPanelButtons();
  }

  function toggleSidebar(forceState) {
    const app = $("wsApp");
    const sb = $("wsSidebar");
    if (window.innerWidth <= 820) {
      const nextOpen = typeof forceState === "boolean" ? forceState : !sb.classList.contains("mobile-open");
      sb.classList.toggle("mobile-open", nextOpen);
      if (nextOpen) app.classList.remove("inspector-force-open");
    } else {
      const nextHidden = typeof forceState === "boolean" ? !forceState : !app.classList.contains("sidebar-hidden");
      app.classList.toggle("sidebar-hidden", nextHidden);
      state.sidebarHidden = nextHidden;
      saveState();
    }
    syncPanelButtons();
  }

  function toggleInspector(forceState) {
    const app = $("wsApp");
    const sb = $("wsSidebar");
    if (window.innerWidth <= 1140) {
      const nextOpen = typeof forceState === "boolean" ? forceState : !app.classList.contains("inspector-force-open");
      app.classList.toggle("inspector-force-open", nextOpen);
      if (nextOpen && window.innerWidth <= 820) sb.classList.remove("mobile-open");
    } else {
      const nextHidden = typeof forceState === "boolean" ? !forceState : !app.classList.contains("inspector-hidden");
      app.classList.toggle("inspector-hidden", nextHidden);
      state.inspectorHidden = nextHidden;
      saveState();
    }
    syncPanelButtons();
  }

  function openInspectorOnNarrow() {
    const app = $("wsApp");
    const sb = $("wsSidebar");
    if (window.innerWidth <= 820 && sb) sb.classList.remove("mobile-open");
    app.classList.remove("inspector-hidden");
    app.classList.add("inspector-force-open");
    state.inspectorHidden = false;
    saveState();
    syncPanelButtons();
  }

  function renderInspector(highlightIdx = -1) {
    document.querySelectorAll("[data-insp-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.inspTab === inspectorTab);
    });

    const body = $("wsInspectorBody");
    if (inspectorTab === "sources") {
      if (!currentCitations.length) {
        body.innerHTML = `<p style="font-size:13px;color:var(--ink-muted)">Cuando hagas una consulta en el chat, aquí aparecerán los artículos literales, roles de sentencia y enlaces oficiales para verificar cada cita.</p>`;
        return;
      }
      body.innerHTML = currentCitations
        .map(
          (c, i) => `
        <article class="insp-cite ${i === highlightIdx ? "highlight" : ""}">
          <small>[${i + 1}] ${escapeHtml(c.origin)} · ${escapeHtml(c.date)}</small>
          <strong>${escapeHtml(c.source)} — ${escapeHtml(c.ref)}</strong>
          <p>${escapeHtml(c.excerpt)}</p>
          <a class="eg-btn xs ghost-gold" href="${c.url}" target="_blank" rel="noopener" style="align-self:flex-start">Abrir fuente oficial ↗</a>
        </article>
      `
        )
        .join("");
      return;
    }

    // Tab Proyecto & Archivos
    const proj = getActiveProject();
    if (!proj) {
      body.innerHTML = `<p style="font-size:13px;color:var(--ink-muted)">Selecciona o crea un proyecto en el panel izquierdo para gestionar sus archivos (PDF/OCR) e instrucciones del caso.</p>`;
      return;
    }

    body.innerHTML = `
      <div class="insp-cite">
        <small>${escapeHtml(proj.area)} · ${escapeHtml(proj.rit || "Sin RIT")}</small>
        <strong>${escapeHtml(proj.name)}</strong>
        <p>${escapeHtml(proj.court || "Tribunal por definir")}</p>
      </div>
      <div class="ws-field">
        <label for="inspInstructions">Instrucciones personalizadas del proyecto</label>
        <textarea id="inspInstructions" rows="4">${escapeHtml(proj.instructions || "")}</textarea>
        <button type="button" class="eg-btn xs primary" id="saveProjInstrBtn" style="align-self:flex-start">Guardar instrucciones</button>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px">
        <strong style="font-size:13px">Archivos del caso (${proj.files.length})</strong>
        <label class="eg-btn xs ghost-gold" for="projFileUpload">+ Subir PDF</label>
        <input id="projFileUpload" type="file" multiple accept=".pdf,.doc,.docx,.txt" hidden>
      </div>
      ${proj.files
        .map(
          (f, i) => `
        <div class="insp-file-row">
          <div style="min-width:0">
            <div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500"><i class="fi fi-rr-document" aria-hidden="true"></i> ${escapeHtml(f.name)}</div>
            <div style="font-size:11px;color:var(--ok)">${escapeHtml(f.ocr)} · ${escapeHtml(f.size)}</div>
          </div>
          <button type="button" class="ws-del-btn" data-rm-pfile="${i}" title="Quitar"><i class="fi fi-rr-cross-small" aria-hidden="true"></i></button>
        </div>
      `
        )
        .join("")}
    `;

    $("saveProjInstrBtn").onclick = () => {
      proj.instructions = $("inspInstructions").value;
      saveState();
      showToast("Instrucciones del proyecto guardadas");
    };

    $("projFileUpload").onchange = (e) => {
      [...e.target.files].forEach((f) => {
        proj.files.unshift({
          name: f.name,
          size: Math.max(1, Math.round(f.size / 1024)) + " KB",
          ocr: "Indexado (OCR OK)",
          pages: 1
        });
      });
      saveState();
      renderAll();
      showToast("Archivo(s) indexados al proyecto");
    };

    body.querySelectorAll("[data-rm-pfile]").forEach((btn) => {
      btn.onclick = () => {
        proj.files.splice(Number(btn.dataset.rmPfile), 1);
        saveState();
        renderAll();
      };
    });
  }

  /* ------------------------------------------------------------------------
     Módulos Secundarios (Jurisprudencia, Documentos, Redactor, Biblioteca)
     ------------------------------------------------------------------------ */
  function initSecondaryModules() {
    // 1. Jurisprudencia & Normativa
    function renderJuris(query = "") {
      const items = query ? retrieve(query, 8) : LEGAL_CORPUS;
      $("jurisResults").innerHTML = items
        .map(
          (doc) => `
        <article class="ws-card" style="display:flex;flex-direction:column;gap:8px">
          <div style="display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap">
            <span class="eg-pill">${escapeHtml(doc.origin)}</span>
            <span style="font-family:var(--font-sans);font-size:11.5px;color:var(--ink-muted)">${escapeHtml(doc.date)}</span>
          </div>
          <h3 style="margin:2px 0;font-family:var(--font-serif);font-size:18px">${escapeHtml(doc.source)} · ${escapeHtml(doc.ref)}</h3>
          <p style="margin:0;font-size:13.5px;color:var(--ink-secondary)">${escapeHtml(doc.excerpt)}</p>
          <div style="display:flex;gap:8px;margin-top:4px;flex-wrap:wrap">
            <button type="button" class="eg-btn xs ghost-gold" data-ask-doc="${escapeHtml(doc.source + " " + doc.ref)}">Analizar en Chat IA</button>
            <a class="eg-btn xs" href="${doc.url}" target="_blank" rel="noopener">Abrir fuente oficial ↗</a>
          </div>
        </article>
      `
        )
        .join("");

      $("jurisResults").querySelectorAll("[data-ask-doc]").forEach((b) => {
        b.onclick = () => {
          switchView("chat");
          sendAdminMessage(`Analiza en profundidad el alcance práctico y jurisprudencia asociada a: ${b.dataset.askDoc}`);
        };
      });
    }

    $("jurisForm").onsubmit = (e) => {
      e.preventDefault();
      renderJuris($("jurisQuery").value.trim());
    };
    renderJuris();

    // 2. Analizador de Documentos / Contratos
    $("docDropInput").onchange = (e) => {
      const files = [...e.target.files];
      if (!files.length) return;
      files.forEach((f) => pendingFiles.push({ name: f.name, size: f.size }));
      renderPendingFiles();
      const names = files.map((f) => f.name).join(", ");
      switchView("chat");
      sendAdminMessage(
        `Realiza una auditoría jurídica completa de riesgos, plazos fatales, cláusulas abusivas y recomendaciones sobre los documentos adjuntos: ${names}`
      );
      e.target.value = "";
    };

    // 3. Redactor de Escritos
    $("draftForm").onsubmit = (e) => {
      e.preventDefault();
      const type = $("draftType").value;
      const court = $("draftCourt").value.trim() || "S.J.L. competente";
      const facts = $("draftFacts").value.trim() || "Hechos expuestos por la parte requirente.";
      state.mode = "redaccion";
      syncModeButtons();
      switchView("chat");
      sendAdminMessage(`Redacta un borrador completo de "${type}" dirigido a "${court}", considerando estos hechos: ${facts}`);
    };

    // 4. Biblioteca Legal Oficial (12 fuentes de PG-Panel-Abogado_1.html)
    $("adminLibGrid").innerHTML = LEGAL_LIBRARY.map(
      (item) => `
      <article class="ws-card" style="display:flex;flex-direction:column;justify-content:space-between;gap:10px">
        <div>
          <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
            <span aria-hidden="true" style="width:30px;height:30px;border-radius:4px;border:1px solid var(--line-gold);background:var(--gold-soft);color:var(--gold-bright);display:inline-flex;align-items:center;justify-content:center;font-size:14px;flex-shrink:0"><i class="fi ${escapeHtml(item.icon || "fi-rr-book-alt")}"></i></span>
            <small style="font-family:var(--font-sans);font-weight:600;letter-spacing:0.06em;color:var(--gold);text-transform:uppercase;font-size:11px">${escapeHtml(item.kind)}</small>
          </div>
          <h3 style="margin:4px 0;font-family:var(--font-serif);font-size:17px">${escapeHtml(item.title)}</h3>
          <p style="margin:0;font-size:13px;color:var(--ink-secondary)">${escapeHtml(item.subtitle)}</p>
        </div>
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding-top:8px;border-top:1px solid var(--line-subtle)">
          <button type="button" class="eg-btn xs ghost-gold" data-admin-lib="${escapeHtml(item.quickPrompt)}">Consultar IA</button>
          <a href="${item.url}" target="_blank" rel="noopener" style="font-size:12px;color:var(--ink-muted)">Oficial ↗</a>
        </div>
      </article>
    `
    ).join("");

    $("adminLibGrid").querySelectorAll("[data-admin-lib]").forEach((btn) => {
      btn.onclick = () => {
        switchView("chat");
        sendAdminMessage(btn.dataset.adminLib);
      };
    });
  }

  function syncModeButtons() {
    document.querySelectorAll("[data-ai-mode]").forEach((b) => {
      b.classList.toggle("active", b.dataset.aiMode === state.mode);
    });
  }

  function renderAll() {
    renderSidebar();
    renderChat();
    renderInspector();
    syncModeButtons();
  }

  function initOpenRouterUI() {
    if (!OR) return;

    function populateModels(selectEl, provider, selectedId) {
      const list = OR.getModelsForProvider(provider);
      selectEl.innerHTML = list
        .map(
          (m) => `<option value="${escapeHtml(m.id)}" ${m.id === selectedId ? "selected" : ""}>${escapeHtml(m.label)}</option>`
        )
        .join("");
      if (selectedId && list.some((m) => m.id === selectedId)) {
        selectEl.value = selectedId;
      }
    }

    function syncModalFields(provider) {
      const cfg = OR.getConfig();
      const isGemini = provider === "gemini";
      $("orApiKeyLabel").textContent = isGemini
        ? "API Key de Google Gemini (AI Studio)"
        : "API Key de Anthropic Claude (sk-ant-...)";
      $("orApiKeyInput").placeholder = isGemini ? "AIza..." : "sk-ant-...";
      $("orApiKeyInput").value = isGemini ? cfg.geminiApiKey || "" : cfg.claudeApiKey || "";
      $("orCustomModelInput").placeholder = isGemini
        ? "Ej: gemini-3.8-flash, gemini-3.5-flash-lite o gemini-helium"
        : "Ej: claude-sonnet-4-6 o claude-opus-4-6";
      const selectedModel = isGemini
        ? (OR.isGeminiModelAllowed(cfg.geminiModel) ? cfg.geminiModel : "gemini-3.8-flash")
        : cfg.claudeModel;
      populateModels($("orModelInput"), provider, selectedModel);
      $("orTestFeedback").textContent = "";
    }

    function syncStatus() {
      const cfg = OR.getConfig();
      const provider = OR.getActiveProvider(cfg);
      const pLabel = OR.getActiveProviderLabel(cfg);
      const ready = OR.isReady();
      const activeModel = OR.getActiveModel(cfg);

      populateModels($("wsModelSelect"), provider, activeModel);
      if (
        provider !== "gemini" &&
        activeModel &&
        !$("wsModelSelect").querySelector(`option[value="${activeModel.replace(/"/g, '\\"')}"]`)
      ) {
        const opt = document.createElement("option");
        opt.value = activeModel;
        opt.textContent = activeModel;
        $("wsModelSelect").appendChild(opt);
        $("wsModelSelect").value = activeModel;
      }

      $("wsEngineStatus").textContent = ready
        ? `${pLabel} activo · ${activeModel}${OR.isServerReady() ? " (global)" : ""}`
        : "RAG Demo Local · Sin API key";
      $("wsOpenRouterBtn").innerHTML = ready
        ? `<i class="fi fi-rr-signal-stream" aria-hidden="true" style="color:var(--ok)"></i> ${escapeHtml(pLabel)}`
        : '<i class="fi fi-rr-settings" aria-hidden="true"></i> IA / API';

      const pill = $("wsOrStatusPill");
      pill.textContent = ready ? `${pLabel} en vivo` : "Demo local";
      pill.classList.toggle("ok", ready);
    }

    $("wsModelSelect").onchange = async (e) => {
      const provider = OR.getActiveProvider();
      const nextModel = e.target.value;
      const patch = provider === "gemini"
        ? { geminiModel: nextModel, customModel: "", userPickedModel: true }
        : { claudeModel: nextModel, customModel: "", userPickedModel: true };
      OR.saveConfig(patch);

      if (OR.isServerReady()) {
        try {
          await OR.pushGlobalConfig({ provider, model: nextModel });
          showToast(`Modelo global actualizado (Admin + Público): ${nextModel}`);
        } catch (err) {
          showToast(`No se pudo guardar globalmente: ${err.message}`);
        }
      } else {
        showToast(`Modelo seleccionado: ${nextModel}`);
      }
      syncStatus();
    };

    $("orProviderSelect").onchange = (e) => {
      syncModalFields(e.target.value);
    };

    $("wsOpenRouterBtn").onclick = () => {
      const cfg = OR.getConfig();
      const provider = OR.getActiveProvider(cfg);
      $("orProviderSelect").value = provider;
      $("orEnabledCheck").checked = Boolean(cfg.enabled);
      $("orAutoFallbackCheck").checked = cfg.autoFallback !== false;
      $("orTempInput").value = String(cfg.temperature ?? 0.2);
      $("orCustomModelInput").value = cfg.customModel || "";
      syncModalFields(provider);
      syncStatus();
      $("wsOrModalBg").classList.add("open");
    };

    $("orCancelBtn").onclick = () => $("wsOrModalBg").classList.remove("open");

    $("orToggleKeyBtn").onclick = () => {
      const inp = $("orApiKeyInput");
      const show = inp.type === "password";
      inp.type = show ? "text" : "password";
      $("orToggleKeyBtn").textContent = show ? "Ocultar" : "Ver";
    };

    $("orClearKeyBtn").onclick = () => {
      const provider = $("orProviderSelect").value;
      const patch = provider === "gemini"
        ? { geminiApiKey: "", enabled: false }
        : { claudeApiKey: "", enabled: false };
      OR.saveConfig(patch);
      $("orApiKeyInput").value = "";
      $("orEnabledCheck").checked = false;
      $("orTestFeedback").textContent = "Clave eliminada de este navegador.";
      syncStatus();
    };

    $("orTestBtn").onclick = async () => {
      const provider = $("orProviderSelect").value;
      const fb = $("orTestFeedback");
      fb.style.color = "var(--ink-secondary)";
      fb.textContent = `Probando conexión con ${provider === "gemini" ? "Gemini API" : "Claude API"}…`;
      try {
        const res = await OR.testConnection($("orApiKeyInput").value, provider);
        fb.style.color = "var(--ok)";
        fb.innerHTML = `<i class="fi fi-rr-check" aria-hidden="true"></i> Conectado (${escapeHtml(res.label)})`;
        if (provider === "gemini" && Array.isArray(res.models) && res.models.length) {
          const allowedCount = res.models.filter((id) => OR.isGeminiModelAllowed(id)).length;
          fb.innerHTML = `<i class="fi fi-rr-check" aria-hidden="true"></i> Conectado (${escapeHtml(res.label)} · ${allowedCount} permitidos en la app)`;
        }
      } catch (err) {
        fb.style.color = "var(--danger)";
        fb.innerHTML = `<i class="fi fi-rr-cross-small" aria-hidden="true"></i> ${escapeHtml(err.message)}`;
      }
    };

    $("wsOrForm").onsubmit = async (e) => {
      e.preventDefault();
      const provider = $("orProviderSelect").value === "gemini" ? "gemini" : "claude";
      const keyVal = $("orApiKeyInput").value.trim();
      const customVal = $("orCustomModelInput").value.trim();
      const modelVal = customVal || $("orModelInput").value;
      if (provider === "gemini" && !OR.isGeminiModelAllowed(modelVal)) {
        $("orTestFeedback").style.color = "var(--danger)";
        $("orTestFeedback").textContent = "Modelo Gemini no permitido. Solo se permiten: Flash, Flash-Lite y Helium.";
        showToast("Solo modelos Gemini permitidos: Flash, Flash-Lite y Helium.");
        return;
      }
      const patch = {
        provider,
        enabled: $("orEnabledCheck").checked,
        autoFallback: $("orAutoFallbackCheck").checked,
        customModel: customVal,
        userPickedModel: true,
        temperature: Math.min(1, Math.max(0, Number($("orTempInput").value) || 0.2))
      };
      if (provider === "gemini") {
        patch.geminiApiKey = keyVal;
        patch.geminiModel = $("orModelInput").value;
      } else {
        patch.claudeApiKey = keyVal;
        patch.claudeModel = $("orModelInput").value;
      }
      OR.saveConfig(patch);

      if (OR.isServerReady()) {
        try {
          await OR.pushGlobalConfig({ provider, model: modelVal });
          showToast(`Modelo global actualizado (Admin + Público): ${provider} · ${modelVal}`);
        } catch (err) {
          showToast(`Guardado local; error global: ${err.message}`);
        }
      } else {
        showToast(
          OR.isReady()
            ? `${OR.getActiveProviderLabel()} activado (${OR.getActiveModel()})`
            : "Configuración guardada (modo demo local)"
        );
      }

      syncStatus();
      $("wsOrModalBg").classList.remove("open");
    };

    syncStatus();
    window.addEventListener("storage", syncStatus);
    window.addEventListener("eg:ai-changed", syncStatus);
    window.addEventListener("focus", syncStatus);
  }

  /* Init */
  document.addEventListener("DOMContentLoaded", () => {
    initSecondaryModules();
    initOpenRouterUI();
    renderAll();

    $("wsNewChatBtn").onclick = () => createNewConversation(true);
    $("wsSendBtn").onclick = () => sendAdminMessage();
    $("wsHistorySearch").oninput = renderSidebar;

    $("wsPromptInput").addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendAdminMessage();
      }
    });

    $("wsProjectSelect").onchange = (e) => {
      state.activeProjectId = e.target.value || null;
      saveState();
      renderAll();
    };

    document.querySelectorAll("[data-ws-view]").forEach((b) => {
      b.onclick = () => switchView(b.dataset.wsView);
    });

    document.querySelectorAll("[data-ai-mode]").forEach((b) => {
      b.onclick = () => {
        state.mode = b.dataset.aiMode;
        saveState();
        syncModeButtons();
        showToast(`Modo cambiado a: ${b.textContent}`);
      };
    });

    document.querySelectorAll("[data-insp-tab]").forEach((b) => {
      b.onclick = () => {
        inspectorTab = b.dataset.inspTab;
        renderInspector();
      };
    });

    if (state.sidebarHidden && window.innerWidth > 820) {
      $("wsApp").classList.add("sidebar-hidden");
    }
    if (state.inspectorHidden && window.innerWidth > 1140) {
      $("wsApp").classList.add("inspector-hidden");
    }
    syncPanelButtons();
    window.addEventListener("resize", syncPanelButtons);

    $("wsToggleInspectorBtn").onclick = () => toggleInspector();
    if ($("wsToggleSidebarBtn")) {
      $("wsToggleSidebarBtn").onclick = () => toggleSidebar();
    }
    if ($("wsCloseSidebarBtn")) {
      $("wsCloseSidebarBtn").onclick = () => toggleSidebar(false);
    }
    if ($("wsCloseInspectorBtn")) {
      $("wsCloseInspectorBtn").onclick = () => toggleInspector(false);
    }
    if ($("wsDrawerBackdrop")) {
      $("wsDrawerBackdrop").onclick = closeMobileDrawers;
    }
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || window.innerWidth > 820) return;
      if ($("wsProjModalBg")?.classList.contains("open") || $("wsOrModalBg")?.classList.contains("open")) return;
      closeMobileDrawers();
    });

    $("wsExportChatBtn").onclick = () => {
      const conv = getActiveConv();
      if (!conv || !conv.messages.length) {
        showToast("No hay mensajes para exportar aún");
        return;
      }
      const html = conv.messages
        .map((m) => (m.role === "user" ? `<p><strong>Consulta:</strong> ${escapeHtml(m.text)}</p>` : m.html))
        .join("<hr>");
      exportToWord("investigacion-eva-gallegos.doc", conv.title, html);
      showToast("Investigación exportada a Word (.doc)");
    };

    // Adjuntar archivos en compositor (click + drag & drop)
    $("wsFileInput").onchange = (e) => {
      [...e.target.files].slice(0, 10).forEach((f) => pendingFiles.push({ name: f.name, size: f.size }));
      e.target.value = "";
      renderPendingFiles();
    };

    const comp = $("wsComposerBox");
    comp.ondragover = (e) => {
      e.preventDefault();
      comp.classList.add("dragover");
    };
    comp.ondragleave = () => comp.classList.remove("dragover");
    comp.ondrop = (e) => {
      e.preventDefault();
      comp.classList.remove("dragover");
      [...e.dataTransfer.files].slice(0, 10).forEach((f) => pendingFiles.push({ name: f.name, size: f.size }));
      renderPendingFiles();
      showToast("Archivo(s) adjuntados a la consulta");
    };

    // Modal Nuevo Proyecto
    $("wsNewProjectBtn").onclick = () => $("wsProjModalBg").classList.add("open");
    $("wsProjCancelBtn").onclick = () => $("wsProjModalBg").classList.remove("open");
    $("wsProjForm").onsubmit = (e) => {
      e.preventDefault();
      const name = $("newProjName").value.trim();
      if (!name) return;
      const newProj = {
        id: "proj-" + Date.now(),
        name,
        area: $("newProjArea").value,
        rit: $("newProjRit").value.trim(),
        court: $("newProjCourt").value.trim(),
        instructions: $("newProjInstr").value.trim(),
        files: []
      };
      state.projects.unshift(newProj);
      state.activeProjectId = newProj.id;
      saveState();
      $("wsProjForm").reset();
      $("wsProjModalBg").classList.remove("open");
      renderAll();
      showToast(`Proyecto creado: ${name}`);
    };
  });
})();
