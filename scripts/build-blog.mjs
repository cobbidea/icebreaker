import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const ASSET_V = "20270101b";
const BASKET_KEY = "facilitator_toolkit_basket_v1";
const THEME_KEY = "playmeh_theme_v1";
const SCALE_KEY = "playmeh_font_scale_v1";
const QFIND_DRAFT_KEY = "playmeh_blog_qfind_v1";
const SITE_URL = "https://cobbidea.github.io/icebreaker";

const BLOG_DATA_PATH = path.join(ROOT, "data", "blog-collections.json");
const GAMES_DATA_PATH = path.join(ROOT, "data", "games-all.json");
const SITEMAP_PATH = path.join(ROOT, "sitemap.xml");
const BLOG_OUT_DIR = path.join(ROOT, "blog");

// Keep forbidden legacy/claim terms encoded so source stays grep-clean
const FORBIDDEN_PATTERNS = [
  "\u5e36\u7d44\u767e\u5bf6\u888b",
  "E5%B8%B6" + "%E7%B5%84",
  "\u8def\u6a19\u7f8a",
  "\u6c38\u4e45\u514d\u8cbb",
  "100% \u514d\u8cbb",
  "100%\u514d\u8cbb",
  "\u5168\u9762\u514d\u8cbb",
  "\u514d\u8cbb\u4efb\u7528",
  "subscribe" + "-a4",
  "\u5e36\u7d44\u6025\u6551\u5361",
  "A4 \u6025\u6551\u5361",
];

const QUICK_FIND_OPTIONS = {
  size: [
    "小組(4-8人)",
    "中班(9-20人)",
    "大組(21-40人)",
    "全場(40+)",
    "百人講座(100+)",
  ],
  duration: ["最多 10 分鐘", "最多 15 分鐘", "最多 30 分鐘", "45 分鐘以上"],
  supplies: [
    { value: "none", label: "零物資（免道具）" },
    { value: "stationery", label: "簡單文具" },
    { value: "props", label: "需備道具" },
  ],
  audience: [
    "SEN 友善",
    "長者・輪椅友善",
    "基督教／學校團契",
    "親子家庭",
    "小學",
    "中學",
  ],
  scenario: [
    "車上遊戲",
    "醫院復康照護",
    "雨天備案與補位",
    "婚慶與親戚聚會",
    "大學迎新營",
    "營火會",
    "嘉年華攤位",
    "Zoom／線上視像",
  ],
};

const QUICK_SHORTCUT_PILLS = [
  { label: "零物資團契", params: { supplies: "none", audience: "基督教／學校團契" } },
  { label: "遊覽車不離座", params: { scenario: "車上遊戲" } },
  { label: "長者・輪椅友善", params: { audience: "長者・輪椅友善" } },
  { label: "SEN 友善活動", params: { audience: "SEN 友善" } },
  { label: "10 分鐘極速", params: { duration: "最多 10 分鐘", supplies: "none" } },
  { label: "雨天備案補位", params: { scenario: "雨天備案與補位" } },
];

const GUIDE_LINKS = [
  { href: "../tools.html", label: "🛠️ 現場遊戲工具箱（10 款）" },
  { href: "../guides/themed-topics.html", label: "✨ 12 大精選主題與道具" },
  { href: "../guides/growth-group-sen.html", label: "🧩 香港成長小組・SEN" },
  { href: "../guides/fellowship-icebreakers.html", label: "✝️ 團契零物資破冰" },
  { href: "../guides/4f-sel-classroom.html", label: "💡 4F 反思・SEL 班級" },
  { href: "../guides/rundown-mc-script.html", label: "📋 5 欄 Rundown・司儀稿" },
  { href: "../guides/elderly-tour-bus.html", label: "🚌 遊覽車・樂齡長照" },
  { href: "../guides/rare-scenarios.html", label: "🏥 冷門場景索引" },
  { href: "../tw/", label: "📍 台灣團康總入口" },
];

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function buildSearchHref(paramsObj = {}, base = "../index.html") {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(paramsObj)) {
    if (v !== undefined && v !== null && String(v).trim() !== "") {
      sp.set(k, String(v).trim());
    }
  }
  const qs = sp.toString();
  return qs ? `${base}?${qs}` : base;
}

function jsonLdScript(data) {
  const safeJson = JSON.stringify(data, null, 2).replace(/<\//g, "<\\/");
  return `<script type="application/ld+json">\n${safeJson}\n  </script>`;
}

function assertPageQuality(label, html) {
  const ogIdx = html.indexOf('property="og:image"');
  if (ogIdx < 0) throw new Error(`[${label}] Missing og:image meta tag`);
  const ogOffset = Buffer.byteLength(html.slice(0, ogIdx), "utf8");
  if (ogOffset >= 4000) {
    throw new Error(`[${label}] og:image offset too large: ${ogOffset} B (limit < 4000 B)`);
  }
  for (const bad of FORBIDDEN_PATTERNS) {
    if (html.includes(bad)) {
      throw new Error(`[${label}] Forbidden string detected (len=${bad.length})`);
    }
  }
}

function sharedHead({ title, description, canonical, ogType, ogImage, jsonLd, extraHead = "" }) {
  return `<!DOCTYPE html>
<html lang="zh-Hant">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(description)}" />
  <meta name="robots" content="index,follow" />
  <link rel="canonical" href="${escapeHtml(canonical)}" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:site_name" content="玩咩 PlayMeh" />
  <meta property="og:locale" content="zh_HK" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(description)}" />
  <meta property="og:url" content="${escapeHtml(canonical)}" />
  <meta property="og:image" content="${escapeHtml(ogImage)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(description)}" />
  <meta name="twitter:image" content="${escapeHtml(ogImage)}" />
  <meta name="theme-color" content="#1E293B" />
  <link rel="icon" href="../assets/favicon-playmeh.png?v=${ASSET_V}" type="image/png" />
  <link rel="icon" type="image/png" sizes="32x32" href="../assets/favicon-32x32.png?v=${ASSET_V}" />
  <link rel="icon" type="image/png" sizes="16x16" href="../assets/favicon-16x16.png?v=${ASSET_V}" />
  <link rel="apple-touch-icon" sizes="180x180" href="../assets/apple-touch-icon.png?v=${ASSET_V}" />
  <link rel="manifest" href="../site.webmanifest?v=${ASSET_V}" />
  <script>
    (function () {
      try {
        var t = localStorage.getItem("${THEME_KEY}") || "light";
        var s = localStorage.getItem("${SCALE_KEY}") || "md";
        if (["sm", "md", "lg", "xl"].indexOf(s) === -1) s = "md";
        document.documentElement.dataset.theme = t === "dark" ? "dark" : "light";
        document.documentElement.classList.toggle("dark", t === "dark");
        document.documentElement.dataset.fontScale = s;
      } catch (e) {}
    })();
  </script>
  ${jsonLdScript(jsonLd)}
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <script src="https://cdn.tailwindcss.com"></script>
  <style>
    :root {
      color-scheme: light;
      --ux-ease: cubic-bezier(0.16, 1, 0.3, 1);
      --ux-dur: 240ms;
    }
    html { scroll-behavior: smooth; }
    body { font-family: "Noto Sans TC", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    html[data-font-scale="sm"] { font-size: 14.4px; }
    html[data-font-scale="md"] { font-size: 16px; }
    html[data-font-scale="lg"] { font-size: 18px; }
    html[data-font-scale="xl"] { font-size: 20px; }

    .ux-smooth { transition: all var(--ux-dur) var(--ux-ease); }
    .pm-scale-pill.is-active { background: #1E293B !important; border-color: #1E293B !important; color: #FFFFFF !important; }
    .playmeh-mascot-sticker {
      filter: drop-shadow(0 6px 14px rgba(15, 23, 42, 0.16));
      transition: transform var(--ux-dur) var(--ux-ease), filter var(--ux-dur) var(--ux-ease);
    }

    @keyframes pmKenBurns {
      0% { transform: scale(1) translate3d(0, 0, 0); }
      50% { transform: scale(1.06) translate3d(-1%, -0.8%, 0); }
      100% { transform: scale(1) translate3d(0, 0, 0); }
    }
    .ux-ken-burns { animation: pmKenBurns 18s cubic-bezier(0.16, 1, 0.3, 1) infinite; transform-origin: center center; }

    /* Dark Mode Overrides */
    html.dark { color-scheme: dark; }
    html.dark body { background-color: #0B1120 !important; color: #E2E8F0 !important; }
    html.dark header { background-color: rgba(15, 23, 42, 0.95) !important; border-color: #263348 !important; }
    html.dark footer { border-color: #263348 !important; color: #94A3B8 !important; }
    html.dark .bg-white, html.dark .bg-white\\/95, html.dark .bg-white\\/90, html.dark .bg-white\\/85 { background-color: #111827 !important; }
    html.dark .bg-\\[\\#F8FAFC\\], html.dark .bg-slate-50, html.dark .bg-slate-50\\/80, html.dark .bg-slate-50\\/90 { background-color: #0F172A !important; }
    html.dark .bg-slate-100 { background-color: #1E293B !important; }
    html.dark .hover\\:bg-slate-50:hover, html.dark .hover\\:bg-slate-100:hover, html.dark .hover\\:bg-slate-200:hover { background-color: #1E293B !important; }
    html.dark .border-slate-100, html.dark .border-slate-200, html.dark .border-slate-200\\/90, html.dark .border-slate-200\\/80, html.dark .border-slate-300 { border-color: #2D3B52 !important; }
    html.dark .text-slate-950, html.dark .text-slate-900, html.dark .text-slate-800, html.dark .text-\\[\\#1E293B\\] { color: #F1F5F9 !important; }
    html.dark .text-slate-700, html.dark .text-slate-600 { color: #CBD5E1 !important; }
    html.dark .text-slate-500, html.dark .text-slate-400 { color: #94A3B8 !important; }
    html.dark .bg-amber-50, html.dark .bg-amber-50\\/80, html.dark .bg-amber-50\\/90 { background-color: rgba(245, 158, 11, 0.14) !important; }
    html.dark .border-amber-200, html.dark .border-amber-300 { border-color: rgba(245, 158, 11, 0.36) !important; }
    html.dark .text-amber-950, html.dark .text-amber-900, html.dark .text-amber-800, html.dark .text-amber-700 { color: #FCD34D !important; }
    html.dark .bg-emerald-50, html.dark .bg-emerald-50\\/90 { background-color: rgba(16, 185, 129, 0.15) !important; }
    html.dark .border-emerald-200 { border-color: rgba(16, 185, 129, 0.38) !important; }
    html.dark .text-emerald-950, html.dark .text-emerald-900, html.dark .text-emerald-800, html.dark .text-emerald-700 { color: #6EE7B7 !important; }
    html.dark .bg-indigo-50 { background-color: rgba(99, 102, 241, 0.18) !important; }
    html.dark .border-indigo-200 { border-color: rgba(129, 140, 248, 0.4) !important; }
    html.dark .text-indigo-900, html.dark .text-indigo-800, html.dark .text-indigo-700 { color: #C7D2FE !important; }
    html.dark .bg-rose-50 { background-color: rgba(244, 63, 94, 0.16) !important; }
    html.dark .border-rose-200 { border-color: rgba(251, 113, 133, 0.4) !important; }
    html.dark .text-rose-800, html.dark .text-rose-700 { color: #FDA4AF !important; }
    html.dark .bg-\\[\\#1E293B\\] { background-color: #334155 !important; }
    html.dark .hover\\:bg-\\[\\#0F172A\\]:hover { background-color: #475569 !important; }
    html.dark .hover\\:bg-amber-50:hover { background-color: rgba(245, 158, 11, 0.22) !important; }
    html.dark input:not([type="checkbox"]):not([type="radio"]), html.dark select {
      background-color: #0F172A !important; border-color: #334155 !important; color: #F1F5F9 !important;
    }
    html.dark .pm-scale-pill.is-active { background: #F59E0B !important; border-color: #F59E0B !important; color: #0F172A !important; }
    html.dark .playmeh-mascot-sticker {
      filter: drop-shadow(0 0 1.5px rgba(255, 255, 255, 0.95))
              drop-shadow(0 0 6px rgba(255, 255, 255, 0.34))
              drop-shadow(0 10px 22px rgba(0, 0, 0, 0.52));
    }
    html.dark .blog-tag-btn.is-active { background: #F59E0B !important; border-color: #F59E0B !important; color: #0F172A !important; }
    .blog-tag-btn.is-active { background: #1E293B; border-color: #1E293B; color: #FFFFFF; }
    html.dark .basket-btn.is-added, .basket-btn.is-added { background-color: #047857 !important; border-color: #059669 !important; color: #FFFFFF !important; }
    .blog-toast {
      position: fixed; right: 16px; bottom: 20px; z-index: 70; max-width: min(360px, calc(100vw - 32px));
      opacity: 0; transform: translateY(14px); pointer-events: none;
      transition: opacity 220ms var(--ux-ease), transform 220ms var(--ux-ease);
    }
    .blog-toast.show { opacity: 1; transform: translateY(0); pointer-events: auto; }
    .blog-card-img { transition: transform 420ms var(--ux-ease); }
    .blog-card:hover .blog-card-img { transform: scale(1.045); }
    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after { animation: none !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }
    }
  </style>
  ${extraHead}
</head>`;
}

function sharedHeader() {
  return `<header class="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/90">
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2 sm:gap-3">
      <a href="../landing.html" class="flex items-center gap-2.5 min-w-0 min-h-[44px] group shrink-0" title="返回玩咩 PlayMeh 首頁">
        <img src="../assets/logo-playmeh-horizontal.webp?v=${ASSET_V}" alt="玩咩 PlayMeh" width="128" height="74" class="h-9 sm:h-10 w-auto object-contain shrink-0 playmeh-mascot-sticker group-hover:scale-[1.03]" />
        <div class="min-w-0">
          <div class="text-xs font-extrabold tracking-tight text-amber-600 leading-tight whitespace-nowrap hidden sm:block">PlayMeh</div>
          <div class="text-[11px] text-slate-500 truncate hidden sm:block leading-tight">主題攻略・破冰團康遊戲集結</div>
        </div>
      </a>

      <nav class="hidden lg:flex items-center gap-1.5" aria-label="主導覽">
        <a href="../index.html" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 ux-smooth whitespace-nowrap">遊戲主庫</a>
        <a href="../tools.html" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold text-emerald-800 hover:bg-emerald-50 ux-smooth whitespace-nowrap">🛠️ 遊戲工具</a>
        <a href="./" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold bg-amber-50 border border-amber-200 text-amber-900 ux-smooth whitespace-nowrap">📖 主題攻略</a>
        <a href="../landing.html" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 ux-smooth whitespace-nowrap">✨ 功能介紹</a>
        <a href="../tw/" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold text-emerald-800 hover:bg-emerald-50 ux-smooth whitespace-nowrap">📍 台灣版</a>
        <a href="../about.html" class="inline-flex items-center min-h-[44px] px-3 rounded-xl text-xs font-bold text-slate-700 hover:bg-slate-100 ux-smooth whitespace-nowrap">關於創辦人</a>
      </nav>

      <div class="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <button id="theme-toggle-btn" type="button" onclick="pmToggleTheme()" class="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-base ux-smooth cursor-pointer" aria-label="切換深色或淺色模式" title="切換深色／淺色模式"><span data-pm-theme-icon>🌙</span></button>
        <button id="display-prefs-btn" type="button" onclick="pmToggleDisplayPopover(event, 'display-prefs-popover')" class="hidden sm:inline-flex items-center justify-center min-w-[44px] h-11 px-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-extrabold ux-smooth cursor-pointer" aria-label="調整字體大小" title="調整字體大小（小／標準／大／特大）">Aa</button>
        <a href="../index.html" id="header-basket-link" class="inline-flex items-center gap-1.5 min-h-[44px] px-3 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-xs font-bold shadow-sm ux-smooth whitespace-nowrap" title="前往主搜尋器查看今日活動流程籃">
          <span aria-hidden="true">🧺</span>
          <span class="hidden sm:inline">流程籃</span>
          <span data-basket-count class="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold">0</span>
        </a>
        <button id="blog-menu-btn" type="button" onclick="toggleBlogMenu()" class="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 ux-smooth cursor-pointer" aria-label="開啟頁面選單" aria-expanded="false" aria-controls="blog-mobile-nav" title="選單">
          <svg class="w-5 h-5" fill="none" stroke="currentColor" stroke-width="2.2" viewBox="0 0 24 24" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" /></svg>
        </button>
      </div>
    </div>

    <div id="display-prefs-popover" class="hidden fixed top-16 right-4 z-50 w-72 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-3" role="dialog" aria-label="顯示與字體設定">
      <div class="flex items-center justify-between gap-2">
        <span class="text-xs font-extrabold text-slate-800">深色／淺色模式</span>
        <button type="button" onclick="pmToggleTheme()" class="inline-flex items-center justify-center min-h-[44px] px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-800 cursor-pointer"><span data-pm-theme-label>🌙 深色</span></button>
      </div>
      <div class="space-y-1.5">
        <div class="text-xs font-extrabold text-slate-600">字體大小</div>
        <div class="grid grid-cols-4 gap-1.5">
          <button type="button" data-pm-scale="sm" onclick="pmSetScale('sm')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">小</button>
          <button type="button" data-pm-scale="md" onclick="pmSetScale('md')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">標準</button>
          <button type="button" data-pm-scale="lg" onclick="pmSetScale('lg')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">大</button>
          <button type="button" data-pm-scale="xl" onclick="pmSetScale('xl')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">特大</button>
        </div>
      </div>
    </div>

    <nav id="blog-mobile-nav" aria-label="手機頁面導覽" class="hidden lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-2 shadow-sm">
      <div class="rounded-2xl border border-slate-200 bg-slate-50 p-3 space-y-2 mb-1">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-extrabold text-slate-800">🎨 顯示設定</span>
          <button type="button" onclick="pmToggleTheme()" class="inline-flex items-center justify-center min-h-[44px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 cursor-pointer"><span data-pm-theme-label>🌙 深色</span></button>
        </div>
        <div class="grid grid-cols-4 gap-1.5">
          <button type="button" data-pm-scale="sm" onclick="pmSetScale('sm')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">小</button>
          <button type="button" data-pm-scale="md" onclick="pmSetScale('md')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">標準</button>
          <button type="button" data-pm-scale="lg" onclick="pmSetScale('lg')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">大</button>
          <button type="button" data-pm-scale="xl" onclick="pmSetScale('xl')" class="pm-scale-pill min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 cursor-pointer">特大</button>
        </div>
      </div>
      <a href="../index.html" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-[#1E293B] text-white text-sm font-bold">立即開遊戲庫（1,200 個）→</a>
      <a href="../tools.html" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-900 text-sm font-bold">🛠️ 現場遊戲工具箱（10 款）</a>
      <a href="./" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-amber-50 text-amber-900 text-sm font-bold">📖 主題攻略／遊戲集結</a>
      <a href="../landing.html" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-indigo-50 text-indigo-900 text-sm font-semibold">✨ 功能介紹</a>
      <a href="../tw/" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-emerald-50 text-emerald-900 text-sm font-semibold">📍 台灣團康總入口</a>
      <a href="../about.html" class="flex items-center min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-50 text-slate-800 text-sm font-semibold">👤 關於創辦人</a>
    </nav>
  </header>`;
}

function quickFinderWidget({ compact = false } = {}) {
  const sizeOpts = QUICK_FIND_OPTIONS.size
    .map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
    .join("");
  const durOpts = QUICK_FIND_OPTIONS.duration
    .map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
    .join("");
  const supOpts = QUICK_FIND_OPTIONS.supplies
    .map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`)
    .join("");
  const audOpts = QUICK_FIND_OPTIONS.audience
    .map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
    .join("");
  const scnOpts = QUICK_FIND_OPTIONS.scenario
    .map((v) => `<option value="${escapeHtml(v)}">${escapeHtml(v)}</option>`)
    .join("");
  const quickPills = QUICK_SHORTCUT_PILLS.map(
    (p) =>
      `<a href="${escapeHtml(buildSearchHref(p.params))}" class="inline-flex items-center min-h-[38px] px-2.5 py-1 rounded-full border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-[11px] font-bold text-slate-700 ux-smooth">${escapeHtml(p.label)}</a>`
  ).join("\n            ");

  return `<section class="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-4" aria-label="快速找遊戲">
          <div class="flex items-center justify-between gap-2">
            <div>
              <h2 class="text-base font-extrabold text-slate-900">🔍 快速找遊戲</h2>
              <p class="text-[11px] text-slate-500 mt-0.5">直連主搜尋器篩選 1,200 個原創活動</p>
            </div>
            <span id="qfind-draft-status" class="hidden text-[11px] font-bold text-emerald-700 whitespace-nowrap">已暫存 ✓</span>
          </div>
          <form id="blog-quick-finder" action="../index.html" method="get" class="space-y-3">
            <div>
              <label for="qf-q" class="block text-xs font-bold text-slate-700 mb-1">關鍵字</label>
              <input id="qf-q" name="q" type="search" placeholder="例如：4F、手指操、兩真一假、SEN" class="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400" />
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label for="qf-size" class="block text-xs font-bold text-slate-700 mb-1">人數</label>
                <select id="qf-size" name="size" class="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                  <option value="">不限人數</option>
                  ${sizeOpts}
                </select>
              </div>
              <div>
                <label for="qf-duration" class="block text-xs font-bold text-slate-700 mb-1">時間</label>
                <select id="qf-duration" name="duration" class="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                  <option value="">不限時間</option>
                  ${durOpts}
                </select>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2.5">
              <div>
                <label for="qf-supplies" class="block text-xs font-bold text-slate-700 mb-1">物資</label>
                <select id="qf-supplies" name="supplies" class="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                  <option value="">不限物資</option>
                  ${supOpts}
                </select>
              </div>
              <div>
                <label for="qf-audience" class="block text-xs font-bold text-slate-700 mb-1">對象</label>
                <select id="qf-audience" name="audience" class="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                  <option value="">不限對象</option>
                  ${audOpts}
                </select>
              </div>
            </div>
            <div>
              <label for="qf-scenario" class="block text-xs font-bold text-slate-700 mb-1">場景</label>
              <select id="qf-scenario" name="scenario" class="w-full min-h-[44px] px-2.5 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400">
                <option value="">不限場景</option>
                ${scnOpts}
              </select>
            </div>
            <button type="submit" class="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-sm font-extrabold shadow-sm ux-smooth cursor-pointer">立即篩選遊戲 →</button>
          </form>
          ${compact ? "" : `<div class="pt-3 border-t border-slate-200/80 space-y-2">
            <div class="text-[11px] font-extrabold text-slate-500">熱門一鍵捷徑</div>
            <div class="flex flex-wrap gap-1.5">
            ${quickPills}
            </div>
          </div>`}
        </section>`;
}

function guideLinksWidget() {
  const linksHtml = GUIDE_LINKS.map(
    (l) =>
      `<a href="${escapeHtml(l.href)}" class="flex items-center justify-between min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-bold text-slate-800 ux-smooth"><span>${escapeHtml(l.label)}</span><span aria-hidden="true" class="text-slate-400">→</span></a>`
  ).join("\n            ");
  return `<section class="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-3" aria-label="場景工具專頁">
          <h2 class="text-sm font-extrabold text-slate-900">📚 場景工具專頁</h2>
          <div class="space-y-1.5">
            ${linksHtml}
          </div>
        </section>`;
}

function sharedFooter() {
  const links = [
    { href: "../index.html", label: "遊戲主庫" },
    { href: "../tools.html", label: "遊戲工具" },
    { href: "./", label: "主題攻略" },
    { href: "../landing.html", label: "功能介紹" },
    { href: "../tw/", label: "台灣團康版" },
    { href: "../about.html", label: "關於創辦人" },
  ]
    .map(
      (l) =>
        `<a href="${l.href}" class="inline-flex items-center min-h-[44px] px-2 hover:text-slate-900 hover:underline">${l.label}</a>`
    )
    .join("");
  return `<footer class="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-10 border-t border-slate-200/80 text-xs text-slate-500 space-y-3">
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
      <div class="flex items-center gap-3 min-w-0">
        <picture class="shrink-0">
          <source srcset="../assets/logo-playmeh-circle.webp?v=${ASSET_V}" type="image/webp" />
          <img src="../assets/logo-playmeh-circle.png?v=${ASSET_V}" alt="玩咩 PlayMeh 吉祥物" width="44" height="56" loading="lazy" class="w-11 h-auto playmeh-mascot-sticker select-none" />
        </picture>
        <div class="min-w-0 space-y-0.5">
          <div class="font-extrabold text-slate-800">玩咩 PlayMeh｜限時免費開放</div>
          <p class="text-[11px] text-slate-400">專業免責提示：本網站活動僅供一般教育、康樂及成長小組引導參考，不能代替臨床心理評估、心理治療或專業醫療介入；請按參加者身心狀況作安全調整並尊重自願參與原則。</p>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-1 font-semibold shrink-0">${links}</div>
    </div>
    <p class="text-[11px] text-slate-500">© 2026 玩咩 PlayMeh（cobbidea）. All Rights Reserved. 僅供個人帶組與教學參考；未經書面授權禁止整庫複製、轉載或作商業再分發。</p>
  </footer>
  <div id="blog-toast" class="blog-toast flex items-center gap-3 px-4 py-3 rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl text-xs font-bold" role="status" aria-live="polite">
    <span id="blog-toast-text"></span>
    <button id="blog-toast-undo" type="button" class="hidden min-h-[36px] px-2.5 rounded-lg border border-amber-400/50 text-amber-300 hover:bg-amber-400/10 cursor-pointer shrink-0">復原</button>
  </div>`;
}

function sharedScript(extraConfig = {}) {
  const safeCfg = JSON.stringify(extraConfig).replace(/<\//g, "<\\/");
  return `<script>
    (function () {
      const PM_THEME_KEY = "${THEME_KEY}";
      const PM_SCALE_KEY = "${SCALE_KEY}";
      const PM_SCALES = ["sm", "md", "lg", "xl"];
      const BASKET_KEY = "${BASKET_KEY}";
      const QFIND_DRAFT_KEY = "${QFIND_DRAFT_KEY}";
      const PAGE_CFG = ${safeCfg};

      let toastTimer = null;
      function showToast(msg, undoFn) {
        const el = document.getElementById("blog-toast");
        const txt = document.getElementById("blog-toast-text");
        const undoBtn = document.getElementById("blog-toast-undo");
        if (!el || !txt || !undoBtn) return;
        txt.textContent = msg;
        if (typeof undoFn === "function") {
          undoBtn.classList.remove("hidden");
          undoBtn.onclick = function () {
            undoFn();
            el.classList.remove("show");
          };
        } else {
          undoBtn.classList.add("hidden");
          undoBtn.onclick = null;
        }
        el.classList.add("show");
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("show"), undoFn ? 4500 : 2800);
      }

      function pmGetTheme() { return document.documentElement.dataset.theme === "dark" ? "dark" : "light"; }
      function pmGetScale() {
        const s = document.documentElement.dataset.fontScale || "md";
        return PM_SCALES.includes(s) ? s : "md";
      }
      function pmSyncUi() {
        const t = pmGetTheme();
        const s = pmGetScale();
        document.querySelectorAll("[data-pm-theme-icon]").forEach((el) => { el.textContent = t === "dark" ? "☀️" : "🌙"; });
        document.querySelectorAll("[data-pm-theme-label]").forEach((el) => { el.textContent = t === "dark" ? "☀️ 淺色" : "🌙 深色"; });
        document.querySelectorAll(".pm-scale-pill").forEach((el) => {
          el.classList.toggle("is-active", el.getAttribute("data-pm-scale") === s);
        });
      }
      window.pmToggleTheme = function () {
        const next = pmGetTheme() === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        document.documentElement.classList.toggle("dark", next === "dark");
        try { localStorage.setItem(PM_THEME_KEY, next); } catch (_) {}
        pmSyncUi();
        showToast(next === "dark" ? "🌙 已切換深色模式" : "☀️ 已切換淺色模式");
      };
      window.pmSetScale = function (s) {
        const next = PM_SCALES.includes(s) ? s : "md";
        document.documentElement.dataset.fontScale = next;
        try { localStorage.setItem(PM_SCALE_KEY, next); } catch (_) {}
        pmSyncUi();
      };
      window.pmToggleDisplayPopover = function (ev, id) {
        ev.stopPropagation();
        const pop = document.getElementById(id);
        if (pop) pop.classList.toggle("hidden");
      };
      window.toggleBlogMenu = function (force) {
        const nav = document.getElementById("blog-mobile-nav");
        const btn = document.getElementById("blog-menu-btn");
        if (!nav || !btn) return;
        const open = typeof force === "boolean" ? force : nav.classList.contains("hidden");
        nav.classList.toggle("hidden", !open);
        btn.setAttribute("aria-expanded", String(open));
      };
      document.addEventListener("click", (e) => {
        const pop = document.getElementById("display-prefs-popover");
        const btn = document.getElementById("display-prefs-btn");
        if (pop && !pop.classList.contains("hidden") && !pop.contains(e.target) && (!btn || !btn.contains(e.target))) {
          pop.classList.add("hidden");
        }
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          const pop = document.getElementById("display-prefs-popover");
          if (pop) pop.classList.add("hidden");
          window.toggleBlogMenu(false);
        }
      });
      pmSyncUi();

      // Basket sync with index.html localStorage["facilitator_toolkit_basket_v1"]
      function canUseStorage() {
        try {
          const probe = "__pm_probe__";
          localStorage.setItem(probe, "1");
          localStorage.removeItem(probe);
          return true;
        } catch (_) {
          return false;
        }
      }
      function readBasket() {
        try {
          const raw = localStorage.getItem(BASKET_KEY);
          if (!raw) return [];
          const arr = JSON.parse(raw);
          return Array.isArray(arr) ? arr.filter((x) => typeof x === "string") : [];
        } catch (_) {
          return [];
        }
      }
      function writeBasket(ids) {
        const unique = Array.from(new Set(ids));
        try {
          localStorage.setItem(BASKET_KEY, JSON.stringify(unique));
          return { ok: true, ids: unique };
        } catch (_) {
          return { ok: false, ids: unique };
        }
      }
      function syncBasketUi() {
        const ids = readBasket();
        const idSet = new Set(ids);
        document.querySelectorAll("[data-basket-count]").forEach((el) => {
          el.textContent = String(ids.length);
        });
        document.querySelectorAll("[data-basket-toggle]").forEach((btn) => {
          const id = btn.getAttribute("data-basket-toggle");
          const added = idSet.has(id);
          btn.classList.toggle("is-added", added);
          btn.setAttribute("aria-pressed", String(added));
          btn.textContent = added ? "✓ 已加入流程籃（再撳移除）" : "+ 加入流程籃";
        });
        const articleCountEl = document.getElementById("sidebar-article-in-basket");
        if (articleCountEl && Array.isArray(PAGE_CFG.articleGameIds)) {
          const matched = PAGE_CFG.articleGameIds.filter((gid) => idSet.has(gid)).length;
          articleCountEl.textContent = matched + " / " + PAGE_CFG.articleGameIds.length;
        }
        const matchedListEl = document.getElementById("sidebar-basket-list");
        if (matchedListEl && Array.isArray(PAGE_CFG.articleGames)) {
          const inList = PAGE_CFG.articleGames.filter((g) => idSet.has(g.id));
          matchedListEl.textContent = "";
          if (!inList.length) {
            const emptyP = document.createElement("p");
            emptyP.className = "text-[11px] text-slate-500";
            emptyP.textContent = "暫未將本篇活動加入流程籃。撳遊戲卡掣即可同步返主站！";
            matchedListEl.appendChild(emptyP);
          } else {
            inList.forEach((g) => {
              const row = document.createElement("div");
              row.className = "flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 last:border-0";
              const nameSpan = document.createElement("span");
              nameSpan.className = "truncate text-slate-700 font-semibold";
              nameSpan.textContent = g.title;
              const tickSpan = document.createElement("span");
              tickSpan.className = "text-emerald-700 font-extrabold shrink-0";
              tickSpan.textContent = "✓";
              row.appendChild(nameSpan);
              row.appendChild(tickSpan);
              matchedListEl.appendChild(row);
            });
          }
        }
      }

      document.querySelectorAll("[data-basket-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const gid = btn.getAttribute("data-basket-toggle");
          if (!canUseStorage()) {
            window.location.href = "../index.html?activity=" + encodeURIComponent(gid);
            return;
          }
          const prev = readBasket();
          const has = prev.includes(gid);
          const next = has ? prev.filter((x) => x !== gid) : prev.concat(gid);
          writeBasket(next);
          syncBasketUi();
          showToast(
            has ? "已從今日流程籃移除" : "✓ 已加入流程籃，返主站可出 Word / 提詞卡",
            () => {
              writeBasket(prev);
              syncBasketUi();
            }
          );
        });
      });

      const addAllBtn = document.getElementById("add-all-article-basket");
      if (addAllBtn && Array.isArray(PAGE_CFG.articleGameIds)) {
        addAllBtn.addEventListener("click", () => {
          if (!canUseStorage()) {
            window.location.href = "../index.html";
            return;
          }
          const prev = readBasket();
          const beforeLen = prev.length;
          const res = writeBasket(prev.concat(PAGE_CFG.articleGameIds));
          const addedNum = res.ids.length - beforeLen;
          syncBasketUi();
          showToast(
            addedNum > 0
              ? "🧺 已新增 " + addedNum + " 個活動至流程籃（共 " + res.ids.length + " 個）"
              : "本篇 " + PAGE_CFG.articleGameIds.length + " 個活動已全部喺流程籃內",
            addedNum > 0
              ? () => {
                  writeBasket(prev);
                  syncBasketUi();
                }
              : null
          );
        });
      }

      const clearBtn = document.getElementById("sidebar-clear-basket-btn");
      if (clearBtn) {
        clearBtn.addEventListener("click", () => {
          const prev = readBasket();
          if (!prev.length) {
            showToast("流程籃目前已係空");
            return;
          }
          writeBasket([]);
          syncBasketUi();
          showToast("已清空流程籃（" + prev.length + " 個活動）", () => {
            writeBasket(prev);
            syncBasketUi();
          });
        });
      }

      window.addEventListener("storage", (e) => {
        if (e.key === BASKET_KEY) syncBasketUi();
      });
      syncBasketUi();

      // Quick-Find Form: autosave draft in sessionStorage + clean non-empty query submit
      const qForm = document.getElementById("blog-quick-finder");
      const draftStatus = document.getElementById("qfind-draft-status");
      if (qForm) {
        const fields = Array.from(qForm.querySelectorAll("input[name], select[name]"));
        try {
          const raw = sessionStorage.getItem(QFIND_DRAFT_KEY);
          if (raw) {
            const draft = JSON.parse(raw);
            fields.forEach((f) => {
              if (draft && typeof draft[f.name] === "string" && !f.value) f.value = draft[f.name];
            });
          }
        } catch (_) {}
        let draftTimer = null;
        fields.forEach((f) => {
          const evtName = f.tagName === "INPUT" ? "input" : "change";
          f.addEventListener(evtName, () => {
            clearTimeout(draftTimer);
            draftTimer = setTimeout(() => {
              const payload = {};
              fields.forEach((item) => { if (item.value.trim()) payload[item.name] = item.value.trim(); });
              try { sessionStorage.setItem(QFIND_DRAFT_KEY, JSON.stringify(payload)); } catch (_) {}
              if (draftStatus) draftStatus.classList.remove("hidden");
            }, 500);
          });
        });
        qForm.addEventListener("submit", (e) => {
          e.preventDefault();
          const sp = new URLSearchParams();
          fields.forEach((f) => {
            const v = f.value.trim();
            if (v) sp.set(f.name, v);
          });
          const qs = sp.toString();
          window.location.href = qs ? "../index.html?" + qs : "../index.html";
        });
      }

      // Reading progress bar (article pages)
      const progBar = document.getElementById("blog-read-progress");
      if (progBar) {
        const updateProg = () => {
          const doc = document.documentElement;
          const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
          const pct = Math.min(100, Math.max(0, (window.scrollY / scrollable) * 100));
          progBar.style.width = pct.toFixed(1) + "%";
        };
        window.addEventListener("scroll", () => requestAnimationFrame(updateProg), { passive: true });
        updateProg();
      }

      // Blog index tag & keyword filtering
      if (PAGE_CFG.page === "index") {
        const cards = Array.from(document.querySelectorAll("[data-blog-card]"));
        const tagBtns = Array.from(document.querySelectorAll("[data-filter-tag]"));
        const searchInput = document.getElementById("blog-search-input");
        const countEl = document.getElementById("blog-result-count");
        const resetBtn = document.getElementById("blog-filter-reset");
        const emptyEl = document.getElementById("blog-empty-state");
        let activeTag = "all";

        function applyBlogFilter() {
          const q = (searchInput ? searchInput.value : "").trim().toLowerCase();
          let shown = 0;
          cards.forEach((c) => {
            const tags = (c.getAttribute("data-tags") || "").split("|");
            const hay = (c.getAttribute("data-search") || "").toLowerCase();
            const matchTag = activeTag === "all" || tags.includes(activeTag);
            const matchQ = !q || hay.includes(q);
            const ok = matchTag && matchQ;
            c.classList.toggle("hidden", !ok);
            if (ok) shown += 1;
          });
          if (countEl) countEl.textContent = "顯示 " + shown + " / " + cards.length + " 篇攻略";
          if (emptyEl) emptyEl.classList.toggle("hidden", shown > 0);
          tagBtns.forEach((b) => {
            const isActive = b.getAttribute("data-filter-tag") === activeTag;
            b.classList.toggle("is-active", isActive);
            b.setAttribute("aria-pressed", String(isActive));
          });
        }
        tagBtns.forEach((b) => {
          b.addEventListener("click", () => {
            activeTag = b.getAttribute("data-filter-tag") || "all";
            applyBlogFilter();
          });
        });
        if (searchInput) searchInput.addEventListener("input", applyBlogFilter);
        if (resetBtn) {
          resetBtn.addEventListener("click", () => {
            activeTag = "all";
            if (searchInput) searchInput.value = "";
            applyBlogFilter();
          });
        }
        applyBlogFilter();
      }
    })();
  </script>`;
}

function renderBlogIndex(data, enrichedArticles) {
  const canonical = `${SITE_URL}/blog/`;
  const ogImage = `${SITE_URL}/og-cover.jpg?v=${ASSET_V}`;
  const allTags = [];
  const tagCounts = new Map();
  enrichedArticles.forEach((a) => {
    a.tags.forEach((t) => {
      if (!tagCounts.has(t)) allTags.push(t);
      tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    });
  });

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "玩咩 PlayMeh",
        alternateName: ["玩咩", "PlayMeh"],
        url: `${SITE_URL}/`,
      },
      {
        "@type": "Blog",
        name: "玩咩 PlayMeh 主題攻略與遊戲集結",
        description:
          "按場景精選破冰、團契、4F 反思、SEL 班級經營與樂齡遊覽車團康遊戲攻略，每篇附人數、時長、帶組伏位與一鍵加入流程籃。",
        url: canonical,
        inLanguage: "zh-Hant",
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "玩咩 PlayMeh", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "主題攻略", item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        name: "主題遊戲集結文章清單",
        numberOfItems: enrichedArticles.length,
        itemListElement: enrichedArticles.map((a, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: a.title,
          url: `${SITE_URL}/blog/${a.slug}.html`,
        })),
      },
    ],
  };

  const tagButtonsHtml = [
    `<button type="button" data-filter-tag="all" aria-pressed="true" class="blog-tag-btn is-active min-h-[44px] px-4 py-2 rounded-full border border-slate-300 bg-white text-xs font-extrabold text-slate-700 ux-smooth cursor-pointer whitespace-nowrap">全部文章（${enrichedArticles.length}）</button>`,
    ...allTags.map(
      (t) =>
        `<button type="button" data-filter-tag="${escapeHtml(t)}" aria-pressed="false" class="blog-tag-btn min-h-[44px] px-4 py-2 rounded-full border border-slate-300 bg-white hover:border-amber-400 text-xs font-bold text-slate-700 ux-smooth cursor-pointer whitespace-nowrap">${escapeHtml(t)}（${tagCounts.get(t)}）</button>`
    ),
  ].join("\n        ");

  const cardsHtml = enrichedArticles
    .map((a) => {
      const tagChips = a.tags
        .map(
          (t) =>
            `<span class="inline-flex items-center px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-bold">#${escapeHtml(t)}</span>`
        )
        .join("");
      const searchText = [a.title, a.shortTitle, a.category, a.region, a.excerpt, a.tags.join(" ")].join(" ");
      return `<article data-blog-card data-tags="${escapeHtml(a.tags.join("|"))}" data-search="${escapeHtml(searchText)}" class="blog-card group rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-sm hover:shadow-md hover:border-amber-300 ux-smooth flex flex-col">
            <a href="./${escapeHtml(a.slug)}.html" class="block relative aspect-[16/9] overflow-hidden bg-amber-50">
              <img src="../${escapeHtml(a.coverImage)}" alt="${escapeHtml(a.coverAlt)}" width="560" height="315" class="blog-card-img w-full h-full object-cover" />
              <span class="absolute top-3 left-3 inline-flex items-center px-2.5 py-1 rounded-full bg-slate-900/85 text-white text-[11px] font-extrabold backdrop-blur-sm">${escapeHtml(a.region)}</span>
              <span class="absolute bottom-3 right-3 inline-flex items-center px-2.5 py-1 rounded-full bg-amber-400 text-slate-950 text-[11px] font-extrabold shadow-sm">收錄 ${a.totalGames} 個遊戲</span>
            </a>
            <div class="p-5 flex-1 flex flex-col gap-3">
              <div class="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500">
                <span class="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800">${escapeHtml(a.category)}</span>
                <span>更新：${escapeHtml(a.updatedAt)}</span>
                <span>· 約 ${escapeHtml(a.readingTime)}</span>
              </div>
              <h2 class="text-lg font-extrabold text-slate-900 leading-snug group-hover:text-amber-700 ux-smooth">
                <a href="./${escapeHtml(a.slug)}.html" class="hover:underline">${escapeHtml(a.title)}</a>
              </h2>
              <p class="text-sm text-slate-600 leading-relaxed flex-1">${escapeHtml(a.excerpt)}</p>
              <div class="flex flex-wrap gap-1.5 pt-1">${tagChips}</div>
              <a href="./${escapeHtml(a.slug)}.html" class="mt-2 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-amber-500 hover:text-slate-950 text-white text-xs font-extrabold ux-smooth">閱讀完整攻略 →</a>
            </div>
          </article>`;
    })
    .join("\n          ");

  const html = `${sharedHead({
    title: "主題攻略與遊戲集結 Blog｜玩咩 PlayMeh（港台破冰・團康・4F・樂齡）",
    description:
      "《玩咩 PlayMeh》主題攻略集結：精選零物資廣東話破冰、4F 反思與 SEL 班級經營、樂齡與遊覽車不離座團康，附帶組伏位與一鍵加入流程籃。",
    canonical,
    ogType: "website",
    ogImage,
    jsonLd,
  })}
<body class="min-h-screen bg-[#F8FAFC] text-[#1E293B] selection:bg-amber-100 selection:text-slate-900 flex flex-col">
  ${sharedHeader()}

  <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
    <nav aria-label="麵包屑導覽" class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
      <a href="../landing.html" class="inline-flex items-center min-h-[36px] hover:text-slate-900 hover:underline font-medium">玩咩 PlayMeh</a>
      <span aria-hidden="true" class="text-slate-300">›</span>
      <span class="text-slate-800 font-bold" aria-current="page">主題攻略／遊戲集結</span>
    </nav>

    <section class="rounded-3xl border border-slate-200/90 overflow-hidden shadow-sm bg-gradient-to-br from-slate-900 via-[#1E293B] to-amber-950 text-white px-6 sm:px-10 py-8 sm:py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
      <div class="space-y-3 max-w-2xl">
        <span class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-extrabold">📖 主題遊戲集結 · 限時免費開放</span>
        <h1 class="text-2xl sm:text-4xl font-extrabold leading-tight tracking-tight">主題攻略與實戰遊戲集結</h1>
        <p class="text-sm sm:text-base text-slate-200 leading-relaxed">唔使由 1,200 個遊戲逐隻搵！我哋按前線常見場景整理好「可直接照抄帶組」嘅懶人包，標清人數、時長、帶組伏位，仲可以一鍵加入流程籃同步返主搜尋器出 Word 同提詞卡。</p>
        <div class="pt-1 max-w-md">
          <label for="blog-search-input" class="sr-only">搜尋攻略文章</label>
          <input id="blog-search-input" type="search" placeholder="搜尋攻略（團契、4F、遊覽車）" class="w-full min-h-[44px] px-4 py-2 rounded-xl border border-white/25 bg-white/95 text-slate-900 placeholder:text-slate-500 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400" />
        </div>
      </div>
      <picture class="shrink-0 mx-auto sm:mx-0">
        <source srcset="../assets/logo-playmeh-circle.webp?v=${ASSET_V}" type="image/webp" />
        <img src="../assets/logo-playmeh-circle.png?v=${ASSET_V}" alt="玩咩 PlayMeh 吉祥物" width="160" height="204" class="playmeh-mascot-sticker w-28 sm:w-36 h-auto select-none" />
      </picture>
    </section>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-8 space-y-5">
        <div class="space-y-3">
          <div class="flex flex-wrap items-center gap-2" role="group" aria-label="文章主題標籤篩選">
            ${tagButtonsHtml}
          </div>
          <div class="flex items-center justify-between gap-2 text-xs text-slate-600 px-1">
            <span id="blog-result-count" class="font-bold">顯示 ${enrichedArticles.length} / ${enrichedArticles.length} 篇攻略</span>
            <button id="blog-filter-reset" type="button" class="inline-flex items-center min-h-[36px] px-2.5 rounded-lg font-bold text-amber-700 hover:bg-amber-50 ux-smooth cursor-pointer">重設篩選</button>
          </div>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-5">
          ${cardsHtml}
        </div>

        <div id="blog-empty-state" class="hidden rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center space-y-2">
          <p class="text-sm font-extrabold text-slate-800">暫時搵唔到符合條件嘅攻略文章</p>
          <p class="text-xs text-slate-500">試下撳「重設篩選」，或者直接用右側「快速找遊戲」搜尋全庫 1,200 個原創活動。</p>
        </div>
      </div>

      <aside class="lg:col-span-4 lg:sticky lg:top-20 space-y-5" aria-label="快速找遊戲與流程籃側欄">
        ${quickFinderWidget({ compact: false })}

        <section class="rounded-3xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-sm space-y-3" aria-label="今日活動流程籃">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-extrabold text-emerald-950">🧺 今日活動流程籃</h2>
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-extrabold"><span data-basket-count>0</span> 個活動</span>
          </div>
          <p class="text-xs text-emerald-900 leading-relaxed">喺攻略文章入面撳「+ 加入流程籃」，返主搜尋器即刻可拖曳排程、計時、開 MC 提詞卡及下載 <code>.docx</code> 計劃書。</p>
          <a href="../index.html" class="w-full inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold ux-smooth">返主搜尋器查看流程籃 →</a>
        </section>

        ${guideLinksWidget()}
      </aside>
    </div>
  </main>

  ${sharedFooter()}
  ${sharedScript({ page: "index" })}
</body>
</html>
`;
  assertPageQuality("blog/index.html", html);
  return html;
}

function renderBlogArticle(article, allArticles, gamesById) {
  const canonical = `${SITE_URL}/blog/${article.slug}.html`;
  const ogImage = `${SITE_URL}/${article.coverImage}`;
  const flatGames = article.flatGames;
  const articleGameIds = flatGames.map((item) => item.game.id);
  const articleGameSummaries = flatGames.map((item) => ({
    id: item.game.id,
    title: item.game.title,
  }));

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebSite",
        name: "玩咩 PlayMeh",
        alternateName: ["玩咩", "PlayMeh"],
        url: `${SITE_URL}/`,
      },
      {
        "@type": "Article",
        headline: article.title,
        description: article.description,
        image: ogImage,
        datePublished: article.publishedAt,
        dateModified: article.updatedAt,
        inLanguage: "zh-Hant",
        keywords: article.tags.join(", "),
        author: { "@type": "Person", name: "cobbidea", url: `${SITE_URL}/about.html` },
        publisher: {
          "@type": "Organization",
          name: "玩咩 PlayMeh",
          url: `${SITE_URL}/`,
          logo: {
            "@type": "ImageObject",
            url: `${SITE_URL}/assets/favicon-playmeh.png?v=${ASSET_V}`,
          },
        },
        mainEntityOfPage: { "@type": "WebPage", "@id": canonical },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "玩咩 PlayMeh", item: `${SITE_URL}/` },
          { "@type": "ListItem", position: 2, name: "主題攻略", item: `${SITE_URL}/blog/` },
          { "@type": "ListItem", position: 3, name: article.shortTitle, item: canonical },
        ],
      },
      {
        "@type": "ItemList",
        name: `${article.shortTitle}（${flatGames.length} 個實戰活動）`,
        numberOfItems: flatGames.length,
        itemListElement: flatGames.map((item, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          name: item.game.title,
          url: `${SITE_URL}/?activity=${encodeURIComponent(item.game.id)}`,
        })),
      },
    ],
  };

  let runningNum = 0;
  const sectionsHtml = article.sections
    .map((sec) => {
      const cardsHtml = sec.games
        .map((entry) => {
          runningNum += 1;
          const g = gamesById.get(entry.id);
          const numStr = String(runningNum).padStart(2, "0");
          const sizeLabel = Array.isArray(g.size) ? g.size.join(" · ") : String(g.size || "不限");
          const gameHref = `../index.html?activity=${encodeURIComponent(g.id)}`;
          return `<article class="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm hover:border-amber-300 ux-smooth space-y-4">
              <div class="flex items-start gap-3.5">
                <span class="inline-flex items-center justify-center w-10 h-10 rounded-2xl bg-amber-400 text-slate-950 font-extrabold text-sm shrink-0">${numStr}</span>
                <div class="min-w-0 flex-1 space-y-2">
                  <h3 class="text-base sm:text-lg font-extrabold text-slate-900 leading-snug">
                    <a href="${escapeHtml(gameHref)}" class="hover:text-amber-700 hover:underline">${escapeHtml(g.title)}</a>
                  </h3>
                  <div class="flex flex-wrap gap-1.5 text-[11px] font-bold">
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">👥 ${escapeHtml(sizeLabel)}</span>
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-indigo-50 border border-indigo-200 text-indigo-800">⏱ ${escapeHtml(g.duration || "10-15分鐘")}</span>
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">🎒 ${escapeHtml(g.materialsType || "零物資")}</span>
                    <span class="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">${escapeHtml(g.awkwardness || "🟢 零尷尬")}</span>
                  </div>
                </div>
              </div>

              <p class="text-sm text-slate-700 leading-relaxed">${escapeHtml(g.summary || "")}</p>
              ${entry.editorialNote ? `<p class="text-xs sm:text-sm text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-2xl px-4 py-3 leading-relaxed"><strong class="font-extrabold">🎯 帶組貼士：</strong>${escapeHtml(entry.editorialNote)}</p>` : ""}

              <div class="rounded-2xl bg-amber-50/90 border border-amber-200 px-4 py-3 text-xs sm:text-sm text-amber-950 leading-relaxed">
                <strong class="font-extrabold">⚠️ 帶組伏位提醒：</strong>${escapeHtml(g.tips || "請按參加者身心狀況及現場空間彈性調整規則，保持自願參與原則。")}
              </div>

              <div class="flex flex-wrap items-center gap-2.5 pt-1">
                <button type="button" data-basket-toggle="${escapeHtml(g.id)}" aria-pressed="false" class="basket-btn inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 bg-white hover:border-slate-900 text-slate-900 text-xs font-extrabold ux-smooth cursor-pointer">+ 加入流程籃</button>
                <a href="${escapeHtml(gameHref)}" class="inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-xl bg-[#1E293B] hover:bg-[#0F172A] text-white text-xs font-extrabold ux-smooth">睇完整步驟／MC 提詞卡 →</a>
              </div>
            </article>`;
        })
        .join("\n            ");

      return `<section id="${escapeHtml(sec.id)}" class="scroll-mt-24 space-y-4">
          <div class="space-y-1.5">
            <h2 class="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">${escapeHtml(sec.title)}</h2>
            <p class="text-sm text-slate-600 leading-relaxed">${escapeHtml(sec.intro)}</p>
          </div>
          <div class="space-y-4">
            ${cardsHtml}
          </div>
        </section>`;
    })
    .join("\n\n        ");

  const tocHtml = article.sections
    .map(
      (sec) =>
        `<a href="#${escapeHtml(sec.id)}" class="flex items-center justify-between gap-2 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-amber-50 hover:border-amber-300 text-xs font-bold text-slate-800 ux-smooth"><span class="truncate">${escapeHtml(sec.title)}</span><span class="text-slate-400 shrink-0">${sec.games.length}</span></a>`
    )
    .join("\n            ");

  const relatedHtml = allArticles
    .filter((a) => a.slug !== article.slug)
    .map(
      (a) => `<a href="./${escapeHtml(a.slug)}.html" class="group rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm hover:border-amber-300 hover:shadow-md ux-smooth flex flex-col">
              <div class="aspect-[16/9] overflow-hidden bg-amber-50">
                <img src="../${escapeHtml(a.coverImage)}" alt="${escapeHtml(a.coverAlt)}" width="400" height="225" loading="lazy" class="w-full h-full object-cover group-hover:scale-[1.04] ux-smooth" />
              </div>
              <div class="p-4 space-y-1.5 flex-1">
                <span class="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[11px] font-bold">${escapeHtml(a.category)}</span>
                <h3 class="text-sm font-extrabold text-slate-900 leading-snug group-hover:text-amber-700">${escapeHtml(a.shortTitle)}</h3>
                <p class="text-xs text-slate-500">收錄 ${a.totalGames} 個遊戲 · ${escapeHtml(a.readingTime)}</p>
              </div>
            </a>`
    )
    .join("\n            ");

  const moreSearchHref = buildSearchHref(article.defaultSearchParams || {});
  const introHtml = (article.intro || [])
    .map((p) => `<p class="text-sm sm:text-base text-slate-700 leading-relaxed">${escapeHtml(p)}</p>`)
    .join("\n          ");

  const html = `${sharedHead({
    title: `${article.title}｜玩咩 PlayMeh`,
    description: article.description,
    canonical,
    ogType: "article",
    ogImage,
    jsonLd,
  })}
<body class="min-h-screen bg-[#F8FAFC] text-[#1E293B] selection:bg-amber-100 selection:text-slate-900 flex flex-col">
  <div class="fixed top-0 left-0 right-0 h-[3px] z-50 bg-transparent pointer-events-none" aria-hidden="true">
    <div id="blog-read-progress" class="h-full w-0 bg-amber-400"></div>
  </div>
  ${sharedHeader()}

  <main class="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-14 space-y-6">
    <nav aria-label="麵包屑導覽" class="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
      <a href="../landing.html" class="inline-flex items-center min-h-[36px] hover:text-slate-900 hover:underline font-medium">玩咩 PlayMeh</a>
      <span aria-hidden="true" class="text-slate-300">›</span>
      <a href="./" class="inline-flex items-center min-h-[36px] hover:text-slate-900 hover:underline font-medium">主題攻略</a>
      <span aria-hidden="true" class="text-slate-300">›</span>
      <span class="text-slate-800 font-bold" aria-current="page">${escapeHtml(article.shortTitle)}</span>
    </nav>

    <article class="rounded-3xl border border-slate-200/90 bg-white overflow-hidden shadow-sm">
      <div class="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div class="lg:col-span-7 p-6 sm:p-9 space-y-4 flex flex-col justify-center">
          <div class="flex flex-wrap items-center gap-2 text-xs font-bold">
            <span class="inline-flex items-center px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800">${escapeHtml(article.region)}</span>
            <span class="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800">${escapeHtml(article.category)}</span>
          </div>
          <h1 class="text-2xl sm:text-3xl font-extrabold text-slate-900 leading-tight tracking-tight">${escapeHtml(article.title)}</h1>
          <p class="text-sm sm:text-base text-slate-600 leading-relaxed">${escapeHtml(article.description)}</p>
          <div class="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-500">
            <span>📅 更新：${escapeHtml(article.updatedAt)}</span>
            <span>· ⏱ 閱讀約 ${escapeHtml(article.readingTime)}</span>
            <span>· 🎮 精選 ${flatGames.length} 個原創遊戲</span>
          </div>
          <div class="flex flex-wrap gap-2.5 pt-2">
            <button id="add-all-article-basket" type="button" class="inline-flex items-center justify-center gap-1.5 min-h-[46px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs sm:text-sm font-extrabold shadow-sm ux-smooth cursor-pointer">🧺 一鍵將本篇 ${flatGames.length} 個活動全部加入流程籃</button>
            <a href="${escapeHtml(moreSearchHref)}" class="inline-flex items-center justify-center min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs sm:text-sm font-extrabold ux-smooth">🔍 去主搜尋器睇更多同類 →</a>
          </div>
        </div>
        <div class="lg:col-span-5 relative min-h-[220px] overflow-hidden bg-amber-50">
          <img src="../${escapeHtml(article.coverImage)}" alt="${escapeHtml(article.coverAlt)}" width="640" height="360" fetchpriority="high" class="ux-ken-burns w-full h-full object-cover" />
        </div>
      </div>
    </article>

    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <div class="lg:col-span-8 space-y-8">
        <section class="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4">
          ${introHtml}
          <div class="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs sm:text-sm text-emerald-950 leading-relaxed">
            <strong class="font-extrabold">💡 導師帶組流程建議：</strong>${escapeHtml(article.flowTip)}
          </div>
        </section>

        ${sectionsHtml}

        <section class="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-sm space-y-4" aria-label="延伸閱讀">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-lg font-extrabold text-slate-900">📖 延伸閱讀：更多主題攻略</h2>
            <a href="./" class="inline-flex items-center min-h-[36px] text-xs font-extrabold text-amber-700 hover:underline">查看全部攻略 →</a>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
            ${relatedHtml}
          </div>
        </section>
      </div>

      <aside class="lg:col-span-4 lg:sticky lg:top-20 space-y-5" aria-label="目錄與流程籃側欄">
        <section class="rounded-3xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-3" aria-label="本篇目錄">
          <h2 class="text-sm font-extrabold text-slate-900">📑 本篇目錄</h2>
          <nav class="space-y-1.5">
            ${tocHtml}
          </nav>
        </section>

        <section class="rounded-3xl border border-emerald-200 bg-emerald-50/90 p-5 shadow-sm space-y-3" aria-label="今日流程籃即時同步">
          <div class="flex items-center justify-between gap-2">
            <h2 class="text-sm font-extrabold text-emerald-950">🧺 今日流程籃（即時同步）</h2>
            <span class="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-700 text-white text-xs font-extrabold"><span data-basket-count>0</span> 個</span>
          </div>
          <div class="flex items-center justify-between text-xs font-bold text-emerald-900">
            <span>本篇已加入</span>
            <span id="sidebar-article-in-basket">0 / ${flatGames.length}</span>
          </div>
          <div id="sidebar-basket-list" class="rounded-2xl border border-emerald-200 bg-white p-3 max-h-48 overflow-y-auto space-y-1"></div>
          <div class="flex gap-2">
            <a href="../index.html" class="flex-1 inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold ux-smooth">返主站排流程／出 Word →</a>
            <button id="sidebar-clear-basket-btn" type="button" class="inline-flex items-center justify-center min-h-[44px] px-3 py-2 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-bold ux-smooth cursor-pointer" title="清空流程籃（附復原 Undo）">清空</button>
          </div>
        </section>

        ${quickFinderWidget({ compact: true })}
      </aside>
    </div>
  </main>

  ${sharedFooter()}
  ${sharedScript({
    page: "article",
    articleGameIds,
    articleGames: articleGameSummaries,
  })}
</body>
</html>
`;
  assertPageQuality(`blog/${article.slug}.html`, html);
  return html;
}

function updateSitemap(enrichedArticles, fallbackDate) {
  const raw = fs.readFileSync(SITEMAP_PATH, "utf8");
  const lines = raw.split(/\r?\n/);
  const filtered = lines.filter(
    (line) => !line.includes(`${SITE_URL}/blog/`)
  );
  const blogEntries = [
    `  <url><loc>${SITE_URL}/blog/</loc><lastmod>${fallbackDate}</lastmod><changefreq>weekly</changefreq><priority>0.9</priority></url>`,
    ...enrichedArticles.map(
      (a) =>
        `  <url><loc>${SITE_URL}/blog/${a.slug}.html</loc><lastmod>${a.updatedAt || fallbackDate}</lastmod><changefreq>weekly</changefreq><priority>0.85</priority></url>`
    ),
  ];
  const insertIdx = filtered.findIndex((line) => line.includes(`${SITE_URL}/about.html`));
  if (insertIdx === -1) {
    const endIdx = filtered.findIndex((line) => line.includes("</urlset>"));
    filtered.splice(endIdx === -1 ? filtered.length : endIdx, 0, ...blogEntries);
  } else {
    filtered.splice(insertIdx, 0, ...blogEntries);
  }
  const out = filtered.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  fs.writeFileSync(SITEMAP_PATH, out, "utf8");
}

function main() {
  const blogData = JSON.parse(fs.readFileSync(BLOG_DATA_PATH, "utf8"));
  const games = JSON.parse(fs.readFileSync(GAMES_DATA_PATH, "utf8"));
  const gamesById = new Map(games.map((g) => [g.id, g]));

  if (!Array.isArray(blogData.articles) || blogData.articles.length === 0) {
    throw new Error("data/blog-collections.json must contain a non-empty articles array.");
  }

  const seenSlugs = new Set();
  const enrichedArticles = blogData.articles.map((article) => {
    if (!article.slug || seenSlugs.has(article.slug)) {
      throw new Error(`Invalid or duplicate slug: ${article.slug}`);
    }
    seenSlugs.add(article.slug);

    const coverPath = path.join(ROOT, article.coverImage || "");
    if (!article.coverImage || !fs.existsSync(coverPath)) {
      throw new Error(`[${article.slug}] Missing cover image: ${article.coverImage}`);
    }
    if (!Array.isArray(article.sections) || article.sections.length === 0) {
      throw new Error(`[${article.slug}] Must contain at least one section.`);
    }

    const flatGames = [];
    const seenGameIds = new Set();
    for (const sec of article.sections) {
      if (!sec.id || !sec.title || !Array.isArray(sec.games) || sec.games.length === 0) {
        throw new Error(`[${article.slug}] Invalid section: ${sec.id || "(missing id)"}`);
      }
      for (const entry of sec.games) {
        const g = gamesById.get(entry.id);
        if (!g) {
          throw new Error(`[${article.slug}] Game ID not found in games-all.json: ${entry.id}`);
        }
        if (seenGameIds.has(entry.id)) {
          throw new Error(`[${article.slug}] Duplicate game ID in article: ${entry.id}`);
        }
        seenGameIds.add(entry.id);
        flatGames.push({ ...entry, game: g });
      }
    }

    return { ...article, flatGames, totalGames: flatGames.length };
  });

  fs.mkdirSync(BLOG_OUT_DIR, { recursive: true });

  const indexHtml = renderBlogIndex(blogData, enrichedArticles);
  fs.writeFileSync(path.join(BLOG_OUT_DIR, "index.html"), indexHtml, "utf8");

  for (const article of enrichedArticles) {
    const articleHtml = renderBlogArticle(article, enrichedArticles, gamesById);
    fs.writeFileSync(path.join(BLOG_OUT_DIR, `${article.slug}.html`), articleHtml, "utf8");
  }

  updateSitemap(enrichedArticles, blogData.updatedAt || "2026-12-31");

  console.log(`[build-blog] Built ${enrichedArticles.length} articles + blog/index.html + synced sitemap.xml`);
  for (const a of enrichedArticles) {
    console.log(`  - blog/${a.slug}.html (${a.totalGames} games matched)`);
  }
}

main();
