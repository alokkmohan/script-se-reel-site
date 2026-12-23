/* order.js: login, order form, payment aur status */
(function () {
  "use strict";
  var el = UI.el, $ = UI.$, t = I18N.t;
  var L = API.LIMITS;

  var params = new URLSearchParams(location.search);
  var state = { user: null, timer: null, poll: null };
  var DRAFT = "ssr_draft_script";

  /* ---------- madadgar ---------- */

  function stopTimers() {
    if (state.timer) clearInterval(state.timer);
    if (state.poll) clearInterval(state.poll);
    state.timer = state.poll = null;
  }

  function view() { stopTimers(); return UI.clear($("#view")); }

  function showMsg(text, ok) {
    var m = UI.clear($("#msg"));
    if (!text) return;
    m.appendChild(el("div", { class: "alert" + (ok ? " ok" : ""), role: "alert", text: text }));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function fail(btn) { return function (err) { busy(btn, false); showMsg(UI.errText(err)); }; }

  function busy(btn, on, label) {
    if (!btn) return;
    if (on) { btn.dataset.label = btn.textContent; btn.textContent = label || t("busy"); btn.disabled = true; }
    else { if (btn.dataset.label) btn.textContent = btn.dataset.label; btn.disabled = false; }
  }

  function field(labelText, input, hint) {
    input.id = input.id || ("f" + Math.random().toString(36).slice(2));
    return el("div", { class: "field" }, el("label", { for: input.id, text: labelText }), input, hint || null);
  }

  function seg(name, items, selected) {
    var box = el("div", { class: "seg", role: "radiogroup" });
    items.forEach(function (it) {
      box.appendChild(el("label", null,
        el("input", { type: "radio", name: name, value: it.key, checked: it.key === selected }),
        el("span", { text: it.name })
      ));
    });
    return box;
  }

  function draftGet(k, d) { try { return sessionStorage.getItem(k) || d; } catch (x) { return d; } }

  function checked(name) {
    var c = document.querySelector('input[name="' + name + '"]:checked');
    return c ? c.value : "";
  }

  function head(title, sub) {
    var v = view();
    v.appendChild(el("h1", { text: title }));
    if (sub) v.appendChild(el("p", { class: "sub", text: sub }));
    return v;
  }

  function setWho(u) {
    var w = $("#who");
    if (u) { w.textContent = u.name || u.email; w.classList.remove("hidden"); $("#logout").classList.remove("hidden"); }
    else { w.classList.add("hidden"); $("#logout").classList.add("hidden"); }
  }

  /* ---------- login ---------- */

  function showLogin(after) {
    var v = head(t("login.h"), t("login.sub"));
    var email = el("input", { type: "email", autocomplete: "email", inputmode: "email", placeholder: t("login.placeholder") });
    var btn = el("button", { class: "btn block", type: "submit", text: t("login.send") });
    var form = el("form", { class: "card" }, field(t("login.email"), email), btn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var em = email.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return showMsg(t("login.badEmail"));
      showMsg("");
      busy(btn, true, t("login.sending"));
      API.sendOtp(em).then(function (r) { showOtp(em, r, after); }, fail(btn));
    });
    v.appendChild(form);
    email.focus();
  }

  function showOtp(email, r, after) {
    var v = head(t("otp.h"), t("otp.sub", { email: email }));
    var code = el("input", { type: "text", class: "otp", inputmode: "numeric", autocomplete: "one-time-code", maxlength: "6", placeholder: "••••••" });
    var btn = el("button", { class: "btn block", type: "submit", text: t("otp.btn") });
    var back = el("button", { class: "link muted", type: "button", text: t("otp.change") });
    back.addEventListener("click", function () { showMsg(""); showLogin(after); });
    var form = el("form", { class: "card" },
      r && r.demo_code ? el("p", { class: "notice", text: t("otp.demo", { code: r.demo_code }) }) : null,
      field(t("otp.label"), code),
      el("div", { class: "stack" }, btn, back)
    );
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var c = code.value.replace(/\D/g, "");
      if (c.length !== 6) return showMsg(t("otp.bad"));
      showMsg("");
      busy(btn, true, t("otp.checking"));
      API.verifyOtp(email, c).then(function (u) {
        state.user = u; setWho(u);
        if (u.needs_profile) showProfile(after); else after();
      }, fail(btn));
    });
    v.appendChild(form);
    code.focus();
  }

  function showProfile(after) {
    var v = head(t("profile.h"), t("profile.sub"));
    var name = el("input", { type: "text", autocomplete: "name", maxlength: "60", value: (state.user && state.user.name) || "" });
    var mobile = el("input", { type: "tel", autocomplete: "tel", inputmode: "numeric", maxlength: "10", placeholder: t("profile.mobilePh"), value: (state.user && state.user.mobile) || "" });
    var btn = el("button", { class: "btn block", type: "submit", text: t("profile.btn") });
    var form = el("form", { class: "card" }, field(t("profile.name"), name), field(t("profile.mobile"), mobile), btn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var n = name.value.trim(), m = mobile.value.replace(/\D/g, "");
      if (n.length < 2) return showMsg(t("profile.badName"));
      if (!/^[6-9]\d{9}$/.test(m)) return showMsg(t("profile.badMobile"));
      showMsg("");
      busy(btn, true);
      API.saveProfile(n, m).then(function (u) { state.user = u; setWho(u); after(); }, fail(btn));
    });
    v.appendChild(form);
    name.focus();
  }

  /* ---------- naya order ---------- */

  function readImage(input) {
    return new Promise(function (resolve, reject) {
      var f = input.files && input.files[0];
      if (!f) return resolve(null);
      var nm = f.name.slice(0, 80);
      if (f.size > L.FILE_MAX_BYTES) return reject(new Error(t("file.big", { name: nm })));
      if (L.FILE_TYPES.indexOf(f.type) < 0) return reject(new Error(t("file.type", { name: nm })));
      var r = new FileReader();
      r.onerror = function () { reject(new Error(t("file.read", { name: nm }))); };
      r.onload = function () {
        var bytes = new Uint8Array(r.result);
        var jpg = bytes[0] === 0xFF && bytes[1] === 0xD8 && bytes[2] === 0xFF;
        var png = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4E && bytes[3] === 0x47;
        if (!jpg && !png) return reject(new Error(t("file.fake", { name: nm })));
        var bin = "";
        for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        resolve({ name: nm, type: jpg ? "image/jpeg" : "image/png", size: f.size, data: btoa(bin) });
      };
      r.readAsArrayBuffer(f);
    });
  }

  function showForm(home) {
    if (!home.open) {
      var v0 = head(t("closed.title"), home.closed_reason === "FULL" ? t("closed.full") : (home.closed_msg || t("closed.default")));
      v0.appendChild(el("a", { class: "btn line", href: "index.html#samples", text: t("status.seeSamples") }));
      return;
    }
    var v = head(t("form.h"), t("form.sub", { price: UI.rupees(home.price) }));
    var styleKey = UI.styleByKey(params.get("style")) ? params.get("style") : "school";

    var script = el("textarea", { maxlength: String(L.SCRIPT_MAX + 200), placeholder: t("form.scriptPh") });
    try { script.value = sessionStorage.getItem(DRAFT) || ""; } catch (e) { /* ignore */ }
    var counter = el("div", { class: "hint counter" });
    var estLine = el("div", { class: "hint" });
    function updateCount() {
      var est = UI.estimate(script.value);
      estLine.textContent = est.state === "empty" ? "" : t("est.duration") + ": " + UI.fmtClock(est.seconds) + ". " + UI.estimateNote(est);
      estLine.className = "hint" + (est.state === "long" ? " bad" : "");
      var n = UI.charCount(script.value.trim());
      var txt = t("form.count", { n: n, max: L.SCRIPT_MAX }), cls = "hint counter";
      if (n > L.SCRIPT_MAX) { cls += " bad"; txt += t("form.countOver", { x: n - L.SCRIPT_MAX }); }
      else if (n > 0 && n < L.SCRIPT_MIN) { cls += " bad"; txt += t("form.countUnder", { min: L.SCRIPT_MIN }); }
      else if (n >= L.SCRIPT_MIN) cls += " ok";
      counter.textContent = txt;
      counter.className = cls;
      try { sessionStorage.setItem(DRAFT, script.value); } catch (e) { /* ignore */ }
    }
    script.addEventListener("input", updateCount);
    updateCount();

    var logo = el("input", { type: "file", accept: "image/jpeg,image/png" });
    var image = el("input", { type: "file", accept: "image/jpeg,image/png" });
    var source = el("input", { type: "url", placeholder: "https://" });
    var sourceField = field(t("form.source"), source, el("div", { class: "hint", text: t("form.sourceHint") }));
    var rights = el("input", { type: "checkbox" });
    var btn = el("button", { class: "btn block", type: "submit", text: t("form.btn") });

    var styles = seg("style", UI.STYLES, styleKey);
    function toggleSource() { sourceField.classList.toggle("hidden", checked("style") !== "news"); }
    styles.addEventListener("change", toggleSource);

    var form = el("form", { class: "card" },
      el("div", { class: "field" }, el("span", { class: "label", text: t("form.style") }), styles),
      field(t("form.script"), script, el("div", null, counter, estLine)),
      el("div", { class: "field" }, el("span", { class: "label", text: t("form.voice") }), UI.voicePicker("voice", draftGet("ssr_draft_voice", "shubh"))),
      el("div", { class: "field" }, el("span", { class: "label", text: t("form.aspect") }), UI.aspectPicker("aspect", draftGet("ssr_draft_aspect", "916"))),
      field(t("form.logo"), logo),
      field(t("form.image"), image),
      sourceField,
      el("p", { class: "notice" }, el("b", { text: t("form.timeLabel") }), t("form.time", { q: home.queue, wait: UI.fmtWait(home.wait_min) })),
      el("p", { class: "notice", text: t("form.warn") }),
      el("div", { class: "field" }, el("label", { class: "check" }, rights, el("span", { text: t("form.rights") }))),
      btn
    );
    toggleSource();

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var text = script.value.trim();
      var n = UI.charCount(text);
      var style = checked("style");
      if (n < L.SCRIPT_MIN || n > L.SCRIPT_MAX) return showMsg(t("form.badLen", { min: L.SCRIPT_MIN, max: L.SCRIPT_MAX, n: n }));
      if (UI.estimate(text).state === "long") return showMsg(t("est.long"));
      if (style === "news" && !/^https?:\/\/\S+\.\S+/.test(source.value.trim())) return showMsg(t("form.badSource"));
      if (!rights.checked) return showMsg(t("form.badRights"));
      showMsg("");
      busy(btn, true, t("form.creating"));
      Promise.all([readImage(logo), readImage(image)]).then(function (files) {
        return API.createOrder({
          style: style, script: text, voice: checked("voice"), aspect: checked("aspect"),
          logo: files[0], image: files[1],
          source_link: style === "news" ? source.value.trim() : "",
          rights: true
        });
      }).then(function (r) {
        try { sessionStorage.removeItem(DRAFT); } catch (e2) { /* ignore */ }
        history.replaceState(null, "", "order.html?id=" + encodeURIComponent(r.order_id) + "&t=" + encodeURIComponent(r.token));
        loadOrder(r.order_id, r.token);
      }, fail(btn));
    });

    v.appendChild(form);
  }

  /* ---------- order ki halat ---------- */

  var STEP_KEYS = ["step.pay", "step.check", "step.making", "step.preview", "step.done"];
  var STEP_OF = { UNPAID: 0, PAYMENT_CHECK: 1, MAKING: 2, CORRECTION: 2, PREVIEW_READY: 3, APPROVED: 4 };

  function progress(status) {
    var at = STEP_OF[status];
    var ol = el("ol", { class: "progress", "aria-hidden": "true" });
    STEP_KEYS.forEach(function (k, i) {
      var cls = at === undefined ? "" : (i < at || status === "APPROVED" ? "done" : (i === at ? "now" : ""));
      ol.appendChild(el("li", { class: cls }));
    });
    return ol;
  }

  function payBlock(o) {
    var ref = "R" + o.order_id;
    var price = UI.rupees(o.amount);

    var copy = el("button", { class: "link muted", type: "button", text: t("pay.copy") });
    copy.addEventListener("click", function () {
      if (!navigator.clipboard) return;
      navigator.clipboard.writeText(ref).then(function () { copy.textContent = t("pay.copied"); });
    });

    var payBtn = o.pay_url
      ? el("a", { class: "btn block", href: o.pay_url, target: "_blank", rel: "noopener noreferrer", text: t("pay.btn", { price: price }) })
      : el("span", { class: "btn block disabled", text: t("pay.btn", { price: price }) });

    var txn = el("input", { type: "text", maxlength: "40", autocomplete: "off", placeholder: t("pay.txnPh"), value: o.txn_no || "" });
    var btn = el("button", { class: "btn line block", type: "submit", text: t("pay.done") });
    var form = el("form", { style: "margin-top:28px;padding-top:24px;border-top:1px solid var(--line)" },
      field(t("pay.txn"), txn, el("div", { class: "hint", text: t("pay.txnHint") })), btn);
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var v = txn.value.replace(/\s/g, "");
      if (!/^[A-Za-z0-9_-]{6,40}$/.test(v)) return showMsg(t("pay.badTxn"));
      showMsg("");
      busy(btn, true);
      API.submitTxn(o.order_id, o.token, v).then(renderOrder, fail(btn));
    });

    return el("div", { class: "card" },
      el("h2", { text: t("pay.h") }),
      el("p", { class: "amount", style: "margin-top:14px", text: price }),
      el("ul", { class: "rows" },
        el("li", null, el("span", { text: t("pay.ref") }), el("span", null, el("b", { text: ref }), "  ", copy)),
        el("li", null, el("span", { text: t("pay.until") }), el("span", { text: UI.fmtTime(o.expires_at) }))
      ),
      el("p", { class: "notice", text: t("pay.note", { ref: ref }) }),
      payBtn,
      !o.pay_url ? el("p", { class: "hint", style: "text-align:center", text: API.DEMO ? t("pay.demo") : t("pay.noLink") }) : null,
      el("p", { class: "hint", style: "text-align:center;margin-top:12px", text: t("pay.queue", { q: o.queue_ahead, wait: UI.fmtWait((o.queue_ahead + 1) * o.promise_min) }) }),
      form
    );
  }

  function countdown(o) {
    var clock = el("div", { class: "clock", text: "--:--" });
    function tick() {
      var left = Math.max(0, (o.due_at || 0) - Date.now());
      var m = Math.floor(left / 60000), s = Math.floor(left / 1000) % 60;
      clock.textContent = left ? (m < 10 ? "0" : "") + m + ":" + (s < 10 ? "0" : "") + s : t("make.soon");
    }
    tick();
    state.timer = setInterval(tick, 1000);
    return el("div", { class: "card" },
      el("h2", { text: o.status === "CORRECTION" ? t("make.hCorr") : t("make.h") }),
      clock,
      el("p", { class: "sub", style: "margin:0", text: t("make.sub") }),
      o.status === "CORRECTION" && o.correction_note
        ? el("p", { class: "notice", style: "margin:20px 0 0" }, el("b", { text: t("make.yourCorr") }), o.correction_note) : null
    );
  }

  function previewBlock(o) {
    var frame = el("div", { class: "preview-frame" });
    // Drive ka preview link iframe mein chalta hai; baaki seedha video
    var drive = /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview$/.test(o.preview_url || "");
    if (drive) frame.appendChild(el("iframe", { src: o.preview_url, allow: "autoplay; fullscreen", referrerpolicy: "no-referrer", title: t("prev.h") }));
    else if (o.preview_url) frame.appendChild(el("video", { src: o.preview_url, controls: true, playsinline: true, controlslist: "nodownload" }));
    else frame.appendChild(el("div", { class: "empty", text: API.DEMO ? t("prev.demo") : t("prev.loading") }));

    var approve = el("button", { class: "btn block", type: "button", text: t("prev.approve") });
    approve.addEventListener("click", function () {
      if (!confirm(t("prev.confirm"))) return;
      busy(approve, true);
      API.approve(o.order_id, o.token).then(renderOrder, fail(approve));
    });

    var box = el("div", { class: "card" },
      el("h2", { text: t("prev.h") }),
      el("p", { class: "sub", text: t("prev.sub") }),
      frame
    );

    if ((o.corrections_used || 0) < 1) {
      var note = el("textarea", { maxlength: "500", placeholder: t("prev.corrPh") });
      note.style.minHeight = "110px";
      var send = el("button", { class: "btn line block", type: "submit", text: t("prev.corrSend") });
      var corrForm = el("form", { class: "hidden", style: "margin-top:24px" }, field(t("prev.corr"), note), send);
      corrForm.addEventListener("submit", function (e) {
        e.preventDefault();
        var txt = note.value.trim();
        if (txt.length < 5) return showMsg(t("prev.corrBad"));
        busy(send, true);
        API.correction(o.order_id, o.token, txt).then(renderOrder, fail(send));
      });
      var open = el("button", { class: "link muted", type: "button", text: t("prev.corrOpen") });
      open.addEventListener("click", function () { corrForm.classList.remove("hidden"); open.classList.add("hidden"); note.focus(); });
      box.appendChild(el("div", { class: "stack" }, approve, open));
      box.appendChild(corrForm);
    } else {
      box.appendChild(approve);
      box.appendChild(el("p", { class: "hint", style: "text-align:center", text: t("prev.corrUsed") }));
    }
    return box;
  }

  function doneBlock(o) {
    var dl = el("a", { class: "btn block", href: o.hd_url || "#", text: t("done.btn") });
    if (API.DEMO) {
      dl.addEventListener("click", function (e) { e.preventDefault(); showMsg(t("done.demo"), true); });
    } else if (o.hd_url) {
      dl.setAttribute("download", "reel_" + o.order_id + ".mp4");
      dl.setAttribute("rel", "noopener");
      dl.addEventListener("click", function () { API.markDownloaded(o.order_id, o.token); });
    }
    return el("div", { class: "card" }, el("h2", { text: t("done.h") }), el("p", { class: "sub", text: t("done.sub") }), dl);
  }

  function renderOrder(o) {
    var st = UI.styleByKey(o.style);
    var v = head(t("ord.h", { id: o.order_id }));
    v.appendChild(el("p", { class: "meta" },
      el("span", { class: "badge" }, el("span", { class: "dot " + (o.status === "APPROVED" ? "on" : (["EXPIRED", "REJECTED", "REFUNDED"].indexOf(o.status) >= 0 ? "off" : "")) }), UI.statusText(o.status)),
      el("span", { text: (st ? st.name : o.style) + " · " + UI.voiceName(o.voice) + " · " + UI.aspectName(o.aspect) }),
      el("span", { text: UI.fmtTime(o.created_at) })
    ));
    v.appendChild(progress(o.status));

    if (o.status === "UNPAID") v.appendChild(payBlock(o));
    else if (o.status === "PAYMENT_CHECK") {
      v.appendChild(el("div", { class: "card" },
        el("h2", { text: t("check.h") }),
        el("p", { class: "sub", text: t("check.sub", { price: UI.rupees(o.amount), min: o.promise_min }) }),
        el("ul", { class: "rows", style: "margin:0" }, el("li", null, el("span", { text: t("check.id") }), el("b", { text: o.txn_no })))
      ));
    }
    else if (o.status === "MAKING" || o.status === "CORRECTION") v.appendChild(countdown(o));
    else if (o.status === "PREVIEW_READY") v.appendChild(previewBlock(o));
    else if (o.status === "APPROVED") v.appendChild(doneBlock(o));
    else if (o.status === "EXPIRED") v.appendChild(el("div", { class: "card" }, el("p", { class: "sub", text: t("ord.expired") }), el("a", { class: "btn", href: "index.html#samples", text: t("ord.new") })));
    else v.appendChild(el("div", { class: "card" }, el("p", { class: "sub", style: "margin:0", text: t("ord.other") })));

    if (["PAYMENT_CHECK", "MAKING", "CORRECTION"].indexOf(o.status) >= 0) {
      state.poll = setInterval(function () {
        API.getOrder(o.order_id, o.token).then(function (n) { if (n.status !== o.status) renderOrder(n); });
      }, 20000);
    }
    renderDev(o);
  }

  function loadOrder(id, token) {
    API.getOrder(id, token).then(renderOrder, function (err) {
      var v = head(t("ord.failH"), UI.errText(err));
      v.appendChild(el("a", { class: "btn line", href: "order.html", text: t("nav.mine") }));
      renderDev(null);
    });
  }

  /* ---------- mere order ---------- */

  function showMine() {
    API.myOrders().then(function (list) {
      var v = head(t("mine.h"), list.length ? "" : t("mine.empty"));
      if (list.length) {
        var ul = el("ul", { class: "list" });
        list.forEach(function (o) {
          var st = UI.styleByKey(o.style);
          ul.appendChild(el("li", null, el("a", { href: "order.html?id=" + encodeURIComponent(o.order_id) + "&t=" + encodeURIComponent(o.token) },
            el("b", { text: "#" + o.order_id + "  " + (st ? st.name : o.style) }),
            el("span", { text: UI.statusText(o.status) })
          )));
        });
        v.appendChild(ul);
      }
      v.appendChild(el("a", { class: "btn", href: "index.html#samples", text: t("ord.new") }));
      renderDev(null);
    }, function (err) { showMsg(UI.errText(err)); });
  }

  /* ---------- demo controls (sirf DEMO mein) ---------- */

  function renderDev(o) {
    var d = UI.clear($("#dev"));
    if (!API.DEMO) return;
    var acts = el("div", { class: "acts" });
    function add(key, fn) {
      acts.appendChild(el("button", { type: "button", text: t(key), onclick: function () {
        fn().then(function () { if (o) loadOrder(o.order_id, o.token); else location.reload(); }, function (e) { showMsg(UI.errText(e)); });
      } }));
    }
    if (o && o.status === "PAYMENT_CHECK") add("dev.paid", function () { return API.demoAdmin.markPaid(o.order_id); });
    if (o && (o.status === "MAKING" || o.status === "CORRECTION")) add("dev.preview", function () { return API.demoAdmin.sendPreview(o.order_id); });
    add("dev.toggle", API.demoAdmin.toggleOpen);
    add("dev.reset", function () { return API.demoAdmin.reset().then(function () { location.href = "index.html"; }); });
    d.appendChild(el("div", { class: "dev" }, el("p", { text: t("dev.h") }), acts));
  }

  /* ---------- shuruaat ---------- */

  function route() {
    showMsg("");
    var id = params.get("id"), tk = params.get("t");
    if (id && tk) return loadOrder(id, tk);
    if (params.get("style")) return API.getHome().then(showForm, function (err) { showMsg(UI.errText(err)); });
    showMine();
  }

  $("#logout").addEventListener("click", function (e) {
    e.preventDefault();
    API.logout().then(function () { location.href = "index.html"; });
  });

  UI.chrome();
  API.me().then(function (u) {
    state.user = u; setWho(u);
    if (!u) return showLogin(route);
    if (!u.name || !u.mobile) return showProfile(route);
    route();
  }, function () { showLogin(route); });
})();
