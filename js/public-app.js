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
  const { buildAnswer, retrieve, renderMarkdownLite, escapeHtml } = window.EG_RAG;
  const OR = window.EG_AI;

  const $ = (id) => document.getElementById(id);

  let attachedFiles = [];
  let lastCitations = [];
  let cart = [];
  let selectedTariffIds = new Set();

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
      feed.innerHTML = `
        <div class="pub-msg assistant">
          <div class="pub-bubble">
            <h4>Hola, soy el Asistente Jurídico IA de Eva Gallegos</h4>
            <p>Cuéntame tu problema legal en Chile con tus palabras (despido, arriendo, cobranza, demanda, familia o empresa) o elige un cuerpo legal en la <strong>Biblioteca Legal</strong> de abajo como prompt rápido.</p>
            <p>Te respondo con <strong>citas verificables</strong> de la Biblioteca del Congreso Nacional y el Poder Judicial.</p>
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
      if (labelEl && OR) {
        labelEl.innerHTML = OR.isReady()
          ? `<strong>Asistente Público</strong> · ${escapeHtml(OR.getActiveProviderLabel())} (${escapeHtml(OR.getActiveModel())})`
          : `<strong>Asistente Público</strong> · Normativa chilena vigente`;
      }

      const citations = retrieve(text, 3);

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
                    <a class="eg-btn xs primary" href="#inicio">Cotizar caso abajo ↓</a>
                    <a class="eg-btn xs wa" href="${waUrl("Hola, hice una consulta en el Asistente IA de Eva Gallegos sobre: " + text.slice(0, 120))}" target="_blank" rel="noopener">Hablar con un abogado</a>
                  </div>
                </div>
              </div>
              <div class="cite-strip">${renderCitesStrip(citations)}</div>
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
              <div class="cite-strip">${renderCitesStrip(res.citations)}</div>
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
          <div class="cite-strip">${renderCitesStrip(res.citations)}</div>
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
          <small>${escapeHtml(item.kind)}</small>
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
     3. Cotizador interactivo dentro de <section class="hero2" id="inicio">
     ------------------------------------------------------------------------ */
  function initCotizador() {
    const body = $("cotizadorBody");

    function renderStep0() {
      body.innerHTML = `
        <p style="margin:0 0 12px;color:var(--ink-secondary);font-size:14px">Elige tu situación para ver honorario referencial al instante:</p>
        <div class="cot-options">
          ${DEMAND_TYPES.map(
            (d) => `
            <button type="button" class="cot-opt" data-demand-id="${d.id}">
              <b>${escapeHtml(d.title)}</b>
              <small>${escapeHtml(d.subtitle)}</small>
              <em>${escapeHtml(d.priceLabel)}</em>
            </button>
          `
          ).join("")}
        </div>
      `;
      body.querySelectorAll("[data-demand-id]").forEach((btn) => {
        btn.onclick = () => renderStep1(DEMAND_TYPES.find((x) => x.id === btn.dataset.demandId));
      });
    }

    function renderStep1(demand) {
      const choices =
        demand.kind === "amount"
          ? ["Menos de $2 millones", "$2 a $10 millones", "$10 a $50 millones", "Más de $50 millones"]
          : demand.choices;

      body.innerHTML = `
        <div class="cot-step-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="eg-pill">${escapeHtml(demand.title)}</span>
            <button type="button" class="eg-btn xs" id="cotBack0"><i class="fi fi-rr-arrow-small-left" aria-hidden="true"></i> Cambiar</button>
          </div>
          <p style="margin:0;font-weight:600">${escapeHtml(demand.question)}</p>
          <div class="cot-options">
            ${choices
              .map((ch) => `<button type="button" class="cot-opt" data-choice="${escapeHtml(ch)}"><b>${escapeHtml(ch)}</b></button>`)
              .join("")}
          </div>
        </div>
      `;
      $("cotBack0").onclick = renderStep0;
      body.querySelectorAll("[data-choice]").forEach((btn) => {
        btn.onclick = () => renderStep2(demand, btn.dataset.choice);
      });
    }

    function renderStep2(demand, choice) {
      const lawyer = LAWYERS[demand.lawyer];
      body.innerHTML = `
        <div class="cot-step-box">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span class="eg-pill ok">Estimación lista</span>
            <button type="button" class="eg-btn xs" id="cotReset">Nueva consulta</button>
          </div>
          <div class="cot-summary">
            <div style="font-size:12.5px;color:var(--ink-secondary)">${escapeHtml(demand.title)} · ${escapeHtml(choice)}</div>
            <div class="price-big">${escapeHtml(demand.priceLabel)}</div>
            <div style="font-size:13px;color:var(--ink-secondary)">Abogado a cargo: <strong style="color:var(--ink-primary)">${escapeHtml(lawyer.name)}</strong></div>
          </div>
          <div style="font-size:13.5px;color:var(--ink-secondary)">
            <strong style="color:var(--ink-primary)">Qué incluye:</strong>
            <ul style="margin:6px 0 0;padding-left:18px">
              ${demand.includes.map((x) => `<li>${escapeHtml(x)}</li>`).join("")}
            </ul>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap">
            <button type="button" class="eg-btn primary sm" id="cotAddTutoria">Agendar tutoría ($30.000)</button>
            <a class="eg-btn wa sm" href="${waUrl(`Hola, quiero cotizar: ${demand.title} (${choice}). Honorario referencial visto: ${demand.priceLabel}.`)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
          </div>
        </div>
      `;
      $("cotReset").onclick = renderStep0;
      $("cotAddTutoria").onclick = () => {
        addToCart({ id: "tutoria", name: `Tutoría 15 min · ${demand.title}`, price: 30000 });
        openCart();
      };
    }

    renderStep0();
  }

  /* ------------------------------------------------------------------------
     4. Paquetes (Ofertas), Tarifario y Carro
     ------------------------------------------------------------------------ */
  function initPacksAndTariff() {
    $("packsGrid").innerHTML = PACKS.map(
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

    // Tarifario interactivo
    const tList = $("tariffList");
    function renderTariff() {
      tList.innerHTML = TARIFF.map((item) => {
        const checked = selectedTariffIds.has(item.id);
        return `
          <label class="tariff-row ${checked ? "selected" : ""}">
            <div class="tariff-row-left">
              <input type="checkbox" data-tariff-id="${item.id}" ${checked ? "checked" : ""}>
              <div>
                <div style="font-weight:600">${escapeHtml(item.name)}</div>
                <div style="font-size:12.5px;color:var(--ink-muted)">${escapeHtml(item.area)} · ${escapeHtml(item.note)}</div>
              </div>
            </div>
            <strong style="font-family:var(--font-mono);color:var(--gold-bright)">${clp(item.price)}</strong>
          </label>
        `;
      }).join("");

      tList.querySelectorAll("[data-tariff-id]").forEach((cb) => {
        cb.onchange = () => {
          if (cb.checked) selectedTariffIds.add(cb.dataset.tariffId);
          else selectedTariffIds.delete(cb.dataset.tariffId);
          renderTariff();
          updateTariffSummary();
        };
      });
    }

    function updateTariffSummary() {
      const items = TARIFF.filter((t) => selectedTariffIds.has(t.id));
      const total = items.reduce((acc, x) => acc + x.price, 0);
      $("tariffTotal").textContent = clp(total);
      $("tariffCountText").textContent =
        items.length === 0
          ? "Marca uno o más servicios para calcular tu cotización referencial."
          : `${items.length} servicio(s) seleccionado(s): ${items.map((i) => i.name).join(", ")}.`;

      $("tariffWaBtn").href = waUrl(
        items.length
          ? `Hola, armé esta cotización en Eva Gallegos: ${items.map((i) => `${i.name} (${clp(i.price)})`).join(" + ")}. Total referencial: ${clp(total)}.`
          : "Hola, quiero cotizar un servicio legal en Eva Gallegos Abogados."
      );
    }

    $("tariffAddCartBtn").onclick = () => {
      const items = TARIFF.filter((t) => selectedTariffIds.has(t.id));
      if (!items.length) {
        showToast("Marca al menos un servicio primero");
        return;
      }
      items.forEach((i) => addToCart({ id: i.id, name: i.name, price: i.price }));
      openCart();
    };

    renderTariff();
    updateTariffSummary();
  }

  function addToCart(item) {
    cart.push(item);
    renderCart();
    showToast(`Agregado: ${item.name}`);
  }

  function renderCart() {
    $("cartCount").textContent = String(cart.length);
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
      if (labelEl && OR) {
        labelEl.innerHTML = OR.isReady()
          ? `<strong>Asistente Público</strong> · ${escapeHtml(OR.getActiveProviderLabel())} (${escapeHtml(OR.getActiveModel())})`
          : `<strong>Asistente Público</strong> · Normativa chilena vigente`;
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

    $("cartBtn").onclick = openCart;
    $("cartCloseBtn").onclick = closeCart;
    $("citeCloseBtn").onclick = () => $("citeBackdrop").classList.remove("open");
    $("citeBackdrop").onclick = (e) => {
      if (e.target === $("citeBackdrop")) $("citeBackdrop").classList.remove("open");
    };
  });
})();
