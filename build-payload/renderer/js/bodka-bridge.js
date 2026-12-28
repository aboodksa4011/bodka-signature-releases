/* Standalone bridge for BODKA × PS5-GameLauncher Edition (Pure UTF-8)
   - GTA tile uses the user's real GTA 6 HD poster
   - REAL download state synced from /api/game/status (shows native PS5 Download -> Progress Bar -> Play!)
   - NO fake pre-made account for new users */
(() => {
  "use strict";
  if (window.api) return;

  const BODKA_GAMES = [
    {
      id: "bodka-gta-native",
      steamAppId: "906001",
      name: "قراند 6 — BODKA",
      title: "قراند 6 — BODKA",
      sortTitle: "01 GTA 6",
      source: "bodka",
      platform: "PS5",
      category: "game",
      badge: "PS5",
      exePath: "bodka://gta-native",
      playtime: 0,
      lastPlayed: Date.now() - 1000 * 60 * 2,
      addedAt: Date.now() - 1000 * 60 * 60 * 24,
      sizeOnDisk: 57587712,
      installed: false,
      showOnHome: true,
      summary: "حمّل وشغّل قراند عبر محرك BODKA الرسمي مباشرة مع شريط التحميل الأصلي لبلايستيشن 5.",
      meta: {
        description: "الإصدار الرسمي لقراند عبر محرك BODKA Native Core 9.0.6 مع توليد فريمات تلقائي وتجهيز شيدرات سريع. تقدر تضبط الرسوميات يدوياً أو عبر «ضبط بي سي» داخل الإعدادات.",
        publisher: "BODKA Official",
        released: "2026-12-24",
      },
      art: {
        grid: "/media/bodka-art/gta-cover.png",
        cover: "/media/bodka-art/gta-cover.png",
        icon: "/media/bodka-art/gta-cover.png",
        hero: "/media/bodka-art/gta-hero.png",
        logo: "/media/bodka-art/gta-logo.png",
      },
      cover: "/media/bodka-art/gta-cover.png",
      hero: "/media/bodka-art/gta-hero.png",
      logo: "/media/bodka-art/gta-logo.png",
    },
    {
      id: "bodka-gta-cloud",
      steamAppId: "906002",
      name: "قراند 6 — سحابي",
      title: "قراند 6 — سحابي",
      sortTitle: "02 GTA 6 Cloud",
      source: "bodka",
      platform: "PS5",
      category: "game",
      badge: "سحابي · PS5",
      exePath: "bodka://gta-cloud",
      playtime: 0,
      lastPlayed: Date.now() - 1000 * 60 * 3,
      addedAt: Date.now() - 1000 * 60 * 60 * 12,
      sizeOnDisk: 0,
      installed: true,
      showOnHome: true,
      summary: "العب قراند 6 فوراً عبر البث السحابي المباشر لجهاز PlayStation 5 (1080p60 · 20 Mbps) بدون تحميل، مع 30 دقيقة مجانية تتجدد تلقائياً كل 5 ساعات.",
      meta: {
        description: "بث مباشر فائق الدقة لقراند 6 على جهاز PlayStation 5 الحقيقي عبر محرك BODKA Ultra-Max v5.5 (1080p60 · 20 Mbps · Zero-Delay) مع نظام الحجز الذكي ورصيد اللعب والتجديد التلقائي.",
        publisher: "BODKA Cloud PS5",
        released: "2026-12-26",
      },
      art: {
        grid: "/media/bodka-art/gta-cloud-cover.png",
        cover: "/media/bodka-art/gta-cloud-cover.png",
        icon: "/media/bodka-art/gta-cloud-cover.png",
        hero: "/media/bodka-art/gta-cloud-hero.png",
        logo: "/media/bodka-art/gta-cloud-logo.png",
      },
      cover: "/media/bodka-art/gta-cloud-cover.png",
      hero: "/media/bodka-art/gta-cloud-hero.png",
      logo: "/media/bodka-art/gta-cloud-logo.png",
    }
  ];

  const noopAsync = async (v = null) => v;
  const noopUnsub = () => () => {};

  const initialState = {
    version: "10.0.1",
    info: {
      version: "10.0.1",
      platform: "win32",
      arch: "x64",
      steam: false,
      epic: false,
      xbox: false,
      electron: false,
      bodka: true,
      firstRun: false,
      setupDone: true,
    },
    games: BODKA_GAMES,
    folders: [],
    excluded: [],
    settings: {
      language: "ar",
      welcome: true,
      welcomeScreen: true,
      coldBoot: false,
      introSeen: 99,
      notesSeen: "10.0.1-PS5",
      setupDone: true,
      soundPack: "builtin:ps5",
      musicPack: "",
      soundTheme: "builtin:ps5",
      soundVolume: 0.9,
      sounds: true,
      appearance: "default",
      music: false,
      particles: true,
      lightBg: true,
      showBadges: true,
      homeStore: false,
      tileArt: "cover",
      profileId: "new",
      profileName: "مستخدم جديد",
      avatar: 0,
      avatarImage: null,
      profiles: [],
    },
    notifications: [],
    running: null,
  };

  const listeners = new Map();
  let dlPollTimer = null;

  function emitChannel(ch, payload) {
    (listeners.get(ch) || []).forEach(fn => { try { fn(payload); } catch {} });
  }
  window.__bodkaEmit = emitChannel;

  async function syncServerStatus() {
    try {
      const [authRes, gameRes] = await Promise.all([
        fetch("/api/auth/me").then(r => r.ok ? r.json() : null).catch(() => null),
        fetch("/api/game/status").then(r => r.ok ? r.json() : null).catch(() => null),
      ]);
      if (authRes?.authenticated) {
        const display = authRes.onlineId || authRes.googleName || "لاعب";
        initialState.settings.profileId = authRes.guest ? "guest" : "bodka-user";
        initialState.settings.profileName = display;
        initialState.settings.profiles = [{ id: initialState.settings.profileId, name: display, avatar: 1, image: null }];
      }
      if (gameRes) {
        const gta = initialState.games.find(g => g.id === "bodka-gta-native");
        if (gta) gta.installed = !!gameRes.gtaInstalled;
      }
    } catch {}
  }

  function startDownloadPolling() {
    if (dlPollTimer) return;
    dlPollTimer = setInterval(async () => {
      try {
        const r = await fetch("/api/game/status");
        const st = await r.json();
        const dl = st.download;
        const appState = window.__app?.state;
        if (dl && (dl.status === "downloading" || dl.status === "error" || dl.status === "paused")) {
          emitChannel("downloads:state", { items: [dl] });
        } else if (st.gtaInstalled || dl?.status === "completed") {
          const gta = appState?.games?.find(g => g.id === "bodka-gta-native");
          if (gta) gta.installed = true;
          emitChannel("downloads:state", { items: [] });
          emitChannel("library:changed", null);
          emitChannel("achievements:changed", { appId: "906001" });
          emitChannel("notify", {
            title: "اكتمل تحميل قراند 6 — BODKA",
            body: "اللعبة جاهزة للتشغيل الآن ✓",
            icon: "download",
            kind: "downloads",
            gameId: "bodka-gta-native",
          });
          clearInterval(dlPollTimer);
          dlPollTimer = null;
        }
      } catch {}
    }, 350);
  }

  let launchPollTimer = null;

  function showGtaLaunchCurtain(initialLabel = "جاري تشغيل قراند 6...", initialPct = 12) {
    let el = document.getElementById("bodkaGtaCurtain");
    if (!el) {
      el = document.createElement("div");
      el.id = "bodkaGtaCurtain";
      el.className = "bodka-gta-curtain";
      el.innerHTML = `
        <div class="bgc-content">
          <img class="bgc-logo" src="/media/bodka-art/gta-logo.png" alt="GTA 6">
          <div class="bgc-bottom">
            <div class="bgc-label"></div>
            <div class="bgc-bar"><i></i></div>
          </div>
        </div>
      `;
      document.body.appendChild(el);
      requestAnimationFrame(() => el.classList.add("show"));
    } else {
      el.classList.remove("gone", "to-black");
      el.classList.add("show");
    }
    updateGtaLaunchCurtain(initialLabel, initialPct);
    return el;
  }

  function updateGtaLaunchCurtain(label, pct) {
    const el = document.getElementById("bodkaGtaCurtain");
    if (!el) return;
    const lbl = el.querySelector(".bgc-label");
    const bar = el.querySelector(".bgc-bar i");
    const pctEl = el.querySelector(".bgc-pct");
    if (lbl && label) lbl.textContent = label;
    if (typeof pct === "number") {
      const clamped = Math.max(5, Math.min(100, Math.round(pct)));
      if (bar) bar.style.width = `${clamped}%`;
      if (pctEl) pctEl.textContent = `${clamped}%`;
    }
  }

  function removeCurtain(delayMs = 0) {
    const el = document.getElementById("bodkaGtaCurtain");
    if (!el) return;
    setTimeout(() => {
      el.classList.add("gone");
      setTimeout(() => el.remove(), 600);
    }, delayMs);
  }

  function playPs5ErrorSound() {
    try {
      const a = new Audio("sounds/ps5/error.wav");
      a.volume = 0.85;
      a.play().catch(() => {});
    } catch {}
  }

  function showPs5ErrorDialog({ code = "CE-108255-1", title = "حدث خطأ.", message = "حدث خطأ في التطبيق التالي:", detail = "", reason = "", fixLabel = "", fixPlan = "", onFix = null, onRetry = null, onSafeMode = null, showLog = true } = {}) {
    const old = document.getElementById("ps5ErrOverlay");
    if (old) old.remove();
    playPs5ErrorSound();
    const esc = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const el = document.createElement("div");
    el.id = "ps5ErrOverlay";
    el.className = "ps5-err-overlay";
    const reasonHtml = reason
      ? `<div class="ps5-err-detail ps5-err-reason"><b>السبب:</b> ${esc(reason)}${fixPlan && onFix ? `<br><b>الحل التلقائي:</b> ${esc(fixPlan)}` : ""}</div>`
      : (detail ? `<div class="ps5-err-detail">${esc(detail)}</div>` : `<div class="ps5-err-detail">يمكنك إعادة المحاولة أو مراجعة سجل التشغيل للمزيد من التفاصيل.</div>`);
    el.innerHTML = `
      <div class="ps5-err-card" role="alertdialog" aria-modal="true">
        <div class="ps5-err-code">${esc(code)}</div>
        <div class="ps5-err-title">${esc(title)}</div>
        <div class="ps5-err-msg">${esc(message || "حدث خطأ في التطبيق التالي:")}</div>
        <div class="ps5-err-app">
          <img src="/media/bodka-art/gta-cover.png" alt="GTA 6">
          <div>
            <div class="ps5-err-app-name">قراند 6 — BODKA</div>
            <span class="ps5-err-app-badge">PS5</span>
          </div>
        </div>
        ${reasonHtml}
        <div class="ps5-err-actions">
          ${onFix
            ? `<button type="button" class="ps5-err-btn primary" data-act="fix">${esc(fixLabel || "حلّها بضغطة زر")}</button>`
            : (onRetry ? `<button type="button" class="ps5-err-btn primary" data-act="retry">إعادة المحاولة</button>` : "")}
          <button type="button" class="ps5-err-btn" data-act="send-report">إرسال التقرير</button>
          <button type="button" class="ps5-err-btn${(onFix || onRetry) ? "" : " primary"}" data-act="ok">موافق</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));
    const primarySel = onFix ? '[data-act="fix"]' : (onRetry ? '[data-act="retry"]' : '[data-act="ok"]');
    setTimeout(() => { try { el.querySelector(primarySel)?.focus(); } catch {} }, 60);

    const close = () => {
      el.classList.remove("open");
      setTimeout(() => el.remove(), 220);
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        const btns = Array.from(el.querySelectorAll(".ps5-err-btn:not(:disabled)"));
        if (btns.length > 1) {
          e.preventDefault();
          const idx = Math.max(0, btns.indexOf(document.activeElement));
          const step = e.key === "ArrowLeft" ? 1 : -1;
          btns[(idx + step + btns.length) % btns.length]?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    el.querySelector('[data-act="ok"]').addEventListener("click", close);
    const fixBtn = el.querySelector('[data-act="fix"]');
    if (fixBtn) {
      let fixed = false;
      fixBtn.addEventListener("click", async () => {
        if (fixed) { close(); onRetry && onRetry(); return; }
        fixBtn.disabled = true;
        fixBtn.textContent = "جاري الحل...";
        try {
          const r = await onFix();
          const box = el.querySelector(".ps5-err-detail");
          if (r?.ok) {
            fixed = true;
            playUiWav("open_dialog.wav");
            if (box) box.innerHTML = `<b>تم الحل ✓</b><br>${(r.steps || [r.summaryAr || ""]).map(s => `• ${esc(s)}`).join("<br>")}`;
            fixBtn.disabled = false;
            fixBtn.textContent = onRetry ? "تشغيل قراند 6 الآن" : "تم";
            fixBtn.focus();
          } else {
            fixBtn.disabled = false;
            fixBtn.textContent = "تعذر الحل — أعد المحاولة";
            if (box && r?.error) box.innerHTML = `<b>تعذر الحل:</b> ${esc(r.error)}`;
          }
        } catch (err) {
          fixBtn.disabled = false;
          fixBtn.textContent = "تعذر الحل — أعد المحاولة";
        }
      });
    }
    const retryBtn = el.querySelector('[data-act="retry"]');
    if (retryBtn) retryBtn.addEventListener("click", () => { close(); onRetry && onRetry(); });
    const sendBtn = el.querySelector('[data-act="send-report"]');
    if (sendBtn) sendBtn.addEventListener("click", async () => {
      sendBtn.disabled = true;
      sendBtn.textContent = "جاري الإرسال...";
      try {
        const d = await fetch("/api/diagnostics/report", { method: "POST" }).then(r => r.json());
        if (d?.ok) {
          sendBtn.textContent = "تم الإرسال ✓";
          try { await navigator.clipboard.writeText(d.text || ""); } catch {}
        } else {
          sendBtn.disabled = false;
          sendBtn.textContent = "إرسال التقرير";
        }
      } catch {
        sendBtn.disabled = false;
        sendBtn.textContent = "إرسال التقرير";
      }
    });
  }
  window.BodkaErrorDialog = { show: showPs5ErrorDialog };

  // One-click fix runner shared by every error dialog
  async function runBodkaFix(fixId) {
    if (fixId === "pick-folder") {
      try { window.chrome?.webview?.postMessage({ action: "pick-gta-folder" }); } catch {}
      return { ok: true, steps: ["اختر مجلد قراند 6 الذي يحتوي game_scarlett_master.exe من النافذة المفتوحة"] };
    }
    const r = await fetch("/api/gta/fix", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fixId }),
    }).then(x => x.json()).catch(e => ({ ok: false, error: String(e?.message || e) }));
    if (r?.ok && r.graphics) {
      try { await window.BodkaGfxSync?.(r.graphics); } catch {}
    }
    return r;
  }

  /** Show a diagnosed GTA 6 problem: clear title + reason + one-click fix button. */
  function showDiagnosedGtaError(diag, gameId = "bodka-gta-native", extra = {}) {
    const d = diag || {};
    showPs5ErrorDialog({
      code: d.code || "CE-108255-1",
      title: "حدث خطأ.",
      message: d.titleAr || "حدث خطأ في التطبيق التالي:",
      reason: d.reasonAr || d.detail || "",
      detail: d.detail || "",
      fixLabel: d.fixLabel || "حلّها بضغطة زر",
      fixPlan: d.fixPlanAr || "",
      onFix: () => runBodkaFix(d.fixId || "general"),
      onRetry: () => realLaunchGame(gameId, { safeMode: false }),
      onSafeMode: () => realLaunchGame(gameId, { safeMode: true }),
      ...extra,
    });
  }
  window.BodkaDiagnosedError = { show: showDiagnosedGtaError, fix: runBodkaFix };

  // Authentic PlayStation 5 Per-App Update Dialog ("يتوفر ملف تحديث")
  function showPs5UpdateDialog({ appId = "bodka-gta-native", appName = "قراند 6 — BODKA", installedVersion = "1.0.2", latestVersion = "1.0.3", sizeLabel = "2.4 GB", notes = "", onStartWithoutUpdating = null, onUpdate = null } = {}) {
    const old = document.getElementById("ps5UpdOverlay");
    if (old) old.remove();
    playUiWav("open_dialog.wav");
    const esc = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const el = document.createElement("div");
    el.id = "ps5UpdOverlay";
    el.className = "ps5-err-overlay";
    el.innerHTML = `
      <div class="ps5-err-card" role="dialog" aria-modal="true">
        <div class="ps5-err-code">ملف التحديث · v${esc(latestVersion)}</div>
        <div class="ps5-err-title">يتوفر ملف تحديث.</div>
        <div class="ps5-err-msg">يتوفر إصدار جديد لهذا التطبيق. يمكنك تشغيله الآن أو تحديثه قبل البدء.</div>
        <div class="ps5-err-app">
          <img src="/media/bodka-art/gta-cover.png" alt="${esc(appName)}">
          <div>
            <div class="ps5-err-app-name">${esc(appName)}</div>
            <span class="ps5-err-app-badge">PS5</span>
            <span style="margin-inline-start:1rem;font-size:1.85rem;color:rgba(255,255,255,.65)">v${esc(installedVersion)} ← v${esc(latestVersion)} · ${esc(sizeLabel)}</span>
          </div>
        </div>
        <div class="ps5-err-detail" id="ps5UpdNotes" style="display:none">${esc(notes || "تحسينات عامة للأداء والاستقرار.")}</div>
        <div class="ps5-err-actions">
          <button type="button" class="ps5-err-btn primary" data-act="start-now">تشغيل دون تحديث</button>
          <button type="button" class="ps5-err-btn" data-act="update">تحديث</button>
          <button type="button" class="ps5-err-btn" data-act="info">معلومات حول التحديث</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));

    const close = () => {
      el.classList.remove("open");
      setTimeout(() => el.remove(), 220);
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); playUiWav("cancel.wav"); close(); }
    };
    document.addEventListener("keydown", onKey);

    el.querySelector('[data-act="start-now"]').addEventListener("click", () => {
      playUiWav("select.wav");
      close();
      if (onStartWithoutUpdating) onStartWithoutUpdating();
    });
    el.querySelector('[data-act="update"]').addEventListener("click", async () => {
      playUiWav("select.wav");
      close();
      if (onUpdate) {
        onUpdate();
        return;
      }
      try {
        const d = await fetch("/api/app-updates/start", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ appId }),
        }).then(r => r.json());
        if (d?.download) emitChannel("downloads:state", { items: [d.download] });
        startDownloadPolling();
        emitChannel("notify", {
          title: `تمت إضافة تحديث ${appName} إلى التنزيلات`,
          body: `الإصدار ${latestVersion} · الحجم ${sizeLabel}`,
          icon: "download",
          kind: "downloads",
          tone: "update",
          badge: `v${latestVersion}`,
          gameId: appId,
        });
      } catch {}
    });
    el.querySelector('[data-act="info"]').addEventListener("click", () => {
      playUiWav("focus_move.wav");
      const n = el.querySelector("#ps5UpdNotes");
      n.style.display = n.style.display === "none" ? "block" : "none";
    });
  }

  async function checkAndShowAppUpdate(appId = "bodka-gta-native", { notifyIfLatest = true } = {}) {
    try {
      const d = await fetch("/api/app-updates/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appId }),
      }).then(r => r.json());
      const app = d?.app;
      if (app?.updateAvailable) {
        showPs5UpdateDialog({
          appId: app.appId,
          appName: app.appName,
          installedVersion: app.installedVersion,
          latestVersion: app.latestVersion,
          sizeLabel: app.sizeLabel,
          notes: app.notes,
          onStartWithoutUpdating: () => realLaunchGame(app.appId, { skipUpdateCheck: true }),
        });
        return true;
      }
      if (notifyIfLatest) {
        emitChannel("notify", {
          title: app?.appName || "قراند 6 — BODKA",
          body: `التطبيق المثبّت هو أحدث إصدار متاح (v${app?.installedVersion || "1.0.2"}).`,
          icon: "check",
          kind: "downloads",
          tone: "update",
          badge: "محدّث",
          gameId: appId,
        });
      }
    } catch {}
    return false;
  }

  window.BodkaUpdateDialog = { show: showPs5UpdateDialog, checkAndShow: checkAndShowAppUpdate };

  // Real Sony PS5-Style Mods Manager Modal (Options -> المودات)
  function playUiWav(file) {
    try {
      if (window.__bodkaCanPlayWav && !window.__bodkaCanPlayWav(`bridge:${file}`, 65)) return;
      const a = new Audio(`sounds/ps5/${file}`);
      a.volume = 0.85;
      a.play().catch(() => {});
    } catch {}
  }

  function fmtModSize(bytes) {
    if (!bytes) return "";
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  async function openModsModal() {
    const old = document.getElementById("ps5ModsOverlay");
    if (old) old.remove();
    playUiWav("open_dialog.wav");

    let activeFilter = "all";
    let data = { mods: [], enabledCount: 0, totalCount: 0 };
    const esc = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

    const el = document.createElement("div");
    el.id = "ps5ModsOverlay";
    el.className = "ps5-mods-overlay";
    el.innerHTML = `
      <div class="ps5-mods-panel" role="dialog" aria-modal="true">
        <div class="pm-head">
          <div>
            <div class="pm-title">المودات</div>
            <div class="pm-sub" id="pmSub">جاري تحميل قائمة المودات...</div>
          </div>
          <div class="pm-head-btns">
            <button type="button" class="pm-pill" data-act="health">فحص السلامة</button>
            <button type="button" class="pm-pill" data-act="folder">مجلد المودات</button>
            <button type="button" class="pm-pill" data-bulk="off">إيقاف الكل</button>
            <button type="button" class="pm-pill" data-bulk="on">تشغيل الكل</button>
            <button type="button" class="pm-pill" data-act="close">إغلاق</button>
          </div>
        </div>
        <div class="pm-tabs">
          <button type="button" class="pm-pill active" data-filter="all">الكل</button>
          <button type="button" class="pm-pill" data-filter="realism">4K واقعية</button>
          <button type="button" class="pm-pill" data-filter="dll">DLL</button>
          <button type="button" class="pm-pill" data-filter="asi">ASI</button>
          <button type="button" class="pm-pill" data-filter="script">سكربتات</button>
          <button type="button" class="pm-pill" data-filter="stream">سيارات وبث</button>
        </div>
        <div class="pm-list" id="pmList"></div>
        <div class="pm-foot">
          <span>جميع المودات مطفأة افتراضياً لأقصى استقرار — فعّل ما تريده فقط</span>
          <span>داخل اللعبة: F9 تشغيل/إطفاء واقعية 4K فوراً · F11 مقارنة نصف الشاشة</span>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));

    const renderList = () => {
      const sub = el.querySelector("#pmSub");
      const listEl = el.querySelector("#pmList");
      sub.textContent = `${data.enabledCount} / ${data.totalCount} مفعّل${data.enabledCount === 0 ? " — الوضع النظيف (الكل مطفأ)" : (data.realism4kEnabled ? " — واقعية 4K الفائقة نشطة ✓" : "")}`;
      const rows = (data.mods || []).filter(m => activeFilter === "all" || m.type === activeFilter);
      if (!rows.length) {
        listEl.innerHTML = `<div style="padding:4rem;text-align:center;font-size:2.2rem;color:rgba(255,255,255,.5)">لا توجد مودات ضمن هذا القسم</div>`;
        return;
      }
      listEl.innerHTML = rows.map(m => `
        <div class="pm-row${m.featured ? " featured" : ""}" data-mod-id="${esc(m.id)}" data-enabled="${m.enabled ? "1" : "0"}">
          <div class="pm-info">
            <div class="pm-name-row">
              <span class="pm-name">${esc(m.name)}</span>
              <span class="pm-tag ${esc(m.type)}">${esc(m.typeLabel)}</span>
              ${/achievements\.dll$/i.test(m.id) ? `<span class="pm-tag warn">حذر: قد يسبب 0xC0000005</span>` : ""}
              ${m.size ? `<span class="pm-size">${fmtModSize(m.size)}</span>` : ""}
            </div>
            <div class="pm-desc">${esc(m.desc)}</div>
            ${m.hotkeys ? `<div class="pm-hotkey">⌨ ${esc(m.hotkeys)}</div>` : ""}
          </div>
          <div class="pm-toggle${m.enabled ? " on" : ""}" aria-checked="${m.enabled ? "true" : "false"}"></div>
        </div>
      `).join("");

      listEl.querySelectorAll(".pm-row").forEach(row => {
        row.addEventListener("click", async () => {
          const id = row.getAttribute("data-mod-id");
          const next = row.getAttribute("data-enabled") !== "1";
          playUiWav(next ? "switch_on.wav" : "switch_off.wav");
          try {
            data = await fetch("/api/mods/toggle", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ id, enabled: next }),
            }).then(r => r.json());
            window.dispatchEvent(new CustomEvent("bodka-realism4k-changed", { detail: { enabled: !!data.realism4kEnabled } }));
            renderList();
          } catch {}
        });
      });
    };

    const close = () => {
      playUiWav("cancel.wav");
      el.classList.remove("open");
      setTimeout(() => el.remove(), 220);
      document.removeEventListener("keydown", onKey);
    };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", onKey);
    el.querySelector('[data-act="close"]').addEventListener("click", close);
    const healthBtn = el.querySelector('[data-act="health"]');
    if (healthBtn) healthBtn.addEventListener("click", async () => {
      playUiWav("focus_move.wav");
      try {
        const h = await fetch("/api/mods/health").then(r => r.json());
        const sub = el.querySelector("#pmSub");
        sub.textContent = h.safe
          ? `فحص السلامة: سليم 100% (${h.enabledCount}/${h.totalCount} مفعّل)`
          : `تنبيه السلامة: ${(h.warnings || []).join(" · ")}`;
      } catch {}
    });
    const folderBtn = el.querySelector('[data-act="folder"]');
    if (folderBtn) folderBtn.addEventListener("click", () => {
      try { window.chrome?.webview?.postMessage({ action: "open-folder", target: "mods" }); } catch {}
    });
    el.addEventListener("click", (e) => { if (e.target === el) close(); });

    el.querySelectorAll("[data-filter]").forEach(btn => {
      btn.addEventListener("click", () => {
        playUiWav("focus_move.wav");
        activeFilter = btn.getAttribute("data-filter");
        el.querySelectorAll("[data-filter]").forEach(b => b.classList.toggle("active", b === btn));
        renderList();
      });
    });

    el.querySelectorAll("[data-bulk]").forEach(btn => {
      btn.addEventListener("click", async () => {
        const on = btn.getAttribute("data-bulk") === "on";
        playUiWav(on ? "switch_on.wav" : "switch_off.wav");
        try {
          data = await fetch("/api/mods/toggle", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ all: on }),
          }).then(r => r.json());
          renderList();
        } catch {}
      });
    });

    try {
      data = await fetch("/api/mods").then(r => r.json());
    } catch {}
    renderList();
  }
  window.BodkaModsModal = { open: openModsModal };

  // =========================================================================
  // Real BODKA Social Server UI (Friends / Parties / Messages / Search)
  // Exact PlayStation 5 dark glass styling & real PS5_Sounds WAV audio!
  // Zero Discord / Zero Steam dependency!
  // =========================================================================
  const socialCache = {
    signedIn: false,
    user: null,
    friends: [],
    incomingRequests: [],
    outgoingRequests: [],
    parties: [],
    lastQuery: "",
    searchResults: [],
  };
  let socialLastNotifTs = Date.now();
  let socialPollTimer = null;
  let chatPollTimer = null;

  const escSoc = (s) => String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function emitSocial() {
    window.dispatchEvent(new Event("bodka-social"));
  }

  async function refreshSocialState() {
    try {
      const d = await fetch("/api/social/state").then(r => r.json());
      if (d) {
        socialCache.signedIn = !!d.signedIn;
        socialCache.user = d.user || null;
        socialCache.friends = d.friends || [];
        socialCache.incomingRequests = d.incomingRequests || [];
        socialCache.outgoingRequests = d.outgoingRequests || [];
        socialCache.parties = d.parties || [];
      }
    } catch {}
    emitSocial();
    return socialCache;
  }

  async function searchSocialUsers(q) {
    socialCache.lastQuery = String(q || "").trim();
    try {
      const d = await fetch(`/api/social/users/search?q=${encodeURIComponent(socialCache.lastQuery)}`).then(r => r.json());
      socialCache.searchResults = d?.users || [];
    } catch {
      socialCache.searchResults = [];
    }
    emitSocial();
    return socialCache.searchResults;
  }

  function startSocialPolling() {
    if (socialPollTimer) return;
    let tick = 0;
    socialPollTimer = setInterval(async () => {
      if (!socialCache.signedIn) return;
      tick++;
      if (tick % 3 === 0) {
        fetch("/api/social/me/heartbeat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ currentGame: gtaIsRunning ? "قراند 6 — BODKA" : "" }),
        }).catch(() => {});
      }
      try {
        const d = await fetch(`/api/social/notifications/poll?after=${socialLastNotifTs}`).then(r => r.json());
        if (d?.now) socialLastNotifTs = d.now;
        for (const ev of (d?.events || [])) {
          if (ev.type === "friend_request") {
            playUiWav("deck_ui_message_toast.wav");
            emitChannel("notify", { title: "طلب صداقة جديد", body: `من @${ev.from} — افتح الأصدقاء للقبول`, icon: "friends", kind: "system" });
            refreshSocialState();
          } else if (ev.type === "dm" || ev.type === "party_message") {
            playUiWav("deck_ui_message_toast.wav");
            if (!document.getElementById("ps5SocialChat")) {
              emitChannel("notify", { title: ev.type === "party_message" ? `رسالة مجموعة · @${ev.from}` : `رسالة من @${ev.from}`, body: ev.text || "", icon: "chat", kind: "system" });
            }
          }
        }
      } catch {}
    }, 6000);
  }

  function openSocialAuthModal(mode = "register") {
    const old = document.getElementById("ps5SocialAuth");
    if (old) old.remove();
    playUiWav("open_dialog.wav");
    const isReg = mode === "register";
    const el = document.createElement("div");
    el.id = "ps5SocialAuth";
    el.className = "ps5-err-overlay";
    el.innerHTML = `
      <div class="ps5-err-card" role="dialog" aria-modal="true" style="width:min(68rem,90vw)">
        <div class="ps5-err-code">BODKA SOCIAL · PS5 GAME BASE</div>
        <div class="ps5-err-title">${isReg ? "إنشاء حساب جديد." : "تسجيل الدخول."}</div>
        <div class="ps5-err-msg">حسابك الحقيقي على سيرفر BODKA — أضف أخوياك وراسلهم وأنشئ مجموعاتك مباشرة.</div>
        <div style="display:flex;flex-direction:column;gap:1.2rem;margin-bottom:2rem">
          <input id="saOid" placeholder="اسم المستخدم Online ID (إنجليزي 3-16)" style="padding:1.3rem 1.8rem;border-radius:1.2rem;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:2rem;outline:none">
          ${isReg ? `<input id="saName" placeholder="الاسم المعروض (اختياري)" style="padding:1.3rem 1.8rem;border-radius:1.2rem;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:2rem;outline:none">` : ""}
          <input id="saPass" type="password" placeholder="كلمة المرور (4 أحرف فأكثر)" style="padding:1.3rem 1.8rem;border-radius:1.2rem;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:2rem;outline:none">
          <div id="saErr" style="color:#fca5a5;font-size:1.85rem;min-height:2.2rem"></div>
        </div>
        <div class="ps5-err-actions">
          <button type="button" class="ps5-err-btn primary" data-act="submit">${isReg ? "إنشاء الحساب" : "دخول"}</button>
          <button type="button" class="ps5-err-btn" data-act="google">ربط بحساب Google</button>
          <button type="button" class="ps5-err-btn" data-act="switch">${isReg ? "عندي حساب بالفعل" : "حساب جديد"}</button>
          <button type="button" class="ps5-err-btn" data-act="close">إلغاء</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));
    const close = () => { playUiWav("cancel.wav"); el.classList.remove("open"); setTimeout(() => el.remove(), 220); };
    el.querySelector('[data-act="close"]').onclick = close;
    el.querySelector('[data-act="switch"]').onclick = () => { el.remove(); openSocialAuthModal(isReg ? "login" : "register"); };
    el.querySelector('[data-act="google"]').onclick = async () => {
      const errEl = el.querySelector("#saErr");
      errEl.textContent = "جاري ربط حساب Google...";
      const d = await fetch("/api/social/auth/google-link", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ onlineId: el.querySelector("#saOid").value }) }).then(r => r.json()).catch(() => null);
      if (!d?.ok) { errEl.textContent = d?.error || "تعذّر الربط"; return; }
      await refreshSocialState();
      close();
    };
    el.querySelector('[data-act="submit"]').onclick = async () => {
      const errEl = el.querySelector("#saErr");
      const oid = el.querySelector("#saOid").value.trim();
      const pass = el.querySelector("#saPass").value;
      const dname = el.querySelector("#saName")?.value?.trim() || oid;
      errEl.textContent = "جاري الاتصال بالسيرفر...";
      const d = await fetch(`/api/social/auth/${isReg ? "register" : "login"}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ onlineId: oid, displayName: dname, password: pass }),
      }).then(r => r.json()).catch(() => null);
      if (!d?.ok) { playUiWav("error.wav"); errEl.textContent = d?.error || "تعذّر الاتصال بالسيرفر"; return; }
      playUiWav("switch_on.wav");
      await refreshSocialState();
      close();
    };
  }

  async function openSocialChatModal({ scope = "dm", targetId, title, subtitle = "" }) {
    const old = document.getElementById("ps5SocialChat");
    if (old) old.remove();
    if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
    playUiWav("open_dialog.wav");

    const el = document.createElement("div");
    el.id = "ps5SocialChat";
    el.className = "ps5-mods-overlay";
    el.innerHTML = `
      <div class="ps5-mods-panel" role="dialog" aria-modal="true" style="width:min(82rem,90vw);height:min(76vh,72rem)">
        <div class="pm-head">
          <div>
            <div class="pm-title">${escSoc(title)}</div>
            <div class="pm-sub">${escSoc(subtitle || (scope === "party" ? "مجموعة BODKA" : "محادثة خاصة"))}</div>
          </div>
          <div class="pm-head-btns">
            ${scope === "party" ? `<button type="button" class="pm-pill" data-act="invite">+ دعوة صديق</button><button type="button" class="pm-pill" data-act="leave">مغادرة</button>` : ""}
            <button type="button" class="pm-pill" data-act="close">إغلاق</button>
          </div>
        </div>
        <div class="pm-list" id="scMsgs" style="gap:1rem"></div>
        <div style="padding:1.6rem 3rem;border-top:1px solid rgba(255,255,255,.08);display:flex;gap:1.2rem">
          <input id="scInput" placeholder="اكتب رسالتك هنا..." style="flex:1;padding:1.2rem 1.8rem;border-radius:999px;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.08);color:#fff;font-size:2rem;outline:none">
          <button type="button" class="pm-pill active" data-act="send">إرسال</button>
        </div>
      </div>
    `;
    document.body.appendChild(el);
    requestAnimationFrame(() => el.classList.add("open"));

    const renderMsgs = async () => {
      const url = scope === "party"
        ? `/api/social/parties/${encodeURIComponent(targetId)}/messages`
        : `/api/social/messages/dm?peerId=${encodeURIComponent(targetId)}`;
      try {
        const d = await fetch(url).then(r => r.json());
        const msgs = d?.messages || [];
        const box = el.querySelector("#scMsgs");
        if (!box) return;
        const myId = socialCache.user?.id;
        box.innerHTML = msgs.length
          ? msgs.map(m => {
              const isMe = m.senderId === myId;
              return `<div style="align-self:${isMe ? "flex-start" : "flex-end"};max-width:75%;padding:1.1rem 1.7rem;border-radius:1.6rem;background:${isMe ? "#0070d1" : "rgba(255,255,255,.12)"};color:#fff">
                <div style="font-size:1.45rem;opacity:.75;margin-bottom:.25rem">${isMe ? "أنت" : "@" + escSoc(m.senderOnlineId)}</div>
                <div style="font-size:2rem;line-height:1.4">${escSoc(m.text)}</div>
              </div>`;
            }).join("")
          : `<div style="padding:3rem;text-align:center;font-size:2rem;color:rgba(255,255,255,.5)">لا توجد رسائل بعد — اكتب أول رسالة</div>`;
        box.scrollTop = box.scrollHeight;
      } catch {}
    };

    const send = async () => {
      const inp = el.querySelector("#scInput");
      const text = inp.value.trim();
      if (!text) return;
      inp.value = "";
      playUiWav("enter.wav");
      if (scope === "party") {
        await fetch(`/api/social/parties/${encodeURIComponent(targetId)}/messages`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) }).catch(() => {});
      } else {
        await fetch("/api/social/messages/dm", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ peerId: targetId, text }) }).catch(() => {});
      }
      await renderMsgs();
      refreshSocialState();
    };

    const close = () => {
      if (chatPollTimer) { clearInterval(chatPollTimer); chatPollTimer = null; }
      playUiWav("cancel.wav");
      el.classList.remove("open");
      setTimeout(() => el.remove(), 220);
    };

    el.querySelector('[data-act="close"]').onclick = close;
    el.querySelector('[data-act="send"]').onclick = send;
    el.querySelector("#scInput").addEventListener("keydown", (e) => { if (e.key === "Enter") send(); });
    el.addEventListener("click", (e) => { if (e.target === el) close(); });

    const inv = el.querySelector('[data-act="invite"]');
    if (inv) inv.onclick = async () => {
      const oid = window.prompt("اكتب اسم المستخدم (Online ID) للصديق الذي تريد دعوته:", "");
      if (!oid) return;
      const d = await fetch(`/api/social/parties/${encodeURIComponent(targetId)}/invite`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetOnlineId: oid.trim() }) }).then(r => r.json()).catch(() => null);
      emitChannel("notify", { title: d?.ok ? "تمت الدعوة ✓" : "تنبيه", body: d?.ok ? `انضم @${oid.trim()} للمجموعة` : (d?.error || "تعذرت الدعوة"), icon: "party", kind: "system" });
      refreshSocialState();
    };

    const lv = el.querySelector('[data-act="leave"]');
    if (lv) lv.onclick = async () => {
      await fetch(`/api/social/parties/${encodeURIComponent(targetId)}/leave`, { method: "POST" }).catch(() => {});
      await refreshSocialState();
      close();
    };

    await renderMsgs();
    chatPollTimer = setInterval(renderMsgs, 3500);
  }

  window.BodkaSocial = {
    state: socialCache,
    refresh: refreshSocialState,
    search: searchSocialUsers,
    openAuth: openSocialAuthModal,
    openChat: openSocialChatModal,
    sendRequest: async (targetUserId) => {
      const d = await fetch("/api/social/friends/request", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ targetUserId }) }).then(r => r.json()).catch(() => null);
      if (d?.ok) emitChannel("notify", { title: d.status === "accepted" ? "أصبحتما صديقين ✓" : "تم إرسال طلب الصداقة ✓", body: "", icon: "friends", kind: "system" });
      await refreshSocialState();
      await searchSocialUsers(socialCache.lastQuery);
    },
    respondRequest: async (requestId, accept) => {
      await fetch("/api/social/friends/respond", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId, action: accept ? "accept" : "decline" }) }).catch(() => {});
      playUiWav(accept ? "switch_on.wav" : "cancel.wav");
      await refreshSocialState();
    },
    createParty: async (name) => {
      const d = await fetch("/api/social/parties", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, memberIds: [] }) }).then(r => r.json()).catch(() => null);
      await refreshSocialState();
      if (d?.ok && d.party) openSocialChatModal({ scope: "party", targetId: d.party.id, title: d.party.name, subtitle: `${(d.party.members || []).length} أعضاء` });
    },
    logout: async () => {
      await fetch("/api/social/auth/logout", { method: "POST" }).catch(() => {});
      await refreshSocialState();
    },
  };

  setTimeout(() => { refreshSocialState(); startSocialPolling(); }, 1200);

  let gtaIsRunning = false;
  function setGtaRunningFlag(on, pid = 0) {
    gtaIsRunning = !!on;
    if (on) {
      window.BodkaLoginMusic?.suspend?.("gta");
      emitChannel("game:running", [{ id: "bodka-gta-native", pid }]);
      emitChannel("games:running", [{ id: "bodka-gta-native", pid }]);
      if (window.__app?.state?.running?.add) window.__app.state.running.add("bodka-gta-native");
    } else {
      window.BodkaLoginMusic?.resume?.("gta");
      emitChannel("game:running", []);
      emitChannel("games:running", []);
      emitChannel("game:exited", { id: "bodka-gta-native" });
      if (window.__app?.state?.running?.delete) window.__app.state.running.delete("bodka-gta-native");
    }
  }

  // Listen for host reveal/spawn/PS-button messages from WebView2 MainWindow.xaml.cs
  let activeLaunchPid = 0;
  let lastLaunchSafeMode = false;
  let autoRetriedOnce = false;
  try {
    window.chrome?.webview?.addEventListener("message", (ev) => {
      const msg = ev?.data;
      if (msg?.action === "gta-spawned" && msg.pid) {
        activeLaunchPid = msg.pid;
        lastLaunchSafeMode = !!msg.safeMode;
        setGtaRunningFlag(true, msg.pid);
        monitorGtaLaunchAndReveal("bodka-gta-native", msg.pid);
      } else if (msg?.action === "gta-launch-failed") {
        setGtaRunningFlag(false);
        emitChannel("game:started", { id: "bodka-gta-native" });
        removeCurtain(50);
        const missingFolder = /102945-2/.test(String(msg.code || ""));
        showDiagnosedGtaError({
          code: msg.code || "BDK-108255-1",
          titleAr: missingFolder ? "ما لقينا مجلد قراند 6" : "تعذّر تشغيل قراند 6 — BODKA",
          reasonAr: msg.message || (missingFolder ? "مسار لعبة قراند 6 غير محدد أو انحذف." : "ملفات المحرك ناقصة أو محذوفة من الحماية."),
          fixId: missingFolder ? "pick-folder" : "repair-runtime",
          fixLabel: missingFolder ? "تحديد مجلد قراند 6" : "إصلاح ملفات المحرك",
          fixPlanAr: missingFolder ? "اختيار مجلد اللعبة وحفظه تلقائياً" : "نسخ ملفات المحرك والشيدرات الناقصة تلقائياً",
        });
      } else if (msg?.action === "gta-revealed") {
        autoRetriedOnce = false;
        setGtaRunningFlag(true, activeLaunchPid);
        emitChannel("game:started", { id: "bodka-gta-native" });
        removeCurtain(200);
      } else if (msg?.action === "gta-exited") {
        activeLaunchPid = 0;
        setGtaRunningFlag(false);
        if (msg.userClosed) {
          window.__bodkaUserClosedAt = Date.now();
        } else if (Date.now() - (window.__bodkaUserClosedAt || 0) > 8000) {
          // GTA closed by itself: explain exactly why and offer a one-click fix
          setTimeout(async () => {
            if (Date.now() - (window.__bodkaUserClosedAt || 0) < 8000) return;
            const diag = await fetch("/api/gta/last-error").then(r => r.json()).catch(() => null);
            if (diag?.crashed && (diag.logAgeSec ?? 999) < 90) showDiagnosedGtaError(diag);
          }, 1200);
        }
      } else if (msg?.action === "gta-folder-picked" && msg.path) {
        fetch("/api/gta/path", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameDir: msg.path }),
        }).then(r => r.json()).then(d => {
          emitChannel("notify", {
            title: d?.ok ? "تم حفظ مجلد قراند 6 ✓" : "المجلد غير صالح",
            body: d?.ok ? d.gameDir : (d?.error || "اختر المجلد الذي يحتوي game_scarlett_master.exe"),
            icon: d?.ok ? "check" : "info",
            kind: "system",
            error: !d?.ok,
          });
          if (d?.ok) emitChannel("bodka-services", null);
        }).catch(() => {});
      } else if (msg?.action === "ps-short-press") {
        // Open/close real PS5 bottom Control Center (QuickMenu) over GTA
        emitChannel("pad:action", "guide");
      } else if (msg?.action === "ps-long-press") {
        // Long press returns to PS5 Home while keeping GTA alive in background
        const qm = document.querySelector(".qm-overlay");
        if (qm) emitChannel("pad:action", "guide");
        setGtaRunningFlag(true, activeLaunchPid);
      } else if (msg?.action === "gta-reveal-failed") {
        emitChannel("game:started", { id: "bodka-gta-native" });
        removeCurtain(50);
        fetch("/api/gta/last-error").then(r => r.json()).catch(() => null).then((diag) => {
          showDiagnosedGtaError(diag?.crashed ? diag : {
            code: "BDK-108255-2",
            titleAr: "اشتغلت نواة قراند 6 لكن تعذّر إظهار النافذة",
            reasonAr: "نافذة اللعبة ما ظهرت خلال 25 ثانية — غالباً بسبب ضغط الذاكرة أو تجهيز الشيدرات أول مرة.",
            fixId: "general",
            fixLabel: "إصلاح شامل بضغطة زر",
            fixPlanAr: "إصلاح ملفات المحرك + إيقاف المودات + ضبط الرسوميات حسب جهازك",
          });
        });
      }
    });
  } catch {}

  function fadeCurtainToBlackAndReveal(pid) {
    const el = document.getElementById("bodkaGtaCurtain");
    if (el) {
      updateGtaLaunchCurtain("اكتمل التحميل — جاري الدخول إلى قراند 6...", 100);
      setTimeout(() => el.classList.add("to-black"), 250);
    }
    const isWebViewHost = !!window.chrome?.webview?.postMessage;
    setTimeout(() => {
      if (isWebViewHost) {
        // Hold pure black until MainWindow.xaml.cs confirms the real GTA 6 window is foreground & revealed!
        try {
          window.chrome.webview.postMessage({ action: "reveal-gta", pid: pid || 0 });
        } catch {}
        // Safety fallback only if host never replies within 28s
        setTimeout(() => {
          emitChannel("game:started", { id: "bodka-gta-native" });
          removeCurtain(0);
        }, 28000);
      } else {
        emitChannel("game:started", { id: "bodka-gta-native" });
        removeCurtain(600);
      }
    }, 1050);
  }

  function monitorGtaLaunchAndReveal(gameId, initialPid) {
    if (launchPollTimer) clearInterval(launchPollTimer);
    showGtaLaunchCurtain("جاري تشغيل نواة المحرك...", 15);
    const startedAt = Date.now();
    let revealed = false;

    const finish = (pid) => {
      if (revealed) return;
      revealed = true;
      if (launchPollTimer) { clearInterval(launchPollTimer); launchPollTimer = null; }
      fadeCurtainToBlackAndReveal(pid || initialPid);
    };

    launchPollTimer = setInterval(async () => {
      try {
        const st = await fetch(`/api/game/status?pid=${encodeURIComponent(initialPid || activeLaunchPid || 0)}`).then(r => r.json());
        const elapsed = Date.now() - startedAt;
        if (!st?.running && elapsed > 3500) {
          if (launchPollTimer) { clearInterval(launchPollTimer); launchPollTimer = null; }
          revealed = true;
          // Auto-retry once on rare early Achievements.dll 0xC0000005 startup race!
          if (!autoRetriedOnce && elapsed < 10000 && !lastLaunchSafeMode) {
            autoRetriedOnce = true;
            updateGtaLaunchCurtain("جاري إعادة المحاولة تلقائياً...", 18);
            setTimeout(() => realLaunchGame(gameId, { safeMode: false }), 700);
            return;
          }
          autoRetriedOnce = false;
          emitChannel("game:started", { id: gameId });
          removeCurtain(80);
          const diag = await fetch("/api/gta/last-error").then(r => r.json()).catch(() => null);
          showDiagnosedGtaError(diag, gameId);
          return;
        }
        if (st?.launchLabel) {
          updateGtaLaunchCurtain(st.launchLabel, st.launchPercent || Math.min(92, Math.floor(elapsed / 300)));
        }
        // Trigger reveal as soon as GTA 6 swapchain window is actually presenting!
        if (st?.running && (st.launchStage === "window_ready" || st.launchStage === "rendering" || elapsed >= 22000)) {
          finish(st?.pid);
        }
      } catch {
        if (Date.now() - startedAt >= 18000) finish(initialPid);
      }
    }, 400);
  }

  async function realLaunchGame(id, opts = {}) {
    if (id === "bodka-gta-cloud") {
      emitChannel("game:started", { id });
      if (window.BodkaCloudPc?.open) {
        window.BodkaCloudPc.open();
      }
      return { ok: true, cloud: true };
    }
    try {
      // Check separate per-app update registry before launch (exact PS5 optional update prompt!)
      if (!opts.skipUpdateCheck && !opts.safeMode) {
        try {
          const upd = await fetch(`/api/app-updates?appId=${encodeURIComponent(id)}`).then(r => r.json());
          if (upd?.app?.updateAvailable) {
            emitChannel("game:started", { id });
            showPs5UpdateDialog({
              appId: upd.app.appId,
              appName: upd.app.appName,
              installedVersion: upd.app.installedVersion,
              latestVersion: upd.app.latestVersion,
              sizeLabel: upd.app.sizeLabel,
              notes: upd.app.notes,
              onStartWithoutUpdating: () => realLaunchGame(id, { ...opts, skipUpdateCheck: true }),
            });
            return { ok: true, updatePrompt: true };
          }
        } catch {}
      }
      const isWebViewHost = !!window.chrome?.webview?.postMessage;
      // Hardware Guard: warn before launching with settings this PC can't run (approve / auto-fix / cancel)
      if (id === "bodka-gta-native" && !opts.safeMode && !opts.skipCompat && window.BodkaHardwareGuard?.prelaunch) {
        const verdict = await window.BodkaHardwareGuard.prelaunch();
        if (verdict === "cancel") {
          emitChannel("game:started", { id });
          return { ok: false, cancelled: true };
        }
      }
      if (id === "bodka-gta-native" && isWebViewHost) {
        // Launch directly from MainWindow.xaml.cs on the user's REAL interactive Windows desktop!
        showGtaLaunchCurtain(opts.safeMode ? "جاري تشغيل قراند 6 (وضع آمن بدون مودات)..." : "جاري تحضير قراند 6...", 12);
        const spec = await fetch("/api/gta/launch-spec").then(r => r.json());
        if (!spec?.ok) {
          emitChannel("game:started", { id });
          removeCurtain(50);
          const missingFolder = spec?.error === "game_exe_missing";
          showDiagnosedGtaError({
            code: spec?.code || "BDK-102945-1",
            titleAr: missingFolder ? "ما لقينا مجلد قراند 6" : "تعذّر تجهيز ملفات تشغيل قراند 6",
            reasonAr: spec?.message || "ملفات المحرك ناقصة.",
            fixId: missingFolder ? "pick-folder" : "repair-runtime",
            fixLabel: missingFolder ? "تحديد مجلد قراند 6" : "إصلاح ملفات المحرك",
            fixPlanAr: missingFolder ? "اختيار مجلد اللعبة وحفظه تلقائياً" : "نسخ ملفات المحرك والشيدرات الناقصة تلقائياً",
          }, id);
          return spec;
        }
        if (opts.safeMode) spec.safeMode = true;
        window.chrome.webview.postMessage({ action: "launch-gta", spec });
        return { ok: true, pending: true };
      }

      const r = await fetch(`/bodka/action?id=${encodeURIComponent(id)}`, { method: "POST" });
      const d = await r.json();
      if (d?.ok) {
        if (id === "bodka-gta-native") {
          monitorGtaLaunchAndReveal(id, d.pid);
        }
        return d;
      }
      emitChannel("game:started", { id });
      removeCurtain(50);
      showPs5ErrorDialog({
        code: d?.code || "BDK-108255-1",
        title: "حدث خطأ.",
        message: d?.message || "تعذّر تشغيل قراند 6.",
        onRetry: () => realLaunchGame(id),
      });
      return d;
    } catch (err) {
      emitChannel("game:started", { id });
      removeCurtain(50);
      showPs5ErrorDialog({
        code: "BDK-108255-1",
        title: "حدث خطأ.",
        message: "تعذّر الاتصال بخادم تشغيل قراند 6.",
        detail: String(err?.message || err),
        onRetry: () => realLaunchGame(id),
      });
      return { ok: false, error: String(err?.message || err) };
    }
  }

  async function launchBodkaAction(id) {
    return realLaunchGame(id);
  }

  const handler = {
    get(_, prop) {
      if (prop === "getState") return async () => {
        await syncServerStatus();
        return structuredClone(initialState);
      };
      if (prop === "getInfo") return async () => structuredClone(initialState.info);
      if (prop === "setSettings") return async (patch) => {
        Object.assign(initialState.settings, patch || {});
        return structuredClone(initialState.settings);
      };
      if (prop === "downloadsState") return async () => {
        try {
          const st = await fetch("/api/game/status").then(r => r.json());
          if (st?.download?.status === "downloading") {
            startDownloadPolling();
            return { items: [st.download] };
          }
        } catch {}
        return { items: [] };
      };
      if (prop === "downloadsInstall") return async (gameId) => {
        const r = await fetch("/api/game/download", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ gameId }),
        });
        const d = await r.json();
        if (d?.state) emitChannel("downloads:state", { items: [d.state] });
        emitChannel("notify", {
          title: "بدأ تحميل قراند 6 — BODKA",
          body: "جاري التحميل عبر خادم BODKA الرسمي...",
          icon: "download",
          kind: "downloads",
          gameId: "bodka-gta-native",
        });
        startDownloadPolling();
        return d;
      };
      if (prop === "downloadsPause" || prop === "downloadsCancel") return async () => {
        const r = await fetch("/api/game/download/cancel", { method: "POST" }).then(x => x.json()).catch(() => null);
        emitChannel("downloads:state", { items: r?.download ? [r.download] : [] });
        return { ok: true };
      };
      if (prop === "launch" || prop === "launchGame") return async (id) => realLaunchGame(id);
      if (prop === "closeGame") return async (id) => {
        try { window.chrome?.webview?.postMessage({ action: "close-gta" }); } catch {}
        try { await fetch("/api/game/close", { method: "POST" }); } catch {}
        activeLaunchPid = 0;
        setGtaRunningFlag(false);
        return { ok: true };
      };
      if (prop === "gamesRunning") return async () => {
        return gtaIsRunning ? [{ id: "bodka-gta-native", pid: activeLaunchPid }] : [];
      };
      if (prop === "continueGame") return async (id) => {
        try {
          if (window.chrome?.webview?.postMessage) {
            window.chrome.webview.postMessage({ action: "return-to-gta", pid: activeLaunchPid || 0 });
            return { continued: true };
          }
        } catch {}
        showGtaLaunchCurtain("جاري العودة إلى قراند 6...", 100);
        fadeCurtainToBlackAndReveal(activeLaunchPid || 0);
        return { continued: true };
      };
      if (prop === "on") {
        return (ch, cb) => {
          if (typeof cb === "function") {
            if (!listeners.has(ch)) listeners.set(ch, []);
            listeners.get(ch).push(cb);
          }
          return noopUnsub();
        };
      }
      if (prop.startsWith("on")) {
        return (cb) => {
          if (typeof cb === "function") {
            if (!listeners.has(prop)) listeners.set(prop, []);
            listeners.get(prop).push(cb);
          }
          return noopUnsub();
        };
      }
      if (prop === "soundPacks" || prop === "listSoundPacks" || prop === "getSoundPacks") return async () => [];
      if (prop === "getProfiles") return async () => initialState.settings.profiles;
      if (prop === "getDownloads" || prop === "listDownloads") return async () => [];
      if (prop === "getCaptures" || prop === "listCaptures") return async () => [];
      if (prop === "getFriends") return async () => [];
      // Real Discord server link (BODKA PS5 — zero Client ID / Secret needed!)
      if (prop === "discordState") return async () => {
        try {
          const d = await fetch("/api/discord/server-state").then(r => r.json());
          window.__bodkaDiscord = d;
          return d;
        } catch {
          return { configured: true, status: "idle", authorized: false, members: [], conversations: [], voice: { mute: false, deaf: false, input: 100, output: 100 } };
        }
      };
      if (prop === "discordConnect") return async () => {
        try {
          const d = await fetch("/api/discord/connect", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ openDiscord: true }) }).then(r => r.json());
          window.__bodkaDiscord = d;
          emitChannel("discord:state", d);
          return d;
        } catch {
          return { configured: true, status: "error", error: "تعذّر الاتصال بسيرفر ديسكورد" };
        }
      };
      if (prop === "discordDisconnect") return async () => {
        try {
          const d = await fetch("/api/discord/disconnect", { method: "POST" }).then(r => r.json());
          window.__bodkaDiscord = d;
          emitChannel("discord:state", d);
          return d;
        } catch { return null; }
      };
      if (prop === "discordGuilds") return async (opts) => {
        try {
          const d = await fetch(`/api/discord/server-state${opts?.fresh ? "?fresh=1" : ""}`).then(r => r.json());
          window.__bodkaDiscord = d;
          const s = d?.server;
          if (!s) return [];
          return [{ id: s.guildId, name: s.guildName, icon: s.iconUrl, voice: s.onlineCount || 0, members: s.memberCount || 0, inviteUrl: s.inviteUrl }];
        } catch { return []; }
      };
      if (prop === "discordVoiceChannels") return async () => {
        const s = window.__bodkaDiscord?.server;
        return [{
          id: s?.channelId || "1579277119807033394",
          name: `فتح سيرفر ${s?.guildName || "BODKA PS5"} في ديسكورد (${s?.onlineCount || 0} متصل)`,
          members: [],
        }];
      };
      if (prop === "discordDirectChats") return async () => [];
      if (prop === "discordCmd") return async (name) => {
        if (name === "join") {
          await fetch("/api/discord/open-server", { method: "POST" }).catch(() => {});
          return true;
        }
        return true;
      };
      if (prop === "achievements") return async () => {
        try {
          return await fetch("/api/trophies").then(r => r.ok ? r.json() : { known: false, total: 0, unlocked: 0, list: [] });
        } catch {
          return { known: false, total: 0, unlocked: 0, list: [] };
        }
      };
      if (prop === "getAchievements") return async () => {
        try {
          const d = await fetch("/api/trophies").then(r => r.ok ? r.json() : null);
          return d?.list || [];
        } catch {
          return [];
        }
      };
      if (prop === "getGpuPreference") return async () => "high";
      if (prop === "themeCandidates") return async () => [];
      if (prop === "themeCacheSize") return async () => 0;
      if (prop === "checkUpdates" || prop === "updateCheck") return async () => {
        try {
          const d = await fetch("/api/updates/check").then(r => r.json());
          return {
            status: d.updateAvailable ? "available" : "none",
            available: !!d.updateAvailable,
            version: d.latestVersion || "10.0.1",
            currentVersion: d.currentVersion || "10.0.1",
            latest: { version: d.latestVersion || "10.0.1", notes: d.notes || "" },
            downloadUrl: d.downloadUrl,
          };
        } catch {
          return { status: "none", available: false, version: "10.0.1" };
        }
      };
      if (prop === "updateState") return async () => {
        try {
          const d = await fetch("/api/updates/check").then(r => r.json());
          return {
            status: d.updateAvailable ? "available" : "none",
            latest: { version: d.latestVersion || "10.0.1", notes: d.notes || "" },
          };
        } catch {
          return { status: "none", latest: { version: "10.0.1" } };
        }
      };
      if (prop === "openExternal") return async (url) => {
        try { window.open(url, "_blank"); } catch {}
        return true;
      };
      return noopAsync;
    }
  };

  window.api = new Proxy({}, handler);
  window.appUrl = (url) => url;
  window.appFallbackUrl = () => null;
  window.bodkaLaunch = launchBodkaAction;
})();
