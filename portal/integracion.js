  /* ============================================================
   * INTEGRACIÓN CON LA PLATAFORMA A.R.E.S.
   * Chat con ARES (orquestador, canal web) y formulario → agente CRM.
   * data-api del bloque: "" en la propia plataforma; URL completa en GoHighLevel.
   * ============================================================ */
  (function integracion() {
    var api = (raiz.getAttribute("data-api") || "").replace(/\/+$/, "");

    /* ---------- chat ---------- */
    var boton = raiz.querySelector(".ar-chat-boton");
    var panel = document.getElementById("ar-chat");
    var hiloChat = document.getElementById("ar-chat-hilo");
    var formChat = document.getElementById("ar-chat-form");
    var entrada = document.getElementById("ar-chat-input");
    var sesion = null;
    try { sesion = window.sessionStorage.getItem("ares-chat"); } catch (e) {}
    if (!sesion) {
      sesion = "web-" + Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
      try { window.sessionStorage.setItem("ares-chat", sesion); } catch (e) {}
    }
    function burbujaChat(quien, texto) {
      var el = document.createElement("div");
      el.className = "ar-msj ar-msj--" + quien;
      if (quien === "agente") { var s = document.createElement("small"); s.textContent = "ARES · IA"; el.appendChild(s); }
      var t = document.createElement("span"); t.textContent = texto; el.appendChild(t);
      hiloChat.appendChild(el);
      hiloChat.scrollTop = hiloChat.scrollHeight;
      return el;
    }
    function abrir(abierto) {
      panel.classList.toggle("ar-abierto", abierto);
      boton.setAttribute("aria-expanded", abierto ? "true" : "false");
      if (abierto) {
        if (!hiloChat.children.length) burbujaChat("agente", "Hola, soy ARES, la inteligencia artificial de A.R.E.S. ¿Qué se te escapa en tu negocio? También puedo prepararte un presupuesto o reservarte una demo.");
        setTimeout(function () { entrada.focus(); }, 50);
      }
    }
    if (boton && panel) {
      boton.addEventListener("click", function () { abrir(!panel.classList.contains("ar-abierto")); });
      panel.querySelector(".ar-chat__cerrar").addEventListener("click", function () { abrir(false); boton.focus(); });
      document.addEventListener("keydown", function (e) { if (e.key === "Escape" && panel.classList.contains("ar-abierto")) abrir(false); });
      formChat.addEventListener("submit", function (e) {
        e.preventDefault();
        var texto = entrada.value.trim();
        if (!texto) return;
        entrada.value = "";
        burbujaChat("cliente", texto);
        var espera = document.createElement("div");
        espera.className = "ar-escribe"; espera.innerHTML = "<i></i><i></i><i></i>";
        hiloChat.appendChild(espera);
        fetch(api + "/api/ares/chat", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sesion: sesion, mensaje: texto, presentado: true }) })
          .then(function (r) { return r.json(); })
          .then(function (d) { espera.remove(); burbujaChat("agente", d.respuesta || d.error || "No he podido responder. Escríbenos por WhatsApp."); })
          .catch(function () { espera.remove(); burbujaChat("agente", "Ahora mismo no llego al servidor. Escríbenos por WhatsApp al +34 661 030 625."); });
      });
    }

    /* ---------- formulario de contacto ---------- */
    var lead = document.getElementById("ar-lead");
    if (lead) {
      var estado = lead.querySelector(".ar-form__estado");
      lead.addEventListener("submit", function (e) {
        e.preventDefault();
        var f = new FormData(lead);
        var datos = {
          nombre: String(f.get("nombre") || ""), empresa: String(f.get("empresa") || ""), email: String(f.get("email") || ""),
          telefono: String(f.get("telefono") || ""), sector: String(f.get("sector") || "otro"), mensaje: String(f.get("mensaje") || ""),
          acepta_privacidad: f.get("acepta_privacidad") === "on", acepta_comercial: f.get("acepta_comercial") === "on", web: String(f.get("web") || "")
        };
        estado.className = "ar-form__estado";
        if (!datos.acepta_privacidad) { estado.textContent = "Marca la casilla de privacidad para poder contestarte."; estado.className = "ar-form__estado ar-mal"; return; }
        if (!datos.email && !datos.telefono) { estado.textContent = "Déjanos un email o un teléfono."; estado.className = "ar-form__estado ar-mal"; return; }
        var enviar = lead.querySelector("button[type=submit]");
        enviar.disabled = true;
        fetch(api + "/api/leads", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(datos) })
          .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
          .then(function (x) {
            estado.textContent = x.d.respuesta || x.d.error || "Recibido.";
            estado.className = "ar-form__estado " + (x.ok ? "ar-ok" : "ar-mal");
            if (x.ok) lead.reset();
          })
          .catch(function () { estado.textContent = "No se pudo enviar. Escríbenos por WhatsApp."; estado.className = "ar-form__estado ar-mal"; })
          .then(function () { enviar.disabled = false; });
      });
    }
  
    /* ---------- pago con Stripe ----------
       El portal solo pregunta si la venta en línea está abierta y QUÉ se compra; el importe lo calcula el servidor.
       Si la venta sigue cerrada o algo falla, el botón conserva la reserva por WhatsApp. */
    var NO_EN_LINEA = { burofast: true };
    var ventaAbierta = false;
    fetch(api + "/api/pagos/estado", { credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.activos) return;
        ventaAbierta = true;
        raiz.querySelectorAll("[data-compra]").forEach(function (b) {
          if (NO_EN_LINEA[b.getAttribute("data-compra")]) return;
          b.textContent = "Contratar";
          b.removeAttribute("target");
        });
        var aviso = document.getElementById("ar-aviso-reserva");
        if (aviso) aviso.remove();
      })
      .catch(function () {});
    raiz.addEventListener("click", function (ev) {
      var b = ev.target.closest && ev.target.closest("[data-compra]");
      if (!b || !ventaAbierta) return;
      var producto = b.getAttribute("data-compra");
      if (NO_EN_LINEA[producto]) return;
      ev.preventDefault();
      ev.stopPropagation();
      if (b.getAttribute("aria-busy") === "true") return;
      var texto = b.textContent;
      var reserva = b.href;
      b.setAttribute("aria-busy", "true");
      b.textContent = "Abriendo el pago seguro…";
      fetch(api + "/api/pagos/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ producto: producto }) })
        .then(function (r) { return r.json().catch(function () { return {}; }); })
        .then(function (d) {
          if (d && d.url) { window.location.assign(d.url); return; }
          b.removeAttribute("aria-busy"); b.textContent = texto;
          if (reserva) window.open(reserva, "_blank", "noopener");
        })
        .catch(function () { b.removeAttribute("aria-busy"); b.textContent = texto; if (reserva) window.open(reserva, "_blank", "noopener"); });
    }, true);
})();
