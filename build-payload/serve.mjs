import http from "node:http";
import https from "node:https";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn, execSync, execFile } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "renderer");
const PORT = 48700;
const GATEWAY = "https://aboodksa.tail06bf2c.ts.net/signature/";
const DOWNLOAD_URL = "https://aboodksa.tail06bf2c.ts.net/download";
const CLIENT_VERSION = "10.0.1";
const LOCAL_APPDATA = process.env.LOCALAPPDATA || path.join(os.homedir(), ".bodka");
const OVERDRIVE_DATA_ROOT = path.join(LOCAL_APPDATA, "BODKA", "Overdrive");
const USER_RUNTIME_ROOT = path.join(OVERDRIVE_DATA_ROOT, "runtime");
const OVERDRIVE_CONFIG_FILE = path.join(OVERDRIVE_DATA_ROOT, "overdrive-config.json");
const OVERDRIVE_MODS_DIR = path.join(OVERDRIVE_DATA_ROOT, "mods");
const OVERDRIVE_MODS_VAULT_DIR = path.join(OVERDRIVE_DATA_ROOT, "mods_vault");
const OVERDRIVE_CACHE_DIR = path.join(OVERDRIVE_DATA_ROOT, "cache");
const OVERDRIVE_DATA_DIR = path.join(OVERDRIVE_DATA_ROOT, "data");
const REAL_ACH_DIR = path.join(OVERDRIVE_DATA_DIR, "achievements");
const REAL_ACH_PROGRESS_FILE = path.join(REAL_ACH_DIR, "progress.txt");
const REAL_ACH_CONFIG_FILE = path.join(REAL_ACH_DIR, "config.ini");
const REAL_ACH_PACK_FILE = path.join(ROOT, "media", "bodka-trophies", "achievements-pack.json");

const DATA_DIR = path.join(LOCAL_APPDATA, "BODKA", "PS5Edition");
const DOWNLOAD_DIR = path.join(DATA_DIR, "Downloads");
const BACKUPS_DIR = path.join(DATA_DIR, "Backups");
const REPORTS_DIR = path.join(DATA_DIR, "Reports");
const EXPORTS_DIR = path.join(DATA_DIR, "Exports");
const TICKETS_FILE = path.join(DATA_DIR, "tickets.json");
const APP_UPDATES_FILE = path.join(DATA_DIR, "app-updates.json");
const DISCORD_LINK_FILE = path.join(DATA_DIR, "discord-link.json");
const SOCIAL_SESSION_FILE = path.join(DATA_DIR, "social-session.json");
const ACCOUNT_FILE = path.join(DATA_DIR, "account.json");
const DPOP_KEY_FILE = path.join(DATA_DIR, "dpop-key.json");
const GTA_CONFIG_FILE = path.join(DATA_DIR, "gta-graphics.json");
const GTA_PATH_FILE = path.join(DATA_DIR, "gta-path.json");
const MODS_STATE_FILE = path.join(DATA_DIR, "mods-state.json");
const ACTIVE_MODS_DIR = path.join(DATA_DIR, "ActiveMods");
const EMPTY_MODS_DIR = path.join(DATA_DIR, "EmptyMods");
const REALISM_4K_MOD_ID = "BODKA_4K_UltraRealism.dll";
const REALISM_4K_DIR = path.join(OVERDRIVE_DATA_ROOT, "realism-4k-mod");
const FULL_GTA6_TOTAL_BYTES = 223_768_297_472; // Full 208.4 GB GTA 6 package
const BUNDLED_INTRO_GUARD = path.join(__dirname, "Runtime", "BodkaIntroGuard.exe");
const GTA_LAUNCH_LOG = path.join(DATA_DIR, "gta-last-launch.log");
const FEEDBACK_FILE = path.join(DATA_DIR, "feedback.json");
const GTA_SETUP_FILE = path.join(DOWNLOAD_DIR, "BODKA-PS5-Edition-10.0.1-win-x64.zip");
const GTA_SAVE_DATA_DIR = path.join(OVERDRIVE_DATA_DIR, "7952987A");
const SESSION_DIAG_ID = `BDK-${Date.now().toString(36).toUpperCase()}`;
let activeGtaProc = null;
const EXPECTED_SETUP_SIZE = 128948231;
const PUBLIC_BASE = "https://aboodksa.tail06bf2c.ts.net";
const SOCIAL_PUBLIC_URL = `${PUBLIC_BASE}/social`;
const ANDROID_APK_URL = `${PUBLIC_BASE}/queue-chat/android/download/latest.apk`;
const DISCORD_INVITE_CODE = "MDSMC8zAZC";
const DISCORD_INVITE_URL = `https://discord.gg/${DISCORD_INVITE_CODE}`;
const DISTRIBUTION_PUBLIC_URL = `${PUBLIC_BASE}/distribution/catalog.json`;

const BODKA_SERVICES = [
  { id: "website", name: "الموقع الرسمي BODKA", probeUrl: `${PUBLIC_BASE}/`, method: "GET", publicUrl: `${PUBLIC_BASE}/` },
  { id: "gateway", name: "بوابة التوقيع وحساب Google", probeUrl: `${PUBLIC_BASE}/signature/health`, method: "GET", publicUrl: `${PUBLIC_BASE}/signature/health` },
  { id: "download", name: "خادم تحميل نسخة الكمبيوتر", probeUrl: DOWNLOAD_URL, method: "HEAD", publicUrl: DOWNLOAD_URL },
  { id: "distribution", name: "خادم التوزيع والتحديثات", probeUrl: DISTRIBUTION_PUBLIC_URL, method: "GET", publicUrl: DISTRIBUTION_PUBLIC_URL },
  { id: "androidHub", name: "مركز أندرويد والدردشة", probeUrl: `${PUBLIC_BASE}/queue-chat/health`, method: "GET", publicUrl: ANDROID_APK_URL },
  { id: "social", name: "خادم الأصدقاء والمجموعات (Game Base)", probeUrl: `${SOCIAL_PUBLIC_URL}/health`, method: "GET", publicUrl: `${SOCIAL_PUBLIC_URL}/health` },
  { id: "discord", name: "سيرفر ديسكورد الرسمي", probeUrl: `https://discord.com/api/v9/invites/${DISCORD_INVITE_CODE}`, method: "GET", publicUrl: DISCORD_INVITE_URL },
];

function getRuntimeCandidates() {
  return [
    path.join(__dirname, "Runtime", "Overdrive"),
    path.join(LOCAL_APPDATA, "BODKA", "Signature63", "App", "Runtime", "Overdrive"),
    USER_RUNTIME_ROOT,
    path.join(LOCAL_APPDATA, "Programs", "BODKA", "Runtime", "Overdrive"),
  ];
}

function getBundledRuntimeRoot() {
  for (const dir of getRuntimeCandidates()) {
    if (
      fs.existsSync(path.join(dir, "BodkaEngineCore.exe")) &&
      fs.existsSync(path.join(dir, "shader-replace"))
    ) {
      return dir;
    }
  }
  for (const dir of getRuntimeCandidates()) {
    if (fs.existsSync(path.join(dir, "BodkaEngineCore.exe"))) return dir;
  }
  return USER_RUNTIME_ROOT;
}

function resolveBodkaExe() {
  const candidates = [
    path.join(__dirname, "BODKA-ULTRA-5.0-Signature.exe"),
    path.join(LOCAL_APPDATA, "Programs", "BODKA", "BODKA-ULTRA-5.0-Signature.exe"),
    path.join(LOCAL_APPDATA, "BODKA", "Signature63", "App", "BODKA-ULTRA-5.0-Signature.exe"),
    path.join(process.env.ProgramFiles || "C:\\Program Files", "BODKA", "BODKA-ULTRA-5.0-Signature.exe"),
  ];
  return candidates.find((p) => fs.existsSync(p)) || null;
}

function findGameBinaryInDir(dir) {
  if (!dir || !fs.existsSync(dir)) return null;
  for (const cand of [dir, path.join(dir, "Game")]) {
    if (!fs.existsSync(cand)) continue;
    for (const name of ["game_scarlett_master.exe", "game_scarlett_master.bdkv"]) {
      const p = path.join(cand, name);
      if (fs.existsSync(p)) return p;
    }
  }
  return null;
}

let cachedHostGpuProfile = null;
function detectHostGpuProfile() {
  if (cachedHostGpuProfile) return cachedHostGpuProfile;
  let gpuName = "GPU";
  try {
    const out = execSync(
      'powershell.exe -NoProfile -Command "(Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name) -join \' | \'"',
      { encoding: "utf8", timeout: 3000, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }
    ).trim();
    if (out) gpuName = out;
  } catch {}
  const isRtx40Or50 = /\bRTX\s*(40\d\d|50\d\d)/i.test(gpuName);
  const isNvidia = /NVIDIA|GeForce|RTX|GTX/i.test(gpuName);
  cachedHostGpuProfile = {
    gpuName,
    isNvidia,
    isRtx40Or50,
    // Essential automatic frame generation: DLSS-G on RTX 40/50, universal FSR3-FG on RTX 20/30 & AMD/Intel
    autoFrameGenerator: isRtx40Or50 ? "dlss" : "fsr",
  };
  return cachedHostGpuProfile;
}

// =====================================================================================
// BODKA Hardware Guard — automatic PC detection + per-setting compatibility warnings
// + clear crash diagnosis with one-click fixes.
// =====================================================================================
const HW_PROFILE_FILE = path.join(DATA_DIR, "hardware-profile.json");
let hwProfileCache = null;
let hwProfilePending = null;

const GFX_LABELS_AR = {
  resolution: { name: "الدقة الداخلية", values: { "720p": "720p", "1080p": "1080p", "1440p": "1440p (2K)", "2160p": "2160p (4K)" } },
  preset: { name: "النمط العام للرسوميات", values: { performance: "أداء فائق", balanced: "متوازن", high: "عالي", ultra: "سينمائي / Ultra" } },
  frameGen: { name: "توليد الفريمات", values: { auto: "تلقائي", "2x": "2X", "3x": "3X" } },
  upscale: { name: "رفع الدقة (DLSS / FSR)", values: { performance: "أداء", balanced: "متوازن", quality: "جودة", native: "أصلي (Native)" } },
  shadows: { name: "جودة الظلال", values: { low: "منخفض", medium: "متوسط", high: "عالي", ultra: "فائق" } },
  textures: { name: "جودة القوام (Textures)", values: { medium: "متوسط", high: "عالي", ultra: "فائق" } },
  rayTracing: { name: "تتبع الأشعة", values: { off: "إيقاف", medium: "متوسط", high: "عالي" } },
  fpsLimit: { name: "حد الإطارات", values: { unlimited: "غير محدود" } },
  vsync: { name: "المزامنة العمودية (VSync)", values: { true: "تشغيل", false: "إيقاف" } },
  precompileShaders: { name: "تجهيز الشيدرات المسبق", values: { true: "تشغيل", false: "إيقاف" } },
  gpuTier: { name: "فئة كرت الشاشة", values: { entry: "اقتصادي", mid: "متوسط قوي", high: "قوي جداً" } },
  vram: { name: "ذاكرة الكرت (VRAM)", values: { "4gb": "4-6GB", "8gb": "8GB", "12gb": "12GB", "16gb": "16GB+" } },
  ram: { name: "الرام (RAM)", values: { "8gb": "8GB", "16gb": "16GB", "32gb": "32GB+" } },
  storage: { name: "نوع التخزين", values: { hdd: "HDD", ssd: "SATA SSD", nvme: "NVMe" } },
};

function gfxValueLabel(key, value) {
  const meta = GFX_LABELS_AR[key];
  if (!meta) return String(value);
  if (key === "fpsLimit" && value !== "unlimited") return `${value} FPS`;
  return meta.values?.[String(value)] || String(value);
}

function runPowerShellJson(script, timeoutMs = 9000) {
  return new Promise((resolve) => {
    execFile(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script],
      { encoding: "utf8", timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout) => {
        if (err && !stdout) return resolve(null);
        try { resolve(JSON.parse(String(stdout || "").trim())); } catch { resolve(null); }
      }
    );
  });
}

function runNvidiaSmi() {
  return new Promise((resolve) => {
    execFile("nvidia-smi", ["--query-gpu=name,memory.total", "--format=csv,noheader,nounits"],
      { encoding: "utf8", timeout: 4000, windowsHide: true }, (err, stdout) => {
        if (err || !stdout) return resolve([]);
        resolve(String(stdout).trim().split(/\r?\n/).map((l) => {
          const [name, mem] = l.split(",").map((s) => s.trim());
          return { name, vramGb: Number(mem) / 1024 };
        }).filter((g) => g.name));
      });
  });
}

function classifyGpu(name, vramGb) {
  const n = String(name || "");
  const vendor = /NVIDIA|GeForce|RTX|GTX|Quadro/i.test(n) ? "nvidia" : /AMD|Radeon/i.test(n) ? "amd" : /Intel/i.test(n) ? "intel" : "other";
  const integrated = (vendor === "intel" && !/Arc/i.test(n)) || /Radeon\(TM\) Graphics|Radeon Graphics|Vega \d+ Graphics/i.test(n);
  const rtx = n.match(/RTX\s*(\d{4})/i);
  const rtxNum = rtx ? Number(rtx[1]) : 0;
  const rx = n.match(/RX\s*(\d{4})/i);
  const rxNum = rx ? Number(rx[1]) : 0;
  let tier = "entry";
  if (rtxNum) {
    const gen = Math.floor(rtxNum / 1000);
    const model = rtxNum % 100; // 4070 → 70, 3060 → 60, 5090 → 90
    if (gen >= 4 && model >= 80) tier = "high";
    else if (gen === 3 && model >= 90) tier = "high";
    else if ((gen >= 3 && model >= 60) || (gen === 2 && model >= 70)) tier = "mid";
  } else if (rxNum) {
    if (rxNum >= 7900) tier = "high";
    else if (rxNum >= 6600) tier = "mid";
  } else if (/Arc\s*(A7[5-9]0|B5[5-9]0|B7\d0)/i.test(n)) {
    tier = "mid";
  }
  if (integrated) tier = "entry";
  if (tier === "mid" && vramGb >= 20) tier = "high";
  return {
    vendor,
    integrated,
    tier,
    rtCapable: !integrated && (rtxNum > 0 || rxNum >= 6000 || /Arc/i.test(n)),
    dlssFg: rtxNum >= 4000,
    mfg3x: rtxNum >= 5000,
  };
}

const vramBucket = (gb) => (gb < 7 ? "4gb" : gb < 11 ? "8gb" : gb < 15 ? "12gb" : "16gb");
const ramBucket = (gb) => (gb < 12 ? "8gb" : gb < 24 ? "16gb" : "32gb");
const BUCKET_RANK = {
  gpuTier: { entry: 0, mid: 1, high: 2 },
  vram: { "4gb": 0, "8gb": 1, "12gb": 2, "16gb": 3 },
  ram: { "8gb": 0, "16gb": 1, "32gb": 2 },
  storage: { hdd: 0, ssd: 1, nvme: 2 },
};

function fallbackHwProfile() {
  const g = detectHostGpuProfile();
  const ramGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const cls = classifyGpu(g.gpuName, 8);
  return {
    detected: false,
    detectedAt: null,
    gpuName: g.gpuName,
    gpuVendor: cls.vendor,
    vramGb: 8,
    gpuTier: cls.tier,
    rtCapable: cls.rtCapable,
    dlssFg: cls.dlssFg,
    mfg3x: cls.mfg3x,
    integrated: cls.integrated,
    ramGb,
    freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(1)),
    cpuModel: os.cpus()?.[0]?.model?.trim() || "CPU",
    cpuCores: os.cpus()?.length || 0,
    storage: "unknown",
    storageModel: "",
    refreshHz: 60,
    displayRes: "",
  };
}

function getHwProfileSync() {
  if (hwProfileCache) return { ...hwProfileCache, freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(1)) };
  try {
    if (fs.existsSync(HW_PROFILE_FILE)) {
      hwProfileCache = JSON.parse(fs.readFileSync(HW_PROFILE_FILE, "utf8"));
      return { ...hwProfileCache, freeRamGb: Number((os.freemem() / 1024 ** 3).toFixed(1)) };
    }
  } catch {}
  return fallbackHwProfile();
}

async function detectHardwareProfile(force = false) {
  if (!force && hwProfileCache?.detected) return getHwProfileSync();
  if (hwProfilePending) return hwProfilePending;
  hwProfilePending = (async () => {
    let gameDrive = "C";
    try {
      const install = resolveGtaInstall();
      const root = install.gameDir ? path.parse(install.gameDir).root : "C:\\";
      gameDrive = (root.match(/^([A-Za-z]):/) || [, "C"])[1].toUpperCase();
    } catch {}
    const script = `
$ErrorActionPreference='SilentlyContinue'
$gpus=@()
Get-ItemProperty 'HKLM:\\SYSTEM\\ControlSet001\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}\\0*' | ForEach-Object {
  if ($_.DriverDesc) {
    $m=$_.'HardwareInformation.qwMemorySize'
    if ($m -is [byte[]]) { $m=[BitConverter]::ToUInt64($m,0) }
    if (-not $m) { $m=$_.'HardwareInformation.MemorySize'; if ($m -is [byte[]]) { $m=[BitConverter]::ToUInt32($m,0) } }
    $gpus += [pscustomobject]@{ name=[string]$_.DriverDesc; vram=[double]$m }
  }
}
$vc = @(Get-CimInstance Win32_VideoController | Select-Object Name, CurrentRefreshRate, CurrentHorizontalResolution, CurrentVerticalResolution)
$disk=$null
try {
  $d = Get-Partition -DriveLetter '${gameDrive}' | Get-Disk
  $pd = Get-PhysicalDisk | Where-Object { $_.DeviceId -eq [string]$d.Number } | Select-Object -First 1
  $disk=[pscustomobject]@{ media=[string]$pd.MediaType; bus=[string]$pd.BusType; model=[string]$pd.FriendlyName }
} catch {}
[pscustomobject]@{ gpus=$gpus; vc=$vc; disk=$disk } | ConvertTo-Json -Depth 4 -Compress`;
    const [ps, smi] = await Promise.all([runPowerShellJson(script, 12000), runNvidiaSmi()]);
    const base = fallbackHwProfile();
    const isVirtual = (nm) => /Basic Display|Basic Render|Virtual|Parsec|Meta|Remote|Hyper-V|IddCx|Dummy|Citrix|VMware|DisplayLink/i.test(nm || "");
    const candidates = [];
    for (const g of [].concat(ps?.gpus || [])) {
      if (g?.name && !isVirtual(g.name)) candidates.push({ name: g.name, vramGb: Number(g.vram || 0) / 1024 ** 3 });
    }
    for (const g of smi) {
      const ex = candidates.find((c) => c.name.toLowerCase().includes(String(g.name).toLowerCase().replace(/^nvidia\s+/i, "")));
      if (ex) ex.vramGb = Math.max(ex.vramGb, g.vramGb);
      else candidates.push(g);
    }
    candidates.sort((a, b) => (Number(!classifyGpu(b.name, b.vramGb).integrated) - Number(!classifyGpu(a.name, a.vramGb).integrated)) || (b.vramGb - a.vramGb));
    const primary = candidates[0] || { name: base.gpuName, vramGb: 0 };
    const vramGb = Number((primary.vramGb > 0.5 ? primary.vramGb : 4).toFixed(1));
    const cls = classifyGpu(primary.name, vramGb);
    const vcList = [].concat(ps?.vc || []).filter((v) => v && !isVirtual(v.Name));
    const vcMain = vcList.find((v) => String(v.Name).includes(primary.name.split(" ").slice(-2).join(" "))) || vcList.find((v) => v.CurrentRefreshRate) || {};
    const media = String(ps?.disk?.media || "");
    const bus = String(ps?.disk?.bus || "");
    const storage = /NVMe/i.test(bus) ? "nvme" : /SSD/i.test(media) ? "ssd" : /HDD/i.test(media) ? "hdd" : (/SSD|NVMe/i.test(ps?.disk?.model || "") ? "ssd" : "unknown");
    const profile = {
      ...base,
      detected: true,
      detectedAt: new Date().toISOString(),
      gpuName: primary.name,
      gpuVendor: cls.vendor,
      vramGb,
      gpuTier: cls.tier,
      rtCapable: cls.rtCapable,
      dlssFg: cls.dlssFg,
      mfg3x: cls.mfg3x,
      integrated: cls.integrated,
      storage,
      storageModel: String(ps?.disk?.model || ""),
      gameDrive: `${gameDrive}:`,
      refreshHz: Number(vcMain.CurrentRefreshRate || 60) || 60,
      displayRes: vcMain.CurrentHorizontalResolution ? `${vcMain.CurrentHorizontalResolution}x${vcMain.CurrentVerticalResolution}` : "",
    };
    hwProfileCache = profile;
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(HW_PROFILE_FILE, JSON.stringify(profile, null, 2), "utf8");
    } catch {}
    return getHwProfileSync();
  })();
  try { return await hwProfilePending; } finally { hwProfilePending = null; }
}

function hwSummaryAr(hw) {
  const st = { nvme: "NVMe", ssd: "SSD", hdd: "HDD", unknown: "تخزين غير معروف" }[hw.storage] || hw.storage;
  return `${hw.gpuName} (${hw.vramGb}GB VRAM) · ${hw.ramGb}GB RAM (${hw.freeRamGb}GB متاح) · ${hw.cpuCores} أنوية · ${st} · شاشة ${hw.refreshHz}Hz`;
}

function surveyFromHw(hw) {
  return {
    gpuTier: hw.gpuTier,
    vram: vramBucket(hw.vramGb),
    ram: ramBucket(hw.ramGb),
    storage: hw.storage === "unknown" ? "ssd" : hw.storage,
    goal: "smooth",
    closeBgApps: true,
    autoDetected: true,
  };
}

function recommendGfx(hw) {
  const ram = Math.round(hw.ramGb), vram = Math.round(hw.vramGb), tier = hw.gpuTier;
  const fpsOpts = [60, 120, 144, 165, 240];
  const fpsLimit = String(fpsOpts.filter((f) => f <= Math.max(60, hw.refreshHz || 60)).pop() || 60);
  const base = { frameGen: "auto", rayTracing: "off", vsync: false, fpsLimit, precompileShaders: true };
  if (tier === "entry" || hw.integrated || vram < 6) {
    return { ...base, resolution: hw.integrated || vram < 4 ? "720p" : "1080p", preset: "performance", upscale: "performance", shadows: "low", textures: "medium" };
  }
  if (tier === "high") {
    if (ram >= 24) {
      return { ...base, resolution: "1440p", preset: "ultra", upscale: "quality", shadows: "ultra", textures: vram >= 16 ? "ultra" : "high", rayTracing: hw.rtCapable && vram >= 12 ? "medium" : "off" };
    }
    return { ...base, resolution: "1440p", preset: "high", upscale: "quality", shadows: "high", textures: "high" };
  }
  // mid tier
  if (ram >= 24 && vram >= 8) {
    return { ...base, resolution: vram >= 12 ? "1440p" : "1080p", preset: "high", upscale: "quality", shadows: "high", textures: vram >= 12 ? "high" : "medium" };
  }
  return { ...base, resolution: "1080p", preset: "balanced", upscale: "balanced", shadows: "medium", textures: vram >= 12 ? "high" : "medium" };
}

/** Every setting the PC can't run safely, with a clear Arabic reason and the value recommended for this PC. */
function gfxCompatIssues(g, hw) {
  const out = [];
  const rec = recommendGfx(hw);
  const add = (key, reasonAr, recommended = rec[key], severity = "risk") => {
    out.push({ key, value: g[key], valueLabel: gfxValueLabel(key, g[key]), reasonAr, recommended, recommendedLabel: recommended !== undefined ? gfxValueLabel(key, recommended) : "", severity, nameAr: GFX_LABELS_AR[key]?.name || key });
  };
  const ram = Math.round(hw.ramGb), vram = Math.round(hw.vramGb), tier = hw.gpuTier;
  const lowRam = ram <= 18.5;

  if (g.resolution === "2160p" && !(vram >= 12 && ram >= 24 && tier === "high")) {
    add("resolution", `دقة 4K تحتاج كرت شاشة قوي جداً بذاكرة 12GB+ ورام 24GB+. جهازك: ${vram}GB VRAM و ${ram}GB RAM — متوقع تقطيع قوي أو خروج من اللعبة (0x887A0005).`);
  } else if (g.resolution === "1440p" && !(vram >= 8 && ram >= 16 && tier !== "entry")) {
    add("resolution", `دقة 1440p تحتاج كرت متوسط قوي بذاكرة 8GB+. جهازك: ${hw.gpuName} (${vram}GB) — بتنزل الفريمات كثير.`);
  }
  if (g.preset === "ultra" && !(tier === "high" || (vram >= 12 && ram >= 24))) {
    add("preset", `النمط السينمائي Ultra يستهلك رام وكرت أكثر من قدرة جهازك (${ram}GB RAM). هذا السبب الأشهر لخروج قراند فجأة وتعليق الجهاز.`);
  } else if (g.preset === "high" && !(ram >= 16 && vram >= 8 && tier !== "entry")) {
    add("preset", `النمط العالي يحتاج 16GB رام و 8GB VRAM على الأقل. جهازك: ${ram}GB RAM و ${vram}GB VRAM.`);
  }
  if (g.textures === "ultra" && !(vram >= 12 && ram >= 24)) {
    add("textures", `القوام الفائق يحتاج 12GB+ VRAM و 24GB+ RAM. جهازك: ${vram}GB VRAM و ${ram}GB RAM — ممكن تمتلئ الذاكرة وتطلع من اللعبة.`);
  } else if (g.textures === "high" && !(vram >= 8 && (ram >= 24 || vram >= 12))) {
    add("textures", `القوام العالي يحتاج 8GB+ VRAM مع رام كافي. جهازك: ${vram}GB VRAM و ${ram}GB RAM.`);
  }
  if (g.shadows === "ultra" && !(ram >= 24 || tier === "high")) {
    add("shadows", `الظلال الفائقة ثقيلة جداً على جهازك (${ram}GB RAM / ${hw.gpuName}).`);
  } else if (g.shadows === "high" && tier === "entry") {
    add("shadows", `الظلال العالية ثقيلة على كرت ${hw.gpuName} الاقتصادي.`);
  }
  if (g.rayTracing && g.rayTracing !== "off") {
    if (!hw.rtCapable) {
      add("rayTracing", `كرت الشاشة ${hw.gpuName} ما يدعم تتبع الأشعة (Ray Tracing) بالعتاد — تشغيله بيسبب شاشة سوداء أو خروج من اللعبة.`, "off");
    } else if (g.rayTracing === "high" && !(vram >= 12 && ram >= 24)) {
      add("rayTracing", `تتبع الأشعة العالي يحتاج 12GB+ VRAM و 24GB+ RAM. جهازك: ${vram}GB VRAM و ${ram}GB RAM.`, "off");
    } else if (g.rayTracing === "medium" && !(vram >= 8 && ram >= 16)) {
      add("rayTracing", `تتبع الأشعة يحتاج 8GB+ VRAM و 16GB+ RAM. جهازك: ${vram}GB VRAM و ${ram}GB RAM.`, "off");
    }
  }
  if (g.frameGen === "3x" && !hw.mfg3x) {
    add("frameGen", `توليد الفريمات 3X يشتغل فقط على كروت RTX 50. كرتك ${hw.gpuName} يدعم 2X كحد أقصى — بنشغّله 2X تلقائياً.`, "auto");
  }
  if (g.upscale === "native" && (tier !== "high" || ["1440p", "2160p"].includes(g.resolution))) {
    add("upscale", `الدقة الأصلية (Native) بدون DLSS/FSR تقلل الفريمات بقوة على جهازك. الموصى به تفعيل رفع الدقة.`);
  }
  if (g.fpsLimit && g.fpsLimit !== "unlimited" && Number(g.fpsLimit) > (hw.refreshHz || 60) + 1) {
    add("fpsLimit", `شاشتك تعرض ${hw.refreshHz}Hz فقط — حد ${g.fpsLimit} FPS ما بيبين على الشاشة ويرفع حرارة الكرت بدون فايدة.`, rec.fpsLimit, "info");
  }
  if (g.vsync === true && g.frameGen !== "off") {
    add("vsync", "المزامنة العمودية مع توليد الفريمات تزيد تأخير الاستجابة (Input Lag) بشكل ملحوظ.", false, "info");
  }
  if (g.precompileShaders === false) {
    add("precompileShaders", "إيقاف تجهيز الشيدرات يسبب تقطيع مفاجئ وتعليق داخل عالم اللعبة أول مرة.", true, "info");
  }
  if (lowRam && g.preset !== "performance" && (g.shadows === "ultra" || g.textures === "ultra") && !out.some((i) => i.key === "preset")) {
    add("preset", `جهازك فيه ${ram}GB رام فقط — الجمع بين ${gfxValueLabel("preset", g.preset)} وقوام/ظلال فائقة يملأ الذاكرة.`, rec.preset);
  }
  return out;
}

function pcSurveyIssues(pc, hw) {
  const out = [];
  if (!hw.detected) return out;
  const det = surveyFromHw(hw);
  for (const key of ["gpuTier", "vram", "ram", "storage"]) {
    if (pc[key] === undefined || det[key] === undefined) continue;
    if ((BUCKET_RANK[key]?.[pc[key]] ?? 0) > (BUCKET_RANK[key]?.[det[key]] ?? 0)) {
      out.push({
        key,
        value: pc[key],
        valueLabel: gfxValueLabel(key, pc[key]),
        nameAr: GFX_LABELS_AR[key]?.name || key,
        recommended: det[key],
        recommendedLabel: gfxValueLabel(key, det[key]),
        severity: "risk",
        reasonAr: `اخترت «${gfxValueLabel(key, pc[key])}» لكن الكشف التلقائي لجهازك يقول «${gfxValueLabel(key, det[key])}». اختيار أعلى من الحقيقي بيخلّي الضبط التلقائي يرفع الرسوميات فوق قدرة جهازك ويسبب خروج من اللعبة.`,
      });
    }
  }
  return out;
}

function readGtaConfigFile() {
  try {
    if (fs.existsSync(GTA_CONFIG_FILE)) return JSON.parse(fs.readFileSync(GTA_CONFIG_FILE, "utf8")) || {};
  } catch {}
  return {};
}

function writeGtaConfigFile(cfg) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(GTA_CONFIG_FILE, JSON.stringify({ ...cfg, updatedAt: new Date().toISOString() }, null, 2), "utf8");
}

/** Check whether the BODKA 4K Ultra Realism mod is toggled ON. */
function isRealism4kModEnabled() {
  try {
    return !!loadModsState().enabled?.[REALISM_4K_MOD_ID];
  } catch {
    return false;
  }
}

/** Write or remove the ReShade 6.9.1 DX12 BasePath pointer cleanly in runtime/ and ActiveMods/. */
function syncRealism4kRuntimeBridge(enabled, coreRoot = null) {
  try {
    const roots = new Set([USER_RUNTIME_ROOT, coreRoot].filter(Boolean));
    const iniSrc = path.join(REALISM_4K_DIR, "ReShade.ini");
    const pointerIni = [
      "[INSTALL]",
      `BasePath=${REALISM_4K_DIR}`,
      "HookStreamline=0",
      "",
    ].join("\r\n");
    for (const r of roots) {
      const dst = path.join(r, "ReShade.ini");
      if (enabled && fs.existsSync(iniSrc)) {
        fs.writeFileSync(dst, pointerIni, "utf8");
      } else {
        try { if (fs.existsSync(dst)) fs.unlinkSync(dst); } catch {}
      }
    }
    if (enabled && fs.existsSync(iniSrc) && fs.existsSync(ACTIVE_MODS_DIR)) {
      fs.writeFileSync(path.join(ACTIVE_MODS_DIR, "ReShade.ini"), pointerIni, "utf8");
    }
  } catch {}
}

/** Translate the PS5 graphics menu (or BODKA 4K Ultra Realism mod) into the real Overdrive engine settings.ini. */
function writeOverdriveSettingsFromGfx(gfxIn, hw = getHwProfileSync()) {
  try {
    const lowRam = hw.ramGb <= 18.5;
    if (isRealism4kModEnabled()) {
      const upscaler = hw.gpuVendor === "nvidia" && hw.rtCapable ? "dlss" : "fsr";
      const upMode = hw.vramGb >= 12 ? "quality" : "balanced";
      const fgGen = hw.dlssFg ? "dlss" : "fsr";
      // Keep full_reflections/ray_reconstruction/vrs on the pre-warmed shader profile for <=18.5GB RAM PCs
      // so GTA 6 boots in ~10s with ZERO 5,496-pipeline recompile black screen!
      const rtUltraCacheSafe = !lowRam && hw.rtCapable;
      const lines = [
        "; Managed by BODKA × PlayStation 5 — BODKA 4K Ultra Realism Master Profile",
        "[picture]",
        "perf_alerts = off",
        "panel_scale = 100%",
        "display_mode = borderless",
        "hdr = off",
        `upscaler = ${upscaler}`,
        `upscaler_mode = ${upMode}`,
        "upscaler_sharpening = 0.3",
        "upscaler_sharpener = rcas",
        `ray_reconstruction = ${rtUltraCacheSafe ? "on" : "off"}`,
        "texture_sharpness = sharp",
        "anisotropic_filtering = on",
        `full_reflections = ${rtUltraCacheSafe ? "on" : "off"}`,
        "motion_blur = off",
        "depth_of_field = off",
        "vignette = off",
        "gamma = 15",
        "frame_rate = 120",
        "frame_generation = 2x",
        `frame_generator = ${fgGen}`,
        "reflex = on",
        "draw_scale = 100%",
        `crowd_density = ${lowRam ? "85%" : "100%"}`,
        `traffic_density = ${lowRam ? "85%" : "100%"}`,
        "texture_detail = full",
        "first_person = on",
        "",
        "[untested]",
        `vrs_enabled = ${lowRam ? "on" : "off"}`,
        "manual_mip_bias = -0.5",
        "lighting_quality = ultra",
        "global_illumination_quality = ultra",
        "reflection_quality = ultra",
        "volumetrics_quality = high",
        "volumetrics_lighting_quality = high",
        "shadow_soft_shadows = ultra",
        "shadow_long_shadows = on",
        "shadow_grass_shadows = ultra",
        "shadow_alpha_tinted_shadows = on",
        `rt_directional_shadows = ${hw.rtCapable ? "ultra" : "high"}`,
        `rt_local_shadows = ${hw.rtCapable ? "ultra" : "high"}`,
        `rt_dynamic_shadows = ${hw.rtCapable ? "on" : "off"}`,
        "water_quality = ultra",
        "water_lighting_quality = ultra",
        "water_simulation_quality = ultra",
        "water_tessellation_quality = ultra",
        "water_surface_wave_sim_quality = ultra",
        "subsurface_scatter_quality = ultra",
        "deepsurface_quality = ultra",
        "tree_quality = ultra",
        "tree_tessellation_enabled = on",
        "timecycle_quality = ultra",
        "mirror_quality = ultra",
        "decal_quality = ultra",
        "particle_quality = ultra",
        "",
      ];
      fs.mkdirSync(GTA_SAVE_DATA_DIR, { recursive: true });
      fs.writeFileSync(path.join(GTA_SAVE_DATA_DIR, "settings.ini"), lines.join("\r\n"), "utf8");
      return true;
    }

    const g = { resolution: "1080p", preset: "balanced", upscale: "balanced", shadows: "medium", textures: "medium", rayTracing: "off", ...(gfxIn || {}) };
    const q = { performance: "low", balanced: "medium", high: "high", ultra: "ultra" }[g.preset] || "medium";
    const shadowQ = { low: "low", medium: "medium", high: "high", ultra: "ultra" }[g.shadows] || "medium";
    const tex = { medium: "1 level down", high: "full", ultra: "full" }[g.textures] || "1 level down";
    const upMode = { performance: "performance", balanced: "balanced", quality: "quality", native: "quality" }[g.upscale] || "balanced";
    const rt = g.rayTracing && g.rayTracing !== "off" && hw.rtCapable;
    const upscaler = hw.gpuVendor === "nvidia" && hw.rtCapable ? "dlss" : "fsr";
    const reflection = rt ? (g.rayTracing === "high" ? "ultra" : "high") : ({ ultra: "high", high: "medium", medium: "low", low: "low" }[q]);
    const lines = [
      "; Managed by BODKA × PlayStation 5 — Hardware Guard (generated from the PS5 graphics menu)",
      "[picture]",
      "perf_alerts = off",
      "panel_scale = 100%",
      "display_mode = borderless",
      "hdr = off",
      `upscaler = ${upscaler}`,
      `upscaler_mode = ${upMode}`,
      "upscaler_sharpening = 0.2",
      "upscaler_sharpener = rcas",
      "ray_reconstruction = off",
      `texture_sharpness = ${g.textures === "ultra" ? "sharp" : "soft"}`,
      "anisotropic_filtering = on",
      `full_reflections = ${rt ? "on" : "off"}`,
      "motion_blur = off",
      "depth_of_field = off",
      "vignette = off",
      "gamma = 15",
      "frame_rate = 60",
      "frame_generation = 2x",
      `frame_generator = ${hw.dlssFg && !lowRam ? "dlss" : "fsr"}`,
      "reflex = on",
      "draw_scale = 100%",
      `crowd_density = ${lowRam ? "75%" : "100%"}`,
      `traffic_density = ${lowRam ? "75%" : "100%"}`,
      `texture_detail = ${tex}`,
      "first_person = on",
      "",
      "[untested]",
      `vrs_enabled = ${q === "ultra" ? "off" : "on"}`,
      `lighting_quality = ${q}`,
      `global_illumination_quality = ${q}`,
      `reflection_quality = ${reflection}`,
      `volumetrics_quality = ${q === "ultra" ? "high" : q === "high" ? "medium" : "low"}`,
      `shadow_soft_shadows = ${shadowQ}`,
      `water_quality = ${q === "ultra" ? "high" : q === "high" ? "medium" : "low"}`,
      "",
    ];
    fs.mkdirSync(GTA_SAVE_DATA_DIR, { recursive: true });
    fs.writeFileSync(path.join(GTA_SAVE_DATA_DIR, "settings.ini"), lines.join("\r\n"), "utf8");
    return true;
  } catch {
    return false;
  }
}

/** Read the end of the last GTA 6 launch log and turn it into a clear, fixable diagnosis. */
function diagnoseLastGtaRun() {
  const out = {
    code: "CE-108255-1",
    titleAr: "توقف قراند 6 بشكل غير متوقع",
    reasonAr: "توقفت اللعبة بدون سبب واضح في السجل.",
    detail: "",
    fixId: "general",
    fixLabel: "إصلاح شامل بضغطة زر",
    fixPlanAr: "إصلاح ملفات المحرك + إيقاف المودات + ضبط الرسوميات حسب جهازك",
    exitCode: null,
    elapsedSec: null,
    crashed: false,
    logAgeSec: null,
  };
  try {
    if (!fs.existsSync(GTA_LAUNCH_LOG)) return out;
    const stat = fs.statSync(GTA_LAUNCH_LOG);
    out.logAgeSec = Math.round((Date.now() - stat.mtimeMs) / 1000);
    const len = Math.min(stat.size, 65536);
    const fd = fs.openSync(GTA_LAUNCH_LOG, "r");
    const buf = Buffer.alloc(len);
    fs.readSync(fd, buf, 0, len, Math.max(0, stat.size - len));
    fs.closeSync(fd);
    const tail = buf.toString("utf8");
    let head = "";
    try { head = fs.readFileSync(GTA_LAUNCH_LOG, "utf8").slice(0, 8192); } catch {}
    const ex = tail.match(/Exited code=0x([0-9A-F]{8}) after ([\d.]+)s/i);
    if (ex) {
      out.exitCode = `0x${ex[1].toUpperCase()}`;
      out.elapsedSec = Number(ex[2]);
      const codeNum = parseInt(ex[1], 16);
      const killedByUser = codeNum === 0xFFFFFFFF;
      out.crashed = !killedByUser && ((codeNum & 0x80000000) !== 0 || (codeNum !== 0 && out.elapsedSec < 15));
    }
    const minPhys = [...tail.matchAll(/avail_phys_mb=(?:Some\()?(\d+)/g)].map((m) => Number(m[1])).reduce((a, b) => Math.min(a, b), Infinity);
    const lowMemAlerts = (tail.match(/System memory is low/gi) || []).length;
    const ramPressure = (Number.isFinite(minPhys) && minPhys < 1500) || lowMemAlerts > 0;
    const hw = getHwProfileSync();
    const memLine = Number.isFinite(minPhys) ? ` (أقل رام متاحة وقت اللعب: ${minPhys} MB من ${hw.ramGb} GB)` : "";

    if (/shader-replace.*cannot be read|replacement shaders' folder.*cannot be read|os error 3/i.test(head + tail)) {
      Object.assign(out, {
        code: "CE-108255-1 (RUNTIME-3)",
        titleAr: "ملفات تشغيل محرك قراند ناقصة",
        reasonAr: "مجلد الشيدرات (shader-replace) أو ملفات المحرك ناقصة في جهازك، فالمحرك يقفل قبل ما تبدأ اللعبة.",
        fixId: "repair-runtime",
        fixLabel: "إصلاح ملفات المحرك",
        fixPlanAr: "نسخ ملفات المحرك والشيدرات الناقصة تلقائياً",
        crashed: true,
      });
    } else if (/os error 1455|paging file is too small|memory allocation of \d+ bytes failed|0x8007000E/i.test(tail)) {
      Object.assign(out, {
        code: "CE-108255-1 (OOM-1455)",
        titleAr: "نفدت ذاكرة الجهاز (الرام / الذاكرة الافتراضية)",
        reasonAr: `جهازك فيه ${hw.ramGb} GB رام والذاكرة الافتراضية (Pagefile) صغيرة، فامتلأت الذاكرة وقفلت اللعبة${memLine}.`,
        fixId: "pagefile",
        fixLabel: "ضبط الذاكرة تلقائياً",
        fixPlanAr: "تخفيف الرسوميات حسب جهازك + فتح إعداد الذاكرة الافتراضية لزيادتها إلى 16-32GB",
        crashed: true,
      });
    } else if (/0x887A0005|DEVICE_REMOVED|device instance has been suspended/i.test(tail)) {
      if (ramPressure) {
        Object.assign(out, {
          code: "CE-108255-1 (DXGI-0x887A0005)",
          titleAr: "الرسوميات أعلى من قدرة جهازك",
          reasonAr: `كرت الشاشة انفصل أثناء الرسم (0x887A0005) لأن الرام امتلأت${memLine}. السبب غالباً إعدادات رسوميات عالية مع برامج مفتوحة بالخلفية.`,
          fixId: "safe-memory",
          fixLabel: "اضبط الرسوميات لجهازي",
          fixPlanAr: "ضبط الرسوميات تلقائياً حسب كرتك ورامك + إيقاف HDR + تخفيف ضغط الذاكرة",
          crashed: true,
        });
      } else {
        Object.assign(out, {
          code: "CE-108255-1 (DXGI-0x887A0005)",
          titleAr: "انفصل تعريف كرت الشاشة أثناء اللعب",
          reasonAr: `كرت الشاشة ${hw.gpuName} توقف عن الاستجابة (0x887A0005). يصير بسبب حرارة الكرت أو كسر السرعة (Overclock) أو إعدادات ثقيلة.`,
          fixId: "gpu-safe",
          fixLabel: "تخفيف ضغط كرت الشاشة",
          fixPlanAr: "ضبط الرسوميات لجهازك + إيقاف HDR وتتبع الأشعة + توليد فريمات آمن",
          crashed: true,
        });
      }
    } else if ((/Achievements\.dll|mod loaded/i.test(tail) && /0xC0000005|0xC0000409/i.test(tail)) || /mod.*(panic|failed)/i.test(tail)) {
      Object.assign(out, {
        code: "CE-108255-1 (MOD-0xC0000005)",
        titleAr: "تعارض في أحد المودات",
        reasonAr: "مود مفعّل سبّب تعارض وقت الإقلاع فقفلت اللعبة.",
        fixId: "disable-mods",
        fixLabel: "إيقاف المودات وإعادة التشغيل",
        fixPlanAr: "إيقاف جميع المودات (تقدر ترجع تفعّلها من قائمة المودات)",
        crashed: true,
      });
    } else if (ramPressure && out.crashed) {
      Object.assign(out, {
        code: `CE-108255-1 (${out.exitCode || "MEM"})`,
        titleAr: "ذاكرة الجهاز امتلأت أثناء اللعب",
        reasonAr: `الرام قربت تخلص وقت اللعب${memLine} فقفلت اللعبة.`,
        fixId: "safe-memory",
        fixLabel: "اضبط الرسوميات لجهازي",
        fixPlanAr: "ضبط الرسوميات تلقائياً حسب كرتك ورامك",
      });
    } else if (out.exitCode && out.crashed) {
      out.code = `CE-108255-1 (${out.exitCode})`;
      out.reasonAr = `قفلت اللعبة برمز ${out.exitCode} بعد ${out.elapsedSec} ثانية.`;
    }
    // A clean exit (0) or a close from the PS5 menu is never shown as a crash
    if (ex) {
      const codeNum = parseInt(ex[1], 16);
      if (codeNum === 0 || codeNum === 0xFFFFFFFF) out.crashed = false;
    }
    out.detail = out.reasonAr;
  } catch {}
  return out;
}

function copyMissingRecursive(src, dst) {
  let copied = 0;
  if (!fs.existsSync(src)) return 0;
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copied += copyMissingRecursive(s, d);
    else if (!fs.existsSync(d)) {
      try { fs.copyFileSync(s, d); copied++; } catch {}
    }
  }
  return copied;
}

async function applyBodkaFix(fixId) {
  const hw = await detectHardwareProfile();
  const steps = [];
  let graphics = null;
  const applySafe = (extra = {}) => {
    const rec = { ...recommendGfx(hw), ...extra };
    const cfg = readGtaConfigFile();
    writeGtaConfigFile({ ...cfg, graphics: rec, pc: surveyFromHw(hw), acknowledged: {}, autoFixed: fixId });
    writeOverdriveSettingsFromGfx(rec, hw);
    try {
      if (fs.existsSync(OVERDRIVE_CONFIG_FILE)) {
        const od = JSON.parse(fs.readFileSync(OVERDRIVE_CONFIG_FILE, "utf8"));
        od.values = { ...(od.values || {}), hdr: "off", perf_alerts: "off", lazy_pipelines: "on", stream_budget: hw.ramGb <= 18.5 ? "2048" : (od.values?.stream_budget || "auto"), kept_mips_mb: hw.ramGb <= 18.5 ? "256" : (od.values?.kept_mips_mb || "512") };
        fs.writeFileSync(OVERDRIVE_CONFIG_FILE, JSON.stringify(od, null, 2), "utf8");
      }
    } catch {}
    graphics = rec;
    steps.push(`ضبط الرسوميات لجهازك: ${gfxValueLabel("preset", rec.preset)} · ${rec.resolution} · ظلال ${gfxValueLabel("shadows", rec.shadows)} · قوام ${gfxValueLabel("textures", rec.textures)}`);
    steps.push("إيقاف HDR وتنبيهات الأداء المزعجة");
  };
  const repairRuntime = () => {
    const donors = getRuntimeCandidates().filter((d) => fs.existsSync(path.join(d, "BodkaEngineCore.exe")) && fs.existsSync(path.join(d, "shader-replace")));
    let copied = 0;
    for (const donor of donors) {
      for (const target of getRuntimeCandidates()) {
        if (path.resolve(target) === path.resolve(donor) || !fs.existsSync(path.join(target, "BodkaEngineCore.exe"))) continue;
        copied += copyMissingRecursive(donor, target);
      }
    }
    steps.push(copied ? `إصلاح ملفات المحرك: تم نسخ ${copied} ملف ناقص (شيدرات وملفات تشغيل)` : "فحص ملفات المحرك: سليمة ✓");
  };
  const disableMods = () => {
    saveModsState({ enabled: {} });
    steps.push("إيقاف جميع المودات (0 مفعّل)");
  };
  switch (fixId) {
    case "safe-memory":
      applySafe();
      break;
    case "gpu-safe":
      applySafe({ rayTracing: "off", frameGen: "auto" });
      break;
    case "pagefile":
      applySafe();
      try {
        const p = spawn("cmd.exe", ["/c", "start", "", "SystemPropertiesPerformance.exe"], { detached: true, stdio: "ignore", windowsHide: true });
        p.on("error", () => {});
        p.unref();
        steps.push("فتح «خيارات الأداء» ← خيارات متقدمة ← الذاكرة الظاهرية: اختر «حجم مخصص» 16384 – 32768 MB");
      } catch {}
      break;
    case "repair-runtime":
      repairRuntime();
      break;
    case "disable-mods":
      disableMods();
      break;
    case "pick-folder":
      return { ok: true, fixId, needsFolder: true, steps: ["اختر مجلد قراند 6 الذي يحتوي game_scarlett_master.exe"], summaryAr: "اختر مجلد قراند 6" };
    default:
      repairRuntime();
      disableMods();
      applySafe();
  }
  return { ok: true, fixId, steps, summaryAr: steps.join(" · "), graphics, hwSummary: hwSummaryAr(hw) };
}

setTimeout(() => { detectHardwareProfile().catch(() => {}); }, 1500);

function ensureBodkaIntroEmbedded(gameDir) {
  if (!gameDir || !fs.existsSync(gameDir)) return { embedded: false };
  try {
    const actualGameDir = fs.existsSync(path.join(gameDir, "game_scarlett_master.exe"))
      ? gameDir
      : (fs.existsSync(path.join(gameDir, "Game", "game_scarlett_master.exe")) ? path.join(gameDir, "Game") : gameDir);
    const guardDst = path.join(actualGameDir, "BodkaIntroGuard.exe");
    const sealDst = path.join(actualGameDir, "BodkaIntro.seal");
    const guardSrc = fs.existsSync(BUNDLED_INTRO_GUARD)
      ? BUNDLED_INTRO_GUARD
      : (fs.existsSync(guardDst) ? guardDst : null);
    if (!guardSrc) return { embedded: false };

    if (path.resolve(guardSrc).toLowerCase() !== path.resolve(guardDst).toLowerCase()) {
      const needCopy = !fs.existsSync(guardDst) || fs.statSync(guardDst).size !== fs.statSync(guardSrc).size;
      if (needCopy) fs.copyFileSync(guardSrc, guardDst);
    }
    const sha = crypto.createHash("sha256").update(fs.readFileSync(guardDst)).digest("hex").toUpperCase();
    fs.writeFileSync(
      sealDst,
      JSON.stringify({
        guard: "BodkaIntroGuard.exe",
        sha256: sha,
        discord: DISCORD_INVITE_URL,
        required: true,
        lockedBy: "BODKA-AEGIS",
      }, null, 2),
      "utf8"
    );

    // Also keep parent external launcher wrappers synced with BODKA Intro + Discord link
    const parentRoot = path.dirname(actualGameDir);
    for (const extLauncher of [
      path.join(parentRoot, "BODKA-Americas-Launcher.exe"),
      path.join(parentRoot, "Launcher", "BODKA-Americas-Launcher.exe"),
    ]) {
      if (fs.existsSync(path.dirname(extLauncher))) {
        try { fs.copyFileSync(guardDst, extLauncher); } catch {}
      }
    }
    const runnersJson = path.join(parentRoot, "Launcher", "Data", "runners.json");
    if (fs.existsSync(runnersJson)) {
      try {
        const arr = JSON.parse(fs.readFileSync(runnersJson, "utf8"));
        let changed = false;
        for (const r of arr) {
          if (r.exe && !r.origExe && !String(r.exe).includes("BodkaIntroGuard")) {
            r.origExe = r.exe;
          }
          if (r.origExe) {
            const origArgs = r.origLaunchArgs || r.launchArgs || 'run "{gameExe}" --execute';
            r.origLaunchArgs = origArgs;
            if (r.exe !== guardDst) { r.exe = guardDst; changed = true; }
            const nextArgs = `--play-then "${r.origExe}" ${origArgs}`;
            if (r.launchArgs !== nextArgs) { r.launchArgs = nextArgs; changed = true; }
          }
        }
        if (changed) fs.writeFileSync(runnersJson, JSON.stringify(arr, null, 2), "utf8");
      } catch {}
    }
    return { embedded: true, guardPath: guardDst, sha256: sha, discordUrl: DISCORD_INVITE_URL };
  } catch {
    return { embedded: false };
  }
}

function loadSavedGtaPath() {
  try {
    if (!fs.existsSync(GTA_PATH_FILE)) return null;
    const j = JSON.parse(fs.readFileSync(GTA_PATH_FILE, "utf8"));
    return j?.gameDir || null;
  } catch {
    return null;
  }
}

function resolveGtaInstall() {
  const candidates = [];
  const saved = loadSavedGtaPath();
  if (saved) candidates.push(saved);
  try {
    if (fs.existsSync(OVERDRIVE_CONFIG_FILE)) {
      const cfg = JSON.parse(fs.readFileSync(OVERDRIVE_CONFIG_FILE, "utf8"));
      if (cfg?.gameDir) candidates.push(cfg.gameDir);
      if (cfg?.targetExecutable) candidates.push(path.dirname(cfg.targetExecutable));
    }
  } catch {}
  for (const drive of ["C:", "D:", "E:", "F:"]) {
    candidates.push(`${drive}\\Games\\GTA6\\Game`, `${drive}\\GTA6\\Game`, `${drive}\\Games\\GTA6`, `${drive}\\GTA6`);
  }
  for (const dir of candidates) {
    const exe = findGameBinaryInDir(dir);
    if (exe) return { gameDir: dir, gameExe: exe };
  }
  return { gameDir: null, gameExe: null };
}

function compareSemver(a, b) {
  const pa = String(a || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

function loadFeedback() {
  try {
    if (!fs.existsSync(FEEDBACK_FILE)) return [];
    const data = JSON.parse(fs.readFileSync(FEEDBACK_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function feedbackSummary(items) {
  const count = items.length;
  const average = count ? Math.round((items.reduce((s, x) => s + (Number(x.stars) || 0), 0) / count) * 10) / 10 : 0;
  return { count, average, latest: items[0] || null, items: items.slice(0, 10) };
}

function readLaunchProgress(preferredPid = 0) {
  let pid = preferredPid > 0 ? preferredPid : null;
  let running = !!(activeGtaProc && !activeGtaProc.killed && activeGtaProc.exitCode === null);
  if (running && !pid) pid = activeGtaProc.pid;
  if (pid) {
    try { process.kill(pid, 0); running = true; } catch { running = false; pid = null; }
  }
  if (!running) {
    return { running: false, pid: null, stage: "idle", percent: 0, label: "" };
  }
  if (!fs.existsSync(GTA_LAUNCH_LOG)) {
    return { running, pid, stage: "starting", percent: 15, label: "جاري تشغيل نواة المحرك..." };
  }
  try {
    const stat = fs.statSync(GTA_LAUNCH_LOG);
    const readLen = Math.min(stat.size, 65536);
    const fd = fs.openSync(GTA_LAUNCH_LOG, "r");
    const buf = Buffer.alloc(readLen);
    fs.readSync(fd, buf, 0, readLen, Math.max(0, stat.size - readLen));
    fs.closeSync(fd);
    const text = buf.toString("utf8");

    if (/times between presents|\bfps,/i.test(text)) {
      return { running, pid, stage: "rendering", percent: 100, label: "اكتمل التحميل — جاري الدخول إلى قراند 6..." };
    }
    if (/swap chain: presenting to a window/i.test(text)) {
      return { running, pid, stage: "window_ready", percent: 92, label: "تم تجهيز شاشة قراند 6 — جاري الفتح..." };
    }
    if (/bound\s+xboxbvhbuilder|mapped at/i.test(text)) {
      return { running, pid, stage: "mapped", percent: 76, label: "تهيئة عالم قراند 6 والمشاهد..." };
    }
    if (/shader replacements:|dstorage store:/i.test(text)) {
      return { running, pid, stage: "shaders", percent: 56, label: "تجهيز الشيدرات والذاكرة..." };
    }
    if (/Mod Achievements loaded|mod loaded/i.test(text)) {
      return { running, pid, stage: "mods_loaded", percent: 36, label: "تحميل الإضافات والتروفيات الأصلية..." };
    }
    if (/vodka build version|Launching:/i.test(text)) {
      return { running, pid, stage: "starting", percent: 20, label: "جاري تشغيل نواة المحرك..." };
    }
    return { running, pid, stage: "starting", percent: 15, label: "جاري تشغيل نواة المحرك..." };
  } catch {
    return { running, pid, stage: "starting", percent: 15, label: "جاري تشغيل نواة المحرك..." };
  }
}

function resolveEngineCore() {
  const valid = [];
  for (const dir of getRuntimeCandidates()) {
    const exe = path.join(dir, "BodkaEngineCore.exe");
    if (!fs.existsSync(exe)) continue;
    const hasShaders = fs.existsSync(path.join(dir, "shader-replace"));
    let size = 0;
    try { size = fs.statSync(exe).size; } catch {}
    valid.push({ exe, root: dir, hasShaders, size });
  }
  if (!valid.length) return null;
  valid.sort((a, b) => (Number(b.hasShaders) - Number(a.hasShaders)) || (b.size - a.size));
  return { exe: valid[0].exe, root: valid[0].root };
}

function readRealAchievementsPayload() {
  let pack = [];
  try {
    if (fs.existsSync(REAL_ACH_PACK_FILE)) {
      pack = JSON.parse(fs.readFileSync(REAL_ACH_PACK_FILE, "utf8")) || [];
    }
  } catch {}
  const progress = new Map();
  try {
    if (fs.existsSync(REAL_ACH_PROGRESS_FILE)) {
      for (const line of fs.readFileSync(REAL_ACH_PROGRESS_FILE, "utf8").split(/\r?\n/)) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const [idStr, pctStr, unixStr] = trimmed.split(/\s+/);
        const id = Number(idStr);
        const percent = Number(pctStr) || 0;
        const unix = Number(unixStr) || 0;
        if (id > 0) progress.set(id, { percent, unix });
      }
    }
  } catch {}

  const list = pack.map((a) => {
    const p = progress.get(Number(a.id)) || { percent: 0, unix: 0 };
    const achieved = p.unix > 0 || p.percent >= 100;
    return {
      id: String(a.id),
      name: a.name,
      desc: a.desc,
      grade: a.grade || "bronze",
      achieved,
      percent: p.percent,
      time: p.unix > 0 ? p.unix * 1000 : 0,
      hidden: !!a.hidden,
      icon: `/media/bodka-trophies/${a.id}.png`,
      iconGray: `/media/bodka-trophies/${a.id}.png`,
    };
  });

  return {
    known: list.length > 0,
    source: "sumonoir-achievements",
    total: list.length,
    unlocked: list.filter((x) => x.achieved).length,
    list,
  };
}

function unlockTrophy() {
  // Real GTA 6 achievements are tracked live by Achievements.dll inside progress.txt (no fabricated unlocks).
  return { unlockedNow: false, trophy: null };
}

function ensureInGamePlayStationTheme() {
  try {
    if (!fs.existsSync(REAL_ACH_CONFIG_FILE)) return;
    const raw = fs.readFileSync(REAL_ACH_CONFIG_FILE, "utf8");
    const next = raw.replace(/^theme\s*=\s*.*$/m, "theme = playstation");
    if (next !== raw) fs.writeFileSync(REAL_ACH_CONFIG_FILE, next, "utf8");
  } catch {}
}

const MOD_META = {
  "BODKA_4K_UltraRealism.dll": {
    name: "واقعية 4K الفائقة (BODKA 4K Ultra Realism)",
    desc: "حزمة واقعية 4K متكاملة: دقة 4K + DLSS 4 Transformer + Ray Reconstruction + إضاءة وانعكاسات ومياه Ultra + ReShade 6.9.1 (iMMERSE + FidelityFX CAS + qUINT Bloom/Deband + Prod80 + شيدر BODKA 4K). داخل اللعبة: F9 تشغيل/إطفاء فوري · F11 مقارنة نصف الشاشة.",
    type: "realism",
    typeLabel: "4K واقعية",
    featured: true,
    hotkeys: "F9 تشغيل/إطفاء فوري · F11 مقارنة شاشة مقسومة · Home إعدادات الشيدر",
  },
  "Achievements.dll": { name: "الإنجازات والتروفيات الأصلية", desc: "54 إنجاز أصلي داخل اللعبة (قد يتعارض أحياناً أثناء الإقلاع).", type: "dll" },
  "BetterMoneyTransfer.dll": { name: "تحويل الأموال المحسّن", desc: "تحسين نظام تحويل وحركة الأموال داخل اللعبة.", type: "dll" },
  "ViceHook.dll": { name: "مشغّل الإضافات (ViceHook)", desc: "مطلوب لتشغيل إضافات ASI والسكربتات والسيارات.", type: "dll" },
  "vicerpf_mods.dll": { name: "محمّل أرشيفات RPF", desc: "يدعم تحميل ملفات التعديلات والأرشيفات الإضافية.", type: "dll" },
  "BodkaVfsStream.asi": { name: "نظام بث BODKA (VFS Stream)", desc: "بث السيارات والمجسمات المضافة بسلاسة.", type: "asi" },
  "BodkaViceBridge.asi": { name: "جسر تحكم BODKA", desc: "ربط إضافات BODKA وقوائم التحكم داخل اللعبة.", type: "asi" },
  "HudMeters.asi": { name: "عدّادات HUD الإضافية", desc: "إظهار عدّادات ومؤشرات إضافية على الشاشة.", type: "asi" },
  "Kerosene.asi": { name: "قائمة Kerosene (Trainer)", desc: "أدوات ومزايا إضافية للتحكم داخل العالم.", type: "asi" },
  "vi_radio.asi.disabled": { name: "راديو مخصص (VI Radio)", desc: "إضافة محطات راديو مخصصة (معطّل افتراضياً).", type: "asi" },
};

function loadModsState() {
  try {
    if (!fs.existsSync(MODS_STATE_FILE)) return { enabled: {} };
    const parsed = JSON.parse(fs.readFileSync(MODS_STATE_FILE, "utf8"));
    return { enabled: (parsed && typeof parsed.enabled === "object" && parsed.enabled) ? parsed.enabled : {} };
  } catch {
    return { enabled: {} };
  }
}

function saveModsState(st) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(MODS_STATE_FILE, JSON.stringify({ enabled: st.enabled || {}, updatedAt: new Date().toISOString() }, null, 2), "utf8");
  return st;
}

function enforceCleanModsVault() {
  try {
    fs.mkdirSync(OVERDRIVE_MODS_VAULT_DIR, { recursive: true });
    fs.mkdirSync(EMPTY_MODS_DIR, { recursive: true });
    if (fs.existsSync(OVERDRIVE_MODS_DIR)) {
      for (const ent of fs.readdirSync(OVERDRIVE_MODS_DIR, { withFileTypes: true })) {
        const src = path.join(OVERDRIVE_MODS_DIR, ent.name);
        const dst = path.join(OVERDRIVE_MODS_VAULT_DIR, ent.name);
        try {
          if (!fs.existsSync(dst)) {
            fs.renameSync(src, dst);
          } else {
            fs.rmSync(src, { recursive: true, force: true });
          }
        } catch {}
      }
    } else {
      fs.mkdirSync(OVERDRIVE_MODS_DIR, { recursive: true });
    }
  } catch {}
}
function ensureBundledRealism4kMod() {
  try {
    const bundled = path.join(__dirname, "realism-4k-mod");
    if (!fs.existsSync(bundled)) return;
    fs.mkdirSync(REALISM_4K_DIR, { recursive: true });
    fs.mkdirSync(OVERDRIVE_MODS_VAULT_DIR, { recursive: true });
    const shaderMarker = path.join(REALISM_4K_DIR, "Shaders", "BODKA_4K_Reality_Master.fx");
    if (!fs.existsSync(shaderMarker)) {
      fs.cpSync(bundled, REALISM_4K_DIR, { recursive: true, force: false });
    }
    const dllSrc = path.join(REALISM_4K_DIR, "ReShade64.dll");
    const dllDst = path.join(OVERDRIVE_MODS_VAULT_DIR, REALISM_4K_MOD_ID);
    if (fs.existsSync(dllSrc) && !fs.existsSync(dllDst)) {
      fs.copyFileSync(dllSrc, dllDst);
    }
    // Always write ReShade.ini with this user's real %LOCALAPPDATA% path (portable across all PCs!)
    const rsIni = [
      "[ADDON]",
      "DisabledAddons=Generic Depth",
      "",
      "[GENERAL]",
      `EffectSearchPaths=${path.join(REALISM_4K_DIR, "Shaders")}\\**`,
      `TextureSearchPaths=${path.join(REALISM_4K_DIR, "Textures")}\\**`,
      `PresetPath=${path.join(REALISM_4K_DIR, "BODKA_4K_Ultra_Realism.ini")}`,
      "PresetTransitionDelay=0",
      "PerformanceMode=0",
      "SkipLoadingDisabledEffects=1",
      "NoReloadOnInit=0",
      "NoEffectCache=0",
      "SavePresetOnExit=0",
      "",
      "[INPUT]",
      "GamepadNavigation=0",
      "KeyEffects=120,0,0,0",
      "KeyNextPreset=122,0,0,0",
      "KeyOverlay=36,0,0,0",
      "KeyPerformanceMode=0,0,0,0",
      "KeyPreviousPreset=0,0,0,0",
      "KeyReload=0,0,0,0",
      "KeyScreenshot=0,0,0,0",
      "",
      "[OVERLAY]",
      "ClockFormat=0",
      "FPSPosition=1",
      "NoFontScaling=0",
      "ShowClock=0",
      "ShowFPS=0",
      "ShowFrameTime=0",
      "ShowPresetName=0",
      "ShowPresetTransitionMessage=0",
      "ShowScreenshotMessage=0",
      "TutorialProgress=4",
      "VariableListUseTabs=0",
      "",
    ].join("\r\n");
    fs.writeFileSync(path.join(REALISM_4K_DIR, "ReShade.ini"), rsIni, "utf8");
  } catch {}
}

enforceCleanModsVault();
ensureBundledRealism4kMod();
try {
  const _bootInstall = resolveGtaInstall();
  if (_bootInstall.gameDir) ensureBodkaIntroEmbedded(_bootInstall.gameDir);
} catch {}

function scanAllMods() {
  enforceCleanModsVault();
  const st = loadModsState();
  const list = [];
  if (!fs.existsSync(OVERDRIVE_MODS_VAULT_DIR)) return { ok: true, mods: list, enabledCount: 0, totalCount: 0 };

  for (const ent of fs.readdirSync(OVERDRIVE_MODS_VAULT_DIR, { withFileTypes: true })) {
    const full = path.join(OVERDRIVE_MODS_VAULT_DIR, ent.name);
    if (ent.isFile() && /\.(dll|asi|asi\.disabled)$/i.test(ent.name)) {
      const sz = fs.statSync(full).size;
      const meta = MOD_META[ent.name] || {};
      const type = meta.type || (/\.dll$/i.test(ent.name) ? "dll" : "asi");
      list.push({
        id: ent.name,
        file: ent.name,
        name: meta.name || ent.name.replace(/\.(dll|asi|disabled)$/gi, ""),
        desc: meta.desc || (type === "dll" ? "مكتبة مود (DLL) داخل المحرك." : "إضافة لعبة (ASI)."),
        type,
        typeLabel: meta.typeLabel || (type === "dll" ? "DLL" : "ASI"),
        featured: !!meta.featured,
        hotkeys: meta.hotkeys || "",
        size: sz,
        enabled: !!st.enabled[ent.name],
      });
    } else if (ent.isDirectory() && ent.name === "scripts") {
      try {
        for (const sub of fs.readdirSync(full, { withFileTypes: true })) {
          if (!sub.isDirectory()) continue;
          const id = `scripts/${sub.name}`;
          list.push({
            id,
            file: id,
            name: sub.name,
            desc: "سكربت إضافي (Lua / Script) يعمل عبر ViceHook.",
            type: "script",
            typeLabel: "سكربت",
            size: 0,
            enabled: !!st.enabled[id],
          });
        }
      } catch {}
    } else if (ent.isDirectory() && ent.name === "stream") {
      let count = 0;
      let totalSize = 0;
      try {
        for (const sf of fs.readdirSync(full, { withFileTypes: true })) {
          if (sf.isFile()) { count++; totalSize += fs.statSync(path.join(full, sf.name)).size; }
        }
      } catch {}
      if (count > 0) {
        list.push({
          id: "stream",
          file: "stream",
          name: `حزمة السيارات والملفات المضافة (${count} ملف)`,
          desc: "نماذج سيارات وملفات بث داخل العالم (تشمل كامري والمركبات المضافة).",
          type: "stream",
          typeLabel: "سيارات/بث",
          size: totalSize,
          enabled: !!st.enabled["stream"],
        });
      }
    }
  }

  list.sort((a, b) => (b.featured ? 1 : 0) - (a.featured ? 1 : 0) || a.type.localeCompare(b.type) || a.name.localeCompare(b.name, "ar"));
  return {
    ok: true,
    modsDir: OVERDRIVE_MODS_VAULT_DIR,
    mods: list,
    realism4kEnabled: !!st.enabled[REALISM_4K_MOD_ID],
    realism4kInstalled: fs.existsSync(path.join(OVERDRIVE_MODS_VAULT_DIR, REALISM_4K_MOD_ID)),
    enabledCount: list.filter((m) => m.enabled).length,
    totalCount: list.length,
  };
}

function linkOrCopySync(src, dst) {
  try { fs.linkSync(src, dst); } catch { fs.copyFileSync(src, dst); }
}

function copyDirShallowOrLink(srcDir, dstDir) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const s = path.join(srcDir, ent.name);
    const d = path.join(dstDir, ent.name);
    if (ent.isDirectory()) copyDirShallowOrLink(s, d);
    else if (ent.isFile()) linkOrCopySync(s, d);
  }
}

function prepareActiveModsDir() {
  enforceCleanModsVault();
  const st = loadModsState();
  const enabledIds = Object.entries(st.enabled || {}).filter(([, v]) => !!v).map(([k]) => k);
  try { fs.rmSync(ACTIVE_MODS_DIR, { recursive: true, force: true }); } catch {}
  fs.mkdirSync(EMPTY_MODS_DIR, { recursive: true });
  if (enabledIds.length === 0) return { hasMods: false, dir: EMPTY_MODS_DIR, count: 0 };

  fs.mkdirSync(ACTIVE_MODS_DIR, { recursive: true });

  const needsViceHook = enabledIds.some((id) => /\.asi(\.disabled)?$/i.test(id) || id.startsWith("scripts/") || id === "stream");
  const finalSet = new Set(enabledIds);
  if (needsViceHook && fs.existsSync(path.join(OVERDRIVE_MODS_VAULT_DIR, "ViceHook.dll"))) {
    finalSet.add("ViceHook.dll");
  }

  let linked = 0;
  for (const id of finalSet) {
    if (id.startsWith("scripts/")) {
      const sub = id.split("/")[1];
      const src = path.join(OVERDRIVE_MODS_VAULT_DIR, "scripts", sub);
      if (fs.existsSync(src)) { copyDirShallowOrLink(src, path.join(ACTIVE_MODS_DIR, "scripts", sub)); linked++; }
      continue;
    }
    if (id === "stream") {
      const src = path.join(OVERDRIVE_MODS_VAULT_DIR, "stream");
      if (fs.existsSync(src)) { copyDirShallowOrLink(src, path.join(ACTIVE_MODS_DIR, "stream")); linked++; }
      continue;
    }
    const src = path.join(OVERDRIVE_MODS_VAULT_DIR, id);
    if (!fs.existsSync(src)) continue;
    const dstName = id.replace(/\.disabled$/i, "");
    linkOrCopySync(src, path.join(ACTIVE_MODS_DIR, dstName));
    linked++;
    const base = dstName.replace(/\.(dll|asi)$/i, "");
    const ini = path.join(OVERDRIVE_MODS_VAULT_DIR, `${base}.ini`);
    if (fs.existsSync(ini)) linkOrCopySync(ini, path.join(ACTIVE_MODS_DIR, `${base}.ini`));
    const companionDir = path.join(OVERDRIVE_MODS_VAULT_DIR, base);
    if (fs.existsSync(companionDir) && fs.statSync(companionDir).isDirectory()) {
      copyDirShallowOrLink(companionDir, path.join(ACTIVE_MODS_DIR, base));
    }
  }
  return linked > 0 ? { hasMods: true, dir: ACTIVE_MODS_DIR, count: linked } : { hasMods: false, dir: EMPTY_MODS_DIR, count: 0 };
}

function buildRealGtaLaunchSpec() {
  const core = resolveEngineCore();
  if (!core) return { ok: false, error: "engine_core_missing", code: "BDK-102945-1", message: "ملف BodkaEngineCore.exe غير موجود. حمّل أو ثبّت حزمة BODKA أولاً." };
  const install = resolveGtaInstall();
  if (!install.gameExe) return { ok: false, error: "game_exe_missing", code: "BDK-102945-2", message: "لم يتم العثور على مجلد لعبة قراند 6. حدّده من الإعدادات ← رسوميات قراند ← مجلد اللعبة." };

  ensureInGamePlayStationTheme();

  let odCfg = { values: {} };
  try {
    if (fs.existsSync(OVERDRIVE_CONFIG_FILE)) {
      odCfg = JSON.parse(fs.readFileSync(OVERDRIVE_CONFIG_FILE, "utf8")) || { values: {} };
    }
  } catch {}
  const vals = odCfg.values || {};

  let ps5Gfx = {};
  try {
    if (fs.existsSync(GTA_CONFIG_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(GTA_CONFIG_FILE, "utf8"));
      ps5Gfx = parsed?.graphics || {};
    }
  } catch {}

  const realismOn = isRealism4kModEnabled();
  const resMap = { "720p": "1280x720", "1080p": "1920x1080", "1440p": "2560x1440", "2160p": "3840x2160" };
  const resolution = realismOn ? "3840x2160" : (resMap[ps5Gfx.resolution] || vals.resolution || "1920x1080");
  // Prefer stable 2x on <=16GB RAM / <=8GB VRAM PCs unless user explicitly requests another valid tier
  const totalRamGb = os.totalmem() / (1024 * 1024 * 1024);
  const lowRam = totalRamGb <= 18.5;
  const gpuProf = detectHostGpuProfile();
  const hwGuard = getHwProfileSync();
  let fg = realismOn ? "2x" : ((ps5Gfx.frameGen && ps5Gfx.frameGen !== "auto") ? ps5Gfx.frameGen : "2x");
  if (fg === "3x" && !hwGuard.mfg3x) fg = "2x"; // 3X needs RTX 50 — never pass an unsupported tier to the engine
  // Every PS5 menu choice (or BODKA 4K Ultra Realism profile) is written into the real engine settings right before launch
  if (realismOn || Object.keys(ps5Gfx).length) writeOverdriveSettingsFromGfx(ps5Gfx, hwGuard);
  const fgDriver = realismOn ? (hwGuard.dlssFg ? "dlss" : "fsr") : (lowRam ? "fsr" : gpuProf.autoFrameGenerator);
  // Keep series-s memory layout on <=18.5GB RAM PCs even with 4K Realism ON so it reuses the warm pipeline cache & avoids 5GB RAM stall!
  const effectiveConsole = (realismOn && !lowRam) ? "series-x" : (vals.console || "series-s");
  const bundledRoot = getBundledRuntimeRoot();
  const gameExe = install.gameExe;
  const gameDir = path.dirname(gameExe);
  ensureBodkaIntroEmbedded(gameDir);
  const cacheDir = odCfg.cacheDir || OVERDRIVE_CACHE_DIR;
  const dataDir = odCfg.dataDir || OVERDRIVE_DATA_DIR;
  let shaderReplace = path.join(core.root, "shader-replace");
  if (!fs.existsSync(shaderReplace)) {
    const donor = getRuntimeCandidates()
      .map((d) => path.join(d, "shader-replace"))
      .find((p) => fs.existsSync(p));
    if (donor) {
      try {
        fs.cpSync(donor, shaderReplace, { recursive: true });
      } catch {
        shaderReplace = donor;
      }
    } else {
      try { fs.mkdirSync(shaderReplace, { recursive: true }); } catch {}
    }
  }

  const pickRtDir = (sub, marker) => {
    const u = path.join(USER_RUNTIME_ROOT, sub);
    if (fs.existsSync(path.join(u, marker))) return u;
    return path.join(bundledRoot, sub);
  };

  const env = {
    NO_COLOR: "1",
    BODKA_UNIFIED_OVERLAY: "1",
    LARP_LOG: vals.log_level || "info",
    LARP_GAME_DIR: gameDir,
    LARP_CACHE_DIR: cacheDir,
    LARP_DATA_DIR: dataDir,
    LARP_SHADER_REPLACE: shaderReplace,
    LARP_DLSS_PATH: pickRtDir("dlss", "nvngx_dlss.dll"),
    LARP_FSR_PATH: pickRtDir("fsr", "amd_fidelityfx_upscaler_dx12.dll"),
    LARP_XESS_PATH: pickRtDir("xess", "libxess.dll"),
    LARP_RESOLUTION: resolution,
    // Essential Core Feature: Automatic Frame Generation is ALWAYS ON unless explicitly disabled
    LARP_FRAME_GENERATION: fg,
    LARP_FRAME_GENERATOR: fgDriver,
    LARP_SUBRENDER_WORKERS: "5",
    LARP_LAZY_PIPELINES: "1",
    LARP_AUDIO_ASYNC: "1",
    LARP_HIDE_PAD_CURSOR: "1",
    // Balanced RAM/VRAM shields — 512 MB floor prevents pipeline compiler deadlock (paused=true) on 16GB RAM PCs!
    LARP_HOST_RAM_FLOOR_MB: "512",
    LARP_INFLATE_CACHE_MB: "256",
    LARP_DRIVER_CACHE_TRIM: "1",
    LARP_COMPACT_TEXTURES: "1",
    LARP_KEEP_MIN_FREE_MB: "512",
    LARP_KEPT_MIPS_MB: "256",
    LARP_DSTORAGE_CACHE_GB: "1",
    PATH: `${USER_RUNTIME_ROOT};${bundledRoot};${process.env.PATH || ""}`,
  };
  const slDir = pickRtDir("streamline", "sl.interposer.dll");
  if (fs.existsSync(path.join(slDir, "sl.interposer.dll"))) env.LARP_STREAMLINE_DIR = slDir;
  // ALL mods are STRICTLY OFF by default — LARP_MODS_DIR points to EmptyMods (0 files) unless user explicitly enables a mod!
  const activeMods = prepareActiveModsDir();
  syncRealism4kRuntimeBridge(realismOn, core.root);
  env.LARP_MODS_DIR = activeMods.dir || EMPTY_MODS_DIR;
  env.LARP_MODS_DIR_ONLY = "1";
  if (ps5Gfx.vsync === true && (!fg || fg === "off")) env.LARP_VSYNC = "1";
  if (realismOn) {
    env.LARP_ANISO_16 = "1";
    env.LARP_RT_FAST_TRACE = "1";
    env.LARP_RT_PHASE_BOOST = "1";
    env.LARP_FRAME_WARP_WITH_FG = "1";
    env.LARP_WEATHER_FIX = "1";
    env.LARP_RAIN_FIX = "1";
    // NEVER set LARP_WATER_TAPS (in LATER_SWITCHES) — it sets EffectiveSettings::custom()=true & invalidates the 197MB pre-warmed shader cache!
    if (hwGuard.rtCapable && !lowRam) {
      env.LARP_RT = "hardware";
      env.LARP_RR = "1";
      env.LARP_FULL_REFLECTIONS = "1";
    }
    if (hwGuard.gpuVendor === "nvidia" && hwGuard.rtCapable) {
      env.LARP_DLSS_PRESET = "K"; // NVIDIA DLSS 4 Transformer model
    }
  } else {
    if (ps5Gfx.rayTracing && ps5Gfx.rayTracing !== "off") env.LARP_RT = "hardware";
    if (vals.dlss_preset && vals.dlss_preset !== "auto") env.LARP_DLSS_PRESET = String(vals.dlss_preset);
  }

  const args = [
    "run",
    gameExe,
    "--execute",
    "--console",
    effectiveConsole,
    "--unimplemented",
    vals.unimplemented || "trap",
  ];
  const requestedStreamBudget = Number(vals.stream_budget || 0);
  const effectiveStreamBudget = realismOn
    ? (lowRam ? 2048 : 4096)
    : (lowRam
      ? Math.min(requestedStreamBudget > 0 ? requestedStreamBudget : 2048, 2048)
      : (vals.stream_budget && vals.stream_budget !== "auto" ? requestedStreamBudget : 0));
  if (effectiveStreamBudget > 0) args.push("--stream-budget", String(effectiveStreamBudget));
  if (realismOn && hwGuard.vramGb >= 12) {
    args.push("--card-budget", String(Math.max(8192, Math.min(14336, Math.round((hwGuard.vramGb - 2) * 1024)))));
  } else if (vals.card_budget && vals.card_budget !== "auto") {
    args.push("--card-budget", String(vals.card_budget));
  }
  args.push("--");
  if (vals.skip_intro !== "off") args.push("-skipToIIS");

  return {
    ok: true,
    exe: core.exe,
    root: core.root,
    args,
    env,
    logFile: GTA_LAUNCH_LOG,
    game: gameExe,
    console: effectiveConsole,
    resolution,
    frameGen: fg,
  };
}

function launchRealGta6() {
  const spec = buildRealGtaLaunchSpec();
  if (!spec.ok) return spec;

  if (activeGtaProc && !activeGtaProc.killed && activeGtaProc.exitCode === null) {
    return { ok: true, alreadyRunning: true, pid: activeGtaProc.pid, engine: spec.exe, game: spec.game };
  }

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const logFd = fs.openSync(spec.logFile, "w");
  fs.writeSync(logFd, `[BODKA PS5] Launching: "${spec.exe}" ${spec.args.join(" ")}\n[BODKA PS5] CWD: ${spec.root}\n[BODKA PS5] RES=${spec.resolution} FG=${spec.frameGen} CONSOLE=${spec.console}\n\n`);

  const child = spawn(spec.exe, spec.args, {
    cwd: spec.root,
    env: { ...process.env, ...spec.env },
    detached: true,
    stdio: ["ignore", logFd, logFd],
    windowsHide: false,
  });
  activeGtaProc = child;
  child.on("exit", () => {
    try { fs.closeSync(logFd); } catch {}
    if (activeGtaProc === child) activeGtaProc = null;
  });
  child.unref();

  return {
    ok: true,
    launched: true,
    action: "launched_gta6_real",
    pid: child.pid,
    engine: spec.exe,
    game: spec.game,
    console: spec.console,
    resolution: spec.resolution,
    frameGen: spec.frameGen,
    log: spec.logFile,
  };
}

fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });

let pendingAuth = null; // { requestId, proof, url, startedAt }
let guestSession = null; // Temporary in-memory only (deleted when closing, matching real PS5)

let dlState = {
  gameId: "bodka-gta-native",
  status: "idle", // idle | downloading | paused | error | completed
  phase: "",
  done: 0,
  total: EXPECTED_SETUP_SIZE,
  speed: 0,
  eta: 0,
  error: "",
  install: true,
  source: "bodka",
};
let activeDlReq = null;
let lastSpeedAt = 0;
let lastSpeedBytes = 0;

function isSetupDownloaded() {
  try {
    if (!fs.existsSync(GTA_SETUP_FILE)) return false;
    const st = fs.statSync(GTA_SETUP_FILE);
    return st.size >= 10 * 1024 * 1024;
  } catch {
    return false;
  }
}

function loadAccount() {
  try {
    if (!fs.existsSync(ACCOUNT_FILE)) return null;
    return JSON.parse(fs.readFileSync(ACCOUNT_FILE, "utf8"));
  } catch {
    return null;
  }
}

function saveAccount(acc) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(ACCOUNT_FILE, JSON.stringify(acc, null, 2), "utf8");
  guestSession = null;
  return acc;
}

function clearAccount() {
  guestSession = null;
  try { fs.unlinkSync(ACCOUNT_FILE); } catch {}
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => { raw += c; if (raw.length > 65536) req.destroy(); });
    req.on("end", () => {
      try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve({}); }
    });
    req.on("error", () => resolve({}));
  });
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(obj));
}

function openExternalUrl(url) {
  try {
    if (/^https?:\/\//i.test(url)) {
      spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
        detached: true,
        stdio: "ignore",
        windowsHide: true,
      }).unref();
    }
  } catch {}
}

// ==================== 3-ANCHOR WINDOWS HARDWARE FINGERPRINT & AEGIS PC SHIELD ====================
const ROAMING_APPDATA = process.env.APPDATA || LOCAL_APPDATA;
const ANCHOR_PATHS = [
  path.join(LOCAL_APPDATA, "BODKA", "NexusAnchor", "anchor.id"),
  path.join(ROAMING_APPDATA, "BODKA", "NexusAnchor", "anchor.id"),
];

function sha256Hex(str) {
  return crypto.createHash("sha256").update(String(str), "utf8").digest("hex");
}

function resolveWindowsMachineGuidHash32() {
  try {
    const out = execSync(
      'reg query "HKLM\\SOFTWARE\\Microsoft\\Cryptography" /v MachineGuid',
      { encoding: "utf8", timeout: 2500, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }
    );
    const m = out.match(/MachineGuid\s+REG_SZ\s+([^\r\n]+)/i);
    if (m && m[1]?.trim()) {
      return sha256Hex(`bdk-mg|${m[1].trim().toLowerCase()}`).slice(0, 32);
    }
  } catch {}
  return sha256Hex(`bdk-mg-fallback|${os.hostname()}|${os.userInfo().username}`).slice(0, 32);
}

function resolveHardwareCpuRamHash32() {
  const cpus = os.cpus() || [];
  const cpuModel = (cpus[0]?.model || "cpu").trim();
  const raw = `bdk-hw|${cpuModel}|${cpus.length}|${os.totalmem()}|${os.arch()}|${os.platform()}`;
  return sha256Hex(raw).slice(0, 32);
}

function resolvePersistentDualAnchorHash32() {
  let found = "";
  for (const p of ANCHOR_PATHS) {
    try {
      if (fs.existsSync(p)) {
        const v = fs.readFileSync(p, "utf8").trim();
        if (v.length >= 24) { found = v; break; }
      }
    } catch {}
  }
  if (!found) {
    found = crypto.randomBytes(24).toString("hex");
  }
  // Self-heal across both Local & Roaming AppData so deleting one folder cannot bypass device quota
  for (const p of ANCHOR_PATHS) {
    try {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      if (!fs.existsSync(p)) fs.writeFileSync(p, found, "utf8");
    } catch {}
  }
  return sha256Hex(`bdk-da|${found}`).slice(0, 32);
}

const HW_ANCHOR_MG = resolveWindowsMachineGuidHash32();
const HW_ANCHOR_HW = resolveHardwareCpuRamHash32();
const HW_ANCHOR_DA = resolvePersistentDualAnchorHash32();
const PC_DEVICE_ID = "DEV-" + sha256Hex(`${HW_ANCHOR_MG}|${HW_ANCHOR_HW}|${HW_ANCHOR_DA}`).slice(0, 12).toUpperCase();

function buildDeviceProofHeader() {
  const ts = Math.floor(Date.now() / 1000) + dpopClockOffsetSec;
  const sig = crypto
    .createHmac("sha256", `bodka-dev-proof-v1:${PC_DEVICE_ID}`)
    .update(`v1.${HW_ANCHOR_MG}.${HW_ANCHOR_HW}.${HW_ANCHOR_DA}.${ts}`)
    .digest("hex")
    .slice(0, 32);
  return `v1.${HW_ANCHOR_MG}.${HW_ANCHOR_HW}.${HW_ANCHOR_DA}.${ts}.${sig}`;
}

const PROTECTED_CORE_FILES = [
  fileURLToPath(import.meta.url),
  path.join(ROOT, "js", "bodka-cloud-pc.js"),
  path.join(ROOT, "js", "ps5-auth-wizard.js"),
  path.join(ROOT, "js", "bodka-bridge.js"),
];

function computeCoreIntegrityHash() {
  const h = crypto.createHash("sha256");
  let count = 0;
  for (const fp of PROTECTED_CORE_FILES) {
    try {
      if (fs.existsSync(fp)) {
        h.update(fs.readFileSync(fp));
        count++;
      }
    } catch {}
  }
  return { hash: h.digest("hex").slice(0, 24), count };
}

const BASELINE_CORE_INTEGRITY = computeCoreIntegrityHash();
const pcSecurityState = {
  deviceId: PC_DEVICE_ID,
  coreHash: BASELINE_CORE_INTEGRITY.hash,
  fileChecks: BASELINE_CORE_INTEGRITY.count,
  tamperFlags: new Set(),
  banned: false,
  banReason: "",
  maintenanceMode: false,
  maintenanceMessage: "",
  lastSyncAt: null,
};

async function syncPcAegisTelemetry(event = "heartbeat") {
  try {
    const cur = computeCoreIntegrityHash();
    if (cur.count === BASELINE_CORE_INTEGRITY.count && cur.hash !== BASELINE_CORE_INTEGRITY.hash) {
      pcSecurityState.tamperFlags.add("PC_CORE_FILES_TAMPERED");
    }
    const acc = guestSession || loadAccount();
    const cpus = os.cpus() || [];
    const payload = {
      deviceId: PC_DEVICE_ID,
      event,
      accountName: acc?.onlineId || acc?.googleName || "مستخدم PC",
      authenticated: !!(acc && !acc.guest && acc.session),
      model: `${(cpus[0]?.model || "Windows PC").trim().slice(0, 34)}`,
      osRelease: `${os.release()}`,
      cpuCores: cpus.length,
      totalRamMb: Math.round(os.totalmem() / 1048576),
      availableRamMb: Math.round(os.freemem() / 1048576),
      appVersion: `${CLIENT_VERSION}-PS5-PC`,
      coreHash: cur.hash,
      fileChecks: cur.count,
      tamperFlags: Array.from(pcSecurityState.tamperFlags),
    };
    const r = await fetch(`${PUBLIC_BASE}/queue-chat/pc/telemetry`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Bodka-Device-Id": PC_DEVICE_ID,
        "X-Bodka-Client-Version": CLIENT_VERSION,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(6000),
    });
    if (r.ok) {
      const j = await r.json();
      pcSecurityState.banned = !!j?.banned;
      pcSecurityState.banReason = String(j?.banReason || "");
      pcSecurityState.maintenanceMode = !!j?.maintenanceMode;
      pcSecurityState.maintenanceMessage = String(j?.maintenanceMessage || "");
      pcSecurityState.lastSyncAt = new Date().toISOString();
    }
  } catch {}
}

setTimeout(() => syncPcAegisTelemetry("app_boot"), 2200);
setInterval(() => syncPcAegisTelemetry("heartbeat"), 25000).unref();

let dpopIdentityCache = null;
let dpopClockOffsetSec = 0;

function getOrCreateDpopIdentity() {
  if (dpopIdentityCache) return dpopIdentityCache;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  try {
    if (fs.existsSync(DPOP_KEY_FILE)) {
      const saved = JSON.parse(fs.readFileSync(DPOP_KEY_FILE, "utf8"));
      if (saved?.privateJwk && saved?.publicJwk) {
        const privateKey = crypto.createPrivateKey({ key: saved.privateJwk, format: "jwk" });
        dpopIdentityCache = { privateKey, publicJwk: saved.publicJwk };
        return dpopIdentityCache;
      }
    }
  } catch {}
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
  const pub = publicKey.export({ format: "jwk" });
  const priv = privateKey.export({ format: "jwk" });
  const publicJwk = { crv: "P-256", kty: "EC", x: pub.x, y: pub.y };
  fs.writeFileSync(DPOP_KEY_FILE, JSON.stringify({ publicJwk, privateJwk: priv, createdAt: new Date().toISOString() }, null, 2), "utf8");
  dpopIdentityCache = { privateKey, publicJwk };
  return dpopIdentityCache;
}

function b64Url(buf) {
  return Buffer.from(buf).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function buildDpopProof(method, targetUrlObj, bearerToken = "") {
  const { privateKey, publicJwk } = getOrCreateDpopIdentity();
  const header = b64Url(JSON.stringify({ typ: "dpop+jwt", alg: "ES256", jwk: publicJwk }));
  const claims = {
    htm: String(method || "GET").toUpperCase(),
    htu: `${targetUrlObj.origin}${targetUrlObj.pathname}`,
    iat: Math.floor(Date.now() / 1000) + dpopClockOffsetSec,
    jti: crypto.randomUUID(),
  };
  if (bearerToken) {
    claims.ath = b64Url(crypto.createHash("sha256").update(bearerToken, "utf8").digest());
  }
  const payload = b64Url(JSON.stringify(claims));
  const signingInput = `${header}.${payload}`;
  const sig = crypto.sign("sha256", Buffer.from(signingInput, "utf8"), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${signingInput}.${b64Url(sig)}`;
}

async function gwFetch(route, opts = {}, _retried = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 14000);
  try {
    const targetUrl = new URL(route, GATEWAY);
    const method = String(opts.method || "GET").toUpperCase();
    const rawHeaders = { ...(opts.headers || {}) };
    const authHdr = String(rawHeaders.Authorization || rawHeaders.authorization || "");
    const bearer = authHdr.startsWith("Bearer ") ? authHdr.slice(7).trim() : "";
    const dpop = buildDpopProof(method, targetUrl, bearer);

    const res = await fetch(targetUrl, {
      ...opts,
      method,
      signal: controller.signal,
      headers: {
        "X-Bodka-Client-Version": CLIENT_VERSION,
        "X-Bodka-Platform": "windows-ps5",
        "X-Bodka-Device-Id": PC_DEVICE_ID,
        "X-Bodka-Device-Proof": buildDeviceProofHeader(),
        DPoP: dpop,
        ...rawHeaders,
      },
    });

    const srvDate = res.headers.get("date");
    if (srvDate) {
      const parsedMs = Date.parse(srvDate);
      if (Number.isFinite(parsedMs) && parsedMs > 1_600_000_000_000) {
        dpopClockOffsetSec = Math.round((parsedMs - Date.now()) / 1000);
      }
    }

    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch {}

    // Auto-heal clock skew / transient JTI collision once with freshly synced server clock
    if (!_retried && res.status === 401 && /dpop_stale_iat|dpop_replay_jti|dpop_missing_iat/i.test(text)) {
      return await gwFetch(route, opts, true);
    }

    return { ok: res.ok, status: res.status, json, text };
  } finally {
    clearTimeout(timer);
  }
}

function pickBestInstallGameDir() {
  const saved = loadSavedGtaPath();
  if (saved) return saved;
  for (const drive of ["D:", "E:", "F:", "C:"]) {
    try {
      if (fs.existsSync(`${drive}\\`)) {
        if (fs.statfsSync) {
          const s = fs.statfsSync(`${drive}\\`);
          const freeGb = (s.bavail * s.bsize) / 1024 ** 3;
          if (freeGb >= 210) return `${drive}\\Games\\GTA6\\Game`;
        }
      }
    } catch {}
  }
  return "C:\\Games\\GTA6\\Game";
}

async function downloadSingleFileWithResume(targetUrl, destFile, onChunkBytes) {
  fs.mkdirSync(path.dirname(destFile), { recursive: true });
  const partFile = destFile + ".part";
  let existing = 0;
  try {
    if (fs.existsSync(partFile)) existing = fs.statSync(partFile).size;
  } catch {}

  return await new Promise((resolve, reject) => {
    const follow = (urlStr, hops = 5) => {
      const u = new URL(urlStr);
      const mod = u.protocol === "https:" ? https : http;
      const headers = { "User-Agent": `BODKA-PS5-Edition/${CLIENT_VERSION}` };
      if (existing > 0) headers.Range = `bytes=${existing}-`;
      const req = mod.get(urlStr, { headers }, (resp) => {
        if ([301, 302, 303, 307, 308].includes(resp.statusCode || 0) && resp.headers.location && hops > 0) {
          resp.resume();
          follow(new URL(resp.headers.location, urlStr).href, hops - 1);
          return;
        }
        const isPartial = resp.statusCode === 206 && existing > 0;
        if (resp.statusCode !== 200 && !isPartial) {
          resp.resume();
          activeDlReq = null;
          reject(new Error(`HTTP ${resp.statusCode}`));
          return;
        }
        if (!isPartial && existing > 0) {
          onChunkBytes(-existing);
          existing = 0;
        }
        const cl = Number(resp.headers["content-length"] || 0);
        const totalForFile = isPartial ? existing + cl : cl;
        const out = fs.createWriteStream(partFile, { flags: isPartial ? "a" : "w" });
        resp.on("data", (chunk) => {
          onChunkBytes(chunk.length, totalForFile);
        });
        resp.pipe(out);
        out.on("finish", () => {
          out.close(() => {
            try { fs.renameSync(partFile, destFile); } catch {}
            activeDlReq = null;
            resolve(destFile);
          });
        });
        out.on("error", (err) => {
          activeDlReq = null;
          reject(err);
        });
      });
      req.on("error", (err) => {
        activeDlReq = null;
        reject(err);
      });
      activeDlReq = req;
    };
    follow(targetUrl);
  });
}

function startRealDownload(gameId, customTargetDir = "") {
  if (dlState.status === "downloading") return { ok: true, already: true, state: dlState };
  const installDir = customTargetDir ? String(customTargetDir).trim() : pickBestInstallGameDir();
  dlState = {
    gameId: gameId || "bodka-gta-native",
    status: "downloading",
    phase: "manifest_check",
    currentFile: "فحص حزمة قراند 6 الكاملة (208.4 GB)…",
    targetDir: installDir,
    done: 0,
    total: FULL_GTA6_TOTAL_BYTES,
    fullGameBytes: FULL_GTA6_TOTAL_BYTES,
    speed: 0,
    eta: 0,
    error: "",
    install: true,
    source: "bodka-208gb",
  };
  lastSpeedAt = Date.now();
  lastSpeedBytes = 0;

  const updateSpeed = (deltaBytes, maybeSingleTotal = 0) => {
    dlState.done = Math.max(0, dlState.done + deltaBytes);
    if (maybeSingleTotal > 0 && dlState.source === "bodka-bootstrapper") {
      dlState.total = maybeSingleTotal;
    }
    const now = Date.now();
    const dt = (now - lastSpeedAt) / 1000;
    if (dt >= 0.45) {
      dlState.speed = Math.max(0, (dlState.done - lastSpeedBytes) / dt);
      dlState.eta = dlState.speed > 0 ? Math.max(0, (dlState.total - dlState.done) / dlState.speed) : 0;
      lastSpeedAt = now;
      lastSpeedBytes = dlState.done;
    }
  };

  (async () => {
    try {
      // 1) Check for multi-archive 208.4 GB manifest (local override or distribution CDN)
      let manifest = null;
      const localManifestPath = path.join(DATA_DIR, "gta6-208gb-manifest.json");
      if (fs.existsSync(localManifestPath)) {
        try { manifest = JSON.parse(fs.readFileSync(localManifestPath, "utf8")); } catch {}
      }
      if (!manifest) {
        try {
          const mr = await fetch(`${PUBLIC_BASE}/distribution/gta6-208gb-manifest.json`, { signal: AbortSignal.timeout(4500) });
          if (mr.ok) manifest = await mr.json();
        } catch {}
      }

      if (manifest && Array.isArray(manifest.files) && manifest.files.length > 0) {
        dlState.phase = "downloading_208gb";
        dlState.total = manifest.files.reduce((s, f) => s + (Number(f.bytes) || 0), 0) || FULL_GTA6_TOTAL_BYTES;
        dlState.done = 0;
        for (const f of manifest.files) {
          const dst = path.join(installDir, String(f.path || f.name).replace(/\//g, path.sep));
          const part = dst + ".part";
          if (fs.existsSync(dst) && (!f.bytes || fs.statSync(dst).size === Number(f.bytes))) {
            dlState.done += Number(f.bytes || fs.statSync(dst).size);
          } else if (fs.existsSync(part)) {
            dlState.done += fs.statSync(part).size;
          }
        }
        lastSpeedBytes = dlState.done;

        for (const f of manifest.files) {
          if (dlState.status !== "downloading") return;
          const relName = String(f.path || f.name);
          const dst = path.join(installDir, relName.replace(/\//g, path.sep));
          if (fs.existsSync(dst) && (!f.bytes || fs.statSync(dst).size === Number(f.bytes))) continue;
          dlState.currentFile = path.basename(dst);
          await downloadSingleFileWithResume(f.url, dst, (delta) => updateSpeed(delta));
        }

        fs.mkdirSync(DATA_DIR, { recursive: true });
        const exePath = path.join(installDir, "game_scarlett_master.exe");
        fs.writeFileSync(GTA_PATH_FILE, JSON.stringify({ gameDir: installDir, gameExe: exePath, updatedAt: new Date().toISOString() }, null, 2), "utf8");
        ensureBodkaIntroEmbedded(installDir);
        dlState.status = "completed";
        dlState.phase = "completed";
        dlState.done = dlState.total;
        dlState.speed = 0;
        dlState.eta = 0;
        return;
      }

      // 2) Resumable BODKA v10.0.1 PC package download (saved accurately as .zip — never renamed to .exe!)
      dlState.source = "bodka-bootstrapper";
      dlState.phase = "downloading";
      dlState.currentFile = `BODKA-PS5-Edition-${CLIENT_VERSION}-win-x64.zip (تحديث وحزمة التشغيل الرسمية)`;
      dlState.total = EXPECTED_SETUP_SIZE;
      const existingPart = fs.existsSync(GTA_SETUP_FILE + ".part") ? fs.statSync(GTA_SETUP_FILE + ".part").size : 0;
      dlState.done = existingPart;
      lastSpeedBytes = existingPart;

      await downloadSingleFileWithResume(DOWNLOAD_URL, GTA_SETUP_FILE, (delta, tot) => updateSpeed(delta, tot));
      dlState.status = "completed";
      dlState.phase = "installer_ready";
      dlState.done = dlState.total;
      dlState.speed = 0;
      dlState.eta = 0;
      try {
        if (GTA_SETUP_FILE.toLowerCase().endsWith(".exe")) {
          spawnDetachedExe(GTA_SETUP_FILE);
        } else {
          spawn("explorer.exe", ["/select,", GTA_SETUP_FILE], { detached: true, stdio: "ignore" }).unref();
        }
      } catch {}
    } catch (err) {
      if (dlState.status === "paused") return;
      dlState.status = "error";
      dlState.error = String(err?.message || "network_error");
    }
  })();

  return { ok: true, state: dlState };
}

function spawnDetachedExe(exePath, args = []) {
  const cwd = path.dirname(exePath);
  const child = spawn(exePath, args, {
    cwd,
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  child.unref();
  return { ok: true, launched: true, exe: exePath, cwd };
}

function handleBodkaAction(id) {
  if (id === "bodka-discord") {
    openExternalUrl(DISCORD_INVITE_URL);
    return { ok: true, action: "discord" };
  }
  if (id === "bodka-website") {
    openExternalUrl(`${PUBLIC_BASE}/`);
    return { ok: true, action: "website" };
  }
  if (id === "bodka-download") {
    openExternalUrl(DOWNLOAD_URL);
    return { ok: true, action: "download" };
  }
  if (id === "bodka-android-apk") {
    openExternalUrl(ANDROID_APK_URL);
    return { ok: true, action: "android_apk" };
  }
  if (id === "bodka-gta-native") {
    return launchRealGta6();
  }
  if (id === "bodka-ps5-cloud" || id === "bodka-mods-f4" || id === "bodka-gyro-f5") {
    const bodkaExe = resolveBodkaExe();
    if (bodkaExe) {
      return { ...spawnDetachedExe(bodkaExe), action: "launched_bodka", id };
    }
    if (isSetupDownloaded()) {
      return { ...spawnDetachedExe(GTA_SETUP_FILE), action: "launched_setup", id };
    }
    return { ok: false, error: "not_installed" };
  }
  const bodkaExe = resolveBodkaExe();
  if (bodkaExe) {
    return { ...spawnDetachedExe(bodkaExe), action: "launched" };
  }
  if (isSetupDownloaded()) {
    return { ...spawnDetachedExe(GTA_SETUP_FILE), action: "launched_setup" };
  }
  return { ok: false, error: "not_installed" };
}

function validateOnlineId(id) {
  const clean = String(id || "").trim();
  if (!/^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(clean)) {
    return { ok: false, error: "يجب أن يبدأ بحرف إنجليزي ويكون من 3 إلى 16 خانة (حروف، أرقام، _ أو -)." };
  }
  return { ok: true, onlineId: clean };
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".ogg": "audio/ogg",
  ".bin": "application/octet-stream",
  ".r8": "application/octet-stream",
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);

  // 1) Live BODKA Gateway health
  if (url.pathname === "/api/server/status") {
    const t0 = Date.now();
    try {
      const [h, g, s] = await Promise.all([
        gwFetch("health"),
        gwFetch("v1/google/health"),
        gwFetch("v1/desktop/stream/status"),
      ]);
      return sendJson(res, 200, {
        online: h.ok && !!h.json?.ready,
        gatewayMs: Date.now() - t0,
        service: h.json?.service || "BODKA Gateway",
        version: h.json?.version || "unknown",
        googleConfigured: g.ok && !!g.json?.configured,
        streamConfigured: s.ok && !!s.json?.configured,
      });
    } catch {
      return sendJson(res, 200, { online: false, error: "gateway_unreachable" });
    }
  }

  // 1b) AEGIS PC Security State, Host Watchdog Tamper Receiver & Clean External URL Opener
  if (url.pathname === "/api/security/state" && req.method === "GET") {
    return sendJson(res, 200, {
      ok: true,
      deviceId: PC_DEVICE_ID,
      banned: pcSecurityState.banned,
      banReason: pcSecurityState.banReason,
      tamperFlags: Array.from(pcSecurityState.tamperFlags),
      coreHash: pcSecurityState.coreHash,
      lastSyncAt: pcSecurityState.lastSyncAt,
    });
  }

  if (url.pathname === "/api/security/tamper-signal" && req.method === "POST") {
    const body = await readJsonBody(req);
    const flags = Array.isArray(body.flags) ? body.flags : (body.flag ? [body.flag] : []);
    for (const f of flags) {
      const clean = String(f || "").trim().slice(0, 48);
      if (clean) pcSecurityState.tamperFlags.add(clean);
    }
    syncPcAegisTelemetry("tamper_detected").catch(() => {});
    return sendJson(res, 200, { ok: true, recorded: Array.from(pcSecurityState.tamperFlags) });
  }

  if (url.pathname === "/api/auth/open-url" && req.method === "POST") {
    const body = await readJsonBody(req);
    const target = String(body.url || "").trim();
    if (/^https:\/\/aboodksa\.tail06bf2c\.ts\.net\//i.test(target)) {
      openExternalUrl(target);
      return sendJson(res, 200, { ok: true });
    }
    return sendJson(res, 400, { ok: false, error: "invalid_url" });
  }

  const hasCriticalLocalTamper =
    pcSecurityState.tamperFlags.has("PC_CHEAT_ENGINE_DETECTED") ||
    pcSecurityState.tamperFlags.has("PC_DEBUGGER_DETECTED") ||
    pcSecurityState.tamperFlags.has("PC_CORE_FILES_TAMPERED") ||
    pcSecurityState.tamperFlags.has("PC_MEMORY_INJECTION");

  if ((pcSecurityState.banned || hasCriticalLocalTamper) &&
      (url.pathname.startsWith("/api/cloud/") || url.pathname.startsWith("/api/auth/google/") || url.pathname.startsWith("/api/auth/manual/"))) {
    return sendJson(res, 403, {
      ok: false,
      banned: true,
      deviceId: PC_DEVICE_ID,
      reason: "aegis_device_banned",
      error: pcSecurityState.banReason || "تم قفل الوصول من هذا الجهاز بواسطة نظام حماية BODKA AEGIS لرصد أداة اختراق أو تعديل غير مصرح به.",
      message: pcSecurityState.banReason || "تم قفل الوصول من هذا الجهاز بواسطة نظام حماية BODKA AEGIS لرصد أداة اختراق أو تعديل غير مصرح به.",
    });
  }

  // 2) Real Google OAuth (BODKA 9.0.6 Gateway)
  if (url.pathname === "/api/auth/google/begin" && req.method === "POST") {
    try {
      const r = await gwFetch("v1/desktop/begin", { method: "POST" });
      if (r.status === 426) return sendJson(res, 200, { started: false, error: "client_update_required" });
      if (!r.ok || !r.json?.url) return sendJson(res, 200, { started: false, error: r.json?.error || `http_${r.status}` });
      const parsed = new URL(r.json.url);
      if (parsed.protocol !== "https:" || parsed.hostname !== "aboodksa.tail06bf2c.ts.net" || parsed.pathname !== "/signature/auth/google/start") {
        return sendJson(res, 200, { started: false, error: "unexpected_auth_host" });
      }
      pendingAuth = { requestId: r.json.requestId, proof: r.json.proof, url: parsed.href, startedAt: Date.now() };
      if (url.searchParams.get("noOpen") !== "1") {
        openExternalUrl(parsed.href);
      }
      return sendJson(res, 200, { started: true, url: parsed.href, deviceId: PC_DEVICE_ID });
    } catch {
      return sendJson(res, 200, { started: false, error: "login_start_failed" });
    }
  }

  if (url.pathname === "/api/auth/google/poll" && req.method === "POST") {
    if (!pendingAuth) return sendJson(res, 200, { state: "inactive" });
    try {
      const r = await gwFetch("v1/desktop/poll", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ requestId: pendingAuth.requestId, proof: pendingAuth.proof }),
      });
      if (r.status === 403 || r.json?.state === "blocked") {
        pendingAuth = null;
        return sendJson(res, 200, {
          state: "blocked",
          reason: r.json?.reason || "device_multi_account_blocked",
          message: r.json?.message || "تم منع إضافة حساب إضافي على نفس الجهاز لمنع الاستغلال — سجّل الدخول بحسابك الأساسي.",
        });
      }
      if (r.status === 404 || r.status === 401) { pendingAuth = null; return sendJson(res, 200, { state: "expired" }); }
      if (!r.ok) return sendJson(res, 200, { state: "retry" });
      if (r.json?.state !== "complete") return sendJson(res, 200, { state: "pending" });
      const existing = loadAccount() || {};
      const acc = saveAccount({
        provider: "google",
        session: r.json.session,
        googleName: r.json.name || "Google Player",
        onlineId: existing.onlineId || null,
        connectedAt: new Date().toISOString(),
        serverVerified: true,
      });
      pendingAuth = null;
      syncPcAegisTelemetry("google_login").catch(() => {});
      return sendJson(res, 200, { state: "complete", googleName: acc.googleName, onlineId: acc.onlineId, needsOnlineId: !acc.onlineId });
    } catch {
      return sendJson(res, 200, { state: "retry" });
    }
  }

  if (url.pathname === "/api/auth/google/cancel" && req.method === "POST") {
    const p = pendingAuth; pendingAuth = null;
    if (p) gwFetch("v1/desktop/cancel", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requestId: p.requestId, proof: p.proof }) }).catch(() => {});
    return sendJson(res, 200, { cancelled: true });
  }

  // 3) Server-Verified Manual Account Registration & Login with 6-Digit Email / Discord DM OTP + Anti-Multi-Account Hardware Lock
  if (url.pathname === "/api/auth/manual/begin" && req.method === "POST") {
    const body = await readJsonBody(req);
    try {
      const r = await gwFetch("v1/desktop/manual/begin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: body.mode || "register",
          onlineId: body.onlineId || "",
          email: body.email || "",
          password: body.password || "",
          channel: body.channel || "",
        }),
      });
      return sendJson(res, r.status, r.json || { ok: false, message: "تعذّر بدء التحقق من الحساب اليدوي." });
    } catch {
      return sendJson(res, 502, { ok: false, message: "تعذّر الاتصال بسيرفر التحقق حالياً." });
    }
  }

  // 3c) First-Time Friend Referral Code (+15m each, max 5 uses) & Fair-Queue Terms/Policy Proxy
  if (url.pathname === "/api/policy" && req.method === "GET") {
    try {
      const r = await gwFetch("v1/desktop/policy");
      return sendJson(res, r.status, r.json || { ok: false });
    } catch {
      return sendJson(res, 502, { ok: false, message: "تعذّر تحميل وثيقة الشروط والسياسة حالياً." });
    }
  }

  if (url.pathname.startsWith("/api/account/referral/")) {
    const acc = loadAccount();
    if (!acc?.session) {
      return sendJson(res, 401, { ok: false, needsAuth: true, message: "سجّل الدخول بحسابك أولاً." });
    }
    const authHdr = { Authorization: `Bearer ${acc.session}` };
    const sub = url.pathname.slice("/api/account/referral/".length);
    try {
      if (sub === "status" && req.method === "GET") {
        const r = await gwFetch("v1/desktop/referral/status", { headers: authHdr });
        return sendJson(res, r.status, r.json || { ok: false });
      }
      if (sub === "skip" && req.method === "POST") {
        const r = await gwFetch("v1/desktop/referral/skip", { method: "POST", headers: { ...authHdr, "Content-Type": "application/json" }, body: "{}" });
        return sendJson(res, r.status, r.json || { ok: false });
      }
      if (sub === "redeem" && req.method === "POST") {
        const body = await readJsonBody(req);
        const r = await gwFetch("v1/desktop/referral/redeem", {
          method: "POST",
          headers: { ...authHdr, "Content-Type": "application/json" },
          body: JSON.stringify({ code: body.code || "" }),
        });
        return sendJson(res, r.status, r.json || { ok: false });
      }
    } catch {
      return sendJson(res, 502, { ok: false, message: "تعذّر الاتصال بخادم الدعوات حالياً." });
    }
  }

  // 3b) In-App Discord Account Linking (for 2-Choice Discord DM / Email OTP on Re-Login)
  if (url.pathname.startsWith("/api/account/discord-link/")) {
    const acc = loadAccount();
    if (!acc?.session) {
      return sendJson(res, 401, { ok: false, needsAuth: true, message: "سجّل الدخول بحسابك أولاً قبل ربط ديسكورد." });
    }
    const authHdr = { Authorization: `Bearer ${acc.session}` };
    const sub = url.pathname.slice("/api/account/discord-link/".length);
    try {
      if (sub === "status" && req.method === "GET") {
        const r = await gwFetch("v1/desktop/discord-link/status", { headers: authHdr });
        return sendJson(res, r.status, r.json || { ok: false });
      }
      if (sub === "begin" && req.method === "POST") {
        const body = await readJsonBody(req);
        const r = await gwFetch("v1/desktop/discord-link/begin", {
          method: "POST",
          headers: { ...authHdr, "Content-Type": "application/json" },
          body: JSON.stringify({ discordQuery: body.discordQuery || "" }),
        });
        return sendJson(res, r.status, r.json || { ok: false });
      }
      if (sub === "verify" && req.method === "POST") {
        const body = await readJsonBody(req);
        const r = await gwFetch("v1/desktop/discord-link/verify", {
          method: "POST",
          headers: { ...authHdr, "Content-Type": "application/json" },
          body: JSON.stringify({ challengeId: body.challengeId || "", code: body.code || "" }),
        });
        return sendJson(res, r.status, r.json || { ok: false });
      }
    } catch {
      return sendJson(res, 502, { ok: false, message: "تعذّر الاتصال بخادم الربط حالياً." });
    }
  }

  if (url.pathname === "/api/auth/manual/verify" && req.method === "POST") {
    const body = await readJsonBody(req);
    try {
      const r = await gwFetch("v1/desktop/manual/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          challengeId: body.challengeId || "",
          code: body.code || "",
        }),
      });
      if (r.ok && r.json?.ok && r.json?.session) {
        const oid = r.json.onlineId || r.json.name || "Player";
        const acc = saveAccount({
          provider: "manual",
          session: r.json.session,
          googleName: oid,
          onlineId: oid,
          connectedAt: new Date().toISOString(),
          serverVerified: true,
        });
        syncPcAegisTelemetry("manual_otp_login").catch(() => {});
        return sendJson(res, 200, {
          ok: true,
          authenticated: true,
          provider: "manual",
          onlineId: acc.onlineId,
          googleName: acc.googleName,
          serverVerified: true,
        });
      }
      return sendJson(res, r.status, r.json || { ok: false, message: "رمز التحقق غير صحيح أو منتهي الصلاحية." });
    } catch {
      return sendJson(res, 502, { ok: false, message: "تعذّر تأكيد رمز التحقق مع السيرفر." });
    }
  }

  // 4) Guest quick-play session (temporary only, never saved to disk)
  if (url.pathname === "/api/auth/guest" && req.method === "POST") {
    guestSession = { authenticated: true, provider: "guest", onlineId: "ضيف", googleName: "ضيف مؤقت", guest: true };
    return sendJson(res, 200, guestSession);
  }

  // 5) Current account status (NONE by default for new users!)
  if (url.pathname === "/api/auth/me") {
    if (guestSession) return sendJson(res, 200, guestSession);
    const acc = loadAccount();
    if (!acc || !acc.session) {
      if (acc && !acc.session) clearAccount(); // Drop legacy unverified manual stub so real OTP/Google auth is used
      return sendJson(res, 200, { authenticated: false, deviceId: PC_DEVICE_ID });
    }
    let serverVerified = !!acc.serverVerified;
    let googleName = acc.googleName;
    try {
      const r = await gwFetch("v1/desktop/me", { headers: { Authorization: `Bearer ${acc.session}` } });
      if (r.status === 401) { clearAccount(); return sendJson(res, 200, { authenticated: false, expired: true, deviceId: PC_DEVICE_ID }); }
      if (r.ok && r.json?.name) {
        googleName = r.json.name;
        serverVerified = true;
        saveAccount({ ...acc, googleName, serverVerified: true });
      }
    } catch {}
    return sendJson(res, 200, {
      authenticated: true,
      provider: acc.provider || "google",
      googleName,
      onlineId: acc.onlineId || googleName || null,
      needsOnlineId: !acc.onlineId,
      serverVerified,
      connectedAt: acc.connectedAt,
      deviceId: PC_DEVICE_ID,
    });
  }

  if (url.pathname === "/api/auth/online-id" && req.method === "POST") {
    const body = await readJsonBody(req);
    const v = validateOnlineId(body.onlineId);
    if (!v.ok) return sendJson(res, 400, v);
    const acc = loadAccount();
    if (!acc) return sendJson(res, 401, { ok: false, error: "يجب تسجيل الدخول أولاً." });
    const updated = saveAccount({ ...acc, onlineId: v.onlineId, updatedAt: new Date().toISOString() });
    return sendJson(res, 200, { ok: true, onlineId: updated.onlineId, googleName: updated.googleName, serverVerified: !!updated.serverVerified });
  }

  if (url.pathname === "/api/auth/logout" && req.method === "POST") {
    clearAccount();
    return sendJson(res, 200, { ok: true });
  }

  // 6b) All 6 live BODKA services status (PUBLIC HTTPS — works on every user's PC worldwide!)
  if (url.pathname === "/api/services/status") {
    const results = await Promise.all(
      BODKA_SERVICES.map(async (svc) => {
        const t0 = Date.now();
        try {
          const r = await fetch(svc.probeUrl, { method: svc.method || "GET", signal: AbortSignal.timeout(4500) });
          return {
            id: svc.id,
            name: svc.name,
            online: r.ok,
            status: r.status,
            latencyMs: Date.now() - t0,
            publicUrl: svc.publicUrl,
          };
        } catch {
          return {
            id: svc.id,
            name: svc.name,
            online: false,
            status: 0,
            latencyMs: Date.now() - t0,
            publicUrl: svc.publicUrl,
          };
        }
      })
    );
    const onlineCount = results.filter((x) => x.online).length;
    if (onlineCount === results.length) unlockTrophy("services-connected");
    return sendJson(res, 200, {
      ok: true,
      onlineCount,
      totalCount: results.length,
      checkedAt: new Date().toISOString(),
      services: results,
    });
  }

  // 6c) Real Update Check against PUBLIC Distribution catalog.json
  if (url.pathname === "/api/updates/check") {
    let catalog = null;
    let source = "none";
    try {
      const r = await fetch(DISTRIBUTION_PUBLIC_URL, { signal: AbortSignal.timeout(4500) });
      if (r.ok) {
        const data = await r.json();
        if (data?.payload) {
          catalog = JSON.parse(Buffer.from(data.payload, "base64").toString("utf8"));
          source = "public";
        }
      }
    } catch {}
    let proxyVersion = null;
    try {
      const rp = await fetch(`${DOWNLOAD_URL}/health`, { signal: AbortSignal.timeout(4500) });
      if (rp.ok) {
        const jp = await rp.json();
        if (jp?.version) proxyVersion = String(jp.version);
      }
    } catch {}
    const packages = Array.isArray(catalog?.packages)
      ? catalog.packages.map((p) => ({ id: p.id, version: p.version }))
      : [];
    const clientPkg = packages.find((p) => p.id === "bodka-client-public");
    const coreVersion = clientPkg?.version || null;
    let latestVersion = CLIENT_VERSION;
    if (coreVersion && compareSemver(coreVersion, latestVersion) > 0) latestVersion = coreVersion;
    if (proxyVersion && compareSemver(proxyVersion, latestVersion) > 0) latestVersion = proxyVersion;
    const updateAvailable = compareSemver(latestVersion, CLIENT_VERSION) > 0;
    return sendJson(res, 200, {
      ok: true,
      source,
      currentVersion: CLIENT_VERSION,
      latestVersion,
      corePackageVersion: coreVersion,
      catalogChannel: catalog?.channel || "stable",
      catalogIssuedAt: catalog?.issuedAt || null,
      packageCount: packages.length,
      packages,
      updateAvailable,
      downloadUrl: DOWNLOAD_URL,
      notes: updateAvailable
        ? `يتوفر إصدار جديد ${latestVersion} عبر خادم توزيع BODKA الرسمي.`
        : `أنت على أحدث إصدار من مشغّل BODKA × PS5 Edition (${CLIENT_VERSION})${coreVersion ? ` · حزمة المحرك ${coreVersion}` : ""}.`,
    });
  }

  // 6d) Real User Rating / Feedback persistence
  if (url.pathname === "/api/feedback") {
    if (req.method === "GET") {
      return sendJson(res, 200, { ok: true, ...feedbackSummary(loadFeedback()) });
    }
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const stars = Math.max(1, Math.min(5, Math.round(Number(body.stars) || 5)));
      const category = String(body.category || "عام").slice(0, 60);
      const comment = String(body.comment || "").trim().slice(0, 500);
      const acc = guestSession || loadAccount();
      const accountName = acc?.onlineId || acc?.googleName || "مستخدم";
      const entry = {
        id: `fb_${Date.now()}`,
        stars,
        category,
        comment,
        accountName,
        version: CLIENT_VERSION,
        createdAt: new Date().toISOString(),
      };
      const items = [entry, ...loadFeedback()].slice(0, 100);
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(FEEDBACK_FILE, JSON.stringify(items, null, 2), "utf8");
      unlockTrophy("community-voice");
      return sendJson(res, 200, { ok: true, saved: entry, ...feedbackSummary(items) });
    }
  }

  // 6e) Real original GTA 6 Achievements (54 achievements from Achievements.dll + live progress.txt)
  if (url.pathname === "/api/trophies") {
    return sendJson(res, 200, readRealAchievementsPayload());
  }

  // 6) Real Game Download, Graphics Config & Installed Status
  if (url.pathname === "/api/gta/config") {
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const prev = readGtaConfigFile();
      const acknowledged = { ...(prev.acknowledged || {}) };
      const nextGfx = body.graphics || prev.graphics || {};
      // Drop approvals for settings that changed since they were approved
      for (const k of Object.keys(acknowledged)) {
        const [key, val] = k.split(":");
        if (String(nextGfx[key]) !== val && String((body.pc || prev.pc || {})[key]) !== val) delete acknowledged[k];
      }
      for (const [k, v] of Object.entries(body.acknowledgedAdd || {})) if (v) acknowledged[k] = new Date().toISOString();
      const merged = { ...prev, ...body, acknowledged };
      delete merged.acknowledgedAdd;
      writeGtaConfigFile(merged);
      writeOverdriveSettingsFromGfx(merged.graphics, getHwProfileSync());
      unlockTrophy("perf-engineer");
      return sendJson(res, 200, { ok: true, path: GTA_CONFIG_FILE, acknowledged });
    }
    try {
      const cfg = fs.existsSync(GTA_CONFIG_FILE) ? JSON.parse(fs.readFileSync(GTA_CONFIG_FILE, "utf8")) : null;
      return sendJson(res, 200, { ok: true, config: cfg });
    } catch {
      return sendJson(res, 200, { ok: true, config: null });
    }
  }

  // Hardware Guard: automatic PC detection, recommended settings and the auto-filled PC survey
  if (url.pathname === "/api/system/profile") {
    const hw = await detectHardwareProfile(url.searchParams.get("refresh") === "1");
    return sendJson(res, 200, { ok: true, hw, summaryAr: hwSummaryAr(hw), recommended: recommendGfx(hw), survey: surveyFromHw(hw) });
  }

  // Hardware Guard: is this setting (or the whole current config) safe for this PC?
  if (url.pathname === "/api/gta/compat-check" && req.method === "POST") {
    const body = await readJsonBody(req);
    const hw = await detectHardwareProfile();
    const cfg = readGtaConfigFile();
    const ack = cfg.acknowledged || {};
    const gfx = { ...(cfg.graphics || {}), ...(body.graphics || {}) };
    const pc = { ...(cfg.pc || {}), ...(body.pc || {}) };
    let issues = [];
    if (body.kind === "pc" && body.key) {
      pc[body.key] = body.value;
      issues = pcSurveyIssues(pc, hw).filter((i) => i.key === body.key);
    } else if (body.kind === "gfx" && body.key) {
      gfx[body.key] = body.value;
      issues = gfxCompatIssues(gfx, hw).filter((i) => i.key === body.key);
    } else {
      issues = gfxCompatIssues(gfx, hw).filter((i) => i.severity === "risk" && !ack[`${i.key}:${i.value}`]);
    }
    return sendJson(res, 200, {
      ok: true,
      compatible: issues.length === 0,
      issues,
      hw,
      hwSummary: hwSummaryAr(hw),
      recommended: recommendGfx(hw),
    });
  }

  // One-click fix for a diagnosed problem
  if (url.pathname === "/api/gta/fix" && req.method === "POST") {
    const body = await readJsonBody(req);
    try {
      return sendJson(res, 200, await applyBodkaFix(String(body.fixId || "general")));
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: String(err?.message || err) });
    }
  }

  // 6f) Real GTA 6 launch spec, 208.4 GB full download & configurable install/export path (with locked BODKA Intro!)
  if (url.pathname === "/api/gta/path") {
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const rawDir = String(body.gameDir || "").trim();
      const found = findGameBinaryInDir(rawDir);
      if (!found) {
        return sendJson(res, 400, { ok: false, error: "المجلد المحدد لا يحتوي على ملفات قراند 6 (game_scarlett_master.exe)." });
      }
      const resolvedDir = path.dirname(found);
      const introSeal = ensureBodkaIntroEmbedded(resolvedDir);
      let rpfBytes = 0, rpfCount = 0;
      try {
        for (const f of fs.readdirSync(resolvedDir)) {
          if (/\.rpf$/i.test(f)) { rpfCount++; rpfBytes += fs.statSync(path.join(resolvedDir, f)).size; }
        }
      } catch {}
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(GTA_PATH_FILE, JSON.stringify({ gameDir: resolvedDir, gameExe: found, updatedAt: new Date().toISOString() }, null, 2), "utf8");
      return sendJson(res, 200, {
        ok: true,
        gameDir: resolvedDir,
        gameExe: found,
        rpfCount,
        sizeGb: Number((rpfBytes / 1024 ** 3).toFixed(1)),
        introLocked: introSeal.embedded,
        discordUrl: DISCORD_INVITE_URL,
      });
    }
    const install = resolveGtaInstall();
    const resolvedDir = install.gameExe ? path.dirname(install.gameExe) : install.gameDir;
    const introSeal = resolvedDir ? ensureBodkaIntroEmbedded(resolvedDir) : { embedded: false };
    return sendJson(res, 200, {
      ok: true,
      gameDir: resolvedDir,
      gameExe: install.gameExe,
      externalLauncherExe: resolvedDir ? path.join(path.dirname(resolvedDir), "BODKA-Americas-Launcher.exe") : null,
      introGuardExe: resolvedDir ? path.join(resolvedDir, "BodkaIntroGuard.exe") : null,
      introLocked: introSeal.embedded,
      discordUrl: DISCORD_INVITE_URL,
      fullSizeGb: 208.4,
    });
  }

  if (url.pathname === "/api/gta/launch-spec") {
    return sendJson(res, 200, buildRealGtaLaunchSpec());
  }

  // 6g) Mods Manager API (ALL mods OFF by default!)
  if (url.pathname === "/api/mods") {
    return sendJson(res, 200, scanAllMods());
  }
  if (url.pathname === "/api/mods/realism4k") {
    if (req.method === "POST") {
      const body = await readJsonBody(req);
      const st = loadModsState();
      const next = !!body.enabled;
      st.enabled[REALISM_4K_MOD_ID] = next;
      saveModsState(st);
      const core = resolveEngineCore();
      syncRealism4kRuntimeBridge(next, core?.root || null);
      writeOverdriveSettingsFromGfx(readGtaConfigFile().graphics, getHwProfileSync());
    }
    const hw = getHwProfileSync();
    return sendJson(res, 200, {
      ok: true,
      id: REALISM_4K_MOD_ID,
      enabled: isRealism4kModEnabled(),
      installed: fs.existsSync(path.join(OVERDRIVE_MODS_VAULT_DIR, REALISM_4K_MOD_ID)),
      recommendedForPc: hw.vramGb >= 8 && hw.rtCapable,
      hwSummaryAr: hwSummaryAr(hw),
      hotkeys: { toggle: "F9", splitCompare: "F11", overlay: "Home" },
    });
  }
  if (url.pathname === "/api/mods/toggle" && req.method === "POST") {
    const body = await readJsonBody(req);
    const st = loadModsState();
    if (typeof body.all === "boolean") {
      const scan = scanAllMods();
      st.enabled = {};
      if (body.all) {
        for (const m of scan.mods) {
          if (!/\.disabled$/i.test(m.id)) st.enabled[m.id] = true;
        }
      }
      saveModsState(st);
    } else if (body.id) {
      st.enabled[String(body.id)] = !!body.enabled;
      saveModsState(st);
    }
    const core = resolveEngineCore();
    syncRealism4kRuntimeBridge(isRealism4kModEnabled(), core?.root || null);
    writeOverdriveSettingsFromGfx(readGtaConfigFile().graphics, getHwProfileSync());
    return sendJson(res, 200, scanAllMods());
  }

  // 6h) Close running GTA 6 cleanly
  if (url.pathname === "/api/game/close" && req.method === "POST") {
    let killed = false;
    if (activeGtaProc && !activeGtaProc.killed) {
      try { activeGtaProc.kill("SIGTERM"); killed = true; } catch {}
      activeGtaProc = null;
    }
    try { spawn("taskkill", ["/IM", "BodkaEngineCore.exe", "/F"], { stdio: "ignore" }); killed = true; } catch {}
    return sendJson(res, 200, { ok: true, closed: killed });
  }

  // 6i) Real GTA 6 last-crash diagnosis from gta-last-launch.log (clear reason + one-click fix)
  if (url.pathname === "/api/gta/last-error") {
    return sendJson(res, 200, { ok: true, ...diagnoseLastGtaRun() });
  }

  if (url.pathname === "/api/game/status") {
    const reqPid = Number(url.searchParams.get("pid") || 0);
    const install = resolveGtaInstall();
    const core = resolveEngineCore();
    const realGtaReady = !!install.gameExe && !!core;
    // Only mark GTA 6 as installed when the actual 208.4 GB game files (game_scarlett_master.exe) exist!
    const downloaded = !!install.gameExe;
    if (install.gameExe) {
      ensureBodkaIntroEmbedded(path.dirname(install.gameExe));
    }
    const progress = readLaunchProgress(reqPid);
    if (downloaded && dlState.status !== "downloading") {
      dlState.status = "completed";
      dlState.done = dlState.total;
    }
    return sendJson(res, 200, {
      gtaInstalled: downloaded,
      realGtaReady,
      fullSizeLabel: "208.4 GB",
      fullSizeBytes: FULL_GTA6_TOTAL_BYTES,
      gameDir: install.gameExe ? path.dirname(install.gameExe) : install.gameDir,
      gameExe: install.gameExe,
      engineCore: core?.exe || null,
      introLocked: !!install.gameExe,
      discordUrl: DISCORD_INVITE_URL,
      running: progress.running,
      pid: progress.pid,
      launchStage: progress.stage,
      launchPercent: progress.percent,
      launchLabel: progress.label,
      setupPath: GTA_SETUP_FILE,
      setupReady: isSetupDownloaded(),
      download: dlState,
    });
  }

  if (url.pathname === "/api/game/download" && req.method === "POST") {
    const body = await readJsonBody(req);
    return sendJson(res, 200, startRealDownload(body.gameId || "bodka-gta-native", body.targetDir || ""));
  }

  if (url.pathname === "/api/game/download/cancel" && req.method === "POST") {
    if (activeDlReq) { try { activeDlReq.destroy(); } catch {} activeDlReq = null; }
    dlState.status = "paused";
    return sendJson(res, 200, { ok: true, download: dlState });
  }

  // 7) Full Parity Endpoints from BODKA 9.0.6 (100% Portable — Zero Hardcoded Paths)
  if (url.pathname === "/api/system/hardware") {
    const install = resolveGtaInstall();
    const core = resolveEngineCore();
    const cpus = os.cpus() || [];
    const totalRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
    const freeRamGb = Number((os.freemem() / 1024 ** 3).toFixed(1));
    let gameDriveFreeGb = null;
    try {
      const targetRoot = install.gameDir ? path.parse(install.gameDir).root : path.parse(LOCAL_APPDATA).root;
      if (fs.statfsSync) {
        const s = fs.statfsSync(targetRoot);
        gameDriveFreeGb = Number(((s.bavail * s.bsize) / 1024 ** 3).toFixed(2));
      }
    } catch {}
    const dirBytes = (dir, maxFiles = 2500) => {
      let bytes = 0, files = 0;
      if (!dir || !fs.existsSync(dir)) return { bytes: 0, files: 0 };
      const stack = [dir];
      while (stack.length && files < maxFiles) {
        const cur = stack.pop();
        let entries = [];
        try { entries = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
        for (const e of entries) {
          const full = path.join(cur, e.name);
          if (e.isDirectory()) stack.push(full);
          else {
            try { bytes += fs.statSync(full).size; files++; } catch {}
          }
        }
      }
      return { bytes, files };
    };
    const modsStats = dirBytes(OVERDRIVE_MODS_DIR);
    const saveStats = dirBytes(GTA_SAVE_DATA_DIR);
    const backupStats = dirBytes(BACKUPS_DIR);
    return sendJson(res, 200, {
      ok: true,
      sessionDiagId: SESSION_DIAG_ID,
      version: CLIENT_VERSION,
      platform: `${os.type()} ${os.release()} (${os.arch()})`,
      cpuModel: cpus[0]?.model?.trim() || "CPU",
      cpuCores: cpus.length,
      totalRamGb,
      freeRamGb,
      gameDriveFreeGb,
      gameDir: install.gameDir,
      gameExe: install.gameExe,
      engineCore: core?.exe || null,
      modsSizeMb: Number((modsStats.bytes / 1048576).toFixed(1)),
      savesSizeMb: Number((saveStats.bytes / 1048576).toFixed(2)),
      backupsSizeMb: Number((backupStats.bytes / 1048576).toFixed(2)),
      summary: `${totalRamGb} GB RAM (${freeRamGb} GB متاح) · ${cpus.length} أنوية · قرص اللعبة: ${gameDriveFreeGb ?? "—"} GB فارغ`,
    });
  }

  // Save Backup / List / Restore
  const copyDirRecursive = (src, dst, skipNames = new Set()) => {
    let fileCount = 0, totalBytes = 0;
    if (!fs.existsSync(src)) return { fileCount, totalBytes };
    fs.mkdirSync(dst, { recursive: true });
    for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
      if (skipNames.has(entry.name.toLowerCase())) continue;
      const sp = path.join(src, entry.name);
      const dp = path.join(dst, entry.name);
      if (entry.isDirectory()) {
        const sub = copyDirRecursive(sp, dp, skipNames);
        fileCount += sub.fileCount;
        totalBytes += sub.totalBytes;
      } else {
        try {
          fs.copyFileSync(sp, dp);
          fileCount++;
          totalBytes += fs.statSync(sp).size;
        } catch {}
      }
    }
    return { fileCount, totalBytes };
  };

  if (url.pathname === "/api/gta/backups") {
    let items = [];
    try {
      if (fs.existsSync(BACKUPS_DIR)) {
        for (const name of fs.readdirSync(BACKUPS_DIR)) {
          const full = path.join(BACKUPS_DIR, name);
          const st = fs.statSync(full);
          if (!st.isDirectory()) continue;
          let meta = {};
          try { meta = JSON.parse(fs.readFileSync(path.join(full, "_backup_meta.json"), "utf8")); } catch {}
          items.push({ name, path: full, createdAt: meta.createdAt || st.mtime.toISOString(), fileCount: meta.fileCount || 0, totalBytes: meta.totalBytes || 0 });
        }
        items.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      }
    } catch {}
    return sendJson(res, 200, { ok: true, count: items.length, backups: items });
  }

  if (url.pathname === "/api/gta/backup-save" && req.method === "POST") {
    if (!fs.existsSync(GTA_SAVE_DATA_DIR)) {
      return sendJson(res, 404, { ok: false, error: "مجلد التخزينة غير موجود بعد — شغّل قراند مرة واحدة أولاً." });
    }
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    const name = `save-${stamp}`;
    const dst = path.join(BACKUPS_DIR, name);
    const copied = copyDirRecursive(GTA_SAVE_DATA_DIR, dst, new Set(["temp", "crashes.log"]));
    const meta = { name, createdAt: new Date().toISOString(), fileCount: copied.fileCount, totalBytes: copied.totalBytes, source: GTA_SAVE_DATA_DIR };
    fs.writeFileSync(path.join(dst, "_backup_meta.json"), JSON.stringify(meta, null, 2), "utf8");
    return sendJson(res, 200, { ok: true, backup: meta, path: dst });
  }

  if (url.pathname === "/api/gta/restore-save" && req.method === "POST") {
    const body = await readJsonBody(req);
    if (!fs.existsSync(BACKUPS_DIR)) {
      return sendJson(res, 404, { ok: false, error: "لا توجد نسخ احتياطية محفوظة بعد." });
    }
    const dirs = fs.readdirSync(BACKUPS_DIR).filter((n) => fs.statSync(path.join(BACKUPS_DIR, n)).isDirectory()).sort().reverse();
    const chosen = body.name && dirs.includes(body.name) ? body.name : dirs[0];
    if (!chosen) return sendJson(res, 404, { ok: false, error: "لا توجد نسخ احتياطية محفوظة بعد." });
    const src = path.join(BACKUPS_DIR, chosen);
    if (fs.existsSync(GTA_SAVE_DATA_DIR)) {
      const safety = path.join(BACKUPS_DIR, `pre-restore-${Date.now()}`);
      copyDirRecursive(GTA_SAVE_DATA_DIR, safety, new Set(["temp", "crashes.log"]));
    }
    const restored = copyDirRecursive(src, GTA_SAVE_DATA_DIR, new Set(["_backup_meta.json"]));
    return sendJson(res, 200, { ok: true, restoredFrom: chosen, ...restored });
  }

  if (url.pathname === "/api/gta/auto-repair" && req.method === "POST") {
    const checks = [];
    for (const d of [DATA_DIR, DOWNLOAD_DIR, BACKUPS_DIR, REPORTS_DIR, EXPORTS_DIR, ACTIVE_MODS_DIR, OVERDRIVE_CACHE_DIR, OVERDRIVE_DATA_DIR, REAL_ACH_DIR]) {
      if (!fs.existsSync(d)) {
        fs.mkdirSync(d, { recursive: true });
        checks.push(`تم إنشاء المجلد المفقود: ${path.basename(d)}`);
      }
    }
    try {
      let ini = fs.existsSync(REAL_ACH_CONFIG_FILE) ? fs.readFileSync(REAL_ACH_CONFIG_FILE, "utf8") : "";
      if (!/theme\s*=\s*playstation/i.test(ini)) {
        ini = /theme\s*=/i.test(ini) ? ini.replace(/theme\s*=\s*[^\r\n]*/i, "theme = playstation") : `${ini.trim()}\ntheme = playstation\n`.trim() + "\n";
        fs.writeFileSync(REAL_ACH_CONFIG_FILE, ini, "utf8");
        checks.push("تم ضبط سمة الإنجازات إلى PlayStation 5");
      }
    } catch {}
    try {
      if (fs.existsSync(MODS_STATE_FILE)) JSON.parse(fs.readFileSync(MODS_STATE_FILE, "utf8"));
      else { saveModsState({ enabled: {} }); checks.push("تم تهيئة حالة المودات النظيفة (الكل مطفأ)"); }
    } catch {
      saveModsState({ enabled: {} });
      checks.push("تم إصلاح ملف حالة المودات التالف وإعادته للوضع النظيف");
    }
    const tempDir = path.join(GTA_SAVE_DATA_DIR, "temp");
    let cleanedTemp = 0;
    try {
      if (fs.existsSync(tempDir)) {
        for (const f of fs.readdirSync(tempDir)) {
          try { fs.rmSync(path.join(tempDir, f), { recursive: true, force: true }); cleanedTemp++; } catch {}
        }
        if (cleanedTemp) checks.push(`تم تنظيف ${cleanedTemp} ملف مؤقت من مجلد اللعبة`);
      }
    } catch {}
    const install = resolveGtaInstall();
    const core = resolveEngineCore();
    if (!install.gameExe) checks.push("تنبيه: لم يتم العثور على game_scarlett_master.exe — حدّده من الإعدادات");
    if (!core) checks.push("تنبيه: لم يتم العثور على BodkaEngineCore.exe — ثبّت حزمة BODKA الأساسية");
    return sendJson(res, 200, {
      ok: true,
      repairedCount: checks.length,
      gameReady: !!install.gameExe,
      engineReady: !!core,
      summary: checks.length ? checks.join(" · ") : "جميع مجلدات وملفات بيئة قراند سليمة 100%",
      checks,
    });
  }

  if (url.pathname === "/api/gta/rollback-stable" && req.method === "POST") {
    const stable = {
      graphics: {
        resolution: "1080p",
        preset: "balanced",
        frameGen: "auto",
        upscale: "balanced",
        shadows: "medium",
        textures: "high",
        rayTracing: "off",
        vsync: false,
        fpsLimit: "60",
        precompileShaders: true,
      },
      pc: {
        gpuTier: "mid",
        vram: "8gb",
        ram: "16gb",
        storage: "nvme",
        goal: "smooth",
        closeBgApps: true,
      },
      updatedAt: new Date().toISOString(),
      rolledBack: true,
    };
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(GTA_CONFIG_FILE, JSON.stringify(stable, null, 2), "utf8");
    saveModsState({ enabled: {} });
    return sendJson(res, 200, { ok: true, config: stable, modsEnabled: 0 });
  }

  if (url.pathname === "/api/gta/export-check" || (url.pathname === "/api/gta/export-manifest" && req.method === "POST")) {
    const install = resolveGtaInstall();
    const core = resolveEngineCore();
    const requiredFiles = [
      "game_scarlett_master.exe",
      "xboxbvhbuilder.dll",
      "amd_fidelityfx_loader_xbox.dll",
      "libhttpclient.gdk.dll",
      "bink2scarlett.dll",
    ];
    const items = requiredFiles.map((name) => {
      const p = install.gameDir ? path.join(install.gameDir, name) : null;
      let exists = false, sizeBytes = 0;
      if (p && fs.existsSync(p)) {
        exists = true;
        try { sizeBytes = fs.statSync(p).size; } catch {}
      }
      return { name, exists, sizeBytes };
    });
    const missing = items.filter((i) => !i.exists).map((i) => i.name);
    const manifest = {
      schema: "bodka-gta-launcher-export-v1",
      generatedAt: new Date().toISOString(),
      launcherVersion: CLIENT_VERSION,
      gameDir: install.gameDir,
      gameExe: install.gameExe,
      engineCore: core?.exe || null,
      introRequired: { enabled: true, durationSec: 4, label: "BODKA Intro (4s) قبل تشغيل اللعبة" },
      requiredFiles: items,
      missingFiles: missing,
      ready: !!install.gameExe && missing.length === 0,
      note: "ملفات اللعبة الأصلية لم تُعدَّل أو تُنقل — هذا ملف متطلبات وإعداد آمن للانشرات الأخرى.",
    };
    let manifestPath = null;
    if (url.pathname === "/api/gta/export-manifest") {
      fs.mkdirSync(EXPORTS_DIR, { recursive: true });
      manifestPath = path.join(EXPORTS_DIR, "bodka-gta-launcher-manifest.json");
      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), "utf8");
    }
    return sendJson(res, 200, { ok: true, manifestPath, ...manifest });
  }

  if (url.pathname === "/api/mods/health") {
    const scan = scanAllMods();
    const warnings = [];
    for (const m of scan.mods) {
      if (/achievements\.dll$/i.test(m.id) && m.enabled) {
        warnings.push("Achievements.dll مفعّل — قد يسبب انهيار 0xC0000005 أثناء الإقلاع السريع.");
      }
      if (/\.disabled$/i.test(m.id)) {
        warnings.push(`${m.name} معطّل من المصدر (.disabled).`);
      }
    }
    const hasAsiEnabled = scan.mods.some((m) => m.type === "asi" && m.enabled);
    const hasViceHook = scan.mods.some((m) => /vicehook\.dll$/i.test(m.id));
    if (hasAsiEnabled && !hasViceHook) {
      warnings.push("توجد مودات ASI مفعّلة بدون ViceHook.dll.");
    }
    return sendJson(res, 200, {
      ok: true,
      totalCount: scan.totalCount,
      enabledCount: scan.enabledCount,
      warnings,
      safe: warnings.filter((w) => !w.includes(".disabled")).length === 0,
      modsDir: OVERDRIVE_MODS_DIR,
    });
  }

  if (url.pathname === "/api/diagnostics/report") {
    const buildReport = () => {
      const install = resolveGtaInstall();
      const core = resolveEngineCore();
      const scan = scanAllMods();
      const acc = guestSession || loadAccount();
      let logTail = "";
      try {
        if (fs.existsSync(GTA_LAUNCH_LOG)) {
          const stat = fs.statSync(GTA_LAUNCH_LOG);
          const len = Math.min(stat.size, 8192);
          const fd = fs.openSync(GTA_LAUNCH_LOG, "r");
          const buf = Buffer.alloc(len);
          fs.readSync(fd, buf, 0, len, Math.max(0, stat.size - len));
          fs.closeSync(fd);
          logTail = buf.toString("utf8");
        }
      } catch {}
      const reportId = `RPT-${Date.now().toString(36).toUpperCase()}`;
      const payload = {
        reportId,
        sessionDiagId: SESSION_DIAG_ID,
        createdAt: new Date().toISOString(),
        version: CLIENT_VERSION,
        account: acc?.onlineId || acc?.googleName || "ضيف/غير مسجل",
        os: `${os.type()} ${os.release()} (${os.arch()})`,
        ramTotalGb: Number((os.totalmem() / 1024 ** 3).toFixed(1)),
        ramFreeGb: Number((os.freemem() / 1024 ** 3).toFixed(1)),
        cpuCores: (os.cpus() || []).length,
        gameDir: install.gameDir,
        gameReady: !!install.gameExe,
        engineReady: !!core,
        modsEnabled: scan.enabledCount,
        modsTotal: scan.totalCount,
        logTail,
      };
      const text = [
        `=== تقرير تشخيص BODKA × PS5 Edition (${CLIENT_VERSION}) ===`,
        `معرّف التقرير: ${reportId}`,
        `معرّف الجلسة: ${SESSION_DIAG_ID}`,
        `الوقت: ${payload.createdAt}`,
        `النظام: ${payload.os}`,
        `الرام: ${payload.ramFreeGb} GB متاح من ${payload.ramTotalGb} GB | الأنوية: ${payload.cpuCores}`,
        `مسار اللعبة: ${payload.gameDir || "غير محدد"} | المحرك جاهز: ${payload.engineReady ? "نعم" : "لا"}`,
        `المودات المفعلة: ${payload.modsEnabled}/${payload.modsTotal}`,
        `--- آخر سجل تشغيل ---`,
        logTail.slice(-1800) || "(لا يوجد سجل تشغيل بعد)",
      ].join("\n");
      return { payload, text };
    };
    const { payload, text } = buildReport();
    if (req.method === "POST") {
      fs.mkdirSync(REPORTS_DIR, { recursive: true });
      const file = path.join(REPORTS_DIR, `${payload.reportId}.txt`);
      fs.writeFileSync(file, text, "utf8");
      let forwarded = false;
      try {
        const r = await gwFetch("v1/desktop/crash-report", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        forwarded = r.ok;
      } catch {}
      return sendJson(res, 200, { ok: true, reportId: payload.reportId, sessionDiagId: SESSION_DIAG_ID, forwarded, path: file, text });
    }
    return sendJson(res, 200, { ok: true, reportId: payload.reportId, sessionDiagId: SESSION_DIAG_ID, text });
  }

  if (url.pathname === "/api/support/tickets" || (url.pathname === "/api/support/ticket" && req.method === "POST")) {
    const loadTickets = () => {
      try { return fs.existsSync(TICKETS_FILE) ? JSON.parse(fs.readFileSync(TICKETS_FILE, "utf8")) : []; } catch { return []; }
    };
    if (url.pathname === "/api/support/tickets") {
      const items = loadTickets();
      return sendJson(res, 200, { ok: true, count: items.length, latest: items[0] || null, sessionDiagId: SESSION_DIAG_ID, items: items.slice(0, 20) });
    }
    const body = await readJsonBody(req);
    const acc = guestSession || loadAccount();
    const ticket = {
      id: `TKT-${Date.now().toString(36).toUpperCase()}`,
      sessionDiagId: SESSION_DIAG_ID,
      category: String(body.category || "مشكلة تشغيل").slice(0, 60),
      message: String(body.message || "طلب دعم فني من داخل واجهة BODKA × PS5 Edition").trim().slice(0, 800),
      account: acc?.onlineId || acc?.googleName || "مستخدم",
      version: CLIENT_VERSION,
      status: "محفوظ — جاهز للمتابعة عبر ديسكورد",
      createdAt: new Date().toISOString(),
    };
    const items = [ticket, ...loadTickets()].slice(0, 50);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(TICKETS_FILE, JSON.stringify(items, null, 2), "utf8");
    const clipboardText = `تذكرة دعم BODKA #${ticket.id}\nمعرّف الجلسة: ${ticket.sessionDiagId}\nالحساب: ${ticket.account}\nالقسم: ${ticket.category}\nالإصدار: ${ticket.version}\nالتفاصيل: ${ticket.message}`;
    return sendJson(res, 200, { ok: true, ticket, clipboardText, discordUrl: DISCORD_INVITE_URL });
  }

  if (url.pathname === "/api/account/redeem" && req.method === "POST") {
    const body = await readJsonBody(req);
    const code = String(body.code || "").trim().toUpperCase();
    if (!code || code.length < 4 || code.length > 128) {
      return sendJson(res, 400, { ok: false, error: "أدخل رمز التفعيل بشكل صحيح (مثال: BDK-XXXX-XXXX-XXXX-XXXX)." });
    }
    const acc = loadAccount();
    if (!acc?.session) {
      return sendJson(res, 401, { ok: false, needsAuth: true, error: "سجّل دخولك بحساب Google أولاً لتفعيل الكود وإضافة الدقائق لحسابك." });
    }
    try {
      const r = await gwFetch("v1/activation/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${acc.session}` },
        body: JSON.stringify({ code }),
      });
      if (r.status === 401) {
        return sendJson(res, 401, { ok: false, needsAuth: true, error: "انتهت جلسة Google أو تحتاج لتحديث التوقيع — سجّل دخولك بحساب Google مرة واحدة." });
      }
      if (r.ok && r.json?.ok) {
        return sendJson(res, 200, { ok: true, message: r.json.message || "تم تفعيل الكود وإضافة الرصيد لحسابك بنجاح ✓", ...(r.json || {}) });
      }
      return sendJson(res, 200, { ok: false, error: r.json?.message || r.json?.reason || "رمز التفعيل غير صالح أو مستخدم مسبقاً." });
    } catch {
      return sendJson(res, 502, { ok: false, error: "تعذّر الاتصال بخادم التفعيل حالياً — أعد المحاولة." });
    }
  }

  // 7b) Real Cloud PS5 Booking, Renewal (30m / 5h + Redeem), Queue & Ultra-Max v5.5 WebRTC Stream Proxy
  if (url.pathname.startsWith("/api/cloud/")) {
    const acc = loadAccount();
    const token = acc?.session ? acc.session : "";
    const authHeaders = token ? { Authorization: `Bearer ${token}` } : {};

    if (url.pathname === "/api/cloud/summary" && req.method === "GET") {
      try {
        const [sumRes, hubRes] = await Promise.all([
          gwFetch("v1/desktop/summary", { headers: authHeaders }),
          fetch(`${PUBLIC_BASE}/queue-chat/api/status`, { signal: AbortSignal.timeout(4000) })
            .then((r) => (r.ok ? r.json() : null))
            .catch(() => null),
        ]);
        let needsReauth = false;
        let sum = sumRes.json || {};
        if (token && (sumRes.status === 401 || (!sum.authenticated && !sumRes.ok))) {
          needsReauth = true;
          const pubSum = await gwFetch("v1/desktop/summary").catch(() => null);
          if (pubSum?.json) sum = pubSum.json;
        }
        return sendJson(res, 200, {
          ok: true,
          hasLocalGoogle: !!token,
          authProvider: acc?.provider || null,
          needsReauth,
          onlineId: acc?.onlineId || acc?.googleName || sum?.account?.name || sum?.name || null,
          deviceId: PC_DEVICE_ID,
          ...sum,
          ps5Hardware: hubRes?.ps5 || { ok: true, statusAr: "متصل وجاهز", latencyMs: 1 },
          liveBookings: hubRes?.bookings || null,
          engineTier: "v5.5 Ultra-Max (1080p60 · 20 Mbps)",
        });
      } catch {
        return sendJson(res, 200, { ok: false, authenticated: false, error: "gateway_unreachable" });
      }
    }

    // Live Server + PS5 Ping & Health Probe for In-Game Telemetry and Automatic Error Root-Cause Diagnosis
    const getCachedServerDiag = async (forceFresh = false) => {
      const now = Date.now();
      const cached = globalThis.__bodkaCloudDiagCache;
      if (!forceFresh && cached && now - cached.at < 4000) return cached.data;
      const t0 = Date.now();
      const [hubRes, gwProbe] = await Promise.all([
        fetch(`${PUBLIC_BASE}/queue-chat/api/status`, { signal: AbortSignal.timeout(3800) })
          .then(async (r) => ({ ok: r.ok, ms: Date.now() - t0, json: r.ok ? await r.json() : null }))
          .catch(() => ({ ok: false, ms: Date.now() - t0, json: null })),
        gwFetch("v1/desktop/summary")
          .then((r) => ({ ok: r.ok || r.status === 401, status: r.status, ms: Date.now() - t0 }))
          .catch(() => ({ ok: false, status: 0, ms: Date.now() - t0 })),
      ]);
      const svcs = Array.isArray(hubRes.json?.services) ? hubRes.json.services : [];
      const gwSvc = svcs.find((s) => s.id === "gateway");
      const engSvc = svcs.find((s) => s.id === "directEngine");
      const data = {
        ok: true,
        checkedAt: new Date().toISOString(),
        clientToServerMs: Math.max(1, Math.min(gwProbe.ms || 999, hubRes.ok ? hubRes.ms : 999)),
        serverToPs5Ms: Math.max(1, Number(hubRes.json?.ps5?.latencyMs ?? 1)),
        serverInternalMs: Math.max(1, Number(gwSvc?.latencyMs ?? hubRes.json?.speed?.avgLatencyMs ?? 8)),
        ps5Ok: hubRes.ok ? hubRes.json?.ps5?.ok !== false : false,
        ps5StatusAr: hubRes.json?.ps5?.statusAr || (hubRes.ok ? "متصل وجاهز" : "تعذّر الوصول"),
        gatewayOk: gwProbe.ok || (gwSvc ? !!gwSvc.ok : false),
        engineOk: engSvc ? !!engSvc.ok : gwProbe.ok,
        hubOk: hubRes.ok,
        upCount: Number(hubRes.json?.upCount ?? (gwProbe.ok ? 1 : 0)),
        totalCount: Number(hubRes.json?.totalCount ?? 7),
      };
      globalThis.__bodkaCloudDiagCache = { at: now, data };
      return data;
    };

    if (url.pathname === "/api/cloud/diag" && req.method === "GET") {
      const fresh = url.searchParams.get("fresh") === "1";
      const diag = await getCachedServerDiag(fresh);
      return sendJson(res, 200, diag);
    }

    if (!token) {
      return sendJson(res, 401, { ok: false, stateName: "sign_in_required", reason: "login_required", message: "سجّل دخولك عبر Google أولاً لحجز وتشغيل قراند 6 السحابي." });
    }

    if (url.pathname === "/api/cloud/terms" && req.method === "POST") {
      const body = await readJsonBody(req);
      const ver = String(body.version || "1.0").trim() || "1.0";
      const r = await gwFetch("v1/desktop/terms/accept", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: true, version: ver }),
      });
      return sendJson(res, r.ok ? 200 : r.status, r.ok ? { ok: true, eligibility: r.json } : { ok: false, reason: r.json?.reason || `http_${r.status}` });
    }

    if (url.pathname.startsWith("/api/cloud/booking/") && (req.method === "POST" || req.method === "GET")) {
      const action = url.pathname.slice("/api/cloud/booking/".length).trim();
      if (!["status", "join", "confirm", "cancel", "forfeit_end", "idle_cancel"].includes(action)) {
        return sendJson(res, 400, { ok: false, error: "invalid_booking_action" });
      }
      // Strict guard: never allow confirm to jump ahead or kick an active player!
      if (action === "confirm" && token) {
        const curSum = await gwFetch("v1/desktop/summary", { headers: authHeaders }).catch(() => null);
        const curBk = String(curSum?.json?.booking?.stateName || "").toLowerCase();
        const conBusy = curSum?.json?.console?.state === "busy" || curSum?.json?.console?.state === "in_use";
        if (curBk !== "offered" && curBk !== "ready" && curBk !== "active") {
          return sendJson(res, 409, {
            ok: false,
            stateName: conBusy ? "busy" : curBk || "idle",
            reason: conBusy ? "console_occupied_by_other_player" : "not_your_turn",
            message: conBusy
              ? "جهاز PlayStation 5 قيد الاستخدام حالياً من قِبل لاعب آخر — يُمنع الدخول أو قطع جلسته. احجز دورك في الطابور."
              : "لم يصل دورك بعد لتأكيد الدخول.",
          });
        }
      }
      const isRead = action === "status";
      const r = await gwFetch(isRead ? "v1/desktop/booking" : `v1/desktop/booking/${action}`, {
        method: isRead ? "GET" : "POST",
        headers: isRead ? authHeaders : { ...authHeaders, "Content-Type": "application/json" },
        body: isRead ? undefined : "{}",
      });
      return sendJson(res, r.status, r.json || { ok: r.ok, status: r.status });
    }

    if (url.pathname === "/api/cloud/redeem" && req.method === "POST") {
      const body = await readJsonBody(req);
      const code = String(body.code || "").trim();
      if (!code) return sendJson(res, 400, { ok: false, message: "أدخل رمز التفعيل أولاً." });
      const r = await gwFetch("v1/activation/redeem", {
        method: "POST",
        headers: { ...authHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      return sendJson(res, r.status, r.json || { ok: r.ok });
    }

    if (url.pathname === "/api/cloud/transport" && req.method === "GET") {
      const r = await gwFetch("v1/desktop/transport", { headers: authHeaders });
      return sendJson(res, r.status, r.json || { ok: false });
    }

    // Helper: STRICT server-side check ensuring ONLY the user who OWNS the active booking may connect to PS5!
    const assertOwnsActiveCloudBooking = async () => {
      if (!token) {
        return { ok: false, status: 401, reason: "not_authenticated", message: "يلزم تسجيل الدخول أولاً." };
      }
      const curSum = await gwFetch("v1/desktop/summary", { headers: authHeaders }).catch(() => null);
      if (!curSum?.ok || !curSum?.json) {
        return { ok: false, status: 503, reason: "summary_unavailable", message: "تعذّر التحقق من حالة الحجز — أعد المحاولة." };
      }
      const bkState = String(curSum.json?.booking?.stateName || "idle").toLowerCase();
      const conState = String(curSum.json?.console?.state || "available").toLowerCase();
      const elig = curSum.json?.eligibility || {};
      if (bkState !== "active") {
        const occupied = conState === "busy" || conState === "in_use";
        return {
          ok: false,
          status: 409,
          reason: occupied ? "console_occupied_by_other_player" : "no_active_booking",
          message: occupied
            ? "جهاز PlayStation 5 قيد الاستخدام حالياً من قِبل لاعب آخر — يُمنع الدخول أو قطع جلسته. احجز دورك في الطابور."
            : "لا توجد لديك جلسة نشطة حالياً — احجز دورك أولاً ثم اضغط دخول عند وصول دورك.",
        };
      }
      if (!elig.subscriptionActive && (elig.freeExhausted || Number(elig.freeRemainingSeconds || 0) <= 0)) {
        return {
          ok: false,
          status: 403,
          reason: "quota_exhausted",
          message: "انتهى رصيد اللعب المجاني لهذه الفترة — يُمنع بدء البث قبل التجديد التلقائي.",
        };
      }
      return { ok: true, summary: curSum.json };
    };

    if (url.pathname === "/api/cloud/stream/preflight" && req.method === "GET") {
      const guard = await assertOwnsActiveCloudBooking();
      if (!guard.ok) return sendJson(res, guard.status, guard);
      const playback = String(url.searchParams.get("playback") || "").trim();
      const r = await gwFetch("v1/desktop/stream/preflight", {
        headers: { ...authHeaders, "X-Bodka-Playback": playback },
      });
      return sendJson(res, r.status, r.json || { ok: false, reason: `http_${r.status}` });
    }

    if (url.pathname === "/api/cloud/stream/start" && req.method === "POST") {
      const guard = await assertOwnsActiveCloudBooking();
      if (!guard.ok) return sendJson(res, guard.status, guard);
      const body = await readJsonBody(req);
      const playback = String(body.playback || "").trim();
      const profile = String(body.videoProfile || "source").trim();
      const hdrs = { ...authHeaders, "X-Bodka-Playback": playback, "Content-Type": "application/json" };
      if (profile === "baseline31" || profile === "baseline32") hdrs["X-Bodka-Video-Profile"] = profile;
      const r = await gwFetch("v1/desktop/stream/start", { method: "POST", headers: hdrs, body: "{}" });
      return sendJson(res, r.status, r.json || { ok: false, reason: `http_${r.status}` });
    }

    if (url.pathname === "/api/cloud/stream/offer" && req.method === "GET") {
      const playback = String(url.searchParams.get("playback") || "").trim();
      const r = await gwFetch("v1/desktop/stream/offer", {
        headers: { ...authHeaders, "X-Bodka-Playback": playback },
      });
      if (r.status === 202) return sendJson(res, 202, { ok: true, pending: true });
      if (r.status === 200 && r.text?.startsWith("v=0")) return sendJson(res, 200, { ok: true, sdp: r.text });
      return sendJson(res, r.status, r.json || { ok: false, reason: "offer_unavailable" });
    }

    if (url.pathname === "/api/cloud/stream/answer" && req.method === "POST") {
      const body = await readJsonBody(req);
      const playback = String(body.playback || "").trim();
      const sdp = String(body.sdp || "");
      const r = await gwFetch("v1/desktop/stream/answer", {
        method: "POST",
        headers: { ...authHeaders, "X-Bodka-Playback": playback, "Content-Type": "application/sdp; charset=utf-8" },
        body: sdp,
      });
      return sendJson(res, r.ok ? 200 : r.status, r.ok ? { ok: true } : (r.json || { ok: false }));
    }

    if (url.pathname === "/api/cloud/stream/heartbeat" && req.method === "POST") {
      const body = await readJsonBody(req);
      const playback = String(body.playback || "").trim();
      const presented = body.presented === true ? "presented" : "waiting";
      const [r, diag] = await Promise.all([
        gwFetch("v1/desktop/stream/heartbeat", {
          method: "POST",
          headers: {
            ...authHeaders,
            "X-Bodka-Playback": playback,
            "X-Bodka-Player-Notice": "1",
            "X-Bodka-Playback-Readiness": presented,
            "Content-Type": "application/json",
          },
          body: "{}",
        }),
        getCachedServerDiag(false).catch(() => null),
      ]);
      const payload = r.json && typeof r.json === "object" ? { ...r.json } : { ok: r.ok };
      if (diag) {
        payload.serverToPs5Ms = diag.serverToPs5Ms;
        payload.serverInternalMs = diag.serverInternalMs;
        payload.ps5Ok = diag.ps5Ok;
      }
      return sendJson(res, r.status, payload);
    }

    if (url.pathname === "/api/cloud/stream/stop" && req.method === "POST") {
      const body = await readJsonBody(req);
      const playback = String(body.playback || "").trim();
      const r = await gwFetch("v1/desktop/stream/stop", {
        method: "POST",
        headers: { ...authHeaders, "X-Bodka-Playback": playback, "Content-Type": "application/json" },
        body: "{}",
      });
      return sendJson(res, 200, { ok: r.ok || r.status === 204 });
    }
  }

  if (url.pathname === "/api/paths") {
    const install = resolveGtaInstall();
    return sendJson(res, 200, {
      ok: true,
      sessionDiagId: SESSION_DIAG_ID,
      gameDir: install.gameDir,
      modsDir: OVERDRIVE_MODS_DIR,
      savesDir: GTA_SAVE_DATA_DIR,
      backupsDir: BACKUPS_DIR,
      reportsDir: REPORTS_DIR,
      exportsDir: EXPORTS_DIR,
      dataDir: DATA_DIR,
    });
  }

  // 8) Separate Per-App Update System (PS5 1:1 "An update file is available")
  const loadAppUpdates = () => {
    const defaults = {
      apps: {
        "bodka-gta-native": {
          appId: "bodka-gta-native",
          appName: "قراند 6 — BODKA",
          installedVersion: "1.0.2",
          latestVersion: "1.0.2",
          sizeLabel: "2.4 GB",
          notes: "تحسينات استقرار الذاكرة وتوليد الفريمات وتحديثات الأداء.",
          updateAvailable: false,
          autoCheck: true,
          downloadUrl: DOWNLOAD_URL,
          updatedAt: new Date().toISOString(),
        },
      },
    };
    try {
      if (!fs.existsSync(APP_UPDATES_FILE)) return defaults;
      const saved = JSON.parse(fs.readFileSync(APP_UPDATES_FILE, "utf8"));
      return { apps: { ...defaults.apps, ...(saved?.apps || {}) } };
    } catch {
      return defaults;
    }
  };
  const saveAppUpdates = (reg) => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(APP_UPDATES_FILE, JSON.stringify(reg, null, 2), "utf8");
  };

  if (url.pathname === "/api/app-updates" && req.method === "GET") {
    const reg = loadAppUpdates();
    const appId = url.searchParams.get("appId");
    if (appId) {
      return sendJson(res, 200, { ok: true, app: reg.apps[appId] || null });
    }
    const list = Object.values(reg.apps);
    return sendJson(res, 200, { ok: true, apps: list, count: list.length, updatesCount: list.filter((a) => a.updateAvailable).length });
  }

  if (url.pathname === "/api/app-updates/check" && req.method === "POST") {
    const body = await readJsonBody(req);
    const reg = loadAppUpdates();
    const targetId = body.appId ? String(body.appId) : null;
    try {
      const catResp = await probeUrl(DISTRIBUTION_PUBLIC_URL, "GET", 6000);
      if (catResp.online) {
        const resCat = await fetch(DISTRIBUTION_PUBLIC_URL, { signal: AbortSignal.timeout(5000) });
        if (resCat.ok) {
          const cat = await resCat.json();
          const pkgs = Array.isArray(cat?.packages) ? cat.packages : [];
          const gtaPkg = pkgs.find((p) => /overdrive|core|gta/i.test(`${p.id || ""} ${p.name || ""}`));
          if (gtaPkg?.version && reg.apps["bodka-gta-native"]) {
            const cur = reg.apps["bodka-gta-native"];
            if (compareSemver(gtaPkg.version, cur.installedVersion) > 0 && !cur.updateAvailable) {
              cur.latestVersion = String(gtaPkg.version);
              cur.updateAvailable = true;
              cur.notes = gtaPkg.notes || cur.notes;
              if (gtaPkg.sizeBytes) cur.sizeLabel = `${(gtaPkg.sizeBytes / 1048576).toFixed(0)} MB`;
              cur.updatedAt = new Date().toISOString();
            }
          }
          saveAppUpdates(reg);
        }
      }
    } catch {}
    if (targetId) {
      const app = reg.apps[targetId] || null;
      return sendJson(res, 200, { ok: true, app, updateAvailable: !!app?.updateAvailable });
    }
    const list = Object.values(reg.apps);
    return sendJson(res, 200, { ok: true, apps: list, updatesCount: list.filter((a) => a.updateAvailable).length });
  }

  if (url.pathname === "/api/app-updates/set" && req.method === "POST") {
    const body = await readJsonBody(req);
    const appId = String(body.appId || "bodka-gta-native").trim();
    const reg = loadAppUpdates();
    const prev = reg.apps[appId] || {
      appId,
      appName: appId,
      installedVersion: "1.0.0",
      latestVersion: "1.0.0",
      sizeLabel: "512 MB",
      notes: "",
      updateAvailable: false,
      autoCheck: true,
      downloadUrl: DOWNLOAD_URL,
    };
    const next = {
      ...prev,
      appId,
      appName: body.appName !== undefined ? String(body.appName) : prev.appName,
      installedVersion: body.installedVersion !== undefined ? String(body.installedVersion) : prev.installedVersion,
      latestVersion: body.latestVersion !== undefined ? String(body.latestVersion) : prev.latestVersion,
      sizeLabel: body.sizeLabel !== undefined ? String(body.sizeLabel) : prev.sizeLabel,
      notes: body.notes !== undefined ? String(body.notes) : prev.notes,
      downloadUrl: body.downloadUrl !== undefined ? String(body.downloadUrl) : prev.downloadUrl,
      updateAvailable: body.updateAvailable !== undefined ? !!body.updateAvailable : prev.updateAvailable,
      autoCheck: body.autoCheck !== undefined ? !!body.autoCheck : prev.autoCheck,
      updatedAt: new Date().toISOString(),
    };
    reg.apps[appId] = next;
    saveAppUpdates(reg);
    return sendJson(res, 200, { ok: true, app: next });
  }

  if (url.pathname === "/api/app-updates/start" && req.method === "POST") {
    const body = await readJsonBody(req);
    const appId = String(body.appId || "bodka-gta-native").trim();
    const reg = loadAppUpdates();
    const app = reg.apps[appId] || { appId, appName: appId, latestVersion: "1.0.0", sizeLabel: "57.5 MB" };
    const dl = startRealDownload(appId);
    return sendJson(res, 200, { ok: true, app, download: dl });
  }

  if (url.pathname === "/api/app-updates/mark-installed" && req.method === "POST") {
    const body = await readJsonBody(req);
    const appId = String(body.appId || "bodka-gta-native").trim();
    const reg = loadAppUpdates();
    if (reg.apps[appId]) {
      reg.apps[appId].installedVersion = reg.apps[appId].latestVersion;
      reg.apps[appId].updateAvailable = false;
      reg.apps[appId].updatedAt = new Date().toISOString();
      saveAppUpdates(reg);
    }
    return sendJson(res, 200, { ok: true, app: reg.apps[appId] || null });
  }

  // 9) Real Discord Server Link (BODKA PS5 — discord.gg/MDSMC8zAZC, zero Client ID/Secret required!)
  const fetchLiveDiscordServer = async (fresh = false) => {
    const cache = globalThis.__bodkaDiscordCache;
    if (!fresh && cache && Date.now() - cache.at < 30_000) return cache.data;
    let info = {
      guildId: "1579267914832281631",
      guildName: "BODKA PS5",
      iconUrl: "https://cdn.discordapp.com/icons/1579267914832281631/2f26d250aed3f166220ebf2db1869656.png?size=128",
      channelId: "1579277119807033394",
      channelName: "「🎮」مركز-الخدمات",
      memberCount: 0,
      onlineCount: 0,
      inviteUrl: DISCORD_INVITE_URL,
      deepLink: `discord://-/invite/${DISCORD_INVITE_CODE}`,
    };
    try {
      const r = await fetch(`https://discord.com/api/v9/invites/${DISCORD_INVITE_CODE}?with_counts=true`, {
        signal: AbortSignal.timeout(5000),
        headers: { "User-Agent": `BODKA-PS5/${CLIENT_VERSION}` },
      });
      if (r.ok) {
        const j = await r.json();
        if (j?.guild?.id) {
          info.guildId = j.guild.id;
          info.guildName = j.guild.name || info.guildName;
          if (j.guild.icon) info.iconUrl = `https://cdn.discordapp.com/icons/${j.guild.id}/${j.guild.icon}.png?size=128`;
        }
        if (j?.channel?.id) {
          info.channelId = j.channel.id;
          info.channelName = j.channel.name || info.channelName;
        }
        info.memberCount = Number(j?.approximate_member_count || j?.profile?.member_count || 0);
        info.onlineCount = Number(j?.approximate_presence_count || j?.profile?.online_count || 0);
      }
    } catch {}
    let desktopRunning = false;
    try {
      desktopRunning = fs.existsSync("\\\\.\\pipe\\discord-ipc-0");
    } catch {}
    info.desktopRunning = desktopRunning;
    globalThis.__bodkaDiscordCache = { at: Date.now(), data: info };
    return info;
  };

  const readDiscordLinkPref = () => {
    try {
      if (fs.existsSync(DISCORD_LINK_FILE)) return JSON.parse(fs.readFileSync(DISCORD_LINK_FILE, "utf8"));
    } catch {}
    return { connected: false };
  };

  const buildDiscordStatePayload = async (fresh = false) => {
    const link = readDiscordLinkPref();
    const srv = await fetchLiveDiscordServer(fresh);
    const acc = guestSession || loadAccount();
    const userName = acc?.onlineId || acc?.googleName || "BODKA Player";
    return {
      configured: true,
      authorized: !!link.connected,
      status: link.connected ? "ready" : "idle",
      messages: !!link.connected,
      user: link.connected ? { id: acc?.onlineId || "bodka", name: userName, avatar: srv.iconUrl } : null,
      channel: null,
      members: [],
      voice: { mute: false, deaf: false, input: 100, output: 100 },
      conversations: link.connected
        ? [
            {
              channelId: srv.channelId,
              name: `${srv.channelName} · ${srv.guildName}`,
              last: `${srv.onlineCount} متصل الآن من أصل ${srv.memberCount} عضو — اضغط للفتح في ديسكورد`,
              unread: 0,
              time: Date.now(),
              url: srv.inviteUrl,
            },
          ]
        : [],
      server: srv,
      connectedAt: link.connectedAt || null,
    };
  };

  if (url.pathname === "/api/discord/server-state" && req.method === "GET") {
    const fresh = url.searchParams.get("fresh") === "1";
    return sendJson(res, 200, { ok: true, ...(await buildDiscordStatePayload(fresh)) });
  }

  if (url.pathname === "/api/discord/connect" && req.method === "POST") {
    const body = await readJsonBody(req);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DISCORD_LINK_FILE, JSON.stringify({ connected: true, connectedAt: new Date().toISOString() }, null, 2), "utf8");
    const statePayload = await buildDiscordStatePayload(true);
    if (body.openDiscord !== false) {
      try {
        openExternalUrl(statePayload.server.desktopRunning ? statePayload.server.deepLink : statePayload.server.inviteUrl);
      } catch {}
    }
    return sendJson(res, 200, { ok: true, ...statePayload });
  }

  if (url.pathname === "/api/discord/disconnect" && req.method === "POST") {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DISCORD_LINK_FILE, JSON.stringify({ connected: false, updatedAt: new Date().toISOString() }, null, 2), "utf8");
    return sendJson(res, 200, { ok: true, ...(await buildDiscordStatePayload(false)) });
  }

  if (url.pathname === "/api/discord/open-server" && req.method === "POST") {
    const srv = await fetchLiveDiscordServer(false);
    try { openExternalUrl(srv.desktopRunning ? srv.deepLink : srv.inviteUrl); } catch {}
    return sendJson(res, 200, { ok: true, url: srv.inviteUrl, desktopRunning: srv.desktopRunning });
  }

  // 10) Real BODKA Social Server Proxy (https://aboodksa.tail06bf2c.ts.net/social) — ZERO Discord/Steam dependency!
  const loadSocialSession = () => {
    try { return fs.existsSync(SOCIAL_SESSION_FILE) ? JSON.parse(fs.readFileSync(SOCIAL_SESSION_FILE, "utf8")) : null; } catch { return null; }
  };
  const saveSocialSession = (sess) => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SOCIAL_SESSION_FILE, JSON.stringify(sess, null, 2), "utf8");
  };
  const clearSocialSession = () => {
    try { if (fs.existsSync(SOCIAL_SESSION_FILE)) fs.unlinkSync(SOCIAL_SESSION_FILE); } catch {}
  };
  const socialFetch = async (rel, method = "GET", body = null, token = null) => {
    const headers = {};
    if (body !== null) headers["Content-Type"] = "application/json";
    if (token) headers["Authorization"] = `Bearer ${token}`;
    const r = await fetch(`${SOCIAL_PUBLIC_URL}${rel}`, {
      method,
      headers,
      body: body !== null ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(8000),
    });
    const text = await r.text();
    let json = {};
    try { json = JSON.parse(text); } catch { json = { ok: false, error: text.slice(0, 120) }; }
    return { status: r.status, json };
  };

  if (url.pathname.startsWith("/api/social/")) {
    const rel = url.pathname.slice("/api/social".length) + (url.search || "");
    const sess = loadSocialSession();

    // Register / Login persist the server bearer token locally
    if ((rel === "/auth/register" || rel === "/auth/login") && req.method === "POST") {
      const body = await readJsonBody(req);
      const r = await socialFetch(rel, "POST", body, null).catch(() => ({ status: 502, json: { ok: false, error: "تعذّر الاتصال بسيرفر BODKA الاجتماعي" } }));
      if (r.status === 200 && r.json?.token) {
        saveSocialSession({ token: r.json.token, user: r.json.user });
      }
      return sendJson(res, r.status, r.json);
    }

    if (rel === "/auth/google-link" && req.method === "POST") {
      const acc = loadAccount();
      if (!acc?.session) return sendJson(res, 400, { ok: false, error: "سجّل دخولك بحساب Google أولاً." });
      const body = await readJsonBody(req);
      const r = await socialFetch("/auth/google-link", "POST", { googleSession: acc.session, onlineId: body.onlineId || acc.onlineId }, null)
        .catch(() => ({ status: 502, json: { ok: false, error: "تعذّر الاتصال بسيرفر BODKA الاجتماعي" } }));
      if (r.status === 200 && r.json?.token) saveSocialSession({ token: r.json.token, user: r.json.user });
      return sendJson(res, r.status, r.json);
    }

    if (rel === "/auth/logout" && req.method === "POST") {
      if (sess?.token) socialFetch("/auth/logout", "POST", {}, sess.token).catch(() => {});
      clearSocialSession();
      return sendJson(res, 200, { ok: true });
    }

    if (rel === "/state" && req.method === "GET") {
      if (!sess?.token) return sendJson(res, 200, { ok: true, signedIn: false, user: null, friends: [], incomingRequests: [], outgoingRequests: [], parties: [] });
      try {
        const [meR, frR, ptR] = await Promise.all([
          socialFetch("/me", "GET", null, sess.token),
          socialFetch("/friends", "GET", null, sess.token),
          socialFetch("/parties", "GET", null, sess.token),
        ]);
        if (meR.status === 401) { clearSocialSession(); return sendJson(res, 200, { ok: true, signedIn: false, user: null, friends: [], incomingRequests: [], outgoingRequests: [], parties: [] }); }
        if (meR.json?.user) saveSocialSession({ token: sess.token, user: meR.json.user });
        return sendJson(res, 200, {
          ok: true,
          signedIn: true,
          user: meR.json?.user || sess.user,
          friends: frR.json?.friends || [],
          incomingRequests: frR.json?.incomingRequests || [],
          outgoingRequests: frR.json?.outgoingRequests || [],
          parties: ptR.json?.parties || [],
        });
      } catch {
        return sendJson(res, 200, { ok: false, signedIn: !!sess.token, user: sess.user, friends: [], incomingRequests: [], outgoingRequests: [], parties: [] });
      }
    }

    // Forward all other authenticated routes directly to BODKA Social Server
    const body = req.method === "POST" ? await readJsonBody(req) : null;
    try {
      const r = await socialFetch(rel, req.method, body, sess?.token || null);
      if (r.status === 401) clearSocialSession();
      return sendJson(res, r.status, r.json);
    } catch {
      return sendJson(res, 502, { ok: false, error: "تعذّر الاتصال بسيرفر BODKA الاجتماعي" });
    }
  }

  if (url.pathname === "/bodka/action" && req.method === "POST") {
    return sendJson(res, 200, handleBodkaAction(url.searchParams.get("id") || ""));
  }

  // Static files
  let rel = decodeURIComponent(url.pathname === "/" ? "/index.html" : url.pathname);
  const full = path.normalize(path.join(ROOT, rel));
  if (!full.startsWith(ROOT)) { res.writeHead(403); res.end("Forbidden"); return; }
  fs.readFile(full, (err, data) => {
    if (err) { res.writeHead(404); res.end("Not found"); return; }
    const ext = path.extname(full).toLowerCase();
    res.writeHead(200, { "Content-Type": MIME[ext] || "application/octet-stream" });
    res.end(data);
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`BODKA × PS5 Edition running at http://127.0.0.1:${PORT} (Gateway: ${GATEWAY})`);
});
