/* home.js: chalte samples, Try now, script box aur lambai ka andaza */
(function () {
  "use strict";
  var el = UI.el, $ = UI.$, t = I18N.t;
  var DRAFT = "ssr_draft_script", DRAFT_VOICE = "ssr_draft_voice", DRAFT_ASPECT = "ssr_draft_aspect";
  function getS(k, d) { try { return sessionStorage.getItem(k) || d; } catch (x) { return d; } }
  function setS(k, v) { try { sessionStorage.setItem(k, v); } catch (x) { /* ignore */ } }
  var home = { open: true, price: 299 };

  /* ---------- ek sample video ---------- */

  // Sample video ki file frontend/samples/ mein rakhkar yahan naam likho, jaise "samples/sample.mp4"
  var SAMPLE_SRC = "samples/sample.mp4", SAMPLE_POSTER = "samples/sample.jpg";

  function renderSample() {
    var box = UI.clear($("#sample-one"));
    if (SAMPLE_SRC) {
      box.appendChild(el("video", { src: SAMPLE_SRC, poster: SAMPLE_POSTER, muted: true, loop: true, playsinline: true, controls: true, preload: "none" }));
    } else {
      box.appendChild(el("div", { class: "ph" }, el("span", { class: "play" }), el("span", { text: t("samples.soon") })));
    }
    box.appendChild(el("span", { class: "tag", text: t("samples.one") }));
  }

  /* ---------- status ---------- */

  function renderStatus(h) {
    home = h;
    $("#avail-dot").className = "dot " + (h.open ? "on" : "off");
    $("#avail-text").textContent = h.open
      ? t("pill.open") + " · " + (h.queue ? t("status.queueN", { n: h.queue }) : t("status.queueEmpty"))
      : (h.closed_reason === "FULL" ? t("closed.full") : (h.closed_msg || t("closed.default")));
    $("#try-btn").disabled = !h.open;
    $("#rule-price").textContent = t("rules.pay1", { price: UI.rupees(h.price) });
    $("#est-price").textContent = UI.rupees(h.price);
  }

  /* ---------- script box ---------- */

  var dialog = $("#script-dialog"), box = $("#script-box"), go = $("#go-btn");

  function update() {
    var e = UI.estimate(box.value);
    $("#est-dur").textContent = UI.fmtClock(e.seconds);
    $("#est-words").textContent = String(e.words);
    var note = $("#est-note");
    note.textContent = UI.estimateNote(e);
    note.className = "hint" + (e.state === "ok" ? " ok" : (e.state === "empty" ? "" : " bad"));
    $("#estimate").classList.toggle("over", e.state === "long" || e.state === "charsLong");
    go.disabled = !e.ok || !home.open;
    try { sessionStorage.setItem(DRAFT, box.value); } catch (x) { /* ignore */ }
  }

  function openBox() {
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
    box.focus();
  }
  function closeBox() { UI.stopVoice(); if (dialog.open) dialog.close(); }

  $("#try-btn").addEventListener("click", openBox);
  $("#sheet-close").addEventListener("click", closeBox);
  dialog.addEventListener("click", function (e) { if (e.target === dialog) closeBox(); });
  box.addEventListener("input", update);

  $("#script-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (!UI.estimate(box.value).ok) return;
    try { sessionStorage.setItem(DRAFT, box.value); } catch (x) { /* ignore */ }
    location.href = "order.html?style=school";
  });

  /* ---------- awaaz aur aspect ---------- */

  $("#voice-pick").appendChild(UI.voicePicker("voice", getS(DRAFT_VOICE, "shubh"), function () {
    setS(DRAFT_VOICE, document.querySelector('input[name="voice"]:checked').value);
  }));
  $("#aspect-pick").appendChild(UI.aspectPicker("aspect", getS(DRAFT_ASPECT, "916"), function () {
    setS(DRAFT_ASPECT, document.querySelector('input[name="aspect"]:checked').value);
  }));
  dialog.addEventListener("close", UI.stopVoice);

  /* ---------- shuruaat ---------- */

  UI.chrome();
  try { box.value = sessionStorage.getItem(DRAFT) || ""; } catch (x) { /* ignore */ }
  $("#rule-price").textContent = t("rules.pay1", { price: "Rs 299" });
  renderSample();
  update();
  API.getHome().then(function (h) { renderStatus(h); update(); }, function (err) { $("#avail-text").textContent = UI.errText(err); });
})();
