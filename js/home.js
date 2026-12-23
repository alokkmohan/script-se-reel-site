/* home.js: chalte samples, Try now, script box aur lambai ka andaza */
(function () {
  "use strict";
  var el = UI.el, $ = UI.$, t = I18N.t;
  var DRAFT = "ssr_draft_script";
  var home = { open: true, price: 299 };

  /* ---------- chalte hue samples ---------- */

  function reel(s, i) {
    var card = el("div", { class: "reel" });
    if (s.src) {
      card.appendChild(el("video", { src: s.src, autoplay: true, muted: true, loop: true, playsinline: true, preload: "metadata" }));
    } else {
      card.appendChild(el("div", { class: "tile" },
        el("span", { class: "num", text: "0" + (i + 1) }),
        el("span", { class: "name", text: s.name }),
        el("span", { class: "soon", text: t("samples.soon") })
      ));
    }
    if (s.src) card.appendChild(el("span", { class: "reel-label", text: s.name }));
    return card;
  }

  function renderStrip() {
    var track = UI.clear($("#reel-track"));
    // do baar daalte hain taaki patti bina ruke ghoomti rahe
    for (var r = 0; r < 2; r++) {
      UI.STYLES.forEach(function (s, i) {
        var c = reel(s, i);
        if (r) c.setAttribute("aria-hidden", "true");
        track.appendChild(c);
      });
    }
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
  function closeBox() { if (dialog.open) dialog.close(); }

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

  /* ---------- shuruaat ---------- */

  UI.chrome();
  try { box.value = sessionStorage.getItem(DRAFT) || ""; } catch (x) { /* ignore */ }
  $("#rule-price").textContent = t("rules.pay1", { price: "Rs 299" });
  renderStrip();
  update();
  API.getHome().then(function (h) { renderStatus(h); update(); }, function (err) { $("#avail-text").textContent = UI.errText(err); });
})();
