// Native PS5 Settings categories for BODKA GTA Manual Graphics & PC Tuning Survey
// Reuses PS5-GameLauncher's EXACT native UI components, focus rings, animations, and PS5_Sounds WAV audio.

import { state, setSetting, pushNotification, emit, api } from '../state.js';
import { choiceDialog } from '../ui/dialogs.js';

const DEFAULT_GFX = {
  resolution: '1080p',
  preset: 'balanced',
  frameGen: 'auto',
  upscale: 'quality',
  shadows: 'high',
  textures: 'high',
  rayTracing: 'off',
  vsync: false,
  fpsLimit: '120',
  precompileShaders: true,
};

const DEFAULT_PC = {
  gpuTier: 'mid',
  vram: '8gb',
  ram: '16gb',
  storage: 'nvme',
  goal: 'smooth',
  closeBgApps: true,
};

function getGfx() {
  return { ...DEFAULT_GFX, ...(state.settings.bodkaGfx || {}) };
}
function getPc() {
  return { ...DEFAULT_PC, ...(state.settings.bodkaPc || {}) };
}

async function saveGfx(patch, acknowledgedAdd = null) {
  const next = { ...getGfx(), ...patch };
  await setSetting('bodkaGfx', next);
  try {
    await fetch('/api/gta/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ graphics: next, pc: getPc(), ...(acknowledgedAdd ? { acknowledgedAdd } : {}) }),
    });
  } catch {}
  return next;
}

async function savePc(patch, acknowledgedAdd = null) {
  const next = { ...getPc(), ...patch };
  await setSetting('bodkaPc', next);
  try {
    await fetch('/api/gta/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ graphics: getGfx(), pc: next, ...(acknowledgedAdd ? { acknowledgedAdd } : {}) }),
    });
  } catch {}
  return next;
}

/* ------------------------------------------------------------------ */
/* Hardware Guard: automatic PC detection + compatibility warnings      */
/* ------------------------------------------------------------------ */

let hwGuard = { profile: null, summaryAr: '', recommended: null, survey: null, loading: false };

async function loadHwProfile(force = false) {
  if (hwGuard.profile && !force) return hwGuard;
  hwGuard.loading = true;
  try {
    const d = await fetch(`/api/system/profile${force ? '?refresh=1' : ''}`).then((r) => r.json());
    if (d?.ok) hwGuard = { profile: d.hw, summaryAr: d.summaryAr, recommended: d.recommended, survey: d.survey, loading: false };
  } catch {}
  hwGuard.loading = false;
  return hwGuard;
}

/**
 * Ask the server whether a setting suits this PC. If not, show the PS5 dialog:
 * «جهازك ما يتوافق مع هذا الإعداد — هل تبي تشغّله؟» → approve / use recommended / cancel.
 * Returns { action: 'apply'|'cancel', value?, acknowledged? }.
 */
async function guardSetting(kind, key, value) {
  let r = null;
  try {
    r = await fetch('/api/gta/compat-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind, key, value, graphics: getGfx(), pc: getPc() }),
    }).then((x) => x.json());
  } catch {
    return { action: 'apply' };
  }
  if (!r?.ok || r.compatible || !r.issues?.length) return { action: 'apply' };
  const issue = r.issues[0];
  const isInfo = issue.severity === 'info';
  const hasRec = issue.recommended !== undefined && issue.recommended !== null && String(issue.recommended) !== String(value);
  const buttons = [
    { label: isInfo ? 'تفعيله على أي حال' : 'تشغيله على أي حال (على مسؤوليتي)', value: 'force', danger: !isInfo },
    ...(hasRec ? [{ label: `استخدم الموصى به لجهازك: ${issue.recommendedLabel}`, value: 'rec' }] : []),
    { label: 'إلغاء', value: 'cancel' },
  ];
  const msg =
    `«${issue.nameAr}: ${issue.valueLabel}»\n\n${issue.reasonAr}\n\n` +
    `جهازك المكتشف تلقائياً:\n${r.hwSummary}\n\nهل تبي تشغّله؟`;
  const choice = await choiceDialog({
    badge: isInfo ? 'تنبيه' : '⚠ تحذير توافق',
    title: isInfo ? 'هذا الإعداد ما يناسب جهازك تماماً' : 'جهازك ما يتوافق مع هذا الإعداد',
    message: msg,
    buttons,
    index: hasRec ? 1 : buttons.length - 1,
  });
  if (choice === 'force') return { action: 'apply', acknowledged: true };
  if (choice === 'rec') return { action: 'apply', value: issue.recommended };
  return { action: 'cancel' };
}

/** Before launching GTA: warn if the saved settings are above what this PC can run. */
async function prelaunchGuard() {
  let r = null;
  try {
    r = await fetch('/api/gta/compat-check', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ kind: 'all', graphics: getGfx() }),
    }).then((x) => x.json());
  } catch {
    return 'launch';
  }
  if (!r?.ok || r.compatible || !r.issues?.length) return 'launch';
  const lines = r.issues.slice(0, 4).map((i) => `• ${i.nameAr}: ${i.valueLabel} ← الموصى به ${i.recommendedLabel || '—'}`).join('\n');
  const choice = await choiceDialog({
    badge: '⚠ تحذير توافق',
    title: 'إعدادات قراند الحالية أعلى من قدرة جهازك',
    message: `${lines}\n\n${r.issues[0].reasonAr}\n\nجهازك: ${r.hwSummary}\n\nهل تبي تشغّل اللعبة بهذي الإعدادات؟`,
    buttons: [
      { label: 'اضبطها لجهازي وشغّل (موصى به)', value: 'fix' },
      { label: 'تشغيل على أي حال (على مسؤوليتي)', value: 'force', danger: true },
      { label: 'إلغاء', value: 'cancel' },
    ],
    index: 0,
  });
  if (choice === 'cancel') return 'cancel';
  if (choice === 'fix') {
    const patch = {};
    for (const i of r.issues) if (i.recommended !== undefined) patch[i.key] = i.recommended;
    await saveGfx(patch);
    pushNotification({ title: 'تم ضبط رسوميات قراند لجهازك ✓', body: Object.keys(patch).map((k) => r.issues.find((i) => i.key === k)?.nameAr).join(' · '), icon: 'check', kind: 'system' });
    return 'launch';
  }
  const ack = {};
  for (const i of r.issues) ack[`${i.key}:${i.value}`] = true;
  await saveGfx({}, ack);
  return 'launch';
}

window.BodkaHardwareGuard = { prelaunch: prelaunchGuard, check: guardSetting, profile: () => loadHwProfile() };
window.BodkaGfxSync = async (graphics) => {
  if (graphics) await setSetting('bodkaGfx', { ...getGfx(), ...graphics });
  if (hwGuard.survey) await setSetting('bodkaPc', { ...getPc(), ...hwGuard.survey });
  emit('bodka-services');
};

function computeOptimalGfx(pc) {
  if (pc.gpuTier === 'high' && pc.vram === '16gb') {
    return {
      resolution: pc.goal === 'quality' ? '2160p' : '1440p',
      preset: 'ultra',
      frameGen: '2x',
      upscale: 'quality',
      shadows: 'ultra',
      textures: 'ultra',
      rayTracing: 'high',
      vsync: false,
      fpsLimit: 'unlimited',
      precompileShaders: true,
    };
  }
  if (pc.gpuTier === 'mid' || pc.vram === '8gb' || pc.vram === '12gb') {
    return {
      resolution: pc.goal === 'fps' ? '1080p' : '1440p',
      preset: pc.goal === 'fps' ? 'performance' : 'balanced',
      frameGen: 'auto',
      upscale: pc.goal === 'fps' ? 'performance' : 'balanced',
      shadows: pc.goal === 'fps' ? 'medium' : 'high',
      textures: 'high',
      rayTracing: 'off',
      vsync: false,
      fpsLimit: '120',
      precompileShaders: true,
    };
  }
  return {
    resolution: '1080p',
    preset: 'performance',
    frameGen: '2x',
    upscale: 'performance',
    shadows: 'low',
    textures: 'medium',
    rayTracing: 'off',
    vsync: false,
    fpsLimit: '60',
    precompileShaders: true,
  };
}

function gfxSelect(key, label, desc, options) {
  return {
    type: 'choice',
    label,
    desc,
    options,
    get: () => getGfx()[key],
    set: async (v) => {
      const g = await guardSetting('gfx', key, v);
      if (g.action === 'cancel') {
        pushNotification({ title: 'تم إلغاء التعديل', body: `${label} — بقي على الإعداد السابق`, icon: 'info', kind: 'system', silent: true });
        return;
      }
      const val = g.value ?? v;
      await saveGfx({ [key]: val }, g.acknowledged ? { [`${key}:${val}`]: true } : null);
      pushNotification({ title: g.acknowledged ? 'تم التفعيل على مسؤوليتك ⚠' : 'تم حفظ إعدادات الرسوميات', body: `${label} ✓`, icon: 'sliders', kind: 'system', silent: true });
    },
  };
}

function gfxToggle(key, label, desc) {
  return {
    type: 'toggle',
    label,
    desc,
    get: () => !!getGfx()[key],
    set: async (v) => {
      const g = await guardSetting('gfx', key, v);
      if (g.action === 'cancel') return;
      const val = g.value ?? v;
      await saveGfx({ [key]: val }, g.acknowledged ? { [`${key}:${val}`]: true } : null);
    },
  };
}

function pcSelect(key, label, desc, options) {
  return {
    type: 'choice',
    label,
    desc,
    options,
    get: () => getPc()[key],
    set: async (v) => {
      const g = await guardSetting('pc', key, v);
      if (g.action === 'cancel') return;
      const val = g.value ?? v;
      await savePc({ [key]: val, autoDetected: false }, g.acknowledged ? { [`${key}:${val}`]: true } : null);
    },
  };
}

const DEFAULT_SERVICES_STATE = {
  services: [],
  onlineCount: 0,
  totalCount: 7,
  checkedAt: null,
  loading: false,
  updateInfo: null,
  feedback: { count: 0, average: 0, latest: null },
  ratingStars: '5',
  ratingCategory: 'التصميم والصوت PS5',
  hw: null,
  backupsCount: 0,
  latestBackup: null,
  exportCheck: null,
  tickets: { count: 0, latest: null, sessionDiagId: '' },
  ticketCategory: 'مشكلة تشغيل أو كراش',
  account: null,
  referral: null,
  gtaPathInfo: null,
  appUpdates: [],
};

const TONE_MESSAGES = {
  fella: {
    label: 'سعودي فلة (الافتراضي)',
    greetTitle: 'حيّ الله هالطلة يا وحش!',
    greetBody: 'السوني والقراند جاهزين.. ورّنا إبداعك اليوم 🔥',
    okSuffix: 'مضبوط 100% يا وحش ✓',
  },
  calm: {
    label: 'سعودي هادي',
    greetTitle: 'يا هلا والله، نوّرتنا',
    greetBody: 'كل شي مرتب وجاهز لتجربة هادية وسلسة.',
    okSuffix: 'تم الحفظ بنجاح ✓',
  },
  formal: {
    label: 'رسمي (عربية فصحى)',
    greetTitle: 'أهلاً وسهلاً بك في BODKA',
    greetBody: 'جميع الخدمات والإعدادات جاهزة للاستخدام.',
    okSuffix: 'تم تنفيذ الإجراء بنجاح ✓',
  },
};

function getBodkaTone() {
  return state.settings.bodkaTone || 'fella';
}

function toneMeta() {
  return TONE_MESSAGES[getBodkaTone()] || TONE_MESSAGES.fella;
}

function openBodkaFolder(target) {
  if (window.chrome?.webview?.postMessage) {
    window.chrome.webview.postMessage({ action: 'open-folder', target });
  } else {
    pushNotification({
      title: 'فتح المجلد',
      body: 'هذه الميزة تفتح مستكشف Windows مباشرة من داخل التطبيق المكتبي.',
      icon: 'folder',
      kind: 'system',
    });
  }
}

async function copyBodkaText(text, okTitle = 'تم النسخ ✓') {
  try {
    await navigator.clipboard.writeText(String(text || ''));
    pushNotification({ title: okTitle, body: String(text || '').slice(0, 120), icon: 'check', kind: 'system', silent: true });
    return true;
  } catch {
    pushNotification({ title: 'تعذر النسخ التلقائي', body: String(text || '').slice(0, 120), icon: 'info', kind: 'system' });
    return false;
  }
}

async function refreshBodkaExtras() {
  try {
    const [hw, bk, ex, tk, ac, au, rf, gp, r4k] = await Promise.all([
      fetch('/api/system/hardware').then(r => r.json()).catch(() => null),
      fetch('/api/gta/backups').then(r => r.json()).catch(() => null),
      fetch('/api/gta/export-check').then(r => r.json()).catch(() => null),
      fetch('/api/support/tickets').then(r => r.json()).catch(() => null),
      fetch('/api/auth/me').then(r => r.json()).catch(() => null),
      fetch('/api/app-updates').then(r => r.json()).catch(() => null),
      fetch('/api/account/referral/status').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/gta/path').then(r => (r.ok ? r.json() : null)).catch(() => null),
      fetch('/api/mods/realism4k').then(r => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (hw?.ok) svcState.hw = hw;
    if (r4k?.ok) svcState.realism4k = r4k;
    loadHwProfile().then(async (g) => {
      // First run: fill the PC survey from the real detected hardware automatically
      if (g?.survey && !state.settings.bodkaPc) await setSetting('bodkaPc', { ...DEFAULT_PC, ...g.survey });
      emit('bodka-services');
    }).catch(() => {});
    if (bk?.ok) { svcState.backupsCount = bk.count || 0; svcState.latestBackup = bk.backups?.[0] || null; }
    if (ex?.ok) svcState.exportCheck = ex;
    if (tk?.ok) svcState.tickets = { count: tk.count || 0, latest: tk.latest || null, sessionDiagId: tk.sessionDiagId || '' };
    if (ac) svcState.account = ac;
    if (au?.ok) svcState.appUpdates = au.apps || [];
    svcState.referral = rf?.ok ? rf : null;
    if (gp?.ok) svcState.gtaPathInfo = gp;
    emit('bodka-services');
  } catch {}
}

const svcState = { ...DEFAULT_SERVICES_STATE, realism4k: { enabled: false, installed: true, recommendedForPc: true } };
let svcBooted = false;
try {
  window.addEventListener('bodka-realism4k-changed', (ev) => {
    svcState.realism4k = { ...(svcState.realism4k || {}), enabled: !!ev?.detail?.enabled };
    emit('bodka-services');
  });
} catch {}

async function refreshBodkaServices({ notify = false } = {}) {
  svcState.loading = true;
  emit('bodka-services');
  try {
    const r = await fetch('/api/services/status');
    const d = await r.json();
    if (d?.ok) {
      svcState.services = d.services || [];
      svcState.onlineCount = d.onlineCount || 0;
      svcState.totalCount = d.totalCount || 6;
      svcState.checkedAt = d.checkedAt || null;
      if (notify) {
        pushNotification({
          title: `خدمات BODKA متصلة (${svcState.onlineCount}/${svcState.totalCount})`,
          body: svcState.onlineCount === svcState.totalCount
            ? 'جميع الخدمات الأساسية شغّالة ومتصلة بنجاح'
            : 'بعض الخدمات غير متصلة حالياً — راجع القائمة',
          icon: 'wifi',
          kind: 'system',
          tone: 'service',
          badge: `${svcState.onlineCount}/${svcState.totalCount}`,
          interactive: true,
        });
      }
    }
  } catch {}
  svcState.loading = false;
  emit('bodka-services');
  return svcState;
}

async function refreshBodkaUpdates({ notify = true } = {}) {
  try {
    const r = await fetch('/api/updates/check');
    const d = await r.json();
    if (d?.ok) {
      svcState.updateInfo = d;
      emit('bodka-services');
      if (notify) {
        pushNotification({
          title: d.updateAvailable ? 'يتوفر تحديث جديد لنظام BODKA' : 'نظام BODKA محدّث لأحدث إصدار',
          body: d.notes || `الإصدار الحالي ${d.currentVersion}`,
          icon: 'download',
          kind: 'downloads',
          tone: 'update',
          badge: d.updateAvailable ? `v${d.latestVersion}` : `v${d.currentVersion}`,
          url: d.downloadUrl || 'https://aboodksa.tail06bf2c.ts.net/download',
        });
      }
    }
    return d;
  } catch {
    return null;
  }
}

async function refreshBodkaFeedback() {
  try {
    const r = await fetch('/api/feedback');
    const d = await r.json();
    if (d?.ok) {
      svcState.feedback = { count: d.count || 0, average: d.average || 0, latest: d.latest || null };
      emit('bodka-services');
    }
  } catch {}
}

function showUpdatePreviewToast() {
  const v = svcState.updateInfo?.latestVersion || '9.0.7';
  pushNotification({
    title: 'يتوفر تحديث جديد لنظام BODKA',
    body: `الإصدار ${v} جاهز للتنزيل — اضغط للتحميل الرسمي`,
    icon: 'download',
    kind: 'downloads',
    tone: 'update',
    badge: 'تحديث جديد',
    url: 'https://aboodksa.tail06bf2c.ts.net/download',
  });
}

function showRatingTrophyToast(stars, category = '') {
  const s = Math.max(1, Math.min(5, Number(stars) || 5));
  const starStr = '★'.repeat(s) + '☆'.repeat(5 - s);
  const isPlat = s === 5;
  const tone = s === 5 ? 'trophy-platinum' : s === 4 ? 'trophy-gold' : s === 3 ? 'trophy-silver' : 'rating';
  const title = s === 5 ? 'كأس بلاتيني — شكراً لتقييمك!' : s === 4 ? 'كأس ذهبي — شكراً لتقييمك!' : s === 3 ? 'كأس فضي — تم استلام تقييمك' : 'تم استلام تقييمك';
  const badge = isPlat ? 'PLATINUM' : `${s}/5 ★`;
  pushNotification({
    title,
    body: `${starStr}${category ? ` · ${category}` : ''}`,
    icon: s >= 3 ? 'trophy' : 'starFill',
    kind: 'trophy',
    template: 'A',
    tone,
    badge,
    complete: isPlat,
  });
}

function initBodkaServicesToasts() {
  if (svcBooted || typeof window === 'undefined') return;
  svcBooted = true;
  window.BodkaServices = {
    refreshServices: refreshBodkaServices,
    checkUpdates: refreshBodkaUpdates,
    refreshFeedback: refreshBodkaFeedback,
    previewUpdate: showUpdatePreviewToast,
    previewTrophy: (stars = 5) => showRatingTrophyToast(stars, 'كأس BODKA الأسطوري'),
    state: svcState,
  };
  // Preload silently for Settings view
  refreshBodkaServices({ notify: false });
  refreshBodkaUpdates({ notify: false });
  refreshBodkaFeedback();
  refreshBodkaExtras();
  // Fire one subtle authentic PS5 service/update toast after entering Home
  let fired = false;
  const tryStartupToast = async () => {
    if (fired) return;
    const wizardOpen = document.getElementById('ps5AuthWizard')?.classList.contains('open');
    const bootOpen = !!document.getElementById('bodkaSonyBoot');
    if (wizardOpen || bootOpen) {
      setTimeout(tryStartupToast, 1800);
      return;
    }
    fired = true;
    await refreshBodkaServices({ notify: true });
    if (svcState.updateInfo?.updateAvailable) {
      setTimeout(() => refreshBodkaUpdates({ notify: true }), 1400);
    }
  };
  setTimeout(tryStartupToast, 4200);
}

initBodkaServicesToasts();

export function bodkaServicesCategory() {
  return {
    id: 'bodka-services',
    label: 'خدمات وتحديثات BODKA',
    icon: 'globe',
    desc: 'إشعارات التحديث والتقييم بأسلوب PS5 وحالة جميع الخدمات الحية',
    sections: [
      {
        label: 'التحديثات وإشعارات PS5',
        items: () => {
          const up = svcState.updateInfo;
          const statusVal = up
            ? (up.updateAvailable ? `يتوفر تحديث v${up.latestVersion}` : `محدّث · v${up.currentVersion} (${up.packageCount || 0} حزمة)`)
            : 'جاهز للفحص';
          return [
            { type: 'header', label: 'التحديثات وإشعارات النظام الأصلية (PS5)' },
            {
              type: 'action',
              label: 'حالة إصدار BODKA × PS5',
              value: statusVal,
              icon: 'info',
              run: async () => { await refreshBodkaUpdates({ notify: true }); },
            },
            {
              type: 'action',
              label: 'فحص التحديثات الآن',
              value: 'التحقق من خادم التوزيع الرسمي',
              icon: 'refresh',
              run: async () => { await refreshBodkaUpdates({ notify: true }); },
            },
            {
              type: 'action',
              label: 'معاينة شعار «تحديث جديد» (PS5)',
              value: 'إشعار وصوت PS5 الأصلي',
              icon: 'download',
              run: async () => { showUpdatePreviewToast(); },
            },
            {
              type: 'action',
              label: 'معاينة شعار «كأس بلاتيني» (PS5)',
              value: 'إشعار وصوت الكأس الحقيقي',
              icon: 'trophy',
              run: async () => { showRatingTrophyToast(5, 'إنجاز نظام BODKA × PS5'); },
            },
            {
              type: 'action',
              label: 'معاينة شاشة «حدث خطأ.» (PS5)',
              value: 'CE-108255-1 · التصميم المطابق',
              icon: 'info',
              run: async () => {
                window.BodkaErrorDialog?.show({
                  code: 'CE-108255-1',
                  title: 'حدث خطأ.',
                  message: 'حدث خطأ في التطبيق التالي: قراند 6 — BODKA.',
                  detail: 'هذا عرض معاينة لشاشة الخطأ الأصلية بأسلوب PlayStation 5.',
                  onRetry: () => {},
                });
              },
            },
            {
              type: 'action',
              label: 'تحميل آخر نسخة رسمية (PC)',
              value: 'BODKA-Setup.exe',
              icon: 'external',
              run: async () => {
                api.openExternal('https://aboodksa.tail06bf2c.ts.net/download');
              },
            },
          ];
        },
      },
      {
        label: 'التقييم والجوائز',
        items: () => {
          const fb = svcState.feedback;
          const summaryVal = fb.count ? `متوسط ${fb.average}/5 من ${fb.count} تقييم` : 'لا توجد تقييمات محفوظة بعد';
          return [
            { type: 'header', label: 'قيّم تجربتك واظهر شعار الكأس' },
            {
              type: 'choice',
              label: 'تقييمك بالنجوم',
              desc: 'اختر تقييمك من 1 إلى 5 نجوم',
              options: [
                { value: '5', label: '5 / 5 ★★★★★ (كأس بلاتيني)' },
                { value: '4', label: '4 / 5 ★★★★☆ (كأس ذهبي)' },
                { value: '3', label: '3 / 5 ★★★☆☆ (كأس فضي)' },
                { value: '2', label: '2 / 5 ★★☆☆☆' },
                { value: '1', label: '1 / 5 ★☆☆☆☆' },
              ],
              get: () => svcState.ratingStars,
              set: async (v) => {
                svcState.ratingStars = String(v);
                emit('bodka-services');
              },
            },
            {
              type: 'choice',
              label: 'القسم الذي تقيّمه',
              desc: 'يساعدنا على تحسين الأولويات',
              options: [
                { value: 'التصميم والصوت PS5', label: 'التصميم والصوت PS5' },
                { value: 'الأداء والفريمات', label: 'الأداء والفريمات' },
                { value: 'التحميل والتحديثات', label: 'التحميل والتحديثات' },
                { value: 'اقتراح ميزة جديدة', label: 'اقتراح ميزة جديدة' },
              ],
              get: () => svcState.ratingCategory,
              set: async (v) => {
                svcState.ratingCategory = String(v);
                emit('bodka-services');
              },
            },
            {
              type: 'action',
              label: 'إرسال التقييم وإظهار شعار PS5',
              value: 'حفظ التقييم وإطلاق الإشعار',
              icon: 'starFill',
              run: async () => {
                const stars = Number(svcState.ratingStars) || 5;
                const category = svcState.ratingCategory || 'عام';
                try {
                  const r = await fetch('/api/feedback', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ stars, category }),
                  });
                  const d = await r.json();
                  if (d?.ok) {
                    svcState.feedback = { count: d.count, average: d.average, latest: d.latest };
                    emit('bodka-services');
                  }
                } catch {}
                showRatingTrophyToast(stars, category);
              },
            },
            {
              type: 'action',
              label: 'ملخص التقييمات المحفوظة',
              value: summaryVal,
              icon: 'info',
              run: async () => {
                await refreshBodkaFeedback();
                const latest = svcState.feedback.latest;
                pushNotification({
                  title: 'ملخص تقييمات BODKA',
                  body: latest ? `${summaryVal} · آخر تقييم: ${latest.stars}/5 (${latest.category})` : summaryVal,
                  icon: 'star',
                  kind: 'system',
                  tone: 'rating',
                  badge: svcState.feedback.count ? `${svcState.feedback.average}★` : 'جديد',
                });
              },
            },
          ];
        },
      },
      {
        label: 'حالة خدمات BODKA',
        items: () => {
          const rows = svcState.services.length
            ? svcState.services.map((s) => ({
                type: 'action',
                label: s.name,
                value: s.online ? `متصل · ${s.latencyMs}ms ✓` : `غير متصل`,
                icon: s.online ? 'check' : 'info',
                run: async () => {
                  if (s.publicUrl) api.openExternal(s.publicUrl);
                },
              }))
            : [{ type: 'action', label: 'جاري فحص جميع الخدمات...', value: 'اضغط للتحديث', icon: 'refresh', run: async () => { await refreshBodkaServices({ notify: true }); } }];

          return [
            { type: 'header', label: `الخدمات الحية (${svcState.onlineCount}/${svcState.totalCount} متصلة)` },
            ...rows,
            {
              type: 'action',
              label: 'إعادة فحص جميع الخدمات الآن',
              value: svcState.loading ? 'جاري الفحص...' : 'فحص 6 خدمات مع إشعار PS5',
              icon: 'refresh',
              run: async () => { await refreshBodkaServices({ notify: true }); },
            },
            {
              type: 'action',
              label: 'فتح الموقع الرسمي BODKA',
              value: 'aboodksa.tail06bf2c.ts.net',
              icon: 'globe',
              run: async () => { api.openExternal('https://aboodksa.tail06bf2c.ts.net/'); },
            },
            {
              type: 'action',
              label: 'تحميل تطبيق أندرويد (APK)',
              value: 'أحدث نسخة متصلة بالمركز',
              icon: 'phone',
              run: async () => { api.openExternal('https://aboodksa.tail06bf2c.ts.net/queue-chat/android/download/latest.apk'); },
            },
            {
              type: 'action',
              label: 'الانضمام لسيرفر ديسكورد الرسمي',
              value: 'discord.gg/MDSMC8zAZC',
              icon: 'discord',
              run: async () => { api.openExternal('https://discord.gg/MDSMC8zAZC'); },
            },
          ];
        },
      },
      {
        label: 'حجز بلايستيشن 5 السحابي',
        items: () => [
          { type: 'header', label: 'خدمة البث السحابي المباشر (Ultra-Max v5.5 · 1080p60 · 20 Mbps)' },
          {
            type: 'info',
            label: 'حالة بلايستيشن 5 السحابي بالبي سي',
            value: 'متصل وجاهز — جودة قصوى 1080p60 (20 Mbps)',
          },
          {
            type: 'info',
            label: 'نظام الرصيد والتجديد التلقائي',
            value: '30 دقيقة مجانية تتجدد تلقائياً كل 5 ساعات + تفعيل أكواد BDK',
          },
          {
            type: 'action',
            label: 'فتح قراند 6 — سحابي (الحجز والتجديد والبث المباشر)',
            value: 'Ultra-Max v5.5 · Zero-Delay',
            icon: 'play',
            run: async () => { window.BodkaCloudPc?.open?.(); },
          },
          {
            type: 'note',
            label: 'يمكنك أيضاً تشغيل «قراند 6 — سحابي» مباشرة من الشاشة الرئيسية بجانب نسخة البي سي المحلية.',
          },
        ],
      },
    ],
  };
}

export function gtaGraphicsCategory() {
  return {
    id: 'gta-graphics',
    label: 'رسوميات قراند',
    icon: 'sliders',
    desc: 'تعديل يدوي كامل لرسوميات قراند وتوليد الفريمات والدقة',
    sections: [
      {
        label: 'الجودة الأساسية',
        items: () => [
          { type: 'header', label: 'مود واقعية 4K الفائق (BODKA 4K Ultra Realism)' },
          {
            type: 'toggle',
            label: 'تشغيل مود واقعية 4K الفائق',
            desc: 'يفعّل دقة 4K + DLSS 4 Transformer + Ray Reconstruction + إضاءة ومياه Ultra + ReShade 6.9.1 (iMMERSE + CAS + qUINT + Prod80 + شيدر BODKA). داخل اللعبة: F9 للتشغيل/الإطفاء الفوري و F11 لمقارنة نصف الشاشة.',
            get: () => !!svcState.realism4k?.enabled,
            set: async (next) => {
              if (next) {
                await loadHwProfile();
                const hw = hwGuard.profile;
                if (hw && (!hw.rtCapable || hw.vramGb < 8)) {
                  const pick = await choiceDialog({
                    badge: '⚠ تحذير توافق 4K',
                    title: 'جهازك أقل من الموصى به لمود واقعية 4K',
                    message:
                      `مود واقعية 4K يفعّل دقة 4K وتتبع الأشعة الكامل وجودة Ultra ويحتاج كرت RTX وذاكرة 8GB VRAM على الأقل.\n\n` +
                      `جهازك المكتشف تلقائياً:\n${hwGuard.summaryAr}\n\nهل تبي تشغّله على أي حال؟`,
                    buttons: [
                      { label: 'تشغيله على أي حال (على مسؤوليتي)', value: 'force', danger: true },
                      { label: 'إلغاء', value: 'cancel' },
                    ],
                    index: 1,
                    cancelValue: 'cancel',
                  });
                  if (pick !== 'force') return;
                }
              }
              try {
                const r = await fetch('/api/mods/realism4k', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ enabled: !!next }),
                }).then((x) => x.json());
                if (r?.ok) {
                  svcState.realism4k = r;
                  emit('bodka-services');
                  pushNotification({
                    title: next ? 'تم تشغيل مود واقعية 4K الفائق ✓' : 'تم إطفاء مود واقعية 4K',
                    body: next
                      ? 'شغّل قراند 6 — وداخل اللعبة اضغط F9 للتشغيل/الإطفاء الفوري أو F11 لمقارنة نصف الشاشة!'
                      : 'تم الرجوع لرسومياتك العادية وتنظيف ملفات ReShade تلقائياً.',
                    icon: 'sliders',
                    kind: 'system',
                  });
                }
              } catch {}
            },
          },
          { type: 'header', label: 'تخصيص الأداء والجودة يدوياً' },
          gfxSelect('preset', 'النمط العام للرسوميات', 'اختر التوازن بين أعلى أداء أو أعلى جودة بصرية', [
            { value: 'performance', label: 'أداء فائق (أعلى فريمات)' },
            { value: 'balanced', label: 'متوازن (موصى به)' },
            { value: 'high', label: 'عالي' },
            { value: 'ultra', label: 'سينمائي / Ultra' },
          ]),
          gfxSelect('resolution', 'الدقة الداخلية', 'دقة العرض داخل اللعبة', [
            { value: '720p', label: '720p (HD)' },
            { value: '1080p', label: '1080p (FHD)' },
            { value: '1440p', label: '1440p (2K)' },
            { value: '2160p', label: '2160p (4K)' },
          ]),
          gfxSelect('frameGen', 'توليد الفريمات', 'مضاعفة السلاسة تلقائياً حسب كرت الشاشة', [
            { value: 'auto', label: 'تلقائي (مفعّل دائماً)' },
            { value: '2x', label: 'توليد إطارات 2X' },
            { value: '3x', label: 'توليد إطارات 3X' },
          ]),
          gfxSelect('upscale', 'رفع الدقة (DLSS / FSR)', 'يرفع الفريمات مع الحفاظ على وضوح الصورة', [
            { value: 'performance', label: 'أداء (Performance)' },
            { value: 'balanced', label: 'متوازن (Balanced)' },
            { value: 'quality', label: 'جودة (Quality)' },
            { value: 'native', label: 'أصلي (Native)' },
          ]),
        ],
      },
      {
        label: 'تفاصيل الصورة',
        items: () => [
          gfxSelect('shadows', 'جودة الظلال', 'يؤثر على استهلاك الكرت بشكل متوسط إلى عالي', [
            { value: 'low', label: 'منخفض' },
            { value: 'medium', label: 'متوسط' },
            { value: 'high', label: 'عالي' },
            { value: 'ultra', label: 'فائق' },
          ]),
          gfxSelect('textures', 'جودة القوام (Textures)', 'يعتمد بشكل أساسي على ذاكرة كرت الشاشة VRAM', [
            { value: 'medium', label: 'متوسط (4GB VRAM)' },
            { value: 'high', label: 'عالي (8GB VRAM)' },
            { value: 'ultra', label: 'فائق (12GB+ VRAM)' },
          ]),
          gfxSelect('rayTracing', 'تتبع الأشعة (Ray Tracing)', 'إضاءة وانعكاسات واقعية — للكروت القوية فقط', [
            { value: 'off', label: 'إيقاف (أعلى أداء)' },
            { value: 'medium', label: 'متوسط' },
            { value: 'high', label: 'عالي' },
          ]),
          gfxSelect('fpsLimit', 'حد الإطارات (FPS Limit)', 'الحد الأقصى للفريمات لتقليل الحرارة والتقطيع', [
            { value: '60', label: '60 FPS' },
            { value: '120', label: '120 FPS' },
            { value: '144', label: '144 FPS' },
            { value: '165', label: '165 FPS' },
            { value: '240', label: '240 FPS' },
            { value: 'unlimited', label: 'غير محدود' },
          ]),
          gfxToggle('vsync', 'المزامنة العمودية (VSync)', 'منع تمزق الصورة (قد يزيد التأخير قليلاً)'),
          gfxToggle('precompileShaders', 'تجهيز الشيدرات المسبق', 'يقلل التقطيع المفاجئ داخل عالم اللعبة'),
          {
            type: 'action',
            label: 'تحديد مجلد لعبة قراند 6',
            value: svcState.hw?.gameDir || 'اختيار مجلد game_scarlett_master.exe',
            icon: 'folder',
            run: async () => {
              if (window.chrome?.webview?.postMessage) {
                window.chrome.webview.postMessage({ action: 'pick-gta-folder' });
              } else {
                const d = await fetch('/api/gta/path').then(r => r.json()).catch(() => null);
                pushNotification({
                  title: 'مسار لعبة قراند 6',
                  body: d?.gameDir || 'غير محدد — افتح التطبيق المكتبي لتحديد المجلد',
                  icon: 'folder',
                  kind: 'system',
                });
              }
            },
          },
          {
            type: 'action',
            label: 'فتح مجلد لعبة قراند 6',
            value: 'فتح في مستكشف Windows',
            icon: 'external',
            run: async () => { openBodkaFolder('game'); },
          },
        ],
      },
    ],
  };
}

export function pcTuningCategory() {
  return {
    id: 'pc-tuning',
    label: 'ضبط بي سي',
    icon: 'system',
    desc: 'استبيان ذكي لضبط إعدادات جهازك وقراند تلقائياً بأسلوب PS5',
    sections: [
      {
        label: 'مواصفات جهازك',
        items: () => [
          { type: 'header', label: 'الكشف التلقائي لجهازك' },
          {
            type: 'info',
            label: 'الجهاز المكتشف تلقائياً',
            value: hwGuard.profile
              ? `${String(hwGuard.profile.gpuName || '').replace(/^NVIDIA GeForce\s+/i, '')} (${hwGuard.profile.vramGb}GB) · ${Math.round(hwGuard.profile.ramGb)}GB RAM · ${hwGuard.profile.storageType || 'SSD'}`
              : (hwGuard.summaryAr || (hwGuard.loading ? 'جاري فحص الجهاز...' : 'اضغط «كشف الجهاز تلقائياً»')),
          },
          {
            type: 'action',
            label: 'كشف الجهاز تلقائياً وتعبئة الاستبيان',
            value: hwGuard.profile ? `${hwGuard.profile.gpuName} · ${hwGuard.profile.ramGb}GB RAM` : 'فحص كرت الشاشة والرام والتخزين',
            icon: 'refresh',
            run: async () => {
              await loadHwProfile(true);
              if (hwGuard.survey) await savePc({ ...hwGuard.survey });
              pushNotification({ title: 'تم كشف جهازك تلقائياً ✓', body: hwGuard.summaryAr || 'جاهز', icon: 'system', kind: 'system' });
            },
          },
          { type: 'header', label: 'جاوب على الاستبيان لضبط أفضل إعدادات لقراند' },
          pcSelect('gpuTier', '1. فئة كرت الشاشة', 'حدد قوة كرت الشاشة في جهازك', [
            { value: 'entry', label: 'اقتصادي / ضعيف (GTX 1050-1660 / RTX 2050-3050)' },
            { value: 'mid', label: 'متوسط قوي (RTX 3060-4070 / RX 6600-7700)' },
            { value: 'high', label: 'قوي جداً (RTX 4080 / 4090 / 5080 / 5090)' },
          ]),
          pcSelect('vram', '2. حجم ذاكرة الكرت (VRAM)', 'مهم جداً لاختيار القوام والدقة المناسبة', [
            { value: '4gb', label: '4GB - 6GB' },
            { value: '8gb', label: '8GB' },
            { value: '12gb', label: '12GB' },
            { value: '16gb', label: '16GB أو أعلى' },
          ]),
          pcSelect('ram', '3. الذاكرة العشوائية (RAM)', 'حجم الرام المثبت في جهازك', [
            { value: '8gb', label: '8GB' },
            { value: '16gb', label: '16GB' },
            { value: '32gb', label: '32GB أو أعلى' },
          ]),
          pcSelect('storage', '4. نوع التخزين المثبت عليه قراند', 'يؤثر على سرعة التحميل والشيدرات', [
            { value: 'hdd', label: 'HDD تقليدي' },
            { value: 'ssd', label: 'SATA SSD' },
            { value: 'nvme', label: 'NVMe M.2 سريع' },
          ]),
        ],
      },
      {
        label: 'الهدف والتطبيق',
        items: () => [
          pcSelect('goal', '5. وش تفضّل أكثر؟', 'أولوية الضبط التلقائي لقراند', [
            { value: 'fps', label: 'أعلى فريمات وسلاسة ممكنة' },
            { value: 'smooth', label: 'توازن مثالي بين الجودة والفريمات' },
            { value: 'quality', label: 'أعلى جودة وواقعية ممكنة' },
          ]),
          {
            type: 'toggle',
            label: 'تخفيف برامج الخلفية عند التشغيل',
            desc: 'يعطي أولوية كاملة لمحرك قراند والذاكرة',
            get: () => !!getPc().closeBgApps,
            set: async (v) => { await savePc({ closeBgApps: v }); },
          },
          {
            type: 'action',
            label: 'تطبيق الضبط التلقائي وحفظه الآن',
            value: 'حساب وحفظ أفضل إعدادات لجهازك',
            run: async () => {
              await loadHwProfile();
              const optimal = hwGuard.recommended || computeOptimalGfx(getPc());
              await saveGfx(optimal);
              pushNotification({
                title: `تم ضبط بي سي — ${toneMeta().okSuffix}`,
                body: `النمط: ${optimal.preset.toUpperCase()} · الدقة: ${optimal.resolution} · الفريمات: ${optimal.frameGen}`,
                icon: 'check',
                kind: 'system',
              });
            },
          },
          { type: 'header', label: 'فحص مواصفات الجهاز والأداء الحي' },
          {
            type: 'info',
            label: 'ملخص العتاد الحالي',
            value: svcState.hw?.summary || 'اضغط تحديث للقراءة الحية',
          },
          {
            type: 'info',
            label: 'المعالج والنظام',
            value: svcState.hw ? `${svcState.hw.cpuModel} · ${svcState.hw.cpuCores} أنوية` : '—',
          },
          {
            type: 'info',
            label: 'حجم المودات / التخزينة / النسخ الاحتياطية',
            value: svcState.hw ? `${svcState.hw.modsSizeMb} MB · ${svcState.hw.savesSizeMb} MB · ${svcState.hw.backupsSizeMb} MB` : '—',
          },
          {
            type: 'action',
            label: 'إعادة فحص الجهاز الحي',
            value: 'تحديث قراءة الرام والمساحة والمحرك',
            icon: 'refresh',
            run: async () => {
              await refreshBodkaExtras();
              pushNotification({
                title: 'تم تحديث تقرير الجهاز',
                body: svcState.hw?.summary || 'جاهز',
                icon: 'system',
                kind: 'system',
              });
            },
          },
        ],
      },
    ],
  };
}

export function gtaMaintenanceCategory() {
  return {
    id: 'gta-maintenance',
    label: 'صيانة قراند وأدوات الحماية',
    icon: 'settings',
    desc: 'حفظ التخزينة، الإصلاح التلقائي، التراجع للمستقر، المودات، تقارير الأعطال، والتصدير',
    sections: [
      {
        label: 'التخزينة والاسترداد',
        items: () => [
          { type: 'header', label: 'حفظ واستعادة تخزينتك بأمان' },
          {
            type: 'action',
            label: 'احفظ تخزينتي (نسخة احتياطية)',
            value: svcState.latestBackup ? `آخر نسخة: ${svcState.latestBackup.name}` : 'لم تُحفظ نسخة بعد',
            icon: 'download',
            run: async () => {
              const d = await fetch('/api/gta/backup-save', { method: 'POST' }).then(r => r.json()).catch(() => null);
              if (d?.ok) {
                await refreshBodkaExtras();
                pushNotification({
                  title: 'تم حفظ تخزينتك بنجاح ✓',
                  body: `${d.backup.name} (${d.backup.fileCount} ملف)`,
                  icon: 'check',
                  kind: 'system',
                });
              } else {
                pushNotification({ error: true, title: 'تعذر حفظ التخزينة', body: d?.error || 'تأكد من تشغيل قراند مرة واحدة على الأقل', icon: 'info', kind: 'system' });
              }
            },
          },
          {
            type: 'action',
            label: 'استعادة آخر نسخة احتياطية',
            value: svcState.backupsCount ? `${svcState.backupsCount} نسخة محفوظة` : 'لا توجد نسخ',
            icon: 'refresh',
            run: async () => {
              const d = await fetch('/api/gta/restore-save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).catch(() => null);
              if (d?.ok) {
                pushNotification({ title: 'تمت استعادة التخزينة ✓', body: `من ${d.restoredFrom} (${d.fileCount} ملف) — حُفظت نسخة أمان تلقائياً`, icon: 'check', kind: 'system' });
              } else {
                pushNotification({ error: true, title: 'لا توجد نسخة للاستعادة', body: d?.error || 'احفظ تخزينتك أولاً', icon: 'info', kind: 'system' });
              }
            },
          },
          {
            type: 'action',
            label: 'فتح مجلد النسخ الاحتياطية',
            value: 'Backups',
            icon: 'folder',
            run: async () => { openBodkaFolder('backups'); },
          },
          {
            type: 'action',
            label: 'تراجع للمستقر (إعادة ضبط آمنة)',
            value: '1080p متوازن + إيقاف كل المودات',
            icon: 'refresh',
            run: async () => {
              const d = await fetch('/api/gta/rollback-stable', { method: 'POST' }).then(r => r.json()).catch(() => null);
              if (d?.ok) {
                await setSetting('bodkaGfx', d.config.graphics);
                await setSetting('bodkaPc', d.config.pc);
                pushNotification({ title: 'تم التراجع للوضع المستقر ✓', body: 'رسوميات متوازنة آمنة + إيقاف جميع المودات (0 مفعّل)', icon: 'check', kind: 'system' });
              }
            },
          },
        ],
      },
      {
        label: 'الفحص والإصلاح والمودات',
        items: () => [
          { type: 'header', label: 'فحص وإصلاح بيئة قراند وإدارة المودات' },
          {
            type: 'action',
            label: 'إصلاح تلقائي لبيئة قراند',
            value: 'المجلدات · الإنجازات · حالة المودات · المؤقتات',
            icon: 'settings',
            run: async () => {
              const d = await fetch('/api/gta/auto-repair', { method: 'POST' }).then(r => r.json()).catch(() => null);
              if (d?.ok) {
                await refreshBodkaExtras();
                pushNotification({ title: d.repairedCount ? `تم إصلاح ${d.repairedCount} عنصر ✓` : 'بيئة قراند سليمة 100% ✓', body: d.summary, icon: 'check', kind: 'system' });
              }
            },
          },
          {
            type: 'action',
            label: 'إدارة المودات (أسلوب PS5)',
            value: 'جميع المودات مطفأة افتراضياً',
            icon: 'grid',
            run: async () => { window.BodkaModsModal?.open(); },
          },
          {
            type: 'action',
            label: 'فحص سلامة المودات',
            value: 'تحقق من تعارض DLL/ASI',
            icon: 'info',
            run: async () => {
              const d = await fetch('/api/mods/health').then(r => r.json()).catch(() => null);
              if (d?.ok) {
                pushNotification({
                  title: d.safe ? 'فحص المودات: سليم 100% ✓' : 'تنبيه سلامة المودات',
                  body: d.warnings?.length ? d.warnings.join(' · ') : `${d.enabledCount}/${d.totalCount} مفعّل بدون تعارضات`,
                  icon: d.safe ? 'check' : 'info',
                  kind: 'system',
                });
              }
            },
          },
          {
            type: 'action',
            label: 'فتح مجلد المودات',
            value: 'Overdrive\\mods',
            icon: 'folder',
            run: async () => { openBodkaFolder('mods'); },
          },
        ],
      },
      {
        label: 'الأعطال والسجلات والتقارير',
        items: () => [
          { type: 'header', label: 'تشخيص الأعطال وإرسال التقارير للمطور' },
          {
            type: 'action',
            label: 'أرسل تقرير الأعطال للمطور',
            value: 'حفظ التقرير ونسخه وإرساله للخادم',
            icon: 'external',
            run: async () => {
              const d = await fetch('/api/diagnostics/report', { method: 'POST' }).then(r => r.json()).catch(() => null);
              if (d?.ok) {
                await copyBodkaText(d.text, d.forwarded ? 'تم إرسال ونسخ التقرير ✓' : `تم حفظ التقرير ${d.reportId} ✓`);
              }
            },
          },
          {
            type: 'action',
            label: 'نسخ تقرير التشخيص الكامل',
            value: svcState.hw?.sessionDiagId || svcState.tickets?.sessionDiagId || 'جاهز للنسخ',
            icon: 'info',
            run: async () => {
              const d = await fetch('/api/diagnostics/report').then(r => r.json()).catch(() => null);
              if (d?.ok) await copyBodkaText(d.text, 'تم نسخ تقرير التشخيص ✓');
            },
          },
          {
            type: 'action',
            label: 'فتح سجل آخر تشغيل (Log)',
            value: 'gta-last-launch.log',
            icon: 'external',
            run: async () => {
              if (window.chrome?.webview?.postMessage) {
                window.chrome.webview.postMessage({ action: 'open-log' });
              } else {
                const e = await fetch('/api/gta/last-error').then(r => r.json()).catch(() => null);
                pushNotification({ title: e?.code || 'CE-108255-1', body: e?.detail || 'لا يوجد خطأ مسجّل', icon: 'info', kind: 'system' });
              }
            },
          },
          {
            type: 'action',
            label: 'فتح مجلد التقارير والسجلات',
            value: 'Reports',
            icon: 'folder',
            run: async () => { openBodkaFolder('reports'); },
          },
        ],
      },
      {
        label: 'التصدير والانشرات (208 GB)',
        items: () => {
          const ex = svcState.exportCheck;
          const stText = ex ? (ex.ready ? `جاهز للتصدير · ${ex.requiredFiles.length}/${ex.requiredFiles.length} ملفات أساسية ✓` : `ينقص ${ex.missingFiles.length} ملف`) : 'اضغط للفحص';
          return [
            { type: 'header', label: 'تصدير ومتطلبات تشغيل قراند على لانشر ثاني مع أنترو BODKA' },
            {
              type: 'info',
              label: 'حالة متطلبات الملفات الأساسية',
              value: stText,
            },
            {
              type: 'info',
              label: 'عرض بداية BODKA',
              value: 'مفعّل (4 ثوانٍ) قبل بدء قراند',
            },
            {
              type: 'action',
              label: 'فحص ملفات اللعبة المطلوبة للانشر ثاني',
              value: 'تحقق دون تعديل الملفات الأصلية',
              icon: 'search',
              run: async () => {
                const d = await fetch('/api/gta/export-check').then(r => r.json()).catch(() => null);
                if (d?.ok) {
                  svcState.exportCheck = d;
                  emit('bodka-services');
                  pushNotification({
                    title: d.ready ? 'ملفات اللعبة مكتملة للتصدير ✓' : 'تنبيه: توجد ملفات ناقصة',
                    body: d.ready ? 'جميع الملفات الخمسة الأساسية موجودة وجاهزة مع أنترو BODKA (4 ثوانٍ)' : `ينقص: ${d.missingFiles.join(', ')}`,
                    icon: d.ready ? 'check' : 'info',
                    kind: 'system',
                  });
                }
              },
            },
            {
              type: 'action',
              label: 'إنشاء ملف إعداد التصدير (Manifest)',
              value: 'bodka-gta-launcher-manifest.json',
              icon: 'download',
              run: async () => {
                const d = await fetch('/api/gta/export-manifest', { method: 'POST' }).then(r => r.json()).catch(() => null);
                if (d?.ok) {
                  svcState.exportCheck = d;
                  emit('bodka-services');
                  pushNotification({ title: 'تم إنشاء ملف التصدير ✓', body: d.manifestPath || 'جاهز داخل مجلد Exports', icon: 'check', kind: 'system' });
                }
              },
            },
            {
              type: 'action',
              label: 'فتح مجلد التصدير',
              value: 'Exports',
              icon: 'folder',
              run: async () => { openBodkaFolder('exports'); },
            },
          ];
        },
      },
    ],
  };
}

export function bodkaHubCategory() {
  return {
    id: 'bodka-hub',
    label: 'حساب BODKA والدعم والأدوات',
    icon: 'fUsers',
    desc: 'الحساب وكود الجلسة، شخصية بودكا، الدعم الفني، وربط تطبيق الجوال والجيروسكوب',
    sections: [
      {
        label: 'الحساب والتفعيل',
        items: () => {
          const ac = svcState.account;
          const rf = svcState.referral;
          const accText = ac?.authenticated
            ? `${ac.onlineId || ac.googleName}${ac.guest ? ' (ضيف مؤقت)' : ac.serverVerified ? ' · موثّق ✓' : ' · حساب محلي'}`
            : 'غير مسجل الدخول';
          const items = [
            { type: 'header', label: 'حساب BODKA × PlayStation 5' },
            { type: 'info', label: 'حالة الحساب الحالي', value: accText },
            {
              type: 'action',
              label: 'فتح معالج إضافة مستخدم / Google',
              value: 'تسجيل الدخول أو إنشاء حساب',
              icon: 'user',
              run: async () => { window.BodkaPs5Auth?.open?.(); },
            },
            {
              type: 'action',
              label: 'ربط حساب Discord (للتحقق بالخاص)',
              value: 'استلام رمز التحقق في خاص ديسكورد أو الإيميل عند الدخول',
              icon: 'discord',
              run: async () => { window.BodkaCloudPc?.openDiscordLinkDialog?.(); },
            },
            {
              type: 'action',
              label: 'تفعيل الرمز (Redeem Code)',
              value: 'إدخال رمز جلسة أو باقة في حسابك',
              icon: 'star',
              run: async () => {
                if (window.BodkaCloudPc?.openRedeemDialog) {
                  window.BodkaCloudPc.openRedeemDialog();
                  return;
                }
              },
            },
            {
              type: 'action',
              label: 'الشروط وسياسة الاستخدام العادل ونظام الطابور',
              value: 'ضوابط الـ 30 دقيقة · مهلة 3 دقائق · منع التلاعب',
              icon: 'info',
              run: async () => { window.BodkaCloudPc?.openPolicyDialog?.(); },
            },
          ];

          // Friend Referral Offer: ONLY appears after user has registered AND played, and disappears automatically at 5/5!
          if (rf?.offerVisible && rf?.code) {
            items.push(
              { type: 'header', label: `عرض دعوة الأصدقاء (+${rf.bonusMinutesPerFriend || 15} دقيقة مجانية لك ولصديقك)` },
              {
                type: 'action',
                label: `كود الدعوة الخاص بك (${rf.usedCount}/${rf.maxUses} مستخدم)`,
                value: `${rf.code} · اضغط للنسخ`,
                icon: 'starFill',
                run: async () => {
                  await copyBodkaText(rf.code, `تم نسخ كود الدعوة (${rf.code}) ✓`);
                },
              },
              {
                type: 'note',
                label: `أرسل الكود لأخوياك الجدد عند تحميل التطبيق والتسجيل لأول مرة ليحصل كل واحد منكم على +15 دقيقة مجانية (الحد الأقصى 5 أصدقاء، متبقي ${rf.remainingUses} وبعدها يختفي العرض تلقائياً).`,
              }
            );
          }

          return items;
        },
      },
      {
        label: 'شخصية وأسلوب بودكا',
        items: () => [
          { type: 'header', label: 'اختر أسلوب رسائل وإشعارات BODKA' },
          {
            type: 'choice',
            label: 'نبرة وأسلوب النصوص',
            desc: 'غيّر لهجة الترحيب والإشعارات فوراً',
            options: [
              { value: 'fella', label: 'سعودي فلة (الافتراضي)' },
              { value: 'calm', label: 'سعودي هادي' },
              { value: 'formal', label: 'رسمي (عربية فصحى)' },
            ],
            get: () => getBodkaTone(),
            set: async (v) => {
              await setSetting('bodkaTone', v);
              const m = TONE_MESSAGES[v] || TONE_MESSAGES.fella;
              pushNotification({ title: m.greetTitle, body: m.greetBody, icon: 'starFill', kind: 'system' });
            },
          },
          {
            type: 'action',
            label: 'معاينة رسالة الترحيب بالأسلوب الحالي',
            value: toneMeta().label,
            icon: 'star',
            run: async () => {
              const m = toneMeta();
              pushNotification({ title: m.greetTitle, body: m.greetBody, icon: 'starFill', kind: 'system' });
            },
          },
        ],
      },
      {
        label: 'الدعم الفني والبلاغات',
        items: () => {
          const tk = svcState.tickets;
          const diagId = tk.sessionDiagId || svcState.hw?.sessionDiagId || '—';
          return [
            { type: 'header', label: 'تذاكر الدعم الفني ومعرّف تشخيص الجلسة' },
            { type: 'info', label: 'معرّف تشخيص الجلسة', value: diagId },
            {
              type: 'choice',
              label: 'قسم البلاغ',
              desc: 'اختر نوع المشكلة قبل الإرسال',
              options: [
                { value: 'مشكلة تشغيل أو كراش', label: 'مشكلة تشغيل أو كراش' },
                { value: 'بطء أو تقطيع فريمات', label: 'بطء أو تقطيع فريمات' },
                { value: 'تحديث أو تحميل ملفات', label: 'تحديث أو تحميل ملفات' },
                { value: 'استفسار حساب أو اقتراح', label: 'استفسار حساب أو اقتراح' },
              ],
              get: () => svcState.ticketCategory,
              set: async (v) => { svcState.ticketCategory = String(v); emit('bodka-services'); },
            },
            {
              type: 'action',
              label: 'إرسال بلاغ دعم فني جديد',
              value: 'حفظ التذكرة + نسخها للديسكورد',
              icon: 'external',
              run: async () => {
                const msg = window.prompt('اكتب وصفاً مختصراً للمشكلة:', '');
                if (msg === null) return;
                const d = await fetch('/api/support/ticket', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ category: svcState.ticketCategory, message: msg || 'طلب مساعدة من الواجهة' }),
                }).then(r => r.json()).catch(() => null);
                if (d?.ok) {
                  await refreshBodkaExtras();
                  await copyBodkaText(d.clipboardText, `تم حفظ التذكرة ${d.ticket.id} ونسخها ✓`);
                }
              },
            },
            {
              type: 'action',
              label: 'متابعة آخر بلاغ محفوظ',
              value: tk.latest ? `${tk.latest.id} · ${tk.latest.status}` : 'لا توجد بلاغات بعد',
              icon: 'info',
              run: async () => {
                await refreshBodkaExtras();
                const l = svcState.tickets.latest;
                pushNotification({
                  title: l ? `آخر بلاغ: ${l.id}` : 'لا توجد بلاغات محفوظة',
                  body: l ? `${l.category} — ${l.status}` : 'يمكنك إرسال بلاغ جديد من الزر أعلاه',
                  icon: 'info',
                  kind: 'system',
                });
              },
            },
            {
              type: 'action',
              label: 'نسخ معرّف الجلسة',
              value: diagId,
              icon: 'check',
              run: async () => { await copyBodkaText(diagId, 'تم نسخ معرّف الجلسة ✓'); },
            },
          ];
        },
      },
      {
        label: 'الجوال والتلسكوب والجيروسكوب',
        items: () => {
          const hub = (svcState.services || []).find(s => s.id === 'androidHub');
          return [
            { type: 'header', label: 'تطبيق الجوال: الجيروسكوب + العرض الحي + أزرار الأنوار' },
            {
              type: 'info',
              label: 'حالة خادم ربط الجوال',
              value: hub ? (hub.online ? `متصل · ${hub.latencyMs}ms ✓` : 'غير متصل') : 'جاري الفحص...',
            },
            {
              type: 'note',
              label: 'من داخل تطبيق أندرويد BODKA يمكنك تفعيل زر الجيروسكوب الحقيقي ووضع العرض الحي بجودة وفريمات كاملة، بالإضافة لأزرار العالي والفليشر يمين ويسار.',
            },
            {
              type: 'action',
              label: 'تحميل تطبيق أندرويد الرسمي (APK)',
              value: 'أحدث نسخة متصلة بالمركز',
              icon: 'phone',
              run: async () => { api.openExternal('https://aboodksa.tail06bf2c.ts.net/queue-chat/android/download/latest.apk'); },
            },
            {
              type: 'action',
              label: 'فتح مجلد بيانات BODKA × PS5',
              value: 'PS5Edition',
              icon: 'folder',
              run: async () => { openBodkaFolder('data'); },
            },
          ];
        },
      },
    ],
  };
}

// =====================================================================
// Pure PlayStation 5 Settings Integration — NO custom root categories!
// Every BODKA feature is cleanly distributed inside official PS5 menus.
// =====================================================================

export function bodkaNetworkCategory() {
  const svc = bodkaServicesCategory();
  return {
    id: 'network',
    label: 'Network',
    icon: 'wifi',
    desc: 'حالة الاتصال والخدمات الحية وخادم الحجز السحابي',
    onEnter: () => refreshBodkaServices({ notify: false }),
    sections: [
      svc.sections.find((s) => s.label === 'حالة خدمات BODKA'),
      svc.sections.find((s) => s.label === 'حجز بلايستيشن 5 السحابي'),
    ].filter(Boolean),
  };
}

export function bodkaSavedDataCategory() {
  const maint = gtaMaintenanceCategory();
  return {
    id: 'saved-data',
    label: 'Saved Data and Game/App Settings',
    icon: 'fLibrary',
    desc: 'التخزينة الاحتياطية، المودات، وإدارة تحديثات كل تطبيق بشكل منفصل',
    onEnter: () => refreshBodkaExtras(),
    sections: [
      {
        label: 'تحديثات التطبيقات المنفصلة',
        items: () => {
          const apps = svcState.appUpdates.length
            ? svcState.appUpdates
            : [{ appId: 'bodka-gta-native', appName: 'قراند 6 — BODKA', installedVersion: '1.0.2', latestVersion: '1.0.2', sizeLabel: '2.4 GB', updateAvailable: false }];
          const rows = apps.map((a) => ({
            type: 'action',
            icon: a.updateAvailable ? 'download' : 'check',
            label: a.appName,
            value: a.updateAvailable ? `يتوفر تحديث v${a.latestVersion} (${a.sizeLabel})` : `محدّث · v${a.installedVersion}`,
            run: async () => {
              await window.BodkaUpdateDialog?.checkAndShow(a.appId, { notifyIfLatest: true });
            },
          }));
          return [
            { type: 'header', label: 'التحكم بتحديث كل تطبيق بشكل منفصل (PS5)' },
            ...rows,
            {
              type: 'action',
              icon: 'refresh',
              label: 'فحص تحديثات جميع التطبيقات الآن',
              value: 'التحقق من خادم توزيع BODKA الرسمي',
              run: async () => {
                const d = await fetch('/api/app-updates/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(r => r.json()).catch(() => null);
                if (d?.ok) {
                  svcState.appUpdates = d.apps || [];
                  emit('bodka-services');
                  pushNotification({
                    title: d.updatesCount ? `توجد ${d.updatesCount} تحديثات تطبيقات` : 'جميع التطبيقات محدّثة',
                    body: d.updatesCount ? 'اضغط على التطبيق لبدء التحديث أو التشغيل دونه' : 'لا توجد ملفات تحديث معلّقة حالياً',
                    icon: d.updatesCount ? 'download' : 'check',
                    kind: 'downloads',
                    tone: 'update',
                    badge: d.updatesCount ? `${d.updatesCount} تحديث` : 'محدّث',
                  });
                }
              },
            },
            {
              type: 'action',
              icon: 'download',
              label: 'معاينة وتفعيل تحديث اختياري لقراند 6',
              value: 'إظهار شعار «يتوفر ملف تحديث.» عند التشغيل',
              run: async () => {
                const cur = svcState.appUpdates.find(a => a.appId === 'bodka-gta-native');
                const nextAvail = !cur?.updateAvailable;
                const d = await fetch('/api/app-updates/set', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    appId: 'bodka-gta-native',
                    appName: 'قراند 6 — BODKA',
                    installedVersion: cur?.installedVersion || '1.0.2',
                    latestVersion: nextAvail ? '1.0.3' : (cur?.installedVersion || '1.0.2'),
                    sizeLabel: '2.4 GB',
                    notes: 'تحسين استقرار الذاكرة وتوليد الفريمات وتحديث ملفات الإقلاع.',
                    updateAvailable: nextAvail,
                  }),
                }).then(r => r.json()).catch(() => null);
                if (d?.ok) {
                  await refreshBodkaExtras();
                  if (nextAvail) {
                    window.BodkaUpdateDialog?.show({
                      appId: d.app.appId,
                      appName: d.app.appName,
                      installedVersion: d.app.installedVersion,
                      latestVersion: d.app.latestVersion,
                      sizeLabel: d.app.sizeLabel,
                      notes: d.app.notes,
                      onStartWithoutUpdating: () => window.api?.launchGame?.('bodka-gta-native'),
                    });
                  } else {
                    pushNotification({ title: 'تم إلغاء علامة التحديث لقراند 6', body: 'سيشتغل التطبيق مباشرة الآن', icon: 'check', kind: 'downloads' });
                  }
                }
              },
            },
          ];
        },
      },
      maint.sections.find((s) => s.label === 'التخزينة والاسترداد'),
      maint.sections.find((s) => s.label === 'الفحص والإصلاح والمودات'),
    ].filter(Boolean),
  };
}

export function bodkaGfxSections() {
  return gtaGraphicsCategory().sections.map((s) =>
    s.label === 'تفاصيل الصورة'
      ? { ...s, items: () => s.items().filter((it) => !it.label?.includes('مجلد لعبة قراند 6')) }
      : s
  );
}

export function bodkaStorageSections() {
  const maint = gtaMaintenanceCategory();
  const exportSec = maint.sections.find((s) => s.label === 'التصدير والانشرات (208 GB)');
  const pathItems = () => {
    const gp = svcState.gtaPathInfo || {};
    const curDir = gp.gameDir || svcState.hw?.gameDir || '';
    const curExe = gp.gameExe || (curDir ? `${curDir}\\game_scarlett_master.exe` : '');
    return [
      { type: 'header', label: 'موقع ملفات قراند 6 (208.4 GB) وأنترو BODKA المدمج' },
      {
        type: 'info',
        label: 'المسار المكتشف حالياً',
        value: curDir || 'غير مكتشف — حدّد المسار أو ابدأ تنزيل 208.4 GB من الرئيسية',
      },
      {
        type: 'info',
        label: 'أنترو BODKA المحمي داخل الملفات',
        value: gp.introLocked ? 'مدمج ومقفل مع رابط ديسكورد الرسمي (discord.gg/MDSMC8zAZC) ✓' : 'يتم دمجه تلقائياً عند ربط المسار',
      },
      {
        type: 'action',
        label: 'تحديد مجلد لعبة قراند 6 (إذا كانت محمّلة عندك)',
        value: curDir || 'اختيار مجلد game_scarlett_master.exe',
        icon: 'folder',
        run: async () => {
          if (window.chrome?.webview?.postMessage) {
            window.chrome.webview.postMessage({ action: 'pick-gta-folder' });
          } else {
            window.BodkaCloudPc?.openGtaPathDialog?.();
          }
        },
      },
      {
        type: 'action',
        label: 'إدخال أو تعديل مسار قراند 6 يدوياً / استخراج المسار للانشر آخر',
        value: curExe || 'فتح نافذة المسار وأنترو BODKA',
        icon: 'search',
        run: async () => {
          if (window.BodkaCloudPc?.openGtaPathDialog) {
            window.BodkaCloudPc.openGtaPathDialog();
          } else if (curExe) {
            await copyBodkaText(curExe, 'تم نسخ مسار ملف تشغيل قراند 6 ✓');
          }
        },
      },
      {
        type: 'action',
        label: 'نسخ مسار قراند 6 الكامل (للانشرات الخارجية)',
        value: curExe ? 'نسخ المسار مع حماية أنترو BODKA' : 'حدّد المسار أولاً',
        icon: 'check',
        run: async () => {
          const d = await fetch('/api/gta/path').then(r => r.json()).catch(() => null);
          if (d?.gameExe) {
            svcState.gtaPathInfo = d;
            emit('bodka-services');
            await copyBodkaText(d.gameExe, 'تم نسخ مسار قراند 6 (محمي بأنترو BODKA) ✓');
          } else {
            pushNotification({ error: true, title: 'المسار غير محدد بعد', body: 'حدّد مجلد قراند 6 أو نزّل الحزمة الكاملة (208.4 GB)', icon: 'info', kind: 'system' });
          }
        },
      },
      {
        type: 'action',
        label: 'فتح مجلد لعبة قراند 6 في Windows',
        value: 'Explorer',
        icon: 'external',
        run: async () => { openBodkaFolder('game'); },
      },
    ];
  };
  return [
    { label: 'مجلد لعبة قراند 6', items: pathItems },
    ...(exportSec ? [exportSec] : []),
  ];
}

export function bodkaSystemSections() {
  const svc = bodkaServicesCategory();
  const pc = pcTuningCategory();
  const maint = gtaMaintenanceCategory();
  return [
    {
      label: 'تحديثات النظام ومعلوماته',
      items: () => {
        const up = svcState.updateInfo;
        const statusVal = up
          ? (up.updateAvailable ? `يتوفر تحديث v${up.latestVersion}` : `محدّث · v${up.currentVersion} (${up.packageCount || 0} حزمة)`)
          : 'v10.0.1';
        return [
          { type: 'header', label: 'معلومات نظام BODKA × PlayStation 5' },
          { type: 'info', label: 'اسم النظام', value: 'BODKA × PlayStation 5 Edition' },
          { type: 'info', label: 'إصدار برنامج النظام', value: statusVal },
          { type: 'info', label: 'معرّف تشخيص الجلسة', value: svcState.hw?.sessionDiagId || svcState.tickets?.sessionDiagId || '—' },
          {
            type: 'action',
            label: 'فحص تحديثات النظام الآن',
            value: 'التحقق من خادم التوزيع الرسمي',
            icon: 'refresh',
            run: async () => { await refreshBodkaUpdates({ notify: true }); },
          },
          {
            type: 'action',
            label: 'تحميل آخر نسخة رسمية (PC)',
            value: 'BODKA-Setup.exe',
            icon: 'external',
            run: async () => { api.openExternal('https://aboodksa.tail06bf2c.ts.net/download'); },
          },
        ];
      },
    },
    ...pc.sections,
    maint.sections.find((s) => s.label === 'الأعطال والسجلات والتقارير'),
    svc.sections.find((s) => s.label === 'التقييم والجوائز'),
  ].filter(Boolean);
}

export function bodkaAccountSections() {
  const hub = bodkaHubCategory();
  return [
    hub.sections.find((s) => s.label === 'الحساب والتفعيل'),
    hub.sections.find((s) => s.label === 'شخصية وأسلوب بودكا'),
    hub.sections.find((s) => s.label === 'الدعم الفني والبلاغات'),
  ].filter(Boolean);
}

export function bodkaAccessoriesSections() {
  const hub = bodkaHubCategory();
  return [hub.sections.find((s) => s.label === 'الجوال والتلسكوب والجيروسكوب')].filter(Boolean);
}

export function bodkaNotifPreviewSection() {
  return {
    label: 'معاينة إشعارات PS5',
    items: () => [
      { type: 'header', label: 'معاينة التنبيهات والنوافذ الأصلية بأسلوب PS5' },
      {
        type: 'action',
        label: 'معاينة شعار «تحديث جديد» (PS5)',
        value: 'إشعار وصوت PS5 الأصلي',
        icon: 'download',
        run: async () => { showUpdatePreviewToast(); },
      },
      {
        type: 'action',
        label: 'معاينة نافذة «يتوفر ملف تحديث.» (PS5)',
        value: 'تشغيل دون تحديث / تحديث',
        icon: 'download',
        run: async () => {
          window.BodkaUpdateDialog?.show({
            appId: 'bodka-gta-native',
            appName: 'قراند 6 — BODKA',
            installedVersion: '1.0.2',
            latestVersion: '1.0.3',
            sizeLabel: '2.4 GB',
            notes: 'تحسينات استقرار الذاكرة وتوليد الفريمات وتحديثات الأداء.',
            onStartWithoutUpdating: () => {},
          });
        },
      },
      {
        type: 'action',
        label: 'معاينة شعار «كأس بلاتيني» (PS5)',
        value: 'إشعار وصوت الكأس الحقيقي',
        icon: 'trophy',
        run: async () => { showRatingTrophyToast(5, 'إنجاز نظام BODKA × PS5'); },
      },
      {
        type: 'action',
        label: 'معاينة شاشة «حدث خطأ.» (PS5)',
        value: 'CE-108255-1 · مع زر الحل بضغطة',
        icon: 'info',
        run: async () => {
          if (window.BodkaDiagnosedError?.show) {
            window.BodkaDiagnosedError.show({
              code: 'CE-108255-1 (DXGI-0x887A0005)',
              titleAr: 'الرسوميات أعلى من قدرة جهازك',
              reasonAr: 'كرت الشاشة انفصل أثناء الرسم (0x887A0005) لأن الرام امتلأت (أقل رام متاحة وقت اللعب: 762 MB من 15.8 GB). السبب غالباً إعدادات رسوميات عالية مع برامج مفتوحة بالخلفية.',
              fixId: 'safe-memory',
              fixLabel: 'اضبط الرسوميات لجهازي',
              fixPlanAr: 'ضبط الرسوميات تلقائياً حسب كرتك ورامك + إيقاف HDR + تخفيف ضغط الذاكرة',
            }, 'bodka-gta-native', { onRetry: () => {} });
            return;
          }
          window.BodkaErrorDialog?.show({
            code: 'CE-108255-1',
            title: 'حدث خطأ.',
            message: 'حدث خطأ في التطبيق التالي: قراند 6 — BODKA.',
            detail: 'هذا عرض معاينة لشاشة الخطأ الأصلية بأسلوب PlayStation 5.',
            onRetry: () => {},
          });
        },
      },
    ],
  };
}
