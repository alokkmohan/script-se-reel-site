/*
 * ui.js: chhote madadgar functions aur styles ki list.
 * Customer ka likha hua sirf textContent se dikhaya jata hai, kabhi innerHTML se nahi.
 */
(function () {
  "use strict";
  var t = I18N.t;

  // Portal par isi kram mein. src: sample video ka link, taiyaar hone par bharein (jaise "samples/school.mp4")
  var STYLES = [
    { key: "school", src: "" },
    { key: "coaching", src: "" },
    { key: "spiritual", src: "" },
    { key: "news", src: "" },
    { key: "comedy", src: "" }
  ].map(function (s) {
    s.name = t("style." + s.key);
    s.mood = t("mood." + s.key);
    return s;
  });

  // Sarvam bulbul:v3 ki awaazein. Sample: audio/voice-<key>.mp3 (sab ek hi line bolti hain)
  var VOICES = [["shubh", "male"], ["manan", "male"], ["priya", "female"], ["simran", "female"]].map(function (v) {
    return { key: v[0], name: t("voice." + v[0]), kind: t("voice." + v[1]), src: "audio/voice-" + v[0] + ".mp3" };
  });
  var ASPECTS = ["916", "11", "169"].map(function (k) { return { key: k, name: t("aspect." + k), use: t("aspect." + k + ".use") }; });

  function el(tag, attrs) {
    var n = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === "text") n.textContent = v;
        else if (k === "class") n.className = v;
        else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
        else n.setAttribute(k, v === true ? "" : v);
      });
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c === null || c === undefined || c === false) continue;
      n.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    }
    return n;
  }

  function $(sel, root) { return (root || document).querySelector(sel); }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); return n; }

  function styleByKey(k) {
    for (var i = 0; i < STYLES.length; i++) if (STYLES[i].key === k) return STYLES[i];
    return null;
  }
  /* ek hi audio player, taaki ek samay mein ek hi awaaz baje */
  var player = null, playingBtn = null;
  function stopVoice() {
    if (player) { player.pause(); player = null; }
    if (playingBtn) { playingBtn.classList.remove("playing"); playingBtn = null; }
  }
  function playVoice(v, btn) {
    var same = playingBtn === btn;
    stopVoice();
    if (same) return;
    player = new Audio(v.src);
    playingBtn = btn;
    btn.classList.add("playing");
    player.addEventListener("ended", stopVoice);
    player.play().catch(stopVoice);
  }

  function markOn(box, cls) {
    box.querySelectorAll("." + cls).forEach(function (n) { n.classList.toggle("on", n.querySelector("input").checked); });
  }

  /* awaaz chunne ka dabba: har awaaz ke saath sunne ka button */
  function voicePicker(name, selected, onChange) {
    var box = el("div", { class: "voices", role: "radiogroup" });
    VOICES.forEach(function (v) {
      var btn = el("button", { type: "button", class: "play-btn", "aria-label": t("voice.listen", { name: v.name }), title: t("voice.listen", { name: v.name }) });
      btn.addEventListener("click", function (e) { e.preventDefault(); e.stopPropagation(); playVoice(v, btn); });
      box.appendChild(el("label", { class: "voice" },
        el("input", { type: "radio", name: name, value: v.key, checked: v.key === selected }),
        el("span", { class: "vn" }, el("b", { text: v.name }), el("small", { text: v.kind })),
        btn));
    });
    box.addEventListener("change", function () { markOn(box, "voice"); if (onChange) onChange(); });
    markOn(box, "voice");
    return box;
  }

  function aspectPicker(name, selected, onChange) {
    var box = el("div", { class: "aspects", role: "radiogroup" });
    ASPECTS.forEach(function (a) {
      box.appendChild(el("label", { class: "aspect" },
        el("input", { type: "radio", name: name, value: a.key, checked: a.key === selected }),
        el("span", { class: "shape r" + a.key }), el("b", { text: a.name }), el("small", { text: a.use })));
    });
    box.addEventListener("change", function () { markOn(box, "aspect"); if (onChange) onChange(); });
    markOn(box, "aspect");
    return box;
  }

  function aspectName(k) {
    for (var i = 0; i < ASPECTS.length; i++) if (ASPECTS[i].key === k) return ASPECTS[i].name;
    return "9:16";
  }

  function voiceName(k) {
    for (var i = 0; i < VOICES.length; i++) if (VOICES[i].key === k) return VOICES[i].name;
    return k;
  }

  function charCount(s) { return Array.from(s || "").length; }

  /*
   * Video ki lambai ka andaza (AI nahi, simple ginti):
   * shabd / bolne ki raftaar + shuru-aakhir ka logo.
   * Hindi voice-over ~130 shabd/minute, English ~150.
   */
  var MAX_SECONDS = 120, INTRO_OUTRO = 4;
  function estimate(text) {
    var s = (text || "").trim();
    var chars = charCount(s);
    var words = s ? s.split(/\s+/).filter(Boolean).length : 0;
    var deva = (s.match(/[\u0900-\u097F]/g) || []).length;
    var letters = (s.match(/[A-Za-z\u0900-\u097F]/g) || []).length || 1;
    var wpm = deva / letters > 0.3 ? 130 : 150;
    var seconds = words ? Math.round(words / wpm * 60) + INTRO_OUTRO : 0;
    var L = window.API ? API.LIMITS : { SCRIPT_MIN: 80, SCRIPT_MAX: 1800 };
    var state = !chars ? "empty"
      : chars < L.SCRIPT_MIN ? "short"
      : chars > L.SCRIPT_MAX ? "charsLong"
      : seconds > MAX_SECONDS ? "long" : "ok";
    return { chars: chars, words: words, seconds: seconds, state: state, ok: state === "ok" };
  }
  function fmtClock(sec) { var m = Math.floor(sec / 60), s = sec % 60; return m + ":" + (s < 10 ? "0" : "") + s; }
  function fmtDuration(sec) {
    var m = Math.floor(sec / 60), s = sec % 60;
    return m ? t("est.minSec", { m: m, s: s }) : t("est.sec", { s: s });
  }
  function estimateNote(e) {
    var L = API.LIMITS;
    if (e.state === "empty") return t("est.empty");
    if (e.state === "short") return t("est.short", { min: L.SCRIPT_MIN, n: e.chars });
    if (e.state === "charsLong") return t("est.charsLong", { max: L.SCRIPT_MAX });
    if (e.state === "long") return t("est.long");
    return t("est.ok", { d: fmtDuration(e.seconds) });
  }
  function rupees(n) { return "Rs " + n; }
  function statusText(s) { return I18N.has("st." + s) ? t("st." + s) : s; }

  function fmtTime(ts) {
    if (!ts) return "";
    return new Date(ts).toLocaleString(I18N.lang() === "hi" ? "hi-IN" : "en-IN",
      { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
  }

  function fmtWait(min) {
    if (min < 60) return t("wait.min", { m: min });
    var h = Math.floor(min / 60), m = min % 60;
    return m ? t("wait.hrMin", { h: h, m: m }) : t("wait.hr", { h: h });
  }

  // server error ka code ho to us bhasha ka sandesh, warna jo message aaya
  function errText(e) {
    if (e && e.code === "CLOSED" && e.custom) return e.custom;
    if (e && e.code && I18N.has("err." + e.code)) return t("err." + e.code, e.vars);
    return (e && e.message) || t("err.ERROR");
  }

  // header: right corner mein bhasha ka button, demo mein chhota tag
  function chrome() {
    I18N.apply();
    var slot = $("#lang-slot");
    if (slot) {
      // Light / Dark: pehle Light. Pasand localStorage mein yaad rehti hai.
      var root = document.documentElement;
      var themeBtn = el("button", { type: "button", class: "theme-btn" });
      var paint = function () {
        var dark = root.getAttribute("data-theme") === "dark";
        clear(themeBtn);
        themeBtn.appendChild(el("span", { text: dark ? "☀" : "☾", "aria-hidden": "true" }));
        themeBtn.appendChild(el("span", { class: "tlabel", text: " " + (dark ? t("theme.light") : t("theme.dark")) }));
        themeBtn.setAttribute("aria-label", dark ? t("theme.light") : t("theme.dark"));
      };
      themeBtn.addEventListener("click", function () {
        var dark = root.getAttribute("data-theme") !== "dark";
        if (dark) root.setAttribute("data-theme", "dark"); else root.removeAttribute("data-theme");
        try { localStorage.setItem("ssr_theme", dark ? "dark" : "light"); } catch (e) { /* ignore */ }
        paint();
      });
      paint();
      slot.appendChild(themeBtn);
      I18N.mountSwitch(slot);
    }
    var brand = $(".brand");
    if (window.API && API.DEMO && brand) {
      var wrapB = el("div", { class: "brand-wrap" });
      brand.parentNode.insertBefore(wrapB, brand);
      wrapB.appendChild(brand);
      wrapB.appendChild(el("span", { class: "demo-tag", title: t("demo.bar"), "aria-label": t("demo.bar"), text: t("demo.tag") }));
    }
  }

  window.UI = {
    STYLES: STYLES, VOICES: VOICES, ASPECTS: ASPECTS, voicePicker: voicePicker, stopVoice: stopVoice, aspectPicker: aspectPicker, aspectName: aspectName,
    el: el, $: $, clear: clear, styleByKey: styleByKey, voiceName: voiceName, statusText: statusText,
    charCount: charCount, estimate: estimate, fmtClock: fmtClock, estimateNote: estimateNote, rupees: rupees, fmtTime: fmtTime, fmtWait: fmtWait, errText: errText, chrome: chrome
  };
})();
