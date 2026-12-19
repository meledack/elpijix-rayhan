/**
 * admin-engine.js — Mode Administrasi & Prediksi Estimasi Waktu Neko Assistant
 * (gaya LISA: memahami perintah, mengeksekusi aksi, dan memprediksi estimasi).
 *
 * Aksi yang didukung:
 *   - estimasi          : prediksi biaya, durasi hari kerja, rentang & tanggal selesai
 *   - buat_pesanan      : membuat pesanan nyata di server/data/store.json
 *   - status_pesanan    : melacak pesanan (kode NW-...) atau jadwal (kode KS-...)
 *   - batal_pesanan     : membatalkan pesanan dengan verifikasi kode + kontak
 *   - jadwal_konsultasi : memesan slot konsultasi (Senin–Jumat, 09.00–11.30 & 13.00–16.30 WIB)
 *   - ringkasan_admin   : rekap agregat antrean, pesanan, dan konsultasi (tanpa data pribadi)
 *
 * Semua perhitungan deterministik dan dapat diuji tanpa AI.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_STORE_PATH = path.join(__dirname, 'data', 'store.json');
const STORE_VERSION = 1;
const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
const TIMEZONE_LABEL = 'WIB';
const EXTRA_PAGE_PRICE = 150000;
const EXTRA_PAGE_DAYS = 0.5;
const MAX_PAGES = 200;
const MAX_ADDONS = 8;
const MAX_QUEUE_DELAY_DAYS = 10;
const ORDER_PREFIX = 'NW';
const CONSULT_PREFIX = 'KS';

const DAY_NAMES = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTH_NAMES = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const MONTH_ALIASES = {
  januari: 0, jan: 0,
  februari: 1, pebruari: 1, feb: 1,
  maret: 2, mar: 2,
  april: 3, apr: 3,
  mei: 4, may: 4,
  juni: 5, jun: 5,
  juli: 6, jul: 6,
  agustus: 7, agu: 7, ags: 7, aug: 7,
  september: 8, sep: 8, sept: 8,
  oktober: 9, okt: 9, oct: 9,
  november: 10, nov: 10, nop: 10,
  desember: 11, des: 11, dec: 11
};
const WEEKDAY_ALIASES = { minggu: 0, senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6 };

const PACKAGES = {
  starter: {
    key: 'starter', label: 'Starter', price: 1500000, baseDays: 5, pagesIncluded: 1, revisions: 1,
    features: ['Landing page 1 halaman', 'Desain responsif', 'Widget chatbot AI standar', 'Knowledge base dasar', '1x revisi']
  },
  bisnis: {
    key: 'bisnis', label: 'Bisnis', price: 3500000, baseDays: 10, pagesIncluded: 6, revisions: 3,
    features: ['Hingga 6 halaman', 'Widget chatbot AI + knowledge base kustom', 'Integrasi WhatsApp & media sosial', 'Form kontak', 'SEO dasar', '3x revisi']
  },
  premium: {
    key: 'premium', label: 'Premium', price: 7000000, baseDays: 18, pagesIncluded: 12, revisions: 5,
    features: ['Hingga 12 halaman', 'Chatbot AI dengan knowledge base lanjutan', 'Integrasi pembayaran/booking', 'Optimasi performa', 'Dukungan prioritas 30 hari', '5x revisi']
  }
};

/* Add-on: harga & tambahan hari kerja. Alias sengaja spesifik agar tidak salah deteksi. */
const ADDONS = {
  chatbot: {
    label: 'Chatbot AI lanjutan', price: 750000, days: 2,
    patterns: [/\bchat\s?bot\b/i, /\bai chatbot\b/i, /\bknowledge base (lanjutan|kustom|custom)\b/i, /\bmemori percakapan\b/i]
  },
  whatsapp: {
    label: 'Integrasi WhatsApp', price: 500000, days: 1,
    patterns: [/\bintegrasi (whatsapp|wa)\b/i, /\bnotif(?:ikasi)? wa\b/i, /\bwa gateway\b/i, /\bwhatsapp business\b/i]
  },
  toko_online: {
    label: 'Toko online', price: 1500000, days: 4,
    patterns: [/\btoko online\b/i, /\be-?commerce\b/i, /\bkatalog produk\b/i, /\bkeranjang belanja\b/i]
  },
  booking: {
    label: 'Sistem booking/reservasi', price: 1000000, days: 3,
    patterns: [/\b(?:sistem|fitur|modul) (?:booking|reservasi)\b/i, /\breservasi online\b/i]
  },
  pembayaran: {
    label: 'Integrasi pembayaran', price: 1000000, days: 3,
    patterns: [/\bintegrasi pembayaran\b/i, /\bpayment gateway\b/i, /\bmidtrans\b/i, /\bxendit\b/i, /\bqris\b/i]
  },
  seo: {
    label: 'Optimasi SEO', price: 500000, days: 1,
    patterns: [/\boptimasi seo\b/i, /\bseo (dasar|lanjutan|teknis)\b/i, /\badd-?on seo\b/i]
  },
  prioritas: {
    label: 'Dukungan prioritas 30 hari', price: 500000, days: 0,
    patterns: [/\bdukungan prioritas\b/i, /\bsupport prioritas\b/i, /\bprioritas 30 hari\b/i]
  }
};
const ADDON_KEYS = Object.keys(ADDONS);

const COMPLEXITY = {
  standar: { key: 'standar', label: 'Standar', costMult: 1, dayMult: 1, note: 'Alur dan fitur sesuai paket.' },
  tinggi: { key: 'tinggi', label: 'Tinggi', costMult: 1.15, dayMult: 1.25, note: 'Banyak fitur kustom/kompleks (+15% biaya, +25% durasi).' },
  mendesak: { key: 'mendesak', label: 'Mendesak/Express', costMult: 1.35, dayMult: 0.75, note: 'Prioritas pengerjaan (+35% biaya, durasi ×0,75).' }
};

/* Slot konsultasi 30 menit, Senin–Jumat. */
const SLOT_STARTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
  '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];
const CONSULT_DURATION_MIN = 30;
const SLOT_LOOKAHEAD_DAYS = 14;
const CHANNELS = ['Google Meet', 'WhatsApp', 'Telepon'];
const STATUS_LABELS = {
  menunggu_konfirmasi: 'Menunggu konfirmasi',
  antre: 'Antre',
  dikerjakan: 'Sedang dikerjakan',
  revisi: 'Revisi',
  selesai: 'Selesai',
  dibatalkan: 'Dibatalkan'
};
const STATUS_PROGRESS = {
  menunggu_konfirmasi: 5, antre: 15, dikerjakan: 55, revisi: 80, selesai: 100, dibatalkan: 0
};
const ACTIVE_STATUSES = ['menunggu_konfirmasi', 'antre', 'dikerjakan', 'revisi'];

/* ======================================================================================
 * Util umum
 * ==================================================================================== */

function pad2(n) { return String(n).padStart(2, '0'); }

function cleanText(value, maxLen) {
  const limit = maxLen || 200;
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, limit);
}

function cleanMultiline(value, maxLen) {
  return String(value == null ? '' : value)
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, maxLen || 500);
}

function rupiah(value) {
  const n = Math.round(Number(value) || 0);
  return 'Rp ' + String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function roundToThousand(value) {
  return Math.round((Number(value) || 0) / 1000) * 1000;
}

function toInteger(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.floor(value) : NaN;
  if (typeof value !== 'string') return NaN;
  const s = value.trim();
  if (!/^-?\d+$/.test(s)) return NaN;
  return parseInt(s, 10);
}

/* ======================================================================================
 * Tanggal & hari kerja (zona waktu Asia/Jakarta, UTC+7)
 * ==================================================================================== */

function wibParts(now) {
  const ms = now instanceof Date ? now.getTime() : (now != null ? new Date(now).getTime() : Date.now());
  const d = new Date(ms + WIB_OFFSET_MS);
  return {
    y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(),
    hh: d.getUTCHours(), mm: d.getUTCMinutes(), dow: d.getUTCDay()
  };
}

function todayKey(now) {
  const p = wibParts(now);
  return `${p.y}-${pad2(p.m)}-${pad2(p.d)}`;
}

function keyToUtcDate(key) {
  const parts = String(key).split('-').map(Number);
  return new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
}

function keyFromUtcDate(dt) {
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

function isValidDateKey(key) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(key || ''))) return false;
  return keyFromUtcDate(keyToUtcDate(key)) === key;
}

function addDaysKey(key, days) {
  const dt = keyToUtcDate(key);
  dt.setUTCDate(dt.getUTCDate() + days);
  return keyFromUtcDate(dt);
}

function dowOfKey(key) { return keyToUtcDate(key).getUTCDay(); }

function getHolidays() {
  const raw = process.env.NEKO_HOLIDAYS || '';
  const set = new Set();
  raw.split(',').map((s) => s.trim()).forEach((s) => { if (isValidDateKey(s)) set.add(s); });
  return set;
}

function isWorkingDay(key, holidays) {
  const dow = dowOfKey(key);
  return dow >= 1 && dow <= 5 && !holidays.has(key);
}

function nextWorkingDayKey(key, holidays) {
  let k = key;
  for (let i = 0; i < 400; i += 1) {
    if (isWorkingDay(k, holidays)) return k;
    k = addDaysKey(k, 1);
  }
  return k;
}

/* Maju sebanyak `count` hari kerja dari startKey (startKey tidak dihitung). */
function advanceWorkDays(startKey, count, holidays) {
  let k = nextWorkingDayKey(startKey, holidays);
  let left = Math.max(0, Math.floor(count));
  while (left > 0) {
    k = nextWorkingDayKey(addDaysKey(k, 1), holidays);
    left -= 1;
  }
  return k;
}

function formatDateKey(key, withDay) {
  const dt = keyToUtcDate(key);
  const prefix = withDay === false ? '' : DAY_NAMES[dt.getUTCDay()] + ', ';
  return `${prefix}${dt.getUTCDate()} ${MONTH_NAMES[dt.getUTCMonth()]} ${dt.getUTCFullYear()}`;
}

function formatDateShort(key) {
  const dt = keyToUtcDate(key);
  return `${dt.getUTCDate()} ${MONTH_NAMES[dt.getUTCMonth()].slice(0, 3)} ${dt.getUTCFullYear()}`;
}

/**
 * Hitung tanggal mulai & selesai.
 * - Pesanan setelah jam 17.00 WIB / akhir pekan mulai di hari kerja berikutnya.
 * - queueDelayDays menunda mulai; projectDays dihitung inklusif (1 hari = selesai di hari mulai).
 */
function computeSchedule(projectDays, queueDelayDays, now, holidays) {
  const p = wibParts(now);
  const today = todayKey(now);
  const queue = Math.max(0, Math.floor(queueDelayDays || 0));
  const work = Math.max(1, Math.floor(projectDays || 1));
  const baseStart = nextWorkingDayKey(p.hh >= 17 ? addDaysKey(today, 1) : today, holidays);
  const start = advanceWorkDays(baseStart, queue, holidays);
  const finish = advanceWorkDays(baseStart, queue + work - 1, holidays);
  const optimisticWork = Math.max(1, Math.floor(work * 0.9));
  const pessimisticWork = work + Math.max(1, Math.ceil(work * 0.15));
  const rangeFrom = advanceWorkDays(baseStart, queue + optimisticWork - 1, holidays);
  const rangeTo = advanceWorkDays(baseStart, queue + pessimisticWork - 1, holidays);
  return { today, baseStart, start, finish, rangeFrom, rangeTo, queueDelayDays: queue, projectDays: work };
}

/* ======================================================================================
 * Penyimpanan JSON sederhana (atomic write)
 * ==================================================================================== */

function emptyStore() {
  return { version: STORE_VERSION, orders: [], consultations: [] };
}

function normalizeStore(raw) {
  const store = emptyStore();
  if (!raw || typeof raw !== 'object') return store;
  if (Array.isArray(raw.orders)) store.orders = raw.orders.filter((o) => o && typeof o === 'object');
  if (Array.isArray(raw.consultations)) store.consultations = raw.consultations.filter((c) => c && typeof c === 'object');
  return store;
}

function loadStore(storePath) {
  const target = storePath || DEFAULT_STORE_PATH;
  try {
    if (!fs.existsSync(target)) return emptyStore();
    const text = fs.readFileSync(target, 'utf8');
    if (!text.trim()) return emptyStore();
    return normalizeStore(JSON.parse(text));
  } catch (err) {
    console.warn('[Neko Admin] Gagal membaca store, memakai store kosong:', err.message);
    return emptyStore();
  }
}

function saveStore(store, storePath) {
  const target = storePath || DEFAULT_STORE_PATH;
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, target);
}

function nextCode(prefix, dateKey, existingCodes) {
  const compact = dateKey.replace(/-/g, '');
  const head = `${prefix}-${compact}-`;
  let max = 0;
  existingCodes.forEach((code) => {
    if (typeof code !== 'string' || code.indexOf(head) !== 0) return;
    const n = parseInt(code.slice(head.length), 10);
    if (Number.isFinite(n) && n > max) max = n;
  });
  return head + String(max + 1).padStart(3, '0');
}

/* ======================================================================================
 * Kontak & masking
 * ==================================================================================== */

function normalizeContact(raw) {
  const value = cleanText(raw, 90);
  if (!value) return null;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
    return { type: 'email', value, key: value.toLowerCase() };
  }
  const digits = value.replace(/\D/g, '');
  if (digits.length >= 9 && digits.length <= 15) {
    let n = digits;
    if (n.indexOf('0') === 0) n = '62' + n.slice(1);
    else if (n.indexOf('8') === 0) n = '62' + n;
    if (n.indexOf('62') === 0 && n.length >= 10 && n.length <= 15) {
      return { type: 'whatsapp', value, key: '+' + n };
    }
  }
  return null;
}

function maskContact(contact) {
  if (!contact) return '(kontak tersembunyi)';
  if (contact.type === 'email') {
    const parts = String(contact.value || '').split('@');
    const local = parts[0] || '';
    const domain = parts[1] || '';
    const shown = local.slice(0, 1) + '*'.repeat(Math.max(2, Math.min(4, local.length - 1)));
    return `${shown}@${domain}`;
  }
  const d = String(contact.key || '').replace(/\D/g, '');
  if (d.length < 8) return '(kontak tersembunyi)';
  return `+${d.slice(0, 2)} ${d.slice(2, 5)}-****-${d.slice(-4)}`;
}

function maskName(name) {
  const s = cleanText(name, 60);
  if (!s) return 'Pelanggan';
  const first = s.split(' ')[0];
  return s.indexOf(' ') === -1 ? first : first + ' ' + s.split(' ').slice(1).map((w) => w[0] + '***').join(' ');
}

/* ======================================================================================
 * Estimasi biaya & waktu
 * ==================================================================================== */

function normalizePackage(value) {
  const raw = cleanText(value, 30).toLowerCase();
  if (!raw) return '';
  if (raw === 'business' || raw === 'bisnis') return 'bisnis';
  if (raw === 'starter' || raw === 'standar' || raw === 'basic') return 'starter';
  if (raw === 'premium' || raw === 'pro' || raw === 'prioritas') return 'premium';
  return PACKAGES[raw] ? raw : '';
}

function normalizeComplexity(value) {
  const raw = cleanText(value, 30).toLowerCase();
  if (!raw) return 'standar';
  if (raw === 'express' || raw === 'mendesak' || raw === 'urgent' || raw === 'kilat') return 'mendesak';
  if (raw === 'tinggi' || raw === 'kompleks' || raw === 'high') return 'tinggi';
  if (raw === 'standar' || raw === 'normal' || raw === 'standard') return 'standar';
  return '';
}

function normalizeAddons(input) {
  let parts = [];
  if (Array.isArray(input)) parts = input;
  else if (typeof input === 'string') parts = input.split(/[,+;/]/).map((s) => s.trim()).filter(Boolean);
  const keys = [];
  const invalid = [];
  parts.forEach((part) => {
    let key = cleanText(part, 60).toLowerCase().replace(/[\s-]+/g, '_');
    if (!ADDONS[key]) {
      key = ADDON_KEYS.find((k) => ADDONS[k].label.toLowerCase() === cleanText(part, 60).toLowerCase()) || '';
    }
    if (!key) { if (cleanText(part, 60)) invalid.push(cleanText(part, 60)); return; }
    if (keys.indexOf(key) === -1) keys.push(key);
  });
  return { keys, invalid };
}

function detectAddonsInText(text) {
  const s = String(text || '');
  return ADDON_KEYS.filter((key) => ADDONS[key].patterns.some((re) => re.test(s)));
}

function detectComplexityInText(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(mendesak|urgent|express|kilat|buru-buru|secepatnya|cepat)\b/.test(s)) return 'mendesak';
  if (/\b(kompleks|rumit|tinggi|banyak fitur|fitur khusus|kustom penuh)\b/.test(s)) return 'tinggi';
  return 'standar';
}

function queueInfo(store) {
  const active = (store && Array.isArray(store.orders) ? store.orders : [])
    .filter((o) => ACTIVE_STATUSES.indexOf(o.status) !== -1);
  const remainingDays = active.reduce((sum, o) => {
    const r = Number(o.remainingDays != null ? o.remainingDays : (o.estimate && o.estimate.projectDays));
    return sum + (Number.isFinite(r) && r > 0 ? r : 1);
  }, 0);
  const delayDays = Math.min(MAX_QUEUE_DELAY_DAYS, Math.ceil(remainingDays / 5));
  return { activeOrders: active.length, remainingDays, delayDays };
}

/**
 * Prediksi estimasi proyek.
 * @param {object} input { package, pages, addons, complexity }
 * @param {object} store store aktif (untuk antrean)
 * @param {Date|number} now waktu acuan
 */
function buildEstimate(input, store, now) {
  const data = input && typeof input === 'object' ? input : {};
  const pkgKey = normalizePackage(data.package) || 'starter';
  const pkg = PACKAGES[pkgKey];
  if (!pkg) return { ok: false, error: 'Paket tidak dikenal. Pilih starter, bisnis, atau premium.' };

  let requestedPages = pkg.pagesIncluded;
  if (data.pages !== '' && data.pages != null) {
    const n = toInteger(data.pages);
    if (!Number.isFinite(n) || n < 1 || n > MAX_PAGES) {
      return { ok: false, error: `Jumlah halaman harus berupa angka 1–${MAX_PAGES}.` };
    }
    requestedPages = Math.max(pkg.pagesIncluded, n);
  }
  const pages = requestedPages;
  const extraPages = Math.max(0, pages - pkg.pagesIncluded);

  const addonResult = normalizeAddons(data.addons);
  if (addonResult.invalid.length) {
    return { ok: false, error: `Add-on tidak dikenal: ${addonResult.invalid.join(', ')}. Pilihan: ${ADDON_KEYS.join(', ')}.` };
  }
  if (addonResult.keys.length > MAX_ADDONS) {
    return { ok: false, error: 'Terlalu banyak add-on dalam satu pesanan.' };
  }
  const addonRows = addonResult.keys.map((key) => ({
    key, label: ADDONS[key].label, price: ADDONS[key].price, days: ADDONS[key].days
  }));

  const compKey = normalizeComplexity(data.complexity);
  if (!compKey) return { ok: false, error: 'Kompleksitas tidak dikenal. Pilih standar, tinggi, atau mendesak.' };
  const comp = COMPLEXITY[compKey];

  const addonCost = addonRows.reduce((s, a) => s + a.price, 0);
  const addonDays = addonRows.reduce((s, a) => s + a.days, 0);
  const extraPageCost = extraPages * EXTRA_PAGE_PRICE;
  const extraPageDays = extraPages * EXTRA_PAGE_DAYS;
  const rawDays = pkg.baseDays + extraPageDays + addonDays;
  const projectDays = Math.max(1, Math.ceil(rawDays * comp.dayMult - 1e-9));
  const subtotalCost = pkg.price + extraPageCost + addonCost;
  const totalCost = roundToThousand(subtotalCost * comp.costMult);

  const queue = queueInfo(store || emptyStore());
  const schedule = computeSchedule(projectDays, queue.delayDays, now, getHolidays());
  const totalWorkDays = projectDays + queue.delayDays;

  return {
    ok: true,
    package: pkgKey,
    packageLabel: pkg.label,
    includes: pkg.features.slice(),
    revisions: pkg.revisions,
    pages,
    pagesIncluded: pkg.pagesIncluded,
    extraPages,
    addons: addonRows,
    complexity: compKey,
    complexityLabel: comp.label,
    complexityNote: comp.note,
    cost: {
      base: pkg.price,
      extraPages: extraPageCost,
      addons: addonCost,
      subtotal: subtotalCost,
      total: totalCost,
      taxNote: 'Belum termasuk PPN'
    },
    duration: {
      baseDays: pkg.baseDays,
      extraPageDays,
      addonDays,
      rawDays: Math.round(rawDays * 100) / 100,
      projectDays,
      queueDelayDays: queue.delayDays,
      totalWorkDays
    },
    dates: {
      today: schedule.today,
      start: schedule.start,
      finish: schedule.finish,
      rangeFrom: schedule.rangeFrom,
      rangeTo: schedule.rangeTo
    },
    queue: {
      activeOrders: queue.activeOrders,
      remainingDays: Math.round(queue.remainingDays * 100) / 100,
      delayDays: queue.delayDays
    },
    assumptions: [
      'Hari kerja Senin–Jumat, jam operasional 09.00–17.00 WIB; hari libur nasional/cuti bersama belum diperhitungkan.',
      'Tanggal mulai efektif mengikuti antrean aktif saat estimasi dibuat.',
      'Harga dan durasi adalah estimasi; penawaran resmi diberikan admin setelah konsultasi.'
    ]
  };
}

/* ======================================================================================
 * Konsultasi
 * ==================================================================================== */

function slotLabel(time) { return `${time} ${TIMEZONE_LABEL}`; }

function addMinutesToTime(time, minutes) {
  const parts = String(time).split(':').map(Number);
  const total = parts[0] * 60 + parts[1] + minutes;
  return `${pad2(Math.floor(total / 60) % 24)}:${pad2(total % 60)}`;
}

function isSlotBooked(store, date, time) {
  return (store.consultations || []).some((c) => c && c.status === 'terjadwal' && c.date === date && c.time === time);
}

function findAvailableSlots(store, fromDate, fromTime, limit, holidays) {
  const out = [];
  const max = limit || 3;
  let date = nextWorkingDayKey(fromDate, holidays);
  for (let d = 0; d < SLOT_LOOKAHEAD_DAYS * 2 && out.length < max; d += 1) {
    if (isWorkingDay(date, holidays)) {
      for (let i = 0; i < SLOT_STARTS.length && out.length < max; i += 1) {
        const time = SLOT_STARTS[i];
        if (date === fromDate && fromTime && time <= fromTime) continue;
        if (!isSlotBooked(store, date, time)) out.push({ date, time });
      }
    }
    date = addDaysKey(date, 1);
  }
  return out;
}

function parseDateToken(token, now) {
  const s = cleanText(token, 80).toLowerCase();
  if (!s) return '';
  const today = todayKey(now);
  if (s === 'hari ini') return today;
  if (s === 'besok') return addDaysKey(today, 1);
  if (s === 'lusa') return addDaysKey(today, 2);

  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
  if (m) {
    const key = `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`;
    return isValidDateKey(key) ? key : '';
  }
  m = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/.exec(s);
  if (m) {
    const key = `${m[3]}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`;
    return isValidDateKey(key) ? key : '';
  }
  m = /^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/.exec(s);
  if (m && Object.prototype.hasOwnProperty.call(MONTH_ALIASES, m[2])) {
    const day = Number(m[1]);
    const month = MONTH_ALIASES[m[2]] + 1;
    const year = m[3] ? Number(m[3]) : Number(today.slice(0, 4));
    let key = `${year}-${pad2(month)}-${pad2(day)}`;
    if (!isValidDateKey(key)) return '';
    if (!m[3] && key < today) key = `${year + 1}-${pad2(month)}-${pad2(day)}`;
    return key;
  }
  if (Object.prototype.hasOwnProperty.call(WEEKDAY_ALIASES, s)) {
    const want = WEEKDAY_ALIASES[s];
    const cur = dowOfKey(today);
    let diff = (want - cur + 7) % 7;
    if (diff === 0) diff = 7; // nama hari tanpa "hari ini" = minggu depan
    return addDaysKey(today, diff);
  }
  return '';
}

function parseTimeToken(token) {
  const s = cleanText(token, 30).toLowerCase().replace(/\./g, ':');
  if (!s) return '';
  const m = /^(\d{1,2})(?::(\d{1,2}))?(?:\s*(pagi|siang|sore|malam))?$/.exec(s);
  if (!m) return '';
  let hour = Number(m[1]);
  const minute = m[2] != null ? Number(m[2]) : 0;
  const period = m[3] || '';
  if (!Number.isFinite(hour) || !Number.isFinite(minute) || minute < 0 || minute > 59) return '';
  if (period === 'siang' || period === 'sore' || period === 'malam') {
    if (hour >= 1 && hour <= 7) hour += 12;
  } else if (!period && hour >= 1 && hour <= 7) {
    hour += 12; // jam 2 tanpa keterangan pada jam kerja = 14.00
  }
  if (hour < 0 || hour > 23) return '';
  return `${pad2(hour)}:${pad2(minute)}`;
}

/* ======================================================================================
 * Format balasan Markdown
 * ==================================================================================== */

function formatAddonLine(addon) {
  return `${addon.label} (+${addon.days} hari)`;
}

function formatEstimateReply(est, opts) {
  const o = opts || {};
  const lines = [];
  lines.push(o.title || '### Estimasi Proyek NekoWeb');
  lines.push('');
  lines.push(`**Paket:** ${est.packageLabel} · **Halaman:** ${est.pages}${est.extraPages ? ` (${est.extraPages} tambahan)` : ''} · **Kompleksitas:** ${est.complexityLabel}`);
  if (est.addons.length) {
    lines.push(`**Add-on:** ${est.addons.map((a) => a.label).join(', ')}`);
  }
  lines.push('');
  lines.push('**Perkiraan biaya**');
  lines.push(`- Paket ${est.packageLabel}: ${rupiah(est.cost.base)}`);
  if (est.extraPages) lines.push(`- Tambahan ${est.extraPages} halaman: ${rupiah(est.cost.extraPages)}`);
  est.addons.forEach((a) => lines.push(`- ${a.label}: ${rupiah(a.price)}`));
  if (est.complexity !== 'standar') lines.push(`- Penyesuaian kompleksitas (${est.complexityLabel}): ${rupiah(est.cost.total - est.cost.subtotal)}`);
  lines.push(`- **Total estimasi: ${rupiah(est.cost.total)}** (${est.cost.taxNote})`);
  lines.push('');
  lines.push('**Perkiraan waktu**');
  lines.push(`- Durasi pengerjaan: **${est.duration.projectDays} hari kerja**${est.queue.delayDays ? ` + antrean ${est.queue.delayDays} hari kerja` : ''}`);
  lines.push(`- Total dari hari ini: **${est.duration.totalWorkDays} hari kerja**`);
  lines.push(`- Mulai efektif: ${formatDateKey(est.dates.start)}`);
  lines.push(`- **Perkiraan selesai: ${formatDateKey(est.dates.finish)}**`);
  lines.push(`- Rentang wajar: ${formatDateKey(est.dates.rangeFrom, false)} – ${formatDateKey(est.dates.rangeTo, false)}`);
  lines.push(`- Antrean aktif saat ini: ${est.queue.activeOrders} pesanan`);
  lines.push('');
  lines.push('_Catatan: hari kerja Senin–Jumat (09.00–17.00 WIB), belum termasuk hari libur nasional. Estimasi bukan penawaran resmi._');
  if (o.hint !== false) {
    lines.push('');
    lines.push('Mau langsung diproses? Klik **📦 Pesan Jasa** atau tulis contoh: `Buat pesanan paket Bisnis a.n. Budi, WA 081234567890, 8 halaman + chatbot`.');
  }
  return lines.join('\n');
}

function formatOrderSummary(order, opts) {
  const o = opts || {};
  const e = order.estimate || {};
  const lines = [];
  lines.push(o.title || `### ✅ Pesanan berhasil dibuat`);
  lines.push('');
  lines.push(`**Kode pesanan:** \`${order.code}\``);
  lines.push(`**Status:** ${STATUS_LABELS[order.status] || order.status} (${order.progress || 0}%)`);
  lines.push(`**Pemesan:** ${order.name} · ${maskContact(order.contact)}`);
  lines.push(`**Paket:** ${order.packageLabel} · ${order.pages} halaman · kompleksitas ${order.complexityLabel}`);
  if (order.addons && order.addons.length) lines.push(`**Add-on:** ${order.addons.map((a) => a.label).join(', ')}`);
  if (order.notes) lines.push(`**Catatan:** ${order.notes}`);
  lines.push(`**Total estimasi:** ${rupiah(e.totalCost || 0)} (belum termasuk PPN)`);
  lines.push(`**Perkiraan selesai:** ${formatDateKey(e.finishDate)} (${e.totalWorkDays} hari kerja${e.queueDelayDays ? `, termasuk antrean ${e.queueDelayDays} hari` : ''})`);
  lines.push('');
  lines.push('_Simpan kode pesanan ini. Admin akan menghubungi kontak terdaftar untuk konfirmasi pembayaran sebelum pengerjaan dimulai._');
  if (o.hint !== false) {
    lines.push('');
    lines.push(`Lacak kapan saja dengan: \`Cek status ${order.code}\``);
  }
  return lines.join('\n');
}

function formatStatusOrdersReply(result) {
  if (!result.orders.length) {
    return '### 🔎 Status Pesanan\n\nMaaf, pesanan tidak ditemukan. Periksa kembali kode pesanan (`NW-YYYYMMDD-NNN`) atau kontak yang dipakai saat memesan ya.';
  }
  const lines = ['### 🔎 Status Pesanan', ''];
  result.orders.forEach((o, idx) => {
    if (idx > 0) lines.push('', '---', '');
    lines.push(`**Kode:** \`${o.code}\` · **Status:** ${o.statusLabel} (${o.progress}%)`);
    lines.push(`**Pemesan:** ${o.name} · ${maskContact(o.contact)}`);
    lines.push(`**Paket:** ${o.packageLabel} · ${o.pages} halaman`);
    lines.push(`**Total estimasi:** ${rupiah(o.totalCost)}`);
    if (o.status === 'dibatalkan') {
      lines.push('**Keterangan:** Pesanan dibatalkan.');
    } else if (o.status === 'selesai') {
      lines.push('**Keterangan:** Pesanan sudah selesai 🎉');
    } else {
      lines.push(`**Perkiraan selesai:** ${formatDateKey(o.finishDate)}`);
    }
  });
  lines.push('', `Diperbarui: ${formatDateKey(result.checkedDate, false)} pukul ${result.checkedTime} ${TIMEZONE_LABEL}`);
  return lines.join('\n');
}

function formatStatusConsultReply(result) {
  if (!result.consultations.length) {
    return '### 🔎 Status Konsultasi\n\nJadwal konsultasi tidak ditemukan. Periksa kode (`KS-YYYYMMDD-NNN`) atau kontak yang dipakai saat mendaftar ya.';
  }
  const lines = ['### 📅 Status Konsultasi', ''];
  result.consultations.forEach((c, idx) => {
    if (idx > 0) lines.push('', '---', '');
    lines.push(`**Kode:** \`${c.code}\` · **Status:** ${c.status === 'terjadwal' ? 'Terjadwal' : (c.status === 'dibatalkan' ? 'Dibatalkan' : c.status)}`);
    lines.push(`**Peserta:** ${c.name} · ${maskContact(c.contact)}`);
    lines.push(`**Waktu:** ${formatDateKey(c.date)}, pukul ${c.time}–${c.endTime} ${TIMEZONE_LABEL}`);
    lines.push(`**Topik:** ${c.topic || 'Konsultasi layanan NekoWeb'}`);
    lines.push(`**Kanal:** ${c.channel}`);
  });
  return lines.join('\n');
}

function formatConsultReply(c, meta) {
  const lines = ['### 📅 Konsultasi berhasil dijadwalkan', ''];
  if (meta && meta.alreadyBooked) lines.push('_Kamu sudah terdaftar di slot ini, jadi Neko tidak membuat jadwal ganda._', '');
  lines.push(`**Kode jadwal:** \`${c.code}\``);
  lines.push(`**Peserta:** ${c.name} · ${maskContact(c.contact)}`);
  lines.push(`**Waktu:** ${formatDateKey(c.date)}, pukul **${c.time}–${c.endTime} ${TIMEZONE_LABEL}**`);
  lines.push(`**Topik:** ${c.topic || 'Konsultasi layanan NekoWeb'}`);
  lines.push(`**Kanal:** ${c.channel}`);
  lines.push('');
  lines.push('_Durasi konsultasi 30 menit dan gratis. Admin akan mengirim pengingat/detail tautan melalui kontak terdaftar._');
  lines.push('');
  lines.push(`Cek atau ubah rencana dengan: \`Cek status ${c.code}\``);
  return lines.join('\n');
}

function formatCancelReply(order, meta) {
  if (meta && meta.alreadyCanceled) {
    return `### ℹ️ Pesanan sudah dibatalkan\n\nPesanan \`${order.code}\` (${order.name}) memang sudah berstatus **Dibatalkan** sejak ${formatDateKey(order.canceledAt ? order.canceledAt.slice(0, 10) : (order.updatedAt || '').slice(0, 10))}. Tidak ada tindakan lagi yang diperlukan.`;
  }
  return [
    '### 🗑️ Pesanan berhasil dibatalkan',
    '',
    `**Kode pesanan:** \`${order.code}\``,
    `**Pemesan:** ${order.name} · ${maskContact(order.contact)}`,
    `**Status:** Dibatalkan`,
    '',
    '_Pesanan tidak lagi masuk antrean pengerjaan. Jika ini keliru, silakan buat pesanan baru._'
  ].join('\n');
}

function formatSummaryReply(summary) {
  const lines = ['### 📊 Ringkasan Administrasi NekoWeb', ''];
  lines.push(`**Antrean aktif:** ${summary.activeOrders} pesanan · beban ${summary.remainingDays} hari kerja · estimasi antrean pesanan baru **${summary.queueDelayDays} hari kerja**`);
  lines.push(`**Total pesanan tercatat:** ${summary.totalOrders}`);
  Object.keys(summary.statusCounts).forEach((k) => {
    if (summary.statusCounts[k]) lines.push(`- ${STATUS_LABELS[k] || k}: ${summary.statusCounts[k]}`);
  });
  lines.push('');
  lines.push(`**Konsultasi mendatang:** ${summary.upcomingConsultations}`);
  lines.push(`**Total konsultasi terjadwal:** ${summary.totalConsultations}`);
  if (summary.topPackage) lines.push(`**Paket terlaris (berdasarkan jumlah pesanan):** ${summary.topPackage}`);
  lines.push('');
  lines.push('_Ringkasan hanya berisi angka agregat — nama dan kontak pelanggan tidak ditampilkan._');
  return lines.join('\n');
}

/* ======================================================================================
 * Eksekusi aksi
 * ==================================================================================== */

function nowMsOf(opts) {
  if (opts && opts.now != null) return new Date(opts.now).getTime();
  return Date.now();
}

function nowIso(nowMs) { return new Date(nowMs).toISOString(); }

function publicOrder(order) {
  return {
    code: order.code, status: order.status, statusLabel: STATUS_LABELS[order.status] || order.status,
    progress: order.progress, name: order.name, contactMasked: maskContact(order.contact),
    package: order.package, packageLabel: order.packageLabel, pages: order.pages,
    addons: (order.addons || []).map((a) => ({ key: a.key, label: a.label })),
    complexity: order.complexity, complexityLabel: order.complexityLabel,
    notes: order.notes || '', totalCost: order.estimate ? order.estimate.totalCost : 0,
    finishDate: order.estimate ? order.estimate.finishDate : null,
    startDate: order.estimate ? order.estimate.startDate : null,
    totalWorkDays: order.estimate ? order.estimate.totalWorkDays : 0, createdAt: order.createdAt
  };
}

function publicConsultation(c) {
  return {
    code: c.code, status: c.status, name: c.name, contactMasked: maskContact(c.contact),
    date: c.date, time: c.time, endTime: c.endTime, topic: c.topic || '', channel: c.channel, createdAt: c.createdAt
  };
}

function validateName(raw) {
  const value = cleanText(raw, 60);
  if (!value) return { error: 'Nama pemesan wajib diisi.' };
  if (value.length < 2) return { error: 'Nama pemesan minimal 2 karakter.' };
  if (!/[A-Za-z\u00C0-\u024F]/.test(value)) return { error: 'Nama pemesan harus mengandung huruf.' };
  return { value };
}

function validateNotes(raw) {
  const value = cleanMultiline(raw, 300);
  return value;
}

function actionResult(ok, type, reply, extra) {
  const out = { ok: !!ok, type, reply };
  if (extra && typeof extra === 'object') Object.keys(extra).forEach((k) => { out[k] = extra[k]; });
  return out;
}

function failResult(type, error, extra) {
  const titles = {
    estimasi: 'Estimasi Proyek', buat_pesanan: 'Pesanan', status_pesanan: 'Cek Status',
    batal_pesanan: 'Batalkan Pesanan', jadwal_konsultasi: 'Jadwal Konsultasi',
    ringkasan_admin: 'Ringkasan Admin', aksi: 'Aksi Administrasi'
  };
  return actionResult(false, type, extra && extra.reply ? extra.reply : `### ⚠️ ${titles[type] || 'Aksi Administrasi'}\n\n${error}`, Object.assign({ error }, extra || {}));
}

function doEstimate(payload, store, now, extra) {
  const est = buildEstimate(payload || {}, store, now);
  if (!est.ok) return failResult('estimasi', est.error, extra);
  const opts = Object.assign({}, extra || {});
  if (opts.assumptionNote) opts.title = `### Estimasi Proyek NekoWeb\n\n_${opts.assumptionNote}_`;
  return actionResult(true, 'estimasi', formatEstimateReply(est, opts), { data: est });
}

function doCreateOrder(payload, storePath, now) {
  const type = 'buat_pesanan';
  const data = payload && typeof payload === 'object' ? payload : {};
  const nameCheck = validateName(data.name);
  const contact = normalizeContact(data.contact);
  const pkgKey = normalizePackage(data.package);
  const missing = [];
  if (!nameCheck.value) missing.push('nama pemesan');
  if (!contact) missing.push('kontak WhatsApp/email yang valid');
  if (!pkgKey) missing.push('paket (starter/bisnis/premium)');
  if (missing.length) {
    const example = 'Buat pesanan paket Bisnis a.n. Budi Santoso, WA 081234567890, 8 halaman + chatbot, catatan: dominan pink';
    const reply = [
      '### 📦 Data pesanan belum lengkap',
      '',
      `Yang perlu dilengkapi: **${missing.join(', ')}**.`,
      '',
      'Gunakan panel **📦 Pesan Jasa** di widget, atau tulis satu perintah lengkap seperti:',
      '',
      '`' + example + '`',
      '',
      'Paket tersedia: **Starter**, **Bisnis**, **Premium** (opsional: jumlah halaman, add-on, kompleksitas, catatan).'
    ].join('\n');
    return failResult(type, 'Data pesanan belum lengkap: ' + missing.join(', ') + '.', { reply, missing });
  }

  const store = loadStore(storePath);
  const estimate = buildEstimate({
    package: pkgKey,
    pages: data.pages,
    addons: data.addons,
    complexity: data.complexity
  }, store, now);
  if (!estimate.ok) return failResult(type, estimate.error);

  const nowMs = nowMsOf({ now });
  const iso = nowIso(nowMs);
  const code = nextCode(ORDER_PREFIX, estimate.dates.today, store.orders.map((o) => o.code));
  const order = {
    code,
    createdAt: iso,
    updatedAt: iso,
    name: nameCheck.value,
    contact: { type: contact.type, value: contact.value, key: contact.key },
    package: estimate.package,
    packageLabel: estimate.packageLabel,
    pages: estimate.pages,
    extraPages: estimate.extraPages,
    addons: estimate.addons,
    complexity: estimate.complexity,
    complexityLabel: estimate.complexityLabel,
    notes: validateNotes(data.notes),
    status: 'antre',
    progress: STATUS_PROGRESS.antre,
    remainingDays: estimate.duration.totalWorkDays,
    estimate: Object.assign({}, estimate, {
      createdDate: estimate.dates.today,
      startDate: estimate.dates.start,
      finishDate: estimate.dates.finish,
      rangeFrom: estimate.dates.rangeFrom,
      rangeTo: estimate.dates.rangeTo,
      totalCost: estimate.cost.total,
      projectDays: estimate.duration.projectDays,
      queueDelayDays: estimate.duration.queueDelayDays,
      totalWorkDays: estimate.duration.totalWorkDays
    }),
    statusHistory: [{ status: 'antre', at: iso, note: 'Pesanan dibuat melalui Neko Assistant' }]
  };
  store.orders.push(order);
  saveStore(store, storePath);
  return actionResult(true, type, formatOrderSummary(order), {
    data: { order: publicOrder(order), queue: estimate.queue }
  });
}

function doStatus(payload, store, now) {
  const type = 'status_pesanan';
  const data = payload && typeof payload === 'object' ? payload : {};
  const codeRaw = cleanText(data.code, 30).toUpperCase();
  const contact = normalizeContact(data.contact);
  const p = wibParts(now);

  if (!codeRaw && !contact) {
    const reply = [
      '### 🔎 Cek Status Pesanan / Konsultasi',
      '',
      'Masukkan **kode pesanan** (`NW-YYYYMMDD-NNN`) / **kode konsultasi** (`KS-YYYYMMDD-NNN`), atau **kontak** yang dipakai saat memesan.',
      '',
      'Contoh: `Cek status NW-20261218-001` atau `Cek status konsultasi KS-20261218-001`.',
      '',
      'Kamu juga bisa memakai panel **🔎 Cek Status** di widget.'
    ].join('\n');
    return failResult(type, 'Masukkan kode pesanan/konsultasi atau kontak yang terdaftar.', { reply });
  }

  let codePrefix = '';
  let code = '';
  if (codeRaw) {
    const m = /^(NW|KS)-\d{8}-\d{3}$/.exec(codeRaw);
    if (!m) {
      return failResult(type, 'Format kode tidak dikenali. Gunakan format NW-YYYYMMDD-NNN (pesanan) atau KS-YYYYMMDD-NNN (konsultasi).');
    }
    codePrefix = m[1];
    code = codeRaw;
  }

  const checkedDate = todayKey(now);
  const checkedTime = `${pad2(p.hh)}:${pad2(p.mm)}`;

  if (codePrefix === 'KS') {
    const matches = store.consultations.filter((c) => c.code === code && (!contact || (c.contact && c.contact.key === contact.key)));
    const ordered = matches.slice().sort((a, b) => String(b.date + b.time).localeCompare(String(a.date + a.time)));
    const reply = formatStatusConsultReply({ consultations: ordered, checkedDate, checkedTime });
    const result = actionResult(ordered.length > 0, type, reply, {
      error: ordered.length ? undefined : 'Jadwal konsultasi tidak ditemukan.',
      data: { consultations: ordered.map(publicConsultation), checkedAt: nowIso(nowMsOf({ now })) }
    });
    return result;
  }

  if (codePrefix === 'NW') {
    const matches = store.orders.filter((o) => o.code === code && (!contact || (o.contact && o.contact.key === contact.key)));
    const rows = matches.map((o) => Object.assign(publicOrder(o), {
      statusLabel: STATUS_LABELS[o.status] || o.status, contact: o.contact
    }));
    const reply = formatStatusOrdersReply({ orders: rows, checkedDate, checkedTime });
    return actionResult(rows.length > 0, type, reply, {
      error: rows.length ? undefined : 'Pesanan tidak ditemukan.',
      data: { orders: matches.map(publicOrder), checkedAt: nowIso(nowMsOf({ now })) }
    });
  }

  /* Tanpa kode: cari berdasarkan kontak (hanya milik kontak tersebut) */
  const orders = store.orders
    .filter((o) => o.contact && o.contact.key === contact.key)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).slice(0, 3);
  const consults = store.consultations
    .filter((c) => c.contact && c.contact.key === contact.key)
    .sort((a, b) => String(b.date + b.time).localeCompare(String(a.date + a.time))).slice(0, 3);
  const orderRows = orders.map((o) => Object.assign(publicOrder(o), { contact: o.contact, statusLabel: STATUS_LABELS[o.status] || o.status }));
  const parts = [];
  if (orderRows.length) parts.push(formatStatusOrdersReply({ orders: orderRows, checkedDate, checkedTime }));
  if (consults.length) parts.push(formatStatusConsultReply({ consultations: consults, checkedDate, checkedTime }));
  if (!parts.length) {
    const reply = '### 🔎 Status Pesanan\n\nMaaf, tidak ada pesanan atau konsultasi yang terdaftar dengan kontak tersebut. Periksa kembali kontak yang dipakai saat memesan ya.';
    return failResult(type, 'Data dengan kontak tersebut tidak ditemukan.', { reply, data: { orders: [], consultations: [] } });
  }
  return actionResult(true, type, parts.join('\n\n---\n\n'), {
    data: { orders: orders.map(publicOrder), consultations: consults.map(publicConsultation), checkedAt: nowIso(nowMsOf({ now })) }
  });
}

function doCancel(payload, storePath, now) {
  const type = 'batal_pesanan';
  const data = payload && typeof payload === 'object' ? payload : {};
  const code = cleanText(data.code, 30).toUpperCase();
  const contact = normalizeContact(data.contact);
  if (!code || !contact) {
    const reply = [
      '### 🗑️ Batalkan Pesanan',
      '',
      'Untuk alasan keamanan, batalkan pesanan membutuhkan **kode pesanan** dan **kontak** yang dipakai saat memesan.',
      '',
      'Contoh: `Batalkan pesanan NW-20261218-001, WA 081234567890`'
    ].join('\n');
    return failResult(type, 'Kode pesanan dan kontak wajib diisi untuk pembatalan.', { reply });
  }
  if (!/^NW-\d{8}-\d{3}$/.test(code)) {
    return failResult(type, 'Format kode pesanan tidak dikenali. Gunakan format NW-YYYYMMDD-NNN.');
  }
  const store = loadStore(storePath);
  const order = store.orders.find((o) => o.code === code && o.contact && o.contact.key === contact.key);
  if (!order) {
    const reply = '### 🔎 Pesanan tidak ditemukan\n\nKode pesanan dan kontak tidak cocok dengan data kami. Periksa kembali keduanya ya (kode dan kontak harus sama dengan saat memesan).';
    return failResult(type, 'Pesanan tidak ditemukan atau kontak tidak cocok.', { reply });
  }
  const nowMs = nowMsOf({ now });
  if (order.status === 'dibatalkan') {
    return actionResult(true, type, formatCancelReply(order, { alreadyCanceled: true }), { data: { order: publicOrder(order), alreadyCanceled: true } });
  }
  if (order.status === 'selesai') {
    return failResult(type, 'Pesanan sudah selesai dan tidak dapat dibatalkan. Hubungi admin bila ada kendala.');
  }
  order.status = 'dibatalkan';
  order.progress = STATUS_PROGRESS.dibatalkan;
  order.remainingDays = 0;
  order.canceledAt = nowIso(nowMs);
  order.updatedAt = nowIso(nowMs);
  order.statusHistory = Array.isArray(order.statusHistory) ? order.statusHistory : [];
  order.statusHistory.push({ status: 'dibatalkan', at: order.canceledAt, note: 'Dibatalkan oleh pemesan melalui Neko Assistant' });
  saveStore(store, storePath);
  return actionResult(true, type, formatCancelReply(order), { data: { order: publicOrder(order) } });
}

function suggestSlotsReply(store, fromDate, fromTime, now, prefix) {
  const slots = findAvailableSlots(store, fromDate, fromTime, 3, getHolidays());
  if (!slots.length) return '';
  return `${prefix || 'Slot terdekat yang masih tersedia:'} ${slots.map((s) => `${formatDateKey(s.date)} pukul ${s.time} ${TIMEZONE_LABEL}`).join('; ')}.`;
}

function doScheduleConsult(payload, storePath, now) {
  const type = 'jadwal_konsultasi';
  const data = payload && typeof payload === 'object' ? payload : {};
  const nameCheck = validateName(data.name);
  const contact = normalizeContact(data.contact);
  const dateToken = cleanText(data.date, 40);
  const timeToken = cleanText(data.time, 20);
  const nowMs = nowMsOf({ now });
  const date = dateToken ? parseDateToken(dateToken, now) : '';
  const time = timeToken ? parseTimeToken(timeToken) : '';

  const missing = [];
  if (!nameCheck.value) missing.push('nama peserta');
  if (!contact) missing.push('kontak WhatsApp/email yang valid');
  if (!dateToken) missing.push('tanggal (YYYY-MM-DD / "besok" / nama hari)');
  if (!timeToken) missing.push('jam (HH:MM)');
  if (missing.length) {
    const reply = [
      '### 📅 Data konsultasi belum lengkap',
      '',
      `Yang perlu dilengkapi: **${missing.join(', ')}**.`,
      '',
      'Gunakan panel **📅 Jadwal Konsultasi** di widget, atau tulis perintah seperti:',
      '',
      '`Jadwalkan konsultasi a.n. Budi Santoso, WA 081234567890, besok jam 10:00, topik: pembuatan toko online`',
      '',
      'Jam operasional konsultasi: Senin–Jumat, 09.00–11.30 dan 13.00–16.30 WIB (slot 30 menit).'
    ].join('\n');
    return failResult(type, 'Data konsultasi belum lengkap: ' + missing.join(', ') + '.', { reply, missing });
  }
  if (!date || !isValidDateKey(date)) {
    return failResult(type, 'Tanggal tidak dikenali. Gunakan format YYYY-MM-DD (mis. 2026-12-22) atau nama hari seperti "besok"/"Senin".');
  }
  if (!time) {
    return failResult(type, 'Jam tidak dikenali. Gunakan format 24 jam, mis. 10:00 atau 14:30 WIB.');
  }

  const today = todayKey(now);
  const p = wibParts(now);
  const nowHm = `${pad2(p.hh)}:${pad2(p.mm)}`;
  if (date < today || (date === today && time <= nowHm)) {
    return failResult(type, `Waktu yang dipilih sudah lewat. Pilih slot setelah ${nowHm} ${TIMEZONE_LABEL} hari ini atau hari kerja berikutnya.`);
  }

  const store = loadStore(storePath);
  const holidays = getHolidays();
  if (!isWorkingDay(date, holidays)) {
    const reason = dowOfKey(date) === 6 ? 'Sabtu' : (dowOfKey(date) === 0 ? 'Minggu' : 'hari libur');
    const hint = suggestSlotsReply(store, date, '', now, `Tanggal ${formatDateKey(date, false)} adalah ${reason}.`);
    return failResult(type, `Konsultasi hanya tersedia Senin–Jumat. ${hint}`, { suggestions: findAvailableSlots(store, date, '', 3, holidays) });
  }
  if (SLOT_STARTS.indexOf(time) === -1) {
    const hint = suggestSlotsReply(store, date, '00:00', now, 'Pilih salah satu slot 30 menit:');
    return failResult(type, `Jam ${time} bukan slot konsultasi yang tersedia. Jam operasional: 09.00–11.30 dan 13.00–16.30 WIB. ${hint}`, { suggestions: findAvailableSlots(store, date, '00:00', 3, holidays) });
  }
  if (time < '09:00' || time > '16:30' || (time > '11:30' && time < '13:00')) {
    return failResult(type, `Jam ${time} di luar jam konsultasi (09.00–11.30 dan 13.00–16.30 WIB).`);
  }

  const existingSame = store.consultations.find((c) => c.date === date && c.time === time && c.contact && c.contact.key === contact.key && c.status === 'terjadwal');
  if (existingSame) {
    return actionResult(true, type, formatConsultReply(existingSame, { alreadyBooked: true }), {
      data: { consultation: publicConsultation(existingSame), alreadyBooked: true }
    });
  }
  if (isSlotBooked(store, date, time)) {
    const slots = findAvailableSlots(store, date, time, 3, holidays);
    const hint = slots.length ? `Slot terdekat yang masih tersedia: ${slots.map((s) => `${formatDateKey(s.date)} pukul ${s.time} ${TIMEZONE_LABEL}`).join('; ')}.` : 'Coba tanggal lain ya.';
    return failResult(type, `Slot ${formatDateKey(date, false)} pukul ${time} ${TIMEZONE_LABEL} sudah terisi. ${hint}`, { suggestions: slots });
  }

  const channelInput = cleanText(data.channel, 30);
  const channel = CHANNELS.find((c) => c.toLowerCase() === channelInput.toLowerCase()) ||
    (contact.type === 'whatsapp' ? 'WhatsApp' : 'Google Meet');
  const iso = nowIso(nowMs);
  const code = nextCode(CONSULT_PREFIX, today, store.consultations.map((c) => c.code));
  const consult = {
    code,
    createdAt: iso,
    updatedAt: iso,
    name: nameCheck.value,
    contact: { type: contact.type, value: contact.value, key: contact.key },
    date,
    time,
    endTime: addMinutesToTime(time, CONSULT_DURATION_MIN),
    topic: cleanText(data.topic, 140),
    channel,
    status: 'terjadwal'
  };
  store.consultations.push(consult);
  saveStore(store, storePath);
  return actionResult(true, type, formatConsultReply(consult), { data: { consultation: publicConsultation(consult) } });
}

function doSummaryAdmin(store, now) {
  const today = todayKey(now);
  const byStatus = {};
  store.orders.forEach((o) => { byStatus[o.status] = (byStatus[o.status] || 0) + 1; });
  const active = store.orders.filter((o) => ACTIVE_STATUSES.indexOf(o.status) !== -1);
  const activeRemaining = active.reduce((s, o) => s + (Number(o.remainingDays) || 0), 0);
  const queueDelayDays = Math.min(MAX_QUEUE_DELAY_DAYS, Math.ceil(activeRemaining / 5));
  const upcoming = store.consultations.filter((c) => c.status === 'terjadwal' && c.date >= today);
  const packageCounts = {};
  store.orders.filter((o) => o.status !== 'dibatalkan').forEach((o) => { packageCounts[o.packageLabel] = (packageCounts[o.packageLabel] || 0) + 1; });
  let topPackage = '';
  let topCount = 0;
  Object.keys(packageCounts).forEach((k) => { if (packageCounts[k] > topCount) { topPackage = k; topCount = packageCounts[k]; } });
  const summary = {
    generatedAt: nowIso(nowMsOf({ now })),
    today,
    activeOrders: active.length,
    remainingDays: activeRemaining,
    queueDelayDays,
    totalOrders: store.orders.length,
    statusCounts: byStatus,
    upcomingConsultations: upcoming.length,
    totalConsultations: store.consultations.length,
    topPackage: topPackage || null,
    packageCounts
  };
  summary.reply = formatSummaryReply(summary);
  return actionResult(true, 'ringkasan_admin', summary.reply, { data: summary });
}

/**
 * Jalankan aksi administrasi secara eksplisit (dipakai REST /api/admin/action & parser chat).
 * @param {string} action
 * @param {object} payload
 * @param {object} [opts] { storePath, now }
 */
function executeAction(action, payload, opts) {
  const o = opts || {};
  const storePath = o.storePath || DEFAULT_STORE_PATH;
  const now = o.now != null ? new Date(o.now) : new Date();
  const name = cleanText(action, 40).toLowerCase();
  try {
    switch (name) {
      case 'estimasi': {
        const store = loadStore(storePath);
        return doEstimate(payload, store, now, o.estimateOptions || {});
      }
      case 'buat_pesanan':
        return doCreateOrder(payload, storePath, now);
      case 'status_pesanan': {
        const store = loadStore(storePath);
        return doStatus(payload, store, now);
      }
      case 'batal_pesanan':
        return doCancel(payload, storePath, now);
      case 'jadwal_konsultasi':
        return doScheduleConsult(payload, storePath, now);
      case 'ringkasan_admin': {
        const store = loadStore(storePath);
        return doSummaryAdmin(store, now);
      }
      default:
        return failResult('aksi', 'Aksi tidak dikenal. Pilihan: estimasi, buat_pesanan, status_pesanan, batal_pesanan, jadwal_konsultasi, ringkasan_admin.');
    }
  } catch (err) {
    console.error('[Neko Admin] Gagal mengeksekusi aksi:', err.message);
    return actionResult(false, name || 'aksi', '### ⚠️ Kendala Server\n\nMaaf, aksi belum berhasil diproses karena kendala penyimpanan server. Coba lagi sebentar lagi ya 🙏', { error: 'Kesalahan internal saat memproses aksi.' });
  }
}

/* ======================================================================================
 * Parser perintah bahasa alami (Bahasa Indonesia)
 * ==================================================================================== */

function extractPackageFromText(text) {
  const m = /\b(starter|bisnis|business|premium)\b/i.exec(String(text || ''));
  return m ? normalizePackage(m[1]) : '';
}

function extractPagesFromText(text) {
  const m = /\b(\d{1,3})\s*(?:halaman|hal|page|pages)\b/i.exec(String(text || ''));
  return m ? m[1] : '';
}

function extractNameFromText(text) {
  const src = String(text || '');
  const patterns = [
    /\b(?:a\.?\s*n\.?|atas nama)\s*[:\-]?\s*([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' .-]{1,48}?)(?=\s*(?:,|;|\s+(?:wa|whatsapp|hp|telp|telepon|email|e-mail|paket|dengan|untuk|yang|di|mau|ingin|dan\s+(?:wa|no|nomor))\b|$))/i,
    /\bnama(?:\s+(?:pemesan|peserta|lengkap))?\s*[:\-]\s*([A-Za-z\u00C0-\u024F][A-Za-z\u00C0-\u024F' .-]{1,48}?)(?=\s*(?:,|;|\s+(?:wa|whatsapp|hp|telp|telepon|email|e-mail|paket|dengan|untuk|yang|di|mau|ingin|dan\s+(?:wa|no|nomor))\b|$))/i
  ];
  for (let i = 0; i < patterns.length; i += 1) {
    const m = patterns[i].exec(src);
    if (m) {
      const name = cleanText(m[1], 60).replace(/[.,;:\-]+$/, '').trim();
      if (name.length >= 2) return name;
    }
  }
  return '';
}

function extractContactFromText(text) {
  const src = String(text || '');
  const email = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(src);
  if (email) return email[0];
  const candidates = [
    /(?:\+62|62|0)8\d{7,11}\b/,
    /(?:\+62|62|0)8(?:[.-]?\d){7,11}\b/,
    /(?:\+62|0)\s?8\d{2,3}[\s-]\d{3,4}[\s-]\d{3,5}\b/
  ];
  for (let i = 0; i < candidates.length; i += 1) {
    const m = candidates[i].exec(src);
    if (!m) continue;
    const compact = m[0].replace(/[\s.-]/g, '').replace(/[.,;:]+$/, '');
    if (compact.length >= 10 && compact.length <= 16 && normalizeContact(compact)) return compact;
  }
  return '';
}

function extractNotesFromText(text) {
  const m = /\bcatatan\s*[:\-]\s*([^\n]{1,300})/i.exec(String(text || ''));
  return m ? cleanMultiline(m[1], 300) : '';
}

function extractDateFromText(text, now) {
  const src = String(text || '');
  let m = /\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/.exec(src);
  if (m) {
    const key = `${m[1]}-${pad2(Number(m[2]))}-${pad2(Number(m[3]))}`;
    if (isValidDateKey(key)) return key;
  }
  m = /\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/.exec(src);
  if (m) {
    const key = `${m[3]}-${pad2(Number(m[2]))}-${pad2(Number(m[1]))}`;
    if (isValidDateKey(key)) return key;
  }
  m = /\b(\d{1,2}\s+(?:januari|jan|februari|feb|maret|mar|april|apr|mei|juni|jun|juli|jul|agustus|agu|ags|september|sep|oktober|okt|november|nov|desember|des)(?:\s+20\d{2})?)\b/i.exec(src);
  if (m) {
    const parsed = parseDateToken(m[1], now);
    if (parsed) return parsed;
  }
  if (/\bhari ini\b/i.test(src)) return parseDateToken('hari ini', now);
  if (/\bbesok\b/i.test(src)) return parseDateToken('besok', now);
  if (/\blusa\b/i.test(src)) return parseDateToken('lusa', now);
  m = /\b(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu)\b/i.exec(src);
  if (m) return parseDateToken(m[1], now);
  return '';
}

function extractTimeFromText(text) {
  const src = String(text || '');
  let m = /\b(?:jam|pukul|pkl\.?)\s*(\d{1,2})(?:[:.](\d{1,2}))?\s*(pagi|siang|sore|malam)?\b/i.exec(src);
  if (m) {
    const token = `${m[1]}:${m[2] != null ? m[2] : '00'}${m[3] ? ' ' + m[3] : ''}`;
    const parsed = parseTimeToken(token);
    if (parsed) return parsed;
  }
  m = /\b(\d{1,2})[:.](\d{2})\b(?![.\d])/.exec(src);
  if (m) {
    const parsed = parseTimeToken(`${m[1]}:${m[2]}`);
    if (parsed) return parsed;
  }
  return '';
}

function extractChannelFromText(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(google meet|zoom|video call|meet)\b/.test(s)) return 'Google Meet';
  if (/\b(telepon|telp|phone|voice call)\b/.test(s)) return 'Telepon';
  if (/\b(whatsapp|wa)\b/.test(s)) return 'WhatsApp';
  return '';
}

function extractTopicFromText(text) {
  const src = String(text || '');
  let m = /\btopik(?:\s+konsultasi)?\s*[:\-]\s*([^,;\n]{2,140})/i.exec(src);
  if (!m) m = /\btentang\s+([^,;\n]{2,140})/i.exec(src);
  return m ? cleanText(m[1], 140) : '';
}

function detectTextAction(text, now) {
  const raw = cleanMultiline(text, 1000);
  const s = raw.toLowerCase();
  if (!s) return null;
  const refNow = now != null ? now : new Date();

  /* 1. Batalkan pesanan */
  if (/\b(batalkan|batalin|batal|cancel)\b/.test(s) && (/\bnw-\d{8}-\d{3}\b/i.test(raw) || /\b(pesanan|order)\b/.test(s))) {
    const code = /\bNW-\d{8}-\d{3}\b/i.exec(raw);
    return {
      action: 'batal_pesanan',
      payload: { code: code ? code[0].toUpperCase() : '', contact: extractContactFromText(raw) }
    };
  }

  /* 2. Cek status pesanan / konsultasi */
  const codeMatch = /\b(NW|KS)-\d{8}-\d{3}\b/i.exec(raw);
  const hasStatusVerb = /\b(cek|periksa|status|lacak|tracking|track)\b/.test(s);
  const statusContext = /\b(pesanan|order|konsultasi|booking|jadwal|nw-|ks-)\b/.test(s);
  if ((hasStatusVerb && (statusContext || codeMatch)) || /^(cek|periksa)\s+status(?:\s+(dong|ya|kak|min))?\s*[?!.]*$/.test(s.trim())) {
    return {
      action: 'status_pesanan',
      payload: { code: codeMatch ? codeMatch[0].toUpperCase() : '', contact: extractContactFromText(raw) }
    };
  }

  /* 3. Ringkasan admin (agregat) */
  const asksOwn = /\b(saya|aku|punyaku|pesananku|konsultasiku)\b/.test(s);
  const summaryByLabel = /\b(ringkasan|rekap|statistik|laporan)\b/.test(s) && /\b(admin|pesanan|order|antrean|konsultasi|booking)\b/.test(s);
  const summaryByCount = /\b(berapa|total)\s+(banyak\s+)?(pesanan|order|antrean|konsultasi)\b/.test(s) && !asksOwn;
  const summaryQueue = /\b(antrean|rekap admin|ringkasan admin|statistik admin|pesanan masuk|total pesanan)\b/.test(s) && !asksOwn;
  if (summaryByLabel || summaryByCount || summaryQueue) {
    return { action: 'ringkasan_admin', payload: {} };
  }

  /* 4. Buat pesanan */
  const hasCreateVerb = /\b(buat(?:kan)?|bikin(?:kan)?|pesan(?:kan)?|order|ambil)\b/.test(s);
  const hasOrderNoun = /\b(pesanan|order|proyek|paket|jasa)\b/.test(s);
  const asksEstimate = /\b(estimasi|perkiraan|prediksi|simulasi|hitung|berapa)\b/.test(s);
  const createOrder = (hasCreateVerb && hasOrderNoun && !asksEstimate) ||
    /^(saya\s+)?(mau|ingin)\s+(pesan|order)\s+(paket\s+)?(starter|bisnis|premium)\b/.test(s) ||
    /^(pesan|order)\s+(paket\s+)?(starter|bisnis|premium)\b/.test(s);
  if (createOrder) {
    return {
      action: 'buat_pesanan',
      payload: {
        name: extractNameFromText(raw),
        contact: extractContactFromText(raw),
        package: extractPackageFromText(raw),
        pages: extractPagesFromText(raw),
        addons: detectAddonsInText(raw),
        complexity: detectComplexityInText(raw),
        notes: extractNotesFromText(raw)
      }
    };
  }

  /* 5. Estimasi biaya & waktu */
  const wantsEstimate = /\b(estimasi|perkiraan|prediksi|simulasi|berapa lama|berapa hari|berapa biaya|berapa harga|total biaya|kisaran biaya|kira-kira berapa|hitung(?:kan)? (?:biaya|waktu|estimasi))\b/.test(s);
  if (wantsEstimate) {
    const pkg = extractPackageFromText(raw);
    return {
      action: 'estimasi',
      payload: {
        package: pkg || 'starter',
        pages: extractPagesFromText(raw),
        addons: detectAddonsInText(raw),
        complexity: detectComplexityInText(raw)
      },
      assumptionNote: pkg ? '' : 'Kamu belum menyebut paket, jadi Neko memakai paket Starter sebagai contoh. Sebutkan Starter/Bisnis/Premium untuk estimasi paket lain.'
    };
  }

  /* 6. Jadwalkan konsultasi */
  const dateFound = extractDateFromText(raw, refNow);
  const timeFound = extractTimeFromText(raw);
  const consultIntent = /\b(jadwalkan|jadwalin|atur jadwal|buat jadwal|booking konsultasi|booking slot|pesan jadwal|pesan slot|reservasi|mau konsultasi|ingin konsultasi|minta jadwal)\b/.test(s) ||
    (/\b(jadwal|konsultasi)\b/.test(s) && (dateFound || timeFound));
  if (consultIntent) {
    return {
      action: 'jadwal_konsultasi',
      payload: {
        name: extractNameFromText(raw),
        contact: extractContactFromText(raw),
        date: dateFound,
        time: timeFound,
        topic: extractTopicFromText(raw),
        channel: extractChannelFromText(raw)
      }
    };
  }

  return null;
}

/**
 * Deteksi & eksekusi aksi dari pesan teks. Mengembalikan null bila bukan perintah aksi.
 */
function tryHandleText(text, opts) {
  const o = opts || {};
  const now = o.now != null ? new Date(o.now) : new Date();
  const detected = detectTextAction(text, now);
  if (!detected) return null;
  const execOpts = Object.assign({}, o, {
    estimateOptions: detected.assumptionNote ? { assumptionNote: detected.assumptionNote } : {}
  });
  const result = executeAction(detected.action, detected.payload, execOpts);
  result.action = detected.action;
  result.payload = detected.payload;
  return result;
}

/* ======================================================================================
 * Ekspor
 * ==================================================================================== */

module.exports = {
  DEFAULT_STORE_PATH,
  WIB_OFFSET_MS,
  TIMEZONE_LABEL,
  PACKAGES,
  ADDONS,
  COMPLEXITY,
  SLOT_STARTS,
  CHANNELS,
  ACTIONS: ['estimasi', 'buat_pesanan', 'status_pesanan', 'batal_pesanan', 'jadwal_konsultasi', 'ringkasan_admin'],
  // util tanggal
  pad2, todayKey, wibParts, isValidDateKey, addDaysKey, dowOfKey, isWorkingDay,
  nextWorkingDayKey, advanceWorkDays, formatDateKey, formatDateShort, computeSchedule,
  parseDateToken, parseTimeToken, addMinutesToTime,
  // util teks & kontak
  cleanText, cleanMultiline, rupiah, normalizeContact, maskContact, maskName,
  // inti
  emptyStore, loadStore, saveStore, queueInfo, buildEstimate, formatEstimateReply,
  findAvailableSlots, executeAction, detectTextAction, tryHandleText,
  extractNameFromText, extractContactFromText, extractDateFromText, extractTimeFromText
};
