/* Rio Piranhas — interações e envio do formulário
   Envio do lead: planilha Google + Umbrella CRM (regra "LP Rio Piranhas"),
   conversões (Google Ads, Meta Pixel, Clarity) e WhatsApp. */
(function () {
  "use strict";

  /* ---------- Rastreamento ---------- */
  var ADS_CONVERSION = "AW-17617048942/1PJBCMPPxp0cEO6qu9BB";
  var SHEET_URL = "https://script.google.com/macros/s/AKfycbyP-QbHP8R7abyDzqHiG3g-k8YmJhRrWk9rDeCpxEsPwROi82c5P1OfIzPO0paQa6Xo4Q/exec";
  // Umbrella CRM — regra "LP Rio Piranhas" (separada das regras de quiz/MZ3).
  // O script oficial da regra (index.html) só guarda a atribuição (UTMs/click IDs);
  // o envio é feito aqui com fetch (ver sendCRM).
  var CRM_ENDPOINT = "https://crm-api.umbrellaecosystem.com.br/api/v1/webhooks/in/d6e5eaf9-bf51-46c7-bc92-5dfdfe469c4b";
  var CRM_SOURCE = "lp-riopiranhas";
  var WHATSAPP = { "Maranhão (MA)": "558695319157", "Piauí (PI)": "558694271798" };

  function gtagSafe() {
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag.apply(window, arguments);
  }
  function track(name, params) { gtagSafe("event", name, params); }
  function trackConversion() { gtagSafe("event", "conversion", { send_to: ADS_CONVERSION }); }
  function clarityLead(d) {
    if (typeof window.clarity !== "function") return;
    window.clarity("event", "lead_submit");
    window.clarity("set", "lead_state", d.state);
    window.clarity("set", "lead_city", d.city);
    window.clarity("set", "lead_segment", d.segment);
    window.clarity("set", "lead_volume", d.volume);
  }
  function utms() {
    var q = new URLSearchParams(window.location.search);
    return {
      utm_source: q.get("utm_source") || "", utm_medium: q.get("utm_medium") || "",
      utm_campaign: q.get("utm_campaign") || "", utm_content: q.get("utm_content") || "",
      utm_term: q.get("utm_term") || ""
    };
  }
  function uf(state) { var m = state.match(/\(([^)]+)\)/); return m ? m[1] : state; }
  function sendSheet(d) {
    var resumo = ["Email: " + (d.email || "-"), "Cidade: " + (d.city || "-"),
      "segmento da empresa: " + (d.segment || "-"), "Categorias: " + (d.segment || "-")].join(" | ");
    var body = Object.assign({
      nomeCompleto: d.name, nome: d.name, email: d.email, telefone: d.whatsapp, whatsapp: d.whatsapp,
      documento: d.cnpj.replace(/\D/g, ""), cnpj: d.cnpj, tipoDocumento: "cnpj", estado: uf(d.state),
      cidade: d.city, faturamento: "", desempenho: d.segment, produtos: d.segment ? [d.segment] : [],
      mediaFaturamento: "", segmento: d.segment, volume: "", quiz_segmento: d.segment, quiz_volume: "",
      resposta_quiz: resumo
    }, utms());
    return fetch(SHEET_URL, {
      method: "POST", mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=UTF-8" }, body: JSON.stringify(body)
    });
  }
  /* ---------- Umbrella CRM ----------
     O envio é feito com fetch (sem cookies). O UmbrellaTrack.submit() do script do CRM usa
     navigator.sendBeacon, que manda cookies (credentials: include); como a API do CRM não
     responde "Access-Control-Allow-Credentials", o navegador bloqueava o envio em silêncio.
     Aqui reproduzimos o que o script anexava: atribuição de primeiro/último clique, IDs de
     anúncio, cookies do Meta, página de origem e o event_id do Lead do Meta Pixel. */
  var AD_ID_KEYS = ["utm_id", "campaign_id", "adset_id", "ad_id", "campaignid", "adgroupid", "creative"];
  var ATTR_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content",
    "gclid", "fbclid", "gbraid", "wbraid", "ttclid"].concat(AD_ID_KEYS);

  function readCookie(name) {
    var m = document.cookie.match(new RegExp("(?:^|; )" + name.replace(/[.$?*|{}()[\]\/+^]/g, "\$&") + "=([^;]*)"));
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }
  function urlAttribution() {
    var q = new URLSearchParams(window.location.search), out = {};
    ATTR_KEYS.forEach(function (k) { if (q.get(k)) out[k] = q.get(k); });
    return out;
  }
  function attribution() {
    var ft = null, lt = null, cur = urlAttribution(), merged = {};
    try { ft = JSON.parse(localStorage.getItem("_umb_ft") || "null"); } catch (e) {}
    try { lt = JSON.parse(readCookie("_umb_lt") || "null"); } catch (e) {}
    [ft && ft.attr, lt && lt.attr, cur].forEach(function (src) {
      if (src) Object.keys(src).forEach(function (k) { merged[k] = src[k]; });
    });
    // IDs de campanha/conjunto/anúncio sempre do mesmo clique (o mais recente que tiver)
    AD_ID_KEYS.forEach(function (k) { delete merged[k]; });
    var sources = [cur, lt && lt.attr, ft && ft.attr];
    for (var i = 0; i < sources.length; i++) {
      var src = sources[i], found = false;
      if (!src) continue;
      AD_ID_KEYS.forEach(function (k) { if (src[k]) { merged[k] = src[k]; found = true; } });
      if (found) break;
    }
    var fbc = readCookie("_fbc"), fbp = readCookie("_fbp");
    if (!fbc && cur.fbclid) fbc = "fb.1." + Date.now() + "." + cur.fbclid;
    if (fbc) merged._fbc = fbc;
    if (fbp) merged._fbp = fbp;
    return merged;
  }
  function newEventId() {
    if (window.crypto && typeof crypto.randomUUID === "function") return crypto.randomUUID();
    return Date.now() + "-" + Math.random().toString(36).slice(2, 11);
  }

  function sendCRM(lead) {
    var eventId = newEventId();
    var data = Object.assign({}, attribution(), {
      name: lead.name,
      whatsapp: lead.phone.replace(/\D/g, ""),
      email: lead.email,
      document: lead.cnpj.replace(/\D/g, ""),
      city: lead.city,
      state: uf(lead.state),
      segment: lead.segment,
      source: CRM_SOURCE,
      landingUrl: window.location.href,
      referrer: document.referrer || "",
      browserEventId: eventId,
      event_id: eventId
    });
    // Lead do Meta Pixel com o mesmo ID que vai para o CRM (deduplicação com a API de Conversões)
    if (typeof window.fbq === "function") {
      try { window.fbq("track", "Lead", {}, { eventID: eventId }); } catch (e) {}
    }
    return fetch(CRM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
      keepalive: true
    }).then(function (r) {
      if (!r.ok) console.error("CRM recusou o lead", r.status);
      return r;
    });
  }

  /* ---------- Máscaras e validação ---------- */
  function maskCnpj(v) {
    var o = v.replace(/\D/g, "").slice(0, 14);
    if (o.length <= 2) return o;
    if (o.length <= 5) return o.slice(0, 2) + "." + o.slice(2);
    if (o.length <= 8) return o.slice(0, 2) + "." + o.slice(2, 5) + "." + o.slice(5);
    if (o.length <= 12) return o.slice(0, 2) + "." + o.slice(2, 5) + "." + o.slice(5, 8) + "/" + o.slice(8);
    return o.slice(0, 2) + "." + o.slice(2, 5) + "." + o.slice(5, 8) + "/" + o.slice(8, 12) + "-" + o.slice(12);
  }
  function validCnpj(v) {
    var o = v.replace(/\D/g, "");
    if (o.length !== 14 || /^(\d)\1+$/.test(o)) return false;
    function dv(a, u) {
      var c = 0, f = u - 7;
      for (var m = u; m >= 1; m--) { c += +a[u - m] * f--; if (f < 2) f = 9; }
      return c % 11 < 2 ? 0 : 11 - (c % 11);
    }
    return dv(o, 12) === +o[12] && dv(o, 13) === +o[13];
  }
  function maskPhone(v) {
    var o = v.replace(/\D/g, "").slice(0, 11);
    if (!o.length) return "";
    if (o.length <= 2) return "(" + o;
    if (o.length <= 6) return "(" + o.slice(0, 2) + ") " + o.slice(2);
    if (o.length <= 10) return "(" + o.slice(0, 2) + ") " + o.slice(2, 6) + "-" + o.slice(6);
    return "(" + o.slice(0, 2) + ") " + o.slice(2, 7) + "-" + o.slice(7);
  }

  /* ---------- Toast ---------- */
  var toasts = document.getElementById("toasts");
  function toast(msg, kind) {
    var el = document.createElement("div");
    el.className = "toast " + (kind || "");
    el.textContent = msg;
    toasts.appendChild(el);
    setTimeout(function () { el.style.opacity = "0"; el.style.transition = "opacity .3s"; }, 4200);
    setTimeout(function () { el.remove(); }, 4600);
  }

  /* ---------- Formulário ---------- */
  var form = document.getElementById("leadForm");
  var state = { segment: "", state: "" };
  var started = false, sending = false, cnpjBad = false;
  var $ = function (id) { return document.getElementById(id); };
  var cityI = $("city-input"), nameI = $("name"), emailI = $("email"), cnpjI = $("cnpj"), phoneI = $("phone");
  var btn = $("submitBtn"), btnTxt = btn.querySelector("span");

  function start() {
    if (started) return;
    track("form_start", { form_name: "lead_form" });
    started = true;
  }
  form.addEventListener("focusin", start);

  form.querySelectorAll(".choices").forEach(function (group) {
    var key = group.getAttribute("data-group");
    group.addEventListener("click", function (e) {
      var b = e.target.closest(".choice");
      if (!b) return;
      start();
      var val = b.getAttribute("data-value");
      if (key === "segment") track("form_step_complete", { form_name: "lead_form", step: 1, answer: val });
      state[key] = val;
      group.querySelectorAll(".choice").forEach(function (x) {
        x.classList.toggle("is-on", x === b);
        x.setAttribute("aria-pressed", x === b ? "true" : "false");
      });
      if (key === "state") cityI.placeholder = "Ex: " + (val === "Maranhão (MA)" ? "São Luís" : "Teresina");
    });
  });

  function setCnpjState(bad, ok) {
    cnpjBad = bad;
    cnpjI.classList.toggle("is-err", bad);
    cnpjI.classList.toggle("is-ok", ok);
    $("cnpjErr").hidden = !bad;
    $("cnpjOk").hidden = !ok;
    btn.disabled = bad || sending;
  }
  cnpjI.addEventListener("input", function () {
    cnpjI.value = maskCnpj(cnpjI.value);
    if (cnpjI.value.replace(/\D/g, "").length === 14) {
      var ok = validCnpj(cnpjI.value); setCnpjState(!ok, ok);
    } else setCnpjState(false, false);
  });
  cnpjI.addEventListener("blur", function () {
    var n = cnpjI.value.replace(/\D/g, "").length;
    if (n > 0 && n < 14) setCnpjState(true, false);
    else if (n === 14) { var ok = validCnpj(cnpjI.value); setCnpjState(!ok, ok); }
  });
  phoneI.addEventListener("input", function () { phoneI.value = maskPhone(phoneI.value); });

  form.addEventListener("submit", async function (e) {
    e.preventDefault();
    if (sending) return;
    var d = { name: nameI.value, phone: phoneI.value, cnpj: cnpjI.value, email: emailI.value };
    var city = cityI.value.trim();
    if (!state.segment) return toast("Selecione o segmento da sua empresa para continuar", "err");
    if (!state.state) return toast("Selecione seu estado para continuar", "err");
    if (!d.name || !d.phone || !d.cnpj || !d.email) return toast("Preencha todos os campos para continuar", "err");
    if (!city) return toast("Informe sua cidade para continuar", "err");
    if (!validCnpj(d.cnpj)) { setCnpjState(true, false); return toast("CNPJ inválido. Verifique e tente novamente.", "err"); }
    // Honeypot anti-bot: campo invisível que só robôs preenchem
    var hp = form.querySelector('input[name="_hp"]');
    if (hp && hp.value) return;

    sending = true; btn.disabled = true; btnTxt.textContent = "Enviando dados...";
    function done() { sending = false; btn.disabled = cnpjBad; btnTxt.textContent = "Quero receber o catálogo agora"; }

    try {
      await sendSheet({ name: d.name, email: d.email, whatsapp: d.phone, cnpj: d.cnpj, city: city, segment: state.segment, state: state.state });
    } catch (err) {
      done(); return toast("Não foi possível enviar os dados para a planilha.", "err");
    }
    try {
      await sendCRM({ name: d.name, phone: d.phone, email: d.email, cnpj: d.cnpj, city: city, state: state.state, segment: state.segment });
    } catch (err) { console.error("Envio ao CRM falhou", err); }

    track("generate_lead", { form_name: "lead_form", segment: state.segment, state: state.state, city: city });
    trackConversion();
    // (o Lead do Meta Pixel é disparado dentro de sendCRM, com o event_id enviado ao CRM)
    clarityLead({ state: state.state, city: city, segment: state.segment, volume: "" });

    done();
    toast("Recebemos seu cadastro! Em breve enviaremos o catálogo pelo WhatsApp.", "ok");
    var msg = encodeURIComponent("Olá! Sou " + d.name + ", CNPJ " + d.cnpj + ", Email: " + d.email +
      ". Quero receber o catálogo da Rio Piranhas. Segmento: " + state.segment + ", Estado: " + state.state + ", Cidade: " + city + ".");
    var num = WHATSAPP[state.state] || "558695319157";
    window.open("https://wa.me/" + num + "?text=" + msg, "_blank");
  });

  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Galeria coverflow ----------
     Leque de fotos em loop: arraste, clique numa lateral ou use as setas.
     Avança sozinho a cada 4,5s (pausa ao interagir, com o mouse em cima ou fora da tela). */
  (function () {
    var root = $("coverflow"), stage = $("cfStage");
    if (!root) return;
    var cards = Array.prototype.slice.call(stage.querySelectorAll(".cf-card"));
    var shades = cards.map(function (c) { return c.querySelector(".cf-shade"); });
    var n = cards.length, dotsWrap = $("cfDots");
    var pos = 0, vel = 0, target = 0, raf = 0, dragging = false, moved = false;
    var startX = 0, startPos = 0, lastX = 0, lastT = 0, flick = 0;
    var X_STEP = 0.46, Y_STEP = 0.05, SCALE_STEP = 0.15;

    var dots = cards.map(function (_, i) {
      var d = document.createElement("button");
      d.setAttribute("aria-label", "Foto " + (i + 1));
      d.addEventListener("click", function () { goTo(nearest(i)); restart(); });
      dotsWrap.appendChild(d); return d;
    });

    function dist(i, p) { var d = ((i - p) % n + n) % n; return d > n / 2 ? d - n : d; }
    function nearest(i) { return pos + dist(i, pos); }
    function cardW() { return cards[0].offsetWidth; }

    function render() {
      var w = cardW(), h = cards[0].offsetHeight;
      for (var i = 0; i < n; i++) {
        var d = dist(i, pos), a = Math.abs(d);
        var x = d * w * X_STEP, y = a * h * Y_STEP, sc = Math.max(0, 1 - a * SCALE_STEP);
        var c = cards[i];
        c.style.transform = "translate(-50%,-50%) translate3d(" + x.toFixed(1) + "px," + y.toFixed(1) + "px,0) scale(" + sc.toFixed(3) + ")";
        c.style.zIndex = 100 - Math.round(a * 10);
        c.style.opacity = Math.max(0, Math.min(1, 3 - a));
        c.style.setProperty("--ring", Math.max(0, 1 - a * 2).toFixed(2));
        shades[i].style.opacity = (Math.min(1, a * 0.2) * 0.85).toFixed(2);
      }
      var cur = ((Math.round(pos) % n) + n) % n;
      dots.forEach(function (d, i) { d.classList.toggle("is-on", i === cur); });
    }

    // mola simples até o alvo
    function tick() {
      var k = 170, damp = 22, dt = 1 / 60;
      var f = (target - pos) * k - vel * damp;
      vel += f * dt; pos += vel * dt;
      if (Math.abs(target - pos) < 0.0005 && Math.abs(vel) < 0.001) { pos = target; vel = 0; render(); raf = 0; return; }
      render(); raf = requestAnimationFrame(tick);
    }
    function goTo(t) {
      target = t;
      if (reduce) { pos = t; render(); return; }
      if (!raf) raf = requestAnimationFrame(tick);
    }

    stage.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) return;
      dragging = true; moved = false; stop();
      startX = lastX = e.clientX; lastT = performance.now(); startPos = pos; flick = 0;
      cancelAnimationFrame(raf); raf = 0; vel = 0;
      stage.classList.add("is-drag");
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener("pointermove", function (e) {
      if (!dragging) return;
      var dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      var now = performance.now();
      flick = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX; lastT = now;
      pos = startPos - dx / (cardW() * X_STEP * 1.3);
      target = pos; render();
    });
    function endDrag(e) {
      if (!dragging) return;
      dragging = false; stage.classList.remove("is-drag");
      if (moved) {
        goTo(Math.round(pos - flick * 2.2));
      } else {
        var card = e.target.closest && e.target.closest(".cf-card");
        if (card) goTo(nearest(cards.indexOf(card)));
      }
      restart();
    }
    stage.addEventListener("pointerup", endDrag);
    stage.addEventListener("pointercancel", endDrag);

    $("cfPrev").addEventListener("click", function () { goTo(Math.round(target) - 1); restart(); });
    $("cfNext").addEventListener("click", function () { goTo(Math.round(target) + 1); restart(); });
    root.addEventListener("keydown", function (e) {
      if (e.key === "ArrowRight") { e.preventDefault(); goTo(Math.round(target) + 1); restart(); }
      if (e.key === "ArrowLeft") { e.preventDefault(); goTo(Math.round(target) - 1); restart(); }
    });

    // avanço automático
    var timer = 0, hover = false, visible = false;
    function stop() { clearInterval(timer); timer = 0; }
    function restart() {
      stop();
      if (reduce || hover || !visible || dragging) return;
      timer = setInterval(function () { goTo(Math.round(target) + 1); }, 4500);
    }
    root.addEventListener("mouseenter", function () { hover = true; stop(); });
    root.addEventListener("mouseleave", function () { hover = false; restart(); });
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; restart(); }).observe(root);
    }
    window.addEventListener("resize", render);
    render();
  })();

  /* ---------- Barra de progresso de leitura ---------- */
  var bar = $("progress"), ticking = false;
  function updateBar() {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    bar.style.transform = "scaleX(" + (h > 0 ? window.scrollY / h : 0) + ")";
    ticking = false;
  }
  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(updateBar); }
  }, { passive: true });
  updateBar();

  /* ---------- Entrada suave das seções ---------- */
  var reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, sibs = el.parentElement.querySelectorAll(":scope > .reveal");
        var idx = Array.prototype.indexOf.call(sibs, el);
        el.style.transitionDelay = Math.min(idx, 5) * 80 + "ms";
        el.classList.add("in"); io.unobserve(el);
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    reveals.forEach(function (el) { io.observe(el); });
    var steps = document.querySelector(".steps");
    if (steps) io.observe(steps);
  } else reveals.forEach(function (el) { el.classList.add("in"); });

  /* ---------- CTA fixo no celular (some quando o formulário está visível) ---------- */
  var mcta = $("mobileCta"), formWrap = $("cadastro"), hero = document.querySelector(".hero");
  if ("IntersectionObserver" in window) {
    var visible = { form: true, hero: true };
    var io2 = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { visible[en.target === formWrap ? "form" : "hero"] = en.isIntersecting; });
      mcta.classList.toggle("is-on", !visible.form && !visible.hero);
    });
    io2.observe(formWrap); io2.observe(hero);
  }

  /* ---------- CTAs "Seja Revendedor" / "Quero ser revendedor agora" ----------
     O scroll suave vem do CSS (scroll-behavior:smooth); aqui só focamos o
     primeiro campo do formulário depois que a rolagem termina. */
  document.querySelectorAll('a[href="#cadastro"]').forEach(function (a) {
    a.addEventListener("click", function () {
      var first = formWrap.querySelector(".choice");
      setTimeout(function () { if (first) first.focus({ preventScroll: true }); }, 700);
    });
  });

  $("year").textContent = new Date().getFullYear();
})();
