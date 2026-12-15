(() => {
  "use strict";
  const KEY = "pesovault_sandbox_state_v1";
  const CURR = {
    PHP: { sym: "₱", lbl: "PHP ₱", btn: "🇵🇭 PHP (₱)", rate: 1 },
    USD: { sym: "$", lbl: "USD $", btn: "🇺🇸 USD ($)", rate: 0.017 },
  };
  const TIERS = {
    UNVERIFIED: { lbl: "Unverified Tier", perTx: 1_000_000, daily: 1_000_000 },
    VERIFIED: { lbl: "Verified Tier", perTx: 5_000_000, daily: 10_000_000 },
  };
  const AVATARS = { em: "em", in: "in", am: "am", ro: "ro", "avatar-emerald": "em", "avatar-indigo": "in", "avatar-amber": "am", "avatar-rose": "ro" };

  const $ = (id) => document.getElementById(id);
  const tierOf = (k) => (k === "VERIFIED" ? TIERS.VERIFIED : TIERS.UNVERIFIED);
  const cleanStr = (v, n = 120) => (typeof v === "string" ? v.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, n) : "");
  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return `fnv1a_${(h >>> 0).toString(16)}`;
  };
  const refId = (p = "TXN") => `${p}-${Date.now().toString(36).toUpperCase().slice(-4)}${Math.floor(100000 + Math.random() * 900000)}`;
  const fmtDate = (ts) => new Date(ts).toLocaleString("en-US", { month: "short", day: "numeric", year: "numeric", hour: "2-digit", minute: "2-digit" });

  function parseCentavos(raw, curr = "PHP") {
    const s = String(raw ?? "").replace(/[₱$,\s]/g, "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
    const [w, f = ""] = s.split(".");
    let c = Number(w) * 100 + Number((f + "00").slice(0, 2));
    if (!Number.isSafeInteger(c)) return null;
    return curr === "USD" ? Math.round(c / CURR.USD.rate) : c;
  }

  function fmtMoney(centavos, curr = ui.curr, signed = false) {
    const c = Number.isFinite(centavos) ? Math.round(centavos) : 0;
    const cfg = CURR[curr] || CURR.PHP;
    const val = curr === "USD" ? (Math.abs(c) / 100) * cfg.rate : Math.abs(c) / 100;
    const txt = `${cfg.sym}${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    if (signed) return c > 0 ? `+${txt}` : c < 0 ? `-${txt}` : txt;
    return c < 0 ? `-${txt}` : txt;
  }

  function calcCashIn(amt, ch) {
    const map = {
      instapay_bank: [1000, "Linked Bank (InstaPay)"],
      debit_card: [Math.max(1500, Math.round(amt * 0.015)), "Debit / Credit Card (1.5%)"],
      otc_partner: [2000, "OTC Partner (7-Eleven / Cebuana)"],
    };
    const [fee, lbl] = map[ch] || map.instapay_bank;
    return { amt, fee, net: amt, total: amt + fee, lbl };
  }

  function calcCashOut(amt, ch) {
    const map = {
      bank_instapay: [1500, "Bank Transfer (InstaPay)", "COMPLETED", "Instant (Completed)"],
      bank_pesonet: [1000, "Bank Batch (PESONet)", "PENDING", "Pending Batch Clearing"],
      remittance_otc: [2500, "Remittance Pickup", "PENDING", "Pending Partner Verification"],
    };
    const [fee, lbl, status, eta] = map[ch] || map.bank_instapay;
    return { amt, fee, total: amt + fee, lbl, status, eta };
  }

  function checkOut(raw, curr, bal, used, kyc, fee = 0) {
    const amt = parseCentavos(raw, curr);
    if (amt === null) return { ok: false, msg: "Enter a valid numeric amount (up to 2 decimal places)." };
    if (amt <= 0) return { ok: false, msg: "Amount must be greater than zero." };
    const lim = tierOf(kyc);
    if (amt > lim.perTx) return { ok: false, msg: `Exceeds ${lim.lbl} single-transaction limit (${(lim.perTx / 100).toLocaleString()} PHP).` };
    if (used + amt > lim.daily) return { ok: false, msg: `Exceeds remaining daily limit (${(Math.max(0, lim.daily - used) / 100).toLocaleString()} PHP left today).` };
    if (amt + fee > bal) return { ok: false, msg: "Insufficient available balance to cover amount and fees." };
    return { ok: true, amt };
  }

  function seedState() {
    const now = Date.now(), d = 86_400_000;
    const u = (uid, walletId, fullName, email, handle, av, kyc, pw, pin, bal) => ({
      uid, walletId, fullName, email, handle, avatar: av, kycStatus: kyc,
      passwordHash: hash(pw), pinHash: hash(pin), balanceCentavos: bal, pendingHoldCentavos: 0, createdAt: now - 10 * d,
    });
    const maria = u("usr_maria_demo", "PV-849201", "Maria Santos", "maria@pesovault.ph", "@maria.santos", "em", "UNVERIFIED", "DemoPass123!", "1234", 4_825_000);
    const liam = u("usr_liam_seed", "PV-510492", "Liam Reyes", "liam@pesovault.ph", "@liam.reyes", "in", "VERIFIED", "LiamPass123!", "5678", 1_940_000);
    const sofia = u("usr_sofia_seed", "PV-302918", "Sofia Mendoza", "sofia@pesovault.ph", "@sofia.m", "am", "VERIFIED", "SofiaPass123!", "2468", 3_120_000);
    return {
      users: { [maria.uid]: maria, [liam.uid]: liam, [sofia.uid]: sofia },
      sessionUid: null,
      transactions: [
        { id: "TXN-SEED01", ownerUid: maria.uid, type: "CASH_IN", dir: "IN", status: "COMPLETED", amt: 5_000_000, fee: 1000, net: 5_000_000, cp: "Linked Bank (InstaPay)", note: "Initial salary top-up", ts: now - 4 * d, balAfter: 5_000_000 },
        { id: "TXN-SEED02", ownerUid: maria.uid, type: "RECEIVE", dir: "IN", status: "COMPLETED", amt: 125_000, fee: 0, net: 125_000, cp: "Liam Reyes (@liam.reyes)", note: "Shared studio rental", ts: now - 2 * d, balAfter: 5_125_000 },
        { id: "TXN-SEED03", ownerUid: maria.uid, type: "SEND", dir: "OUT", status: "COMPLETED", amt: 300_000, fee: 0, net: -300_000, cp: "Sofia Mendoza (@sofia.m)", note: "Coffee & team lunch", ts: now - d, balAfter: 4_825_000 },
      ],
    };
  }

  class Ledger {
    constructor() {
      try {
        const raw = JSON.parse(localStorage.getItem(KEY) || "null");
        this.s = raw && raw.users && Array.isArray(raw.transactions) ? raw : seedState();
      } catch { this.s = seedState(); }
      this.save();
    }
    save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch {} }
    reset() { this.s = seedState(); this.save(); }
    user() { return this.s.sessionUid ? this.s.users[this.s.sessionUid] || null : null; }
    demo() { if (!this.s.users.usr_maria_demo) this.reset(); this.s.sessionUid = "usr_maria_demo"; this.save(); return this.user(); }
    logout() { this.s.sessionUid = null; this.save(); }

    login(id, pw) {
      const q = cleanStr(id).toLowerCase();
      const u = Object.values(this.s.users).find((x) => [x.email, x.walletId, x.handle].some((v) => v.toLowerCase() === q));
      if (!u || !pw || u.passwordHash !== hash(pw)) throw new Error("Invalid credentials.");
      this.s.sessionUid = u.uid; this.save(); return u;
    }

    register({ name, email, handle, pw, pw2, pin }) {
      const n = cleanStr(name, 80), em = cleanStr(email, 120).toLowerCase();
      let h = cleanStr(handle, 60);
      if (h && !h.startsWith("@") && !/^[+\d]/.test(h)) h = `@${h}`;
      if (n.length < 2) throw new Error("Full name must be at least 2 characters.");
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) throw new Error("Enter a valid email address.");
      if (!h) throw new Error("Enter a handle or mobile number.");
      if (String(pw).length < 6) throw new Error("Password must be at least 6 characters.");
      if (String(pw) !== String(pw2)) throw new Error("Passwords do not match.");
      if (!/^\d{4,6}$/.test(String(pin).trim())) throw new Error("PIN must be 4 to 6 digits.");
      if (Object.values(this.s.users).some((x) => x.email.toLowerCase() === em)) throw new Error("Email already exists.");

      const uid = `usr_${Date.now().toString(36)}_${Math.floor(Math.random() * 1000)}`;
      const wid = `PV-${100000 + (Array.from(em + uid).reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 899999, 104729))}`;
      const nu = { uid, walletId: wid, fullName: n, email: em, handle: h, avatar: "em", kycStatus: "UNVERIFIED", passwordHash: hash(pw), pinHash: hash(String(pin).trim()), balanceCentavos: 1_500_000, pendingHoldCentavos: 0, createdAt: Date.now() };
      this.s.users[uid] = nu;
      this.s.transactions.unshift({ id: refId(), ownerUid: uid, type: "CASH_IN", dir: "IN", status: "COMPLETED", amt: 1_500_000, fee: 0, net: 1_500_000, cp: "PesoVault Starter Grant", note: "Welcome balance", ts: Date.now(), balAfter: 1_500_000 });
      this.s.sessionUid = uid; this.save(); return nu;
    }

    verifyPin(uid, pin) { const u = this.s.users[uid]; return Boolean(u && u.pinHash === hash(String(pin || "").trim())); }
    findRec(q, uid) {
      const s = cleanStr(q).toLowerCase();
      if (!s) return null;
      return Object.values(this.s.users).find((u) => u.uid !== uid && [u.walletId, u.email, u.handle, u.fullName].some((v) => v.toLowerCase().includes(s))) || null;
    }
    contacts(uid) { return Object.values(this.s.users).filter((u) => u.uid !== uid); }
    txs(uid) { return this.s.transactions.filter((t) => t.ownerUid === uid).sort((a, b) => b.ts - a.ts); }
    dailyOut(uid) {
      const t0 = new Date(); t0.setHours(0, 0, 0, 0);
      return this.s.transactions.filter((t) => t.ownerUid === uid && t.dir === "OUT" && t.status !== "FAILED" && t.ts >= t0.getTime()).reduce((a, b) => a + b.amt, 0);
    }

    send({ uid, recQuery, amt, note }) {
      const s = this.s.users[uid], r = this.findRec(recQuery, uid);
      if (!s || !r) throw new Error("Recipient not found.");
      if (s.balanceCentavos < amt) throw new Error("Insufficient balance.");
      const ts = Date.now(), m = cleanStr(note, 80);
      s.balanceCentavos -= amt; r.balanceCentavos += amt;
      const outTx = { id: refId(), ownerUid: s.uid, type: "SEND", dir: "OUT", status: "COMPLETED", amt, fee: 0, net: -amt, cp: `${r.fullName} (${r.handle})`, note: m, ts, balAfter: s.balanceCentavos };
      const inTx = { id: refId(), ownerUid: r.uid, type: "RECEIVE", dir: "IN", status: "COMPLETED", amt, fee: 0, net: amt, cp: `${s.fullName} (${s.handle})`, note: m, ts, balAfter: r.balanceCentavos };
      this.s.transactions.unshift(outTx, inTx); this.save(); return outTx;
    }

    cashIn({ uid, ch, ref, amt }) {
      const u = this.s.users[uid], c = calcCashIn(amt, ch), r = cleanStr(ref, 80) || c.lbl;
      u.balanceCentavos += c.net;
      const tx = { id: refId(), ownerUid: u.uid, type: "CASH_IN", dir: "IN", status: "COMPLETED", amt: c.amt, fee: c.fee, net: c.net, cp: `${c.lbl} • ${r}`, note: `Top-up via ${r}`, ts: Date.now(), balAfter: u.balanceCentavos };
      this.s.transactions.unshift(tx); this.save(); return tx;
    }

    cashOut({ uid, ch, dest, amt }) {
      const u = this.s.users[uid], c = calcCashOut(amt, ch), d = cleanStr(dest, 80) || c.lbl;
      if (u.balanceCentavos < c.total) throw new Error("Insufficient balance.");
      u.balanceCentavos -= c.total;
      if (c.status === "PENDING") u.pendingHoldCentavos = (u.pendingHoldCentavos || 0) + c.total;
      const tx = { id: refId(), ownerUid: u.uid, type: "CASH_OUT", dir: "OUT", status: c.status, amt: c.amt, fee: c.fee, net: -c.total, cp: `${c.lbl} • ${d}`, note: `Withdrawal to ${d}`, ts: Date.now(), balAfter: u.balanceCentavos };
      this.s.transactions.unshift(tx); this.save(); return tx;
    }

    settle(uid, id) {
      const u = this.s.users[uid], tx = this.s.transactions.find((t) => t.id === id && t.ownerUid === uid);
      if (!u || !tx || tx.status !== "PENDING") throw new Error("Pending transaction not found.");
      tx.status = "COMPLETED";
      u.pendingHoldCentavos = Math.max(0, (u.pendingHoldCentavos || 0) - Math.abs(tx.net));
      this.save(); return tx;
    }

    profile(uid, { name, handle, avatar, pin }) {
      const u = this.s.users[uid], n = cleanStr(name, 80);
      let h = cleanStr(handle, 60);
      if (h && !h.startsWith("@") && !/^[+\d]/.test(h)) h = `@${h}`;
      if (n.length < 2 || !h) throw new Error("Valid name and handle are required.");
      u.fullName = n; u.handle = h; u.avatar = AVATARS[avatar] || "em";
      if (pin && pin.trim()) {
        if (!/^\d{4,6}$/.test(pin.trim())) throw new Error("PIN must be 4 to 6 digits.");
        u.pinHash = hash(pin.trim());
      }
      this.save(); return u;
    }

    verifyKyc(uid) { this.s.users[uid].kycStatus = "VERIFIED"; this.save(); }
  }

  function qrSvg(text) {
    const n = 21, g = Array.from({ length: n }, () => Array(n).fill(false));
    const finder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) for (let c = -1; c <= 7; c++) {
        const rr = r0 + r, cc = c0 + c;
        if (rr >= 0 && rr < n && cc >= 0 && cc < n) g[rr][cc] = r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4);
      }
    };
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (let i = 8; i < n - 8; i++) g[6][i] = g[i][6] = i % 2 === 0;
    let seed = 2166136261;
    for (let i = 0; i < text.length; i++) { seed ^= text.charCodeAt(i); seed = Math.imul(seed, 16777619); }
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if ((r < 8 && c < 8) || (r < 8 && c >= n - 8) || (r >= n - 8 && c < 8) || r === 6 || c === 6) continue;
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      g[r][c] = (seed >>> 24) % 2 === 0;
    }
    const rects = [];
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (g[r][c]) rects.push(`<rect x="${c}" y="${r}" width="1" height="1" fill="#0f172a"/>`);
    return `<svg viewBox="0 0 ${n} ${n}" width="170" height="170" shape-rendering="crispEdges">${rects.join("")}</svg>`;
  }

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast"; el.textContent = msg;
    $("toasts").appendChild(el);
    setTimeout(() => el.remove(), 2600);
  }

  const db = new Ledger();
  const ui = { curr: "PHP", hidden: false, pinCb: null, tries: 0, lockUntil: 0, draftTx: null, draftOut: null, rcptId: null, showSendQr: false };
  const pillCls = (s) => (s === "COMPLETED" ? "ok" : s === "PENDING" ? "warn" : "err");
  const initials = (s = "PV") => s.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() || "").join("") || "PV";

  function txRow(t) {
    const inDir = t.dir === "IN", b = document.createElement("button");
    b.type = "button"; b.className = "tx";
    b.innerHTML = `<div class="row gap-sm"><span class="tx-ic ${inDir ? "in" : "out"}">${inDir ? "↓" : "↑"}</span><div><div class="bold sm">${cleanStr(t.cp, 60)}</div><div class="xxs muted">${t.type.replace("_", " ")} • ${fmtDate(t.ts)} <span class="pill ${pillCls(t.status)}">${t.status}</span></div></div></div><div class="left"><div class="bold sm num ${inDir ? "pos" : ""}">${inDir ? "+" : "-"}${fmtMoney(t.amt)}</div><div class="xxs muted mono">${t.id}</div></div>`;
    b.addEventListener("click", () => openRcpt(t.id));
    return b;
  }

  function setNav(k) {
    document.querySelectorAll(".nav-pill").forEach((x) => x.classList.toggle("active", x.dataset.nav === k));
    ["dashboard", "send", "cash", "receive", "history", "profile"].forEach((v) => $(`view-${v}`).classList.toggle("hidden", v !== k));
  }

  function setCashMode(m) {
    const inM = m === "cash_in";
    $("mIn").classList.toggle("active", inM); $("mOut").classList.toggle("active", !inM);
    $("cashInForm").classList.toggle("hidden", !inM); $("cashOutForm").classList.toggle("hidden", inM);
    $("cashOutReview").classList.add("hidden"); $("cashAlert").classList.add("hidden");
    cashBoxes();
  }

  function cashBoxes() {
    const inC = calcCashIn(parseCentavos($("inAmt").value || "0", ui.curr) || 0, $("inChan").value);
    $("inBox").innerHTML = `<dl class="sum"><div><dt>Channel</dt><dd>${inC.lbl}</dd></div><div><dt>Top-Up</dt><dd class="num">${fmtMoney(inC.amt)}</dd></div><div><dt>Fee</dt><dd class="num">${fmtMoney(inC.fee)}</dd></div><div class="tot"><dt>Net Credited</dt><dd class="num">${fmtMoney(inC.net)}</dd></div></dl>`;
    const outC = calcCashOut(parseCentavos($("outAmt").value || "0", ui.curr) || 0, $("outChan").value);
    $("outBox").innerHTML = `<dl class="sum"><div><dt>Channel</dt><dd>${outC.lbl}</dd></div><div><dt>Withdrawal</dt><dd class="num">${fmtMoney(outC.amt)}</dd></div><div><dt>Fee</dt><dd class="num">${fmtMoney(outC.fee)}</dd></div><div><dt>Settlement</dt><dd>${outC.eta}</dd></div><div class="tot"><dt>Total Debit</dt><dd class="num">${fmtMoney(outC.total)}</dd></div></dl>`;
  }

  function updateSendQr(rec = null) {
    const panel = $("sendQrPanel");
    if (!ui.showSendQr) { panel.classList.add("hidden"); return; }
    panel.classList.remove("hidden");
    const u = db.user();
    const target = rec || (u ? db.findRec($("recQuery").value, u.uid) : null);
    const rawQ = cleanStr($("recQuery").value, 60);
    const code = target ? target.walletId : (rawQ || "PV-SEND-READY");
    const reqC = $("sendAmt").value.trim() ? parseCentavos($("sendAmt").value, ui.curr) : null;
    const payload = `${location.origin}${location.pathname}?payTo=${encodeURIComponent(code)}${reqC && reqC > 0 ? `&amt=${reqC}` : ""}`;
    $("sendQrBox").innerHTML = qrSvg(payload);
    $("sendQrCap").textContent = target ? `${target.fullName} • ${target.walletId}` : code;
  }

  function lookupRec() {
    const u = db.user(); if (!u) return null;
    const m = db.findRec($("recQuery").value, u.uid), c = $("recCard");
    c.classList.remove("hidden");
    if (!m) { c.innerHTML = `<span class="err-txt">No recipient found. Try PV-510492 or @liam.reyes.</span>`; updateSendQr(null); return null; }
    c.innerHTML = `<dl class="sum"><div><dt>Name</dt><dd>${cleanStr(m.fullName)}</dd></div><div><dt>Wallet</dt><dd><code>${m.walletId}</code> • ${cleanStr(m.handle)}</dd></div><div><dt>Tier</dt><dd><span class="pill ${m.kycStatus === "VERIFIED" ? "ok" : "warn"}">${m.kycStatus}</span></dd></div></dl>`;
    updateSendQr(m);
    return m;
  }

  function openRcpt(id) {
    const u = db.user(); if (!u) return;
    const t = db.txs(u.uid).find((x) => x.id === id); if (!t) return;
    ui.rcptId = t.id;
    $("rcptPill").textContent = t.status; $("rcptPill").className = `pill ${pillCls(t.status)}`;
    $("rcptBody").innerHTML = `<dl class="sum"><div><dt>Reference</dt><dd><code>${t.id}</code></dd></div><div><dt>Type</dt><dd>${t.type.replace("_", " ")}</dd></div><div><dt>Counterparty</dt><dd>${cleanStr(t.cp)}</dd></div><div><dt>Date</dt><dd>${fmtDate(t.ts)}</dd></div><div><dt>Amount</dt><dd class="num">${fmtMoney(t.amt)}</dd></div><div><dt>Fee</dt><dd class="num">${fmtMoney(t.fee)}</dd></div><div class="tot"><dt>Net Impact</dt><dd class="num">${t.dir === "IN" ? "+" : "-"}${fmtMoney(Math.abs(t.net))}</dd></div><div><dt>Balance After</dt><dd class="num">${fmtMoney(t.balAfter)}</dd></div>${t.note ? `<div><dt>Memo</dt><dd>${cleanStr(t.note)}</dd></div>` : ""}</dl>`;
    $("settleBtn").classList.toggle("hidden", t.status !== "PENDING");
    $("rcptModal").classList.remove("hidden");
  }

  function render() {
    const u = db.user(), cfg = CURR[ui.curr];
    $("currBtn").textContent = cfg.btn;
    document.querySelectorAll(".curr-lbl").forEach((e) => (e.textContent = cfg.lbl));
    $("authView").classList.toggle("hidden", Boolean(u));
    $("walletView").classList.toggle("hidden", !u);
    $("hdrAuth").classList.toggle("hidden", !u);
    if (!u) return;

    const av = AVATARS[u.avatar] || "em";
    $("hdrAvatar").textContent = initials(u.fullName); $("hdrAvatar").className = `avatar ${av}`;
    $("hdrName").textContent = u.fullName; $("hdrId").textContent = u.walletId;
    $("resetDemoBtn").classList.toggle("hidden", u.uid !== "usr_maria_demo");

    const lim = tierOf(u.kycStatus), used = db.dailyOut(u.uid), ver = u.kycStatus === "VERIFIED";
    $("balText").textContent = ui.hidden ? "••••••" : fmtMoney(u.balanceCentavos);
    $("eyeBtn").textContent = ui.hidden ? "🙈" : "👁️";
    $("dashWalletId").textContent = u.walletId;
    $("dashKyc").textContent = lim.lbl; $("dashKyc").className = `pill ${ver ? "ok" : "warn"}`;
    $("dashHold").textContent = `Pending holds: ${fmtMoney(u.pendingHoldCentavos || 0)}`;
    $("limitText").textContent = `${fmtMoney(used)} / ${fmtMoney(lim.daily)}`;
    $("limitFill").style.width = `${Math.min(100, Math.round((used / lim.daily) * 100))}%`;

    $("recentList").innerHTML = "";
    const recent = db.txs(u.uid).slice(0, 4);
    if (!recent.length) $("recentList").innerHTML = `<div class="empty">No transactions yet.</div>`;
    else recent.forEach((t) => $("recentList").appendChild(txRow(t)));

    $("sendAvail").textContent = `Available: ${fmtMoney(u.balanceCentavos)}`;
    $("sendMax").textContent = `Max / txn: ${fmtMoney(lim.perTx)}`;
    $("quickContacts").innerHTML = "";
    db.contacts(u.uid).forEach((c) => {
      const btn = document.createElement("button"); btn.type = "button"; btn.className = "chip-btn";
      btn.textContent = `${c.fullName} (${c.handle})`;
      btn.addEventListener("click", () => { $("recQuery").value = c.walletId; lookupRec(); });
      $("quickContacts").appendChild(btn);
    });
    updateSendQr();

    $("outAvail").textContent = `Available: ${fmtMoney(u.balanceCentavos)}`;
    $("outLeft").textContent = `Daily left: ${fmtMoney(Math.max(0, lim.daily - used))}`;
    cashBoxes();

    $("rcvName").textContent = u.fullName; $("rcvId").textContent = u.walletId; $("rcvHandle").textContent = u.handle;
    const reqC = $("reqAmt").value.trim() ? parseCentavos($("reqAmt").value, ui.curr) : null;
    const link = `${location.origin}${location.pathname}?payTo=${encodeURIComponent(u.walletId)}${reqC && reqC > 0 ? `&amt=${reqC}` : ""}`;
    $("payLink").value = link; $("qrBox").innerHTML = qrSvg(link);

    const q = $("fSearch").value.trim().toLowerCase(), ft = $("fType").value, fs = $("fStatus").value;
    const rows = db.txs(u.uid).filter((t) => (ft === "ALL" || t.type === ft) && (fs === "ALL" || t.status === fs) && (!q || `${t.id} ${t.cp} ${t.note || ""}`.toLowerCase().includes(q)));
    $("ledgerList").innerHTML = "";
    if (!rows.length) $("ledgerList").innerHTML = `<div class="empty">No matching transactions.</div>`;
    else rows.forEach((t) => $("ledgerList").appendChild(txRow(t)));

    $("profKyc").textContent = ver ? "Verified" : "Unverified"; $("profKyc").className = `pill ${ver ? "ok" : "warn"}`;
    if (document.activeElement !== $("pName")) $("pName").value = u.fullName;
    if (document.activeElement !== $("pHandle")) $("pHandle").value = u.handle;
    if (document.activeElement !== $("pAvatar")) $("pAvatar").value = av;
    $("limSum").innerHTML = `<div><dt>Tier</dt><dd>${lim.lbl}</dd></div><div><dt>Max / Txn</dt><dd class="num">${fmtMoney(lim.perTx)}</dd></div><div><dt>Daily Out</dt><dd class="num">${fmtMoney(lim.daily)}</dd></div>`;
    $("kycBox").classList.toggle("hidden", ver);
  }

  function askPin(title, sub, cb) {
    ui.pinCb = cb; $("pinTitle").textContent = title; $("pinSub").textContent = sub;
    $("pinInp").value = ""; $("pinErr").classList.add("hidden"); $("pinModal").classList.remove("hidden");
    setTimeout(() => $("pinInp").focus(), 30);
  }
  const closePin = () => { $("pinModal").classList.add("hidden"); ui.pinCb = null; };

  function bind() {
    $("tabLogin").addEventListener("click", () => { $("tabLogin").classList.add("active"); $("tabRegister").classList.remove("active"); $("loginForm").classList.remove("hidden"); $("registerForm").classList.add("hidden"); $("authAlert").classList.add("hidden"); });
    $("tabRegister").addEventListener("click", () => { $("tabRegister").classList.add("active"); $("tabLogin").classList.remove("active"); $("registerForm").classList.remove("hidden"); $("loginForm").classList.add("hidden"); $("authAlert").classList.add("hidden"); });

    $("loginForm").addEventListener("submit", (e) => {
      e.preventDefault();
      try { db.login($("loginId").value, $("loginPw").value); $("loginForm").reset(); toast("Signed in."); render(); }
      catch (err) { $("authAlert").textContent = err.message; $("authAlert").classList.remove("hidden"); }
    });

    $("registerForm").addEventListener("submit", (e) => {
      e.preventDefault();
      try {
        db.register({ name: $("regName").value, email: $("regEmail").value, handle: $("regHandle").value, pw: $("regPw").value, pw2: $("regPw2").value, pin: $("regPin").value });
        $("registerForm").reset(); toast("Wallet created with ₱15,000.00 starter balance."); render();
      } catch (err) { $("authAlert").textContent = err.message; $("authAlert").classList.remove("hidden"); }
    });

    $("demoBtn").addEventListener("click", () => { db.demo(); toast("Demo wallet launched."); render(); });
    $("resetDemoBtn").addEventListener("click", () => { db.reset(); db.demo(); toast("Demo reset."); render(); });
    $("logoutBtn").addEventListener("click", () => { db.logout(); render(); });
    $("currBtn").addEventListener("click", () => { ui.curr = ui.curr === "PHP" ? "USD" : "PHP"; render(); });
    $("eyeBtn").addEventListener("click", () => { ui.hidden = !ui.hidden; render(); });
    $("copyIdBtn").addEventListener("click", async () => { const u = db.user(); if (u) { await navigator.clipboard?.writeText(u.walletId).catch(() => {}); toast(`Copied ${u.walletId}`); } });

    document.querySelectorAll(".nav-pill").forEach((b) => b.addEventListener("click", () => setNav(b.dataset.nav)));
    document.querySelectorAll("[data-qnav]").forEach((b) => b.addEventListener("click", () => { setNav(b.dataset.qnav); if (b.dataset.cmode) setCashMode(b.dataset.cmode); }));

    $("lookupBtn").addEventListener("click", lookupRec);
    $("sendQrBtn").addEventListener("click", () => { ui.showSendQr = !ui.showSendQr; updateSendQr(); });
    $("recQuery").addEventListener("input", () => updateSendQr());
    $("sendAmt").addEventListener("input", () => updateSendQr());
    $("sendForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const u = db.user(); if (!u) return;
      $("sendAlert").classList.add("hidden"); $("sendAmtErr").classList.add("hidden");
      const r = lookupRec();
      if (!r) { $("sendAlert").textContent = "Select or look up a valid recipient."; $("sendAlert").classList.remove("hidden"); return; }
      const chk = checkOut($("sendAmt").value, ui.curr, u.balanceCentavos, db.dailyOut(u.uid), u.kycStatus, 0);
      if (!chk.ok) { $("sendAmtErr").textContent = chk.msg; $("sendAmtErr").classList.remove("hidden"); return; }
      ui.draftTx = { recQuery: r.walletId, cp: `${r.fullName} (${r.handle})`, wid: r.walletId, amt: chk.amt, note: $("sendNote").value };
      $("sendSum").innerHTML = `<div><dt>Recipient</dt><dd>${cleanStr(ui.draftTx.cp)}</dd></div><div><dt>Wallet ID</dt><dd><code>${r.walletId}</code></dd></div><div><dt>Amount</dt><dd class="num">${fmtMoney(chk.amt)}</dd></div><div><dt>Fee</dt><dd class="num">${fmtMoney(0)}</dd></div><div class="tot"><dt>Total Debit</dt><dd class="num">${fmtMoney(chk.amt)}</dd></div>`;
      $("sendForm").classList.add("hidden"); $("sendReview").classList.remove("hidden");
    });
    $("sendBack").addEventListener("click", () => { $("sendReview").classList.add("hidden"); $("sendForm").classList.remove("hidden"); });
    $("sendAuth").addEventListener("click", () => {
      const u = db.user(), d = ui.draftTx; if (!u || !d) return;
      askPin("Authorize P2P Transfer", `Send ${fmtMoney(d.amt)} to ${d.cp}.`, () => {
        const tx = db.send({ uid: u.uid, recQuery: d.recQuery, amt: d.amt, note: d.note });
        ui.draftTx = null; ui.showSendQr = false; $("sendForm").reset(); $("recCard").classList.add("hidden"); $("sendQrPanel").classList.add("hidden"); $("sendReview").classList.add("hidden"); $("sendForm").classList.remove("hidden");
        render(); openRcpt(tx.id); toast(`Sent ${fmtMoney(tx.amt)}.`);
      });
    });

    $("mIn").addEventListener("click", () => setCashMode("cash_in"));
    $("mOut").addEventListener("click", () => setCashMode("cash_out"));
    ["inChan", "inAmt", "outChan", "outAmt"].forEach((id) => $(id).addEventListener(id.endsWith("Amt") ? "input" : "change", cashBoxes));

    $("cashInForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const u = db.user(); if (!u) return;
      $("inErr").classList.add("hidden"); $("cashAlert").classList.add("hidden");
      const amt = parseCentavos($("inAmt").value, ui.curr);
      if (amt === null) { $("inErr").textContent = "Enter a valid numeric amount."; $("inErr").classList.remove("hidden"); return; }
      if (amt < 5000) { $("inErr").textContent = "Minimum Cash-In is ₱50.00."; $("inErr").classList.remove("hidden"); return; }
      if (amt > 25_000_000) { $("inErr").textContent = "Maximum top-up is ₱250,000.00."; $("inErr").classList.remove("hidden"); return; }
      const tx = db.cashIn({ uid: u.uid, ch: $("inChan").value, ref: $("inRef").value, amt });
      $("inAmt").value = ""; render(); openRcpt(tx.id); toast(`Topped up ${fmtMoney(tx.amt)}.`);
    });

    $("cashOutForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const u = db.user(); if (!u) return;
      $("outErr").classList.add("hidden");
      const pre = calcCashOut(parseCentavos($("outAmt").value, ui.curr) || 0, $("outChan").value);
      const chk = checkOut($("outAmt").value, ui.curr, u.balanceCentavos, db.dailyOut(u.uid), u.kycStatus, pre.fee);
      if (!chk.ok) { $("outErr").textContent = chk.msg; $("outErr").classList.remove("hidden"); return; }
      const c = calcCashOut(chk.amt, $("outChan").value);
      ui.draftOut = { ch: $("outChan").value, dest: $("outDest").value, ...c };
      $("outSum").innerHTML = `<div><dt>Channel</dt><dd>${c.lbl}</dd></div><div><dt>Destination</dt><dd>${cleanStr(ui.draftOut.dest)}</dd></div><div><dt>Amount</dt><dd class="num">${fmtMoney(c.amt)}</dd></div><div><dt>Fee</dt><dd class="num">${fmtMoney(c.fee)}</dd></div><div><dt>Settlement</dt><dd>${c.eta}</dd></div><div class="tot"><dt>Total Debit</dt><dd class="num">${fmtMoney(c.total)}</dd></div>`;
      $("cashOutForm").classList.add("hidden"); $("cashOutReview").classList.remove("hidden");
    });
    $("outBack").addEventListener("click", () => { $("cashOutReview").classList.add("hidden"); $("cashOutForm").classList.remove("hidden"); });
    $("outAuth").addEventListener("click", () => {
      const u = db.user(), d = ui.draftOut; if (!u || !d) return;
      askPin("Authorize Cash Out", `Withdraw ${fmtMoney(d.amt)} (${fmtMoney(d.total)} debit).`, () => {
        const tx = db.cashOut({ uid: u.uid, ch: d.ch, dest: d.dest, amt: d.amt });
        ui.draftOut = null; $("outAmt").value = ""; $("cashOutReview").classList.add("hidden"); $("cashOutForm").classList.remove("hidden");
        render(); openRcpt(tx.id); toast(`Cash-out ${tx.status.toLowerCase()}.`);
      });
    });

    $("reqAmt").addEventListener("input", () => { if (db.user()) render(); });
    $("copyLinkBtn").addEventListener("click", async () => { await navigator.clipboard?.writeText($("payLink").value).catch(() => {}); toast("Payment link copied."); });
    ["fSearch", "fType", "fStatus"].forEach((id) => $(id).addEventListener(id === "fSearch" ? "input" : "change", () => { if (db.user()) render(); }));

    $("csvBtn").addEventListener("click", () => {
      const u = db.user(); if (!u) return;
      const lines = ["Reference ID,Type,Status,Counterparty,Amount (PHP),Fee (PHP),Timestamp", ...db.txs(u.uid).map((r) => `${r.id},${r.type},${r.status},"${String(r.cp).replace(/"/g, '""')}",${(r.amt / 100).toFixed(2)},${(r.fee / 100).toFixed(2)},${new Date(r.ts).toISOString()}`)];
      const url = URL.createObjectURL(new Blob([lines.join("\n")], { type: "text/csv" }));
      const a = document.createElement("a"); a.href = url; a.download = `${u.walletId}-ledger.csv`; a.click(); URL.revokeObjectURL(url);
      toast("Exported CSV.");
    });

    $("profForm").addEventListener("submit", (e) => {
      e.preventDefault(); const u = db.user(); if (!u) return;
      try {
        db.profile(u.uid, { name: $("pName").value, handle: $("pHandle").value, avatar: $("pAvatar").value, pin: $("pPin").value });
        $("pPin").value = ""; $("profAlert").textContent = "Profile saved."; $("profAlert").classList.remove("hidden");
        render(); toast("Profile updated.");
      } catch (err) { toast(err.message); }
    });
    $("verifyBtn").addEventListener("click", () => { const u = db.user(); if (!u) return; db.verifyKyc(u.uid); render(); toast("Upgraded to Verified Tier."); });

    $("closePin").addEventListener("click", closePin); $("cancelPin").addEventListener("click", closePin);
    $("pinForm").addEventListener("submit", (e) => {
      e.preventDefault(); const u = db.user(); if (!u || !ui.pinCb) return;
      if (ui.lockUntil > Date.now()) { $("pinErr").textContent = `Locked. Wait ${Math.ceil((ui.lockUntil - Date.now()) / 1000)}s.`; $("pinErr").classList.remove("hidden"); return; }
      if (!db.verifyPin(u.uid, $("pinInp").value)) {
        ui.tries++;
        if (ui.tries >= 5) { ui.lockUntil = Date.now() + 30_000; ui.tries = 0; $("pinErr").textContent = "PIN locked for 30s."; }
        else $("pinErr").textContent = `Incorrect PIN (${ui.tries}/5).`;
        $("pinErr").classList.remove("hidden"); return;
      }
      ui.tries = 0; const cb = ui.pinCb; closePin();
      try { cb(); } catch (err) { toast(err.message); }
    });

    $("closeRcpt").addEventListener("click", () => $("rcptModal").classList.add("hidden"));
    $("doneRcpt").addEventListener("click", () => $("rcptModal").classList.add("hidden"));
    $("printBtn").addEventListener("click", () => window.print());
    $("settleBtn").addEventListener("click", () => {
      const u = db.user(); if (!u || !ui.rcptId) return;
      db.settle(u.uid, ui.rcptId); render(); openRcpt(ui.rcptId); toast("Cleared as COMPLETED.");
    });
  }

  bind(); render();
})();