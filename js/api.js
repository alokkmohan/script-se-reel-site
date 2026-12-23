/*
 * api.js: server se saari baat sirf isi file se hoti hai.
 *
 * DEMO = true  -> koi backend nahi, sab kuch is browser ke localStorage mein (sirf dikhane ke liye)
 * DEMO = false -> Google Apps Script web app ko POST (text/plain, JSON body) jayega
 *
 * Server error ka sirf code bhejta hai (jaise "OTP_WRONG"). Sandesh i18n.js se dono bhasha mein aata hai.
 */
(function () {
  "use strict";

  var CONFIG = {
    DEMO: true,
    // Apps Script deploy karne ke baad yahan web app ka /exec URL aayega
    API_URL: ""
  };

  var LIMITS = {
    SCRIPT_MIN: 80,
    SCRIPT_MAX: 1800,
    FILE_MAX_BYTES: 5 * 1024 * 1024,
    FILE_TYPES: ["image/jpeg", "image/png"]
  };

  function ApiError(code, vars, custom) {
    this.code = code || "ERROR";
    this.vars = vars || null;
    this.custom = custom || "";
    this.message = this.code;
  }
  ApiError.prototype = Object.create(Error.prototype);
  ApiError.prototype.name = "ApiError";

  /* ---------- session (login) ---------- */

  var SESSION_KEY = "ssr_session";

  function getSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY)) || null; } catch (e) { return null; }
  }
  function setSession(s) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }

  /* ---------- asli backend ---------- */

  function call(action, payload) {
    if (!CONFIG.API_URL) return Promise.reject(new ApiError("NO_SERVER"));
    var s = getSession();
    var body = Object.assign({ action: action, session: s ? s.token : "" }, payload || {});
    return fetch(CONFIG.API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body)
    })
      .then(function (r) {
        if (!r.ok) throw new ApiError("HTTP");
        return r.json();
      })
      .then(function (j) {
        if (!j || !j.ok) throw new ApiError((j && j.code) || "ERROR", j && j.vars, j && j.custom);
        return j.data;
      }, function (e) {
        if (e instanceof ApiError) throw e;
        throw new ApiError("NETWORK");
      });
  }

  /* ---------- DEMO backend (localStorage) ---------- */

  var DB_KEY = "ssr_demo_db";
  var HOUR = 3600 * 1000;
  var OPEN_UNPAID = ["UNPAID", "PAYMENT_CHECK"];

  function freshDb() {
    return {
      settings: {
        order_open: true,
        daily_limit: 5,
        price: 299,
        // gateway ka payment page (https). {order} likhenge to wahan order number (jaise R1042) aa jayega
        pay_url: "",
        promise_min: 30,
        // khaali rahe to site apna sandesh dikhati hai (dono bhasha mein)
        closed_msg: ""
      },
      users: {},
      otps: {},
      orders: {},
      next_id: 1042
    };
  }

  function loadDb() {
    try {
      var d = JSON.parse(localStorage.getItem(DB_KEY));
      if (d && d.settings) return d;
    } catch (e) { /* naya banega */ }
    return freshDb();
  }
  function saveDb(d) { localStorage.setItem(DB_KEY, JSON.stringify(d)); }

  function randomToken(n) {
    var a = new Uint8Array(n || 16);
    crypto.getRandomValues(a);
    return Array.prototype.map.call(a, function (b) { return ("0" + b.toString(16)).slice(-2); }).join("");
  }

  function isToday(ts) {
    var a = new Date(ts), b = new Date();
    return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
  }

  function expireOld(d) {
    var now = Date.now();
    Object.keys(d.orders).forEach(function (id) {
      var o = d.orders[id];
      if (OPEN_UNPAID.indexOf(o.status) >= 0 && now - o.created_at > 24 * HOUR) {
        o.status = "EXPIRED";
        o.updated_at = now;
      }
    });
  }

  function todayCount(d) {
    return Object.keys(d.orders).filter(function (id) {
      var o = d.orders[id];
      return isToday(o.created_at) && o.status !== "EXPIRED";
    }).length;
  }

  function queueList(d) {
    return Object.keys(d.orders).map(function (id) { return d.orders[id]; })
      .filter(function (o) { return o.status === "MAKING" || o.status === "CORRECTION"; });
  }

  function homeInfo(d) {
    var s = d.settings;
    var full = todayCount(d) >= s.daily_limit;
    var q = queueList(d).length;
    return {
      open: s.order_open && !full,
      closed_reason: !s.order_open ? "CLOSED" : (full ? "FULL" : ""),
      closed_msg: s.closed_msg || "",
      price: s.price,
      promise_min: s.promise_min,
      queue: q,
      wait_min: (q + 1) * s.promise_min
    };
  }

  function currentUser(d) {
    var s = getSession();
    if (!s) return null;
    var u = d.users[s.email];
    if (!u || u.session !== s.token) return null;
    return u;
  }

  function needUser(d) {
    var u = currentUser(d);
    if (!u) throw new ApiError("LOGIN");
    return u;
  }

  function needOrder(d, orderId, token) {
    var u = needUser(d);
    var o = d.orders[String(orderId)];
    // order tabhi dikhe jab login wala user aur link ka token dono sahi hon
    if (!o || o.token !== token || o.user_id !== u.user_id) throw new ApiError("NOT_FOUND");
    return o;
  }

  function payUrl(d, orderId) {
    var u = d.settings.pay_url || "";
    if (!/^https:\/\//.test(u)) return "";
    return u.split("{order}").join(encodeURIComponent("R" + orderId));
  }

  function publicOrder(d, o) {
    var view = {
      order_id: o.order_id,
      token: o.token,
      style: o.style,
      voice: o.voice,
      aspect: o.aspect || "916",
      amount: o.amount,
      status: o.status,
      txn_no: o.txn_no || "",
      created_at: o.created_at,
      expires_at: o.created_at + 24 * HOUR,
      paid_at: o.paid_at || null,
      due_at: o.due_at || null,
      corrections_used: o.corrections_used || 0,
      correction_note: o.correction_note || "",
      pay_url: o.status === "UNPAID" ? payUrl(d, o.order_id) : "",
      queue_ahead: queueList(d).filter(function (x) { return x.order_id !== o.order_id; }).length,
      promise_min: d.settings.promise_min,
      preview_url: "",
      hd_url: ""
    };
    // PREVIEW sirf taiyaar hone ke baad, HD sirf Approve ke baad
    if (o.status === "PREVIEW_READY" || o.status === "APPROVED") view.preview_url = o.preview_url || "";
    if (o.status === "APPROVED") view.hd_url = o.hd_url || "";
    return view;
  }

  function log(d, orderId, who, action, detail) {
    d.log = d.log || [];
    d.log.push({ time: Date.now(), order_id: orderId, who: who, action: action, detail: detail || "" });
  }

  function demoDelay(fn) {
    return new Promise(function (resolve, reject) {
      setTimeout(function () {
        try {
          var d = loadDb();
          expireOld(d);
          var out = fn(d);
          saveDb(d);
          resolve(out);
        } catch (e) { reject(e); }
      }, 250);
    });
  }

  var demo = {
    getHome: function () { return demoDelay(homeInfo); },

    sendOtp: function (email) {
      return demoDelay(function (d) {
        var now = Date.now();
        var rec = d.otps[email] || { sent: [] };
        rec.sent = (rec.sent || []).filter(function (t) { return now - t < HOUR; });
        if (rec.sent.length >= 5) throw new ApiError("OTP_LIMIT");
        rec.code = String(Math.floor(100000 + Math.random() * 900000));
        rec.exp = now + 10 * 60 * 1000;
        rec.tries = 0;
        rec.sent.push(now);
        d.otps[email] = rec;
        return { sent: true, demo_code: rec.code };
      });
    },

    verifyOtp: function (email, code) {
      return demoDelay(function (d) {
        var rec = d.otps[email];
        if (!rec || !rec.code) throw new ApiError("OTP");
        if (rec.tries >= 5) throw new ApiError("OTP_LOCK");
        if (Date.now() > rec.exp) throw new ApiError("OTP_OLD");
        if (rec.code !== code) {
          rec.tries++;
          throw new ApiError("OTP_WRONG", { left: 5 - rec.tries });
        }
        delete d.otps[email];
        var u = d.users[email];
        if (!u) {
          u = { user_id: "U" + randomToken(4), email: email, name: "", mobile: "", created_at: Date.now() };
          d.users[email] = u;
        }
        u.session = randomToken(16);
        setSession({ email: email, token: u.session });
        return { email: email, name: u.name, mobile: u.mobile, needs_profile: !u.name || !u.mobile };
      });
    },

    me: function () {
      return demoDelay(function (d) {
        var u = currentUser(d);
        return u ? { email: u.email, name: u.name, mobile: u.mobile } : null;
      });
    },

    saveProfile: function (name, mobile) {
      return demoDelay(function (d) {
        var u = needUser(d);
        u.name = name;
        u.mobile = mobile;
        return { email: u.email, name: u.name, mobile: u.mobile };
      });
    },

    logout: function () {
      setSession(null);
      return Promise.resolve(true);
    },

    createOrder: function (data) {
      return demoDelay(function (d) {
        var u = needUser(d);
        var h = homeInfo(d);
        if (!h.open) throw new ApiError(h.closed_reason || "CLOSED", null, h.closed_reason === "CLOSED" ? h.closed_msg : "");
        var len = Array.from(data.script || "").length;
        if (len < LIMITS.SCRIPT_MIN || len > LIMITS.SCRIPT_MAX) {
          throw new ApiError("SCRIPT_LEN", { min: LIMITS.SCRIPT_MIN, max: LIMITS.SCRIPT_MAX });
        }
        if (!data.rights) throw new ApiError("RIGHTS");
        if (data.style === "news" && !data.source_link) throw new ApiError("SOURCE");
        var id = String(d.next_id++);
        var now = Date.now();
        d.orders[id] = {
          order_id: id,
          token: randomToken(16),
          user_id: u.user_id,
          style: data.style,
          script: data.script,
          voice: data.voice,
          aspect: data.aspect || "916",
          source_link: data.source_link || "",
          // demo mein file ka sirf naam rakhte hain, asli mein Drive file id hogi
          logo_file_id: data.logo ? "demo:" + data.logo.name : "",
          image_file_id: data.image ? "demo:" + data.image.name : "",
          amount: String(d.settings.price),
          txn_no: "",
          status: "UNPAID",
          corrections_used: 0,
          created_at: now,
          updated_at: now
        };
        log(d, id, u.email, "CREATE", d.orders[id].amount);
        return { order_id: id, token: d.orders[id].token };
      });
    },

    getOrder: function (orderId, token) {
      return demoDelay(function (d) { return publicOrder(d, needOrder(d, orderId, token)); });
    },

    myOrders: function () {
      return demoDelay(function (d) {
        var u = needUser(d);
        return Object.keys(d.orders).map(function (id) { return d.orders[id]; })
          .filter(function (o) { return o.user_id === u.user_id; })
          .sort(function (a, b) { return b.created_at - a.created_at; })
          .map(function (o) { return { order_id: o.order_id, token: o.token, style: o.style, status: o.status, created_at: o.created_at }; });
      });
    },

    submitTxn: function (orderId, token, txn) {
      return demoDelay(function (d) {
        var o = needOrder(d, orderId, token);
        if (o.status !== "UNPAID" && o.status !== "PAYMENT_CHECK") throw new ApiError("STATE");
        o.txn_no = txn;
        o.status = "PAYMENT_CHECK";
        o.updated_at = Date.now();
        log(d, o.order_id, "customer", "TXN", txn);
        return publicOrder(d, o);
      });
    },

    approve: function (orderId, token) {
      return demoDelay(function (d) {
        var o = needOrder(d, orderId, token);
        if (o.status !== "PREVIEW_READY") throw new ApiError("STATE");
        o.status = "APPROVED";
        o.hd_url = "#demo-hd";
        o.updated_at = Date.now();
        log(d, o.order_id, "customer", "APPROVE");
        return publicOrder(d, o);
      });
    },

    correction: function (orderId, token, note) {
      return demoDelay(function (d) {
        var o = needOrder(d, orderId, token);
        if (o.status !== "PREVIEW_READY") throw new ApiError("STATE");
        if ((o.corrections_used || 0) >= 1) throw new ApiError("CORR_LIMIT");
        o.status = "CORRECTION";
        o.correction_note = note;
        o.corrections_used = (o.corrections_used || 0) + 1;
        o.due_at = Date.now() + d.settings.promise_min * 60 * 1000;
        o.updated_at = Date.now();
        log(d, o.order_id, "customer", "CORRECTION", note);
        return publicOrder(d, o);
      });
    },

    markDownloaded: function (orderId, token) {
      return demoDelay(function (d) {
        var o = needOrder(d, orderId, token);
        if (o.status === "APPROVED" && !o.downloaded_at) o.downloaded_at = Date.now();
        return true;
      });
    }
  };

  /* Demo mein admin ki jagah ye buttons kaam karte hain. Asli site par ye nahi honge. */
  var demoAdmin = {
    markPaid: function (orderId) {
      return demoDelay(function (d) {
        var o = d.orders[orderId];
        if (!o || o.status !== "PAYMENT_CHECK") throw new ApiError("NEED_TXN");
        var now = Date.now();
        var last = queueList(d).reduce(function (m, x) { return Math.max(m, x.due_at || 0); }, now);
        o.status = "MAKING";
        o.paid_at = now;
        o.due_at = Math.max(now, last) + d.settings.promise_min * 60 * 1000;
        o.updated_at = now;
        log(d, orderId, "admin", "PAID");
        return true;
      });
    },
    sendPreview: function (orderId) {
      return demoDelay(function (d) {
        var o = d.orders[orderId];
        if (!o || (o.status !== "MAKING" && o.status !== "CORRECTION")) throw new ApiError("NEED_PAID");
        o.status = "PREVIEW_READY";
        o.preview_url = "";
        o.updated_at = Date.now();
        log(d, orderId, "admin", "SEND_PREVIEW");
        return true;
      });
    },
    toggleOpen: function () {
      return demoDelay(function (d) { d.settings.order_open = !d.settings.order_open; return d.settings.order_open; });
    },
    reset: function () {
      localStorage.removeItem(DB_KEY);
      setSession(null);
      return Promise.resolve(true);
    }
  };

  var live = {
    getHome: function () { return call("home"); },
    sendOtp: function (email) { return call("sendOtp", { email: email }); },
    verifyOtp: function (email, code) {
      return call("verifyOtp", { email: email, code: code }).then(function (r) {
        setSession({ email: email, token: r.session });
        return r;
      });
    },
    me: function () { return getSession() ? call("me") : Promise.resolve(null); },
    saveProfile: function (name, mobile) { return call("saveProfile", { name: name, mobile: mobile }); },
    logout: function () {
      var p = call("logout").catch(function () { return true; });
      setSession(null);
      return p;
    },
    createOrder: function (data) { return call("createOrder", data); },
    getOrder: function (id, token) { return call("getOrder", { order_id: id, token: token }); },
    myOrders: function () { return call("myOrders"); },
    submitTxn: function (id, token, txn) { return call("submitTxn", { order_id: id, token: token, txn_no: txn }); },
    approve: function (id, token) { return call("approve", { order_id: id, token: token }); },
    correction: function (id, token, note) { return call("correction", { order_id: id, token: token, note: note }); },
    markDownloaded: function (id, token) { return call("markDownloaded", { order_id: id, token: token }); }
  };

  var api = CONFIG.DEMO ? demo : live;
  api.DEMO = CONFIG.DEMO;
  api.LIMITS = LIMITS;
  api.ApiError = ApiError;
  api.getSession = getSession;
  if (CONFIG.DEMO) api.demoAdmin = demoAdmin;

  window.API = api;
})();
