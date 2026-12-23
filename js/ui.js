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

  var VOICES = ["male1", "male2", "female"].map(function (k) { return { key: k, name: t("voice." + k) }; });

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
    if (slot) I18N.mountSwitch(slot);
    var brand = $(".brand");
    if (window.API && API.DEMO && brand) {
      var wrapB = el("div", { class: "brand-wrap" });
      brand.parentNode.insertBefore(wrapB, brand);
      wrapB.appendChild(brand);
      wrapB.appendChild(el("span", { class: "demo-tag", title: t("demo.bar"), "aria-label": t("demo.bar"), text: t("demo.tag") }));
    }
  }

  window.UI = {
    STYLES: STYLES, VOICES: VOICES,
    el: el, $: $, clear: clear, styleByKey: styleByKey, voiceName: voiceName, statusText: statusText,
    charCount: charCount, estimate: estimate, fmtClock: fmtClock, estimateNote: estimateNote, rupees: rupees, fmtTime: fmtTime, fmtWait: fmtWait, errText: errText, chrome: chrome
  };
})();
