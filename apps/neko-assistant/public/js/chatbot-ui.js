/* =====================================================================
   chatbot-ui.js — Neko Assistant Chat Widget (Bagian 3 & 4)
   Membangun seluruh DOM widget secara mandiri sehingga dapat dipasang
   di halaman mana pun (termasuk lewat neko-embed.js).

   Fitur:
   - Launcher 64×64 + badge opsional + titik online hijau
   - Jendela chat 380×600 (responsif) dengan animasi scale & fade
   - Maskot animasi (NekoCharacterAnimator) yang tersinkron dengan state
   - Pesan dengan markdown dasar, indikator mengetik, quick replies
   - Textarea auto-resize, emoji picker, tombol kirim pink
   - Streaming SSE dari POST /api/chat (Bagian 4) + riwayat sessionStorage
   - Mode administrasi gaya LISA: panel aksi (estimasi, pesan jasa, jadwal
     konsultasi, cek status) yang memanggil POST /api/admin/action
   - API publik: window.NekoChatWidget / window.nekoChat
   ===================================================================== */
(function (global) {
  'use strict';

  var GREETING = 'Halo! Aku Neko, asisten virtual E-LPG Rayhan. Mau tanya harga gas 3 kg, stok, cara pesan, atau lokasi? 😺';
  var STORAGE_KEY = 'neko-assistant-history-v1';
  var MAX_HISTORY_TURNS = 12;      // jumlah pesan terakhir yang dikirim ke server (maks. 10–12)
  var QUICK_REPLIES = [
    { label: '💰 Harga Gas 3 kg', text: 'Berapa harga gas 3 kg sekarang?' },
    { label: '🛒 Cara Pesan', text: 'Bagaimana cara memesan gas 3 kg?' },
    { label: '📦 Cek Stok', text: 'Apakah stok gas 3 kg masih tersedia?' },
    { label: '🕒 Jam Buka', text: 'Jam berapa pangkalan E-LPG Rayhan buka?' },
    { label: '📍 Lokasi', text: 'Di mana lokasi pangkalan E-LPG Rayhan?' },
    { label: '💳 Pembayaran', text: 'Bagaimana cara pembayaran pesanan gas?' }
  ];
  var EMOJIS = ['😊', '😄', '😍', '🥰', '😁', '🤗', '😎', '✨', '💖', '💕', '🌸', '🐱', '🐾', '👍', '🙏', '👋', '🎉', '❤️', '😅', '🤔', '😮', '😢', '😴', '🔥', '💡', '✅', '📌', '🎀'];

  var STATE_LABEL = {
    idle: 'Online',
    listening: 'Mendengarkan…',
    thinking: 'Berpikir…',
    speaking: 'Menjawab…'
  };

  var FRIENDLY_ERROR = 'Maaf, koneksi ke server sedang bermasalah. Coba lagi sebentar lagi ya 🙏';
  var FRIENDLY_CONFIG_ERROR = 'Maaf, layanan chat belum dikonfigurasi dengan benar (API key belum diisi di server). Hubungi admin ya 🙏';
  var FRIENDLY_GENERIC = 'Maaf, terjadi kendala saat memproses pesan. Coba lagi ya 🙏';
  var FRIENDLY_ACTION_ERROR = 'Maaf, aksi belum bisa diproses karena koneksi ke server bermasalah. Coba lagi sebentar lagi ya 🙏';
  var ACTION_TAB_META = {
    estimasi: { title: 'Estimasi Biaya & Waktu', submit: 'Hitung Estimasi', loading: 'Menghitung estimasi…' },
    pesanan: { title: 'Buat Pesanan Baru', submit: 'Buat Pesanan', loading: 'Membuat pesanan…' },
    konsultasi: { title: 'Jadwalkan Konsultasi Gratis', submit: 'Jadwalkan Konsultasi', loading: 'Memesan slot…' },
    status: { title: 'Cek Status Pesanan / Konsultasi', submit: 'Cek Status', loading: 'Mencari data…' }
  };

  /* ---------- util ---------- */
  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* =====================================================================
     MARKDOWN DASAR (aman: escape dulu, lalu format)
     Mendukung: **bold**, *italic*, `inline code`, ```blok kode```,
     link [teks](http...), daftar - / * dan 1., line break.
     ===================================================================== */
  function renderInline(raw) {
    var codes = [];
    var s = escapeHtml(raw);
    // inline code dulu supaya isinya tidak diformat
    s = s.replace(/`([^`\n]+)`/g, function (_, code) {
      codes.push('<code>' + code + '</code>');
      return '\u0000CODE' + (codes.length - 1) + '\u0000';
    });
    // link aman (hanya http/https/mailto)
    s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+|mailto:[^\s)]+)\)/g, function (_, text, url) {
      var safeUrl = url.replace(/"/g, '%22');
      return '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer">' + text + '</a>';
    });
    // bold **teks** atau __teks__
    s = s.replace(/\*\*([^*\n]+(?:\*[^*\n]+)*)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
    // italic *teks* atau _teks_ (hindari bintang di dalam kata)
    s = s.replace(/(^|[^*\w])\*([^*\n]+)\*(?![*\w])/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^_\w])_([^_\n]+)_(?![_\w])/g, '$1<em>$2</em>');
    // kembalikan inline code
    s = s.replace(/\u0000CODE(\d+)\u0000/g, function (_, i) { return codes[Number(i)] || ''; });
    return s;
  }

  function renderTextSegment(text) {
    var lines = text.split('\n');
    var html = '';
    var listType = null;   // 'ul' | 'ol' | null
    var paragraph = [];

    function flushParagraph() {
      if (paragraph.length) {
        html += '<p>' + paragraph.map(renderInline).join('<br>') + '</p>';
        paragraph = [];
      }
    }
    function closeList() {
      if (listType) {
        html += '</' + listType + '>';
        listType = null;
      }
    }

    lines.forEach(function (line) {
      var trimmed = line.trim();
      var headingMatch = /^(#{1,6})\s+(.*)$/.exec(trimmed);
      if (headingMatch) {
        flushParagraph();
        closeList();
        var level = Math.min(headingMatch[1].length, 4);
        html += '<div class="neko-md-h neko-md-h' + level + '">' + renderInline(headingMatch[2]) + '</div>';
        return;
      }
      if (/^(-{3,}|\*{3,}|_{3,})$/.test(trimmed)) {
        flushParagraph();
        closeList();
        html += '<hr class="neko-md-hr">';
        return;
      }
      var ulMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
      var olMatch = /^\d+[.)]\s+(.*)$/.exec(trimmed);
      if (ulMatch || olMatch) {
        flushParagraph();
        var want = ulMatch ? 'ul' : 'ol';
        if (listType !== want) {
          closeList();
          html += '<' + want + '>';
          listType = want;
        }
        html += '<li>' + renderInline((ulMatch || olMatch)[1]) + '</li>';
      } else if (trimmed === '') {
        flushParagraph();
        closeList();
      } else {
        closeList();
        paragraph.push(trimmed);
      }
    });
    flushParagraph();
    closeList();
    return html;
  }

  function renderMarkdown(source) {
    var src = String(source == null ? '' : source).replace(/\r\n?/g, '\n');
    // pisahkan blok kode berpagar (termasuk pagar yang belum ditutup saat streaming)
    var parts = [];
    var regex = /```([a-zA-Z0-9_+-]*)[ \t]*\n?([\s\S]*?)(?:```|$)/g;
    var last = 0;
    var m;
    while ((m = regex.exec(src)) !== null) {
      if (m.index > last) parts.push({ type: 'text', value: src.slice(last, m.index) });
      parts.push({ type: 'code', lang: m[1], value: m[2] });
      last = regex.lastIndex;
      if (m[0] === '') regex.lastIndex++;
    }
    if (last < src.length) parts.push({ type: 'text', value: src.slice(last) });

    var html = '';
    parts.forEach(function (p) {
      if (p.type === 'code') {
        var langAttr = p.lang ? ' class="lang-' + escapeHtml(p.lang) + '"' : '';
        html += '<pre><code' + langAttr + '>' + escapeHtml(p.value.replace(/\n$/, '')) + '</code></pre>';
      } else {
        html += renderTextSegment(p.value);
      }
    });
    return html || '';
  }

  /* =====================================================================
     Konfigurasi & resolusi URL
     ===================================================================== */
  function resolveConfig(userConfig) {
    var cfg = Object.assign({}, (global.NekoChatbotConfig || {}), userConfig || {});
    // root script: .../js/chatbot-ui.js -> ...
    var scriptEl = document.currentScript || (function () {
      var list = document.querySelectorAll('script[src]');
      for (var i = list.length - 1; i >= 0; i--) {
        if (/chatbot-ui\.js(\?|$)/.test(list[i].src)) return list[i];
      }
      return null;
    })();
    var root = '';
    if (scriptEl && scriptEl.src) {
      try { root = new URL('../', scriptEl.src).href.replace(/\/+$/, ''); } catch (e) { root = ''; }
    }
    var apiUrl = cfg.apiUrl || (root ? root + '/api/chat' : '/api/chat');
    var actionUrl = cfg.actionUrl || '';
    if (!actionUrl && cfg.apiUrl) {
      var derived = String(cfg.apiUrl).replace(/\/api\/chat(?:\?.*)?$/, '/api/admin/action');
      if (derived !== String(cfg.apiUrl)) actionUrl = derived;
    }
    if (!actionUrl) actionUrl = root ? root + '/api/admin/action' : '/api/admin/action';
    var out = {
      rootUrl: root,
      assetBase: cfg.assetBase || (root ? root + '/assets/character' : 'assets/character'),
      apiUrl: apiUrl,
      actionUrl: actionUrl,
      greeting: cfg.greeting || GREETING,
      brandTitle: (typeof cfg.brandTitle === 'string' && cfg.brandTitle.trim()) ? cfg.brandTitle.trim() : 'Neko • E-LPG Rayhan',
      brandSubtitle: (typeof cfg.brandSubtitle === 'string' && cfg.brandSubtitle.trim()) ? cfg.brandSubtitle.trim() : 'Asisten Gas 3 kg • Online',
      quickReplies: (Array.isArray(cfg.quickReplies) && cfg.quickReplies.length) ? cfg.quickReplies : QUICK_REPLIES,
      storageKey: cfg.storageKey || STORAGE_KEY,
      autoMount: cfg.autoMount !== false,
      badge: cfg.badge !== false,
      sound: !!cfg.sound
    };
    return out;
  }

  /* =====================================================================
     Template DOM
     ===================================================================== */
  var SVG_SEND = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3.4 20.4 21 12 3.4 3.60001 3.4 10.2 15 12 3.4 13.8 3.4 20.4Z" fill="currentColor"/></svg>';
  var SVG_CHECK = '<svg viewBox="0 0 24 24" width="10" height="10" fill="none" aria-hidden="true"><path d="M5 12.5 10 17.5 19 7.5" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  var ACTION_ADDONS = [
    ['chatbot', 'Chatbot AI lanjutan', '+2 hr'],
    ['whatsapp', 'Integrasi WhatsApp', '+1 hr'],
    ['toko_online', 'Toko online', '+4 hr'],
    ['booking', 'Sistem booking', '+3 hr'],
    ['pembayaran', 'Integrasi pembayaran', '+3 hr'],
    ['seo', 'Optimasi SEO', '+1 hr'],
    ['prioritas', 'Dukungan prioritas', '+Rp 500rb']
  ];
  var ACTION_ADDON_LABELS = {};
  ACTION_ADDONS.forEach(function (a) { ACTION_ADDON_LABELS[a[0]] = a[1]; });
  var ACTION_SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
    '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30'];

  function buildAddonChecksHtml(prefix) {
    var html = '<div class="neko-check-grid">';
    ACTION_ADDONS.forEach(function (a) {
      html += '<label class="neko-check" for="' + prefix + '-addon-' + a[0] + '">' +
        '<input type="checkbox" id="' + prefix + '-addon-' + a[0] + '" name="addon" value="' + a[0] + '">' +
        '<span>' + escapeHtml(a[1]) + ' <small>(' + escapeHtml(a[2]) + ')</small></span></label>';
    });
    html += '</div>';
    return html;
  }

  function buildSlotOptionsHtml() {
    var html = '';
    ACTION_SLOTS.forEach(function (t) { html += '<option value="' + t + '">' + t + ' WIB</option>'; });
    return html;
  }

  function buildPackageOptionsHtml() {
    return '<option value="starter">Starter — Rp 1.500.000 (5 hari)</option>' +
      '<option value="bisnis" selected>Bisnis — Rp 3.500.000 (10 hari)</option>' +
      '<option value="premium">Premium — Rp 7.000.000 (18 hari)</option>';
  }

  function buildComplexityOptionsHtml() {
    return '<option value="standar" selected>Standar (×1)</option>' +
      '<option value="tinggi">Tinggi (+15% biaya, ×1,25 durasi)</option>' +
      '<option value="mendesak">Mendesak/express (+35% biaya, ×0,75 durasi)</option>';
  }

  function buildActionOverlayHtml() {
    return '' +
      '<div class="neko-action-overlay" id="neko-action-overlay" hidden>' +
        '<div class="neko-action-sheet" role="dialog" aria-modal="true" aria-labelledby="neko-action-title">' +
          '<div class="neko-action-head">' +
            '<div>' +
              '<div class="neko-action-eyebrow">Mode Administrasi · gaya LISA</div>' +
              '<div class="neko-action-title" id="neko-action-title">Aksi Cepat</div>' +
            '</div>' +
            '<button type="button" class="neko-icon-btn" id="neko-action-close" aria-label="Tutup panel aksi" title="Tutup">×</button>' +
          '</div>' +
          '<div class="neko-action-tabs" role="tablist" aria-label="Jenis aksi administrasi">' +
            '<button type="button" class="neko-action-tab" role="tab" id="neko-tab-estimasi" data-action-tab="estimasi" aria-selected="false">⏱ Estimasi</button>' +
            '<button type="button" class="neko-action-tab" role="tab" id="neko-tab-pesanan" data-action-tab="pesanan" aria-selected="false">📦 Pesan Jasa</button>' +
            '<button type="button" class="neko-action-tab" role="tab" id="neko-tab-konsultasi" data-action-tab="konsultasi" aria-selected="false">📅 Jadwal</button>' +
            '<button type="button" class="neko-action-tab" role="tab" id="neko-tab-status" data-action-tab="status" aria-selected="false">🔎 Cek Status</button>' +
          '</div>' +
          '<form class="neko-action-form" id="neko-action-form" novalidate>' +

            /* Panel estimasi */
            '<div class="neko-action-panel" data-action-panel="estimasi" role="tabpanel" aria-labelledby="neko-tab-estimasi">' +
              '<div class="neko-form-grid">' +
                '<div class="neko-field"><label for="neko-est-paket">Paket</label><select id="neko-est-paket" name="package">' + buildPackageOptionsHtml() + '</select></div>' +
                '<div class="neko-field"><label for="neko-est-halaman">Jumlah halaman</label><input id="neko-est-halaman" name="pages" type="number" min="1" max="200" inputmode="numeric" value="6"></div>' +
                '<div class="neko-field is-full"><label for="neko-est-kompleksitas">Kompleksitas</label><select id="neko-est-kompleksitas" name="complexity">' + buildComplexityOptionsHtml() + '</select></div>' +
                '<div class="neko-field is-full"><label>Add-on (opsional)</label>' + buildAddonChecksHtml('neko-est') + '</div>' +
              '</div>' +
              '<div class="neko-field-hint">Estimasi memakai hari kerja Senin–Jumat 09.00–17.00 WIB, di luar hari libur nasional, dan memperhitungkan antrean aktif.</div>' +
            '</div>' +

            /* Panel pesanan */
            '<div class="neko-action-panel" data-action-panel="pesanan" role="tabpanel" aria-labelledby="neko-tab-pesanan" hidden>' +
              '<div class="neko-form-grid">' +
                '<div class="neko-field"><label for="neko-ord-nama">Nama pemesan</label><input id="neko-ord-nama" name="name" type="text" maxlength="60" placeholder="mis. Budi Santoso" autocomplete="name"></div>' +
                '<div class="neko-field"><label for="neko-ord-kontak">WhatsApp / email</label><input id="neko-ord-kontak" name="contact" type="text" maxlength="90" placeholder="08xxxxxxxxxx atau email" autocomplete="tel"></div>' +
                '<div class="neko-field"><label for="neko-ord-paket">Paket</label><select id="neko-ord-paket" name="package">' + buildPackageOptionsHtml() + '</select></div>' +
                '<div class="neko-field"><label for="neko-ord-halaman">Jumlah halaman</label><input id="neko-ord-halaman" name="pages" type="number" min="1" max="200" inputmode="numeric" value="6"></div>' +
                '<div class="neko-field is-full"><label for="neko-ord-kompleksitas">Kompleksitas</label><select id="neko-ord-kompleksitas" name="complexity">' + buildComplexityOptionsHtml() + '</select></div>' +
                '<div class="neko-field is-full"><label>Add-on (opsional)</label>' + buildAddonChecksHtml('neko-ord') + '</div>' +
                '<div class="neko-field is-full"><label for="neko-ord-catatan">Catatan (opsional)</label><textarea id="neko-ord-catatan" name="notes" maxlength="300" placeholder="mis. dominan pink, perlu integrasi dengan domain yang sudah ada"></textarea></div>' +
              '</div>' +
            '</div>' +

            /* Panel konsultasi */
            '<div class="neko-action-panel" data-action-panel="konsultasi" role="tabpanel" aria-labelledby="neko-tab-konsultasi" hidden>' +
              '<div class="neko-form-grid">' +
                '<div class="neko-field"><label for="neko-kon-nama">Nama peserta</label><input id="neko-kon-nama" name="name" type="text" maxlength="60" placeholder="mis. Budi Santoso" autocomplete="name"></div>' +
                '<div class="neko-field"><label for="neko-kon-kontak">WhatsApp / email</label><input id="neko-kon-kontak" name="contact" type="text" maxlength="90" placeholder="08xxxxxxxxxx atau email"></div>' +
                '<div class="neko-field"><label for="neko-kon-tanggal">Tanggal (Senin–Jumat)</label><input id="neko-kon-tanggal" name="date" type="date"></div>' +
                '<div class="neko-field"><label for="neko-kon-jam">Jam (WIB)</label><select id="neko-kon-jam" name="time">' + buildSlotOptionsHtml() + '</select></div>' +
                '<div class="neko-field"><label for="neko-kon-kanal">Kanal</label><select id="neko-kon-kanal" name="channel"><option value="WhatsApp">WhatsApp</option><option value="Google Meet">Google Meet</option><option value="Telepon">Telepon</option></select></div>' +
                '<div class="neko-field"><label for="neko-kon-topik">Topik (opsional)</label><input id="neko-kon-topik" name="topic" type="text" maxlength="140" placeholder="mis. toko online"></div>' +
              '</div>' +
              '<div class="neko-field-hint">Konsultasi gratis 30 menit. Slot: 09.00–11.30 dan 13.00–16.30 WIB, Senin–Jumat.</div>' +
            '</div>' +

            /* Panel status */
            '<div class="neko-action-panel" data-action-panel="status" role="tabpanel" aria-labelledby="neko-tab-status" hidden>' +
              '<div class="neko-form-grid">' +
                '<div class="neko-field"><label for="neko-sts-kode">Kode pesanan / konsultasi</label><input id="neko-sts-kode" name="code" type="text" maxlength="30" placeholder="NW-20261218-001 / KS-..."></div>' +
                '<div class="neko-field"><label for="neko-sts-kontak">Atau kontak terdaftar</label><input id="neko-sts-kontak" name="contact" type="text" maxlength="90" placeholder="08xxxxxxxxxx atau email"></div>' +
              '</div>' +
              '<div class="neko-field-hint">Isi salah satu atau keduanya. Kontak harus sama dengan yang dipakai saat memesan/mendaftar.</div>' +
            '</div>' +

            '<div class="neko-form-error" id="neko-action-error" role="alert" hidden></div>' +
            '<button type="submit" class="neko-action-submit" id="neko-action-submit">Hitung Estimasi</button>' +
          '</form>' +
        '</div>' +
      '</div>';
  }

  function buildDom(cfg) {
    var root = document.createElement('div');
    root.className = 'neko-widget';
    root.id = 'neko-widget';
    root.innerHTML =
      /* Launcher */
      '<button type="button" class="neko-launcher" id="neko-launcher" aria-label="Buka chat Neko E-LPG Rayhan" aria-expanded="false" aria-controls="neko-window">' +
        '<span class="neko-launcher-stage" data-neko-slot="launcher"></span>' +
        '<span class="neko-online-dot" aria-hidden="true"></span>' +
        (cfg.badge ? '<span class="neko-badge" id="neko-badge" aria-label="1 pesan baru">1</span>' : '') +
      '</button>' +

      /* Jendela chat */
      '<section class="neko-window" id="neko-window" role="dialog" aria-modal="false" aria-label="Neko — Asisten E-LPG Rayhan" aria-hidden="true">' +
        '<header class="neko-header">' +
          '<div class="neko-header-avatar">' +
            '<span data-neko-slot="header"></span>' +
            '<span class="neko-online-dot" aria-hidden="true"></span>' +
          '</div>' +
          '<div class="neko-header-info">' +
            '<div class="neko-header-title">' + escapeHtml(cfg.brandTitle || 'Neko • E-LPG Rayhan') + ' <span class="neko-verified" aria-label="Terverifikasi">' + SVG_CHECK + '</span></div>' +
            '<div class="neko-header-sub"><span class="neko-sub-dot" aria-hidden="true"></span><span id="neko-header-status">' + escapeHtml(cfg.brandSubtitle || 'Asisten Gas 3 kg • Online') + '</span></div>' +
          '</div>' +
          '<div class="neko-header-actions">' +
            '<button type="button" class="neko-icon-btn" id="neko-minimize" aria-label="Perkecil chat" title="Perkecil">—</button>' +
            '<button type="button" class="neko-icon-btn" id="neko-reset" aria-label="Hapus percakapan" title="Hapus / Reset percakapan">↺</button>' +
          '</div>' +
        '</header>' +

        '<div class="neko-mascot-panel" aria-hidden="false">' +
          '<span class="neko-state-chip" id="neko-state-chip"><span class="neko-chip-dot"></span><span id="neko-state-text">Online</span></span>' +
          '<div class="neko-mascot-deco" aria-hidden="true"><span>✦</span><span>♡</span><span>✧</span><span>♪</span></div>' +
          '<span data-neko-slot="mascot"></span>' +
        '</div>' +

        '<div class="neko-messages" id="neko-messages" role="log" aria-live="polite" aria-relevant="additions text" tabindex="0"></div>' +

        '<div class="neko-quick-wrap" id="neko-quick-wrap">' +
          '<div class="neko-quick-head">' +
            '<span class="neko-quick-label">Tanya cepat soal gas 3 kg</span>' +
            '<button type="button" class="neko-quick-close" id="neko-quick-close" aria-label="Sembunyikan saran cepat">Sembunyikan</button>' +
          '</div>' +
          '<div class="neko-quick-list" id="neko-quick-list"></div>' +
        '</div>' +

        '<footer class="neko-footer">' +
          '<div class="neko-emoji-popover" id="neko-emoji-popover" role="dialog" aria-label="Pilih emoji"></div>' +
          '<div class="neko-input-row">' +
            '<button type="button" class="neko-tool-btn" id="neko-emoji-btn" aria-label="Buka pemilih emoji" aria-expanded="false" aria-controls="neko-emoji-popover" title="Emoji">😊</button>' +
            '<textarea class="neko-input" id="neko-input" rows="1" placeholder="Tanya Neko soal gas 3 kg..." aria-label="Tulis pesan untuk Neko E-LPG Rayhan" maxlength="1000" autocomplete="off"></textarea>' +
            '<button type="button" class="neko-send-btn" id="neko-send" aria-label="Kirim pesan" title="Kirim">' + SVG_SEND + '</button>' +
          '</div>' +
          '<div class="neko-footer-hint">' +
            '<span><span class="neko-hint-keys"><kbd>Enter</kbd> kirim · <kbd>Shift+Enter</kbd> baris baru</span></span>' +
            '<button type="button" class="neko-suggest-btn" id="neko-suggest-btn" aria-expanded="true" aria-controls="neko-quick-wrap">⚡ Saran</button>' +
          '</div>' +
        '</footer>' +
        buildActionOverlayHtml() +
      '</section>';
    return root;
  }

  /* =====================================================================
     Kelas NekoChatWidget
     ===================================================================== */
  function NekoChatWidget(userConfig) {
    if (!(this instanceof NekoChatWidget)) return new NekoChatWidget(userConfig);
    if (global.__nekoChatWidgetInstance) return global.__nekoChatWidgetInstance;

    this.config = resolveConfig(userConfig);
    this.isOpen = false;
    this.isStreaming = false;
    this.messages = [];             // { role: 'user'|'assistant', content, error? }
    this._abort = null;
    this._animators = {};
    this._idleTimer = null;
    this._destroyed = false;
    this._unread = 0;
    this._actionTab = null;
    this._actionSeq = 0;
    this._actionCloseTimer = null;

    this._mount();
    this._bindEvents();
    this._buildEmojiPicker();
    this._restoreHistory();
    this._syncState('idle');
    this._updateBadge();

    global.__nekoChatWidgetInstance = this;
  }

  /* ---------- mount ---------- */
  NekoChatWidget.prototype._mount = function () {
    var cfg = this.config;
    this.root = buildDom(cfg);
    // Jika dijalankan sebelum body siap, tunggu DOMContentLoaded
    if (document.body) {
      document.body.appendChild(this.root);
    } else {
      var rootEl = this.root;
      document.addEventListener('DOMContentLoaded', function () { document.body.appendChild(rootEl); }, { once: true });
    }

    this.el = {
      launcher: this.root.querySelector('#neko-launcher'),
      badge: this.root.querySelector('#neko-badge'),
      win: this.root.querySelector('#neko-window'),
      status: this.root.querySelector('#neko-header-status'),
      minimize: this.root.querySelector('#neko-minimize'),
      reset: this.root.querySelector('#neko-reset'),
      stateText: this.root.querySelector('#neko-state-text'),
      messages: this.root.querySelector('#neko-messages'),
      quickWrap: this.root.querySelector('#neko-quick-wrap'),
      quickList: this.root.querySelector('#neko-quick-list'),
      quickClose: this.root.querySelector('#neko-quick-close'),
      suggestBtn: this.root.querySelector('#neko-suggest-btn'),
      emojiBtn: this.root.querySelector('#neko-emoji-btn'),
      emojiPopover: this.root.querySelector('#neko-emoji-popover'),
      input: this.root.querySelector('#neko-input'),
      send: this.root.querySelector('#neko-send'),
      actionOverlay: this.root.querySelector('#neko-action-overlay'),
      actionTitle: this.root.querySelector('#neko-action-title'),
      actionClose: this.root.querySelector('#neko-action-close'),
      actionForm: this.root.querySelector('#neko-action-form'),
      actionError: this.root.querySelector('#neko-action-error'),
      actionSubmit: this.root.querySelector('#neko-action-submit'),
      actionTabs: Array.prototype.slice.call(this.root.querySelectorAll('[data-action-tab]')),
      actionPanels: Array.prototype.slice.call(this.root.querySelectorAll('[data-action-panel]')),
      form: this.root.querySelector('#neko-action-form')
    };
    this._actionTab = null;
    this._actionCloseTimer = null;

    /* Bangun panggung karakter (launcher, header, maskot) + animator */
    var Animator = global.NekoCharacterAnimator;
    if (Animator && Animator.buildStageElement) {
      var slots = {
        launcher: { mini: true, alt: 'Neko E-LPG Rayhan' },
        header: { mini: true, alt: 'Avatar Neko E-LPG Rayhan' },
        mascot: { mini: false, alt: 'Maskot Neko E-LPG Rayhan' }
      };
      var self = this;
      Object.keys(slots).forEach(function (key) {
        var host = self.root.querySelector('[data-neko-slot="' + key + '"]');
        if (!host) return;
        var stage = Animator.buildStageElement(cfg.assetBase, {
          className: slots[key].mini ? 'neko-avatar-mini' : 'neko-mascot-main',
          alt: slots[key].alt
        });
        host.appendChild(stage);
        self._animators[key] = new Animator(stage, {
          maxOffset: 4,
          autoStart: true
        });
        // launcher & header cukup satu kedutan/kedip saja agar tidak berisik
        if (slots[key].mini) {
          var a = self._animators[key];
          a.options.earTwitchMinDelay = 6000;
          a.options.earTwitchMaxDelay = 11000;
        }
      });
    } else {
      console.warn('NekoChatWidget: NekoCharacterAnimator belum dimuat.');
    }

    /* Quick reply chips */
    var self = this;
    var list = this.el.quickList;
    var quickReplies = Array.isArray(this.config.quickReplies) && this.config.quickReplies.length
      ? this.config.quickReplies
      : QUICK_REPLIES;
    quickReplies.forEach(function (item) {
      var conf = typeof item === 'string' ? { label: item, text: item } : item;
      if (!conf || !conf.label) return;
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'neko-chip';
      chip.textContent = conf.label;
      if (conf.action) chip.setAttribute('data-action', conf.action);
      chip.addEventListener('click', function () {
        if (conf.action) self._openAction(conf.action);
        else self.sendMessage(conf.text || conf.label);
      });
      list.appendChild(chip);
    });
  };

  /* ---------- emoji picker ---------- */
  NekoChatWidget.prototype._buildEmojiPicker = function () {
    var self = this;
    var pop = this.el.emojiPopover;
    EMOJIS.forEach(function (emoji) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = emoji;
      b.setAttribute('aria-label', 'Sisipkan emoji ' + emoji);
      b.addEventListener('click', function () { self._insertEmoji(emoji); });
      pop.appendChild(b);
    });
  };

  NekoChatWidget.prototype._insertEmoji = function (emoji) {
    var input = this.el.input;
    var start = typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
    var end = typeof input.selectionEnd === 'number' ? input.selectionEnd : input.value.length;
    var value = input.value;
    input.value = value.slice(0, start) + emoji + value.slice(end);
    var pos = start + emoji.length;
    input.focus();
    try { input.setSelectionRange(pos, pos); } catch (e) { /* ignore */ }
    this._autoResize();
    this._onInput();
  };

  NekoChatWidget.prototype._toggleEmoji = function (force) {
    var open = typeof force === 'boolean' ? force : !this.el.emojiPopover.classList.contains('is-open');
    this.el.emojiPopover.classList.toggle('is-open', open);
    this.el.emojiBtn.classList.toggle('is-active', open);
    this.el.emojiBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
  };

  /* ---------- event binding ---------- */
  NekoChatWidget.prototype._bindEvents = function () {
    var self = this;
    var el = this.el;

    el.launcher.addEventListener('click', function () { self.open(); });
    el.minimize.addEventListener('click', function () { self.close(); });
    el.reset.addEventListener('click', function () { self.reset(); });
    el.quickClose.addEventListener('click', function () { self._setQuickRepliesVisible(false); });
    el.suggestBtn.addEventListener('click', function () {
      var visible = el.quickWrap.classList.contains('is-hidden');
      self._setQuickRepliesVisible(visible);
    });

    el.emojiBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      self._toggleEmoji();
    });

    el.send.addEventListener('click', function () { self._submit(); });

    /* Panel aksi administrasi (LISA-style) */
    el.actionClose.addEventListener('click', function () { self._closeAction(); });
    el.actionOverlay.addEventListener('click', function (e) {
      if (e.target === el.actionOverlay) self._closeAction();
    });
    el.actionTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        self._setActionTab(tab.getAttribute('data-action-tab'));
      });
    });
    el.actionForm.addEventListener('submit', function (e) {
      e.preventDefault();
      self._submitActionForm();
    });

    el.input.addEventListener('input', function () {
      self._autoResize();
      self._onInput();
    });
    el.input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        self._submit();
      }
    });
    el.input.addEventListener('focus', function () {
      if (self.isStreaming) return;
      self._syncState('listening');
      clearTimeout(self._idleTimer);
      self._idleTimer = setTimeout(function () {
        if (!self.isStreaming) self._syncState('idle');
      }, 2000);
    });
    el.input.addEventListener('blur', function () {
      clearTimeout(self._idleTimer);
      if (!self.isStreaming) self._syncState('idle');
    });

    /* Tutup emoji picker saat klik di luar / Esc */
    document.addEventListener('click', function (e) {
      if (!el.emojiPopover.classList.contains('is-open')) return;
      if (e.target === el.emojiBtn || el.emojiPopover.contains(e.target) || el.emojiBtn.contains(e.target)) return;
      self._toggleEmoji(false);
    });
    this._onDocKeydown = function (e) {
      if (e.key === 'Escape') {
        if (el.actionOverlay && !el.actionOverlay.hidden) {
          self._closeAction();
        } else if (el.emojiPopover.classList.contains('is-open')) {
          self._toggleEmoji(false);
        } else if (self.isOpen) {
          self.close();
        }
      }
    };
    document.addEventListener('keydown', this._onDocKeydown);

    /* Toggle via shortcut? tidak wajib; fokus tetap di textarea saat buka */
    this._onWinFocus = function () {
      if (self.isOpen && !self.isStreaming) self._focusInput();
    };
  };

  NekoChatWidget.prototype._focusInput = function () {
    var input = this.el.input;
    setTimeout(function () {
      try { input.focus({ preventScroll: true }); } catch (e) { input.focus(); }
    }, 180);
  };

  /* ---------- panel aksi administrasi (LISA-style) ---------- */
  NekoChatWidget.prototype._wibTodayKey = function (offsetDays) {
    var wib = new Date(Date.now() + 7 * 60 * 60 * 1000 + (offsetDays || 0) * 86400000);
    return wib.getUTCFullYear() + '-' + String(wib.getUTCMonth() + 1).padStart(2, '0') + '-' + String(wib.getUTCDate()).padStart(2, '0');
  };

  NekoChatWidget.prototype._nextWorkingDateKey = function () {
    var key = this._wibTodayKey(0);
    for (var i = 0; i < 7; i += 1) {
      var parts = key.split('-').map(Number);
      var dow = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])).getUTCDay();
      if (dow >= 1 && dow <= 5) return key;
      key = this._wibTodayKey(i + 1);
    }
    return key;
  };

  NekoChatWidget.prototype._showActionError = function (message) {
    var el = this.el.actionError;
    if (!el) return;
    if (message) {
      el.textContent = message;
      el.hidden = false;
    } else {
      el.textContent = '';
      el.hidden = true;
    }
  };

  NekoChatWidget.prototype._setActionTab = function (tab) {
    if (!ACTION_TAB_META[tab]) return;
    this._actionTab = tab;
    var meta = ACTION_TAB_META[tab];
    this.el.actionTitle.textContent = meta.title;
    this.el.actionSubmit.textContent = meta.submit;
    this.el.actionSubmit.disabled = false;
    this.el.actionTabs.forEach(function (t) {
      var active = t.getAttribute('data-action-tab') === tab;
      t.classList.toggle('is-active', active);
      t.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    this.el.actionPanels.forEach(function (p) {
      p.hidden = p.getAttribute('data-action-panel') !== tab;
    });
    this._showActionError('');
    var self = this;
    if (this.el.actionOverlay && !this.el.actionOverlay.hidden) {
      setTimeout(function () {
        var panel = self.el.actionForm.querySelector('[data-action-panel="' + tab + '"]:not([hidden])');
        var first = panel && panel.querySelector('input:not([type="checkbox"]), select, textarea');
        if (first) { try { first.focus({ preventScroll: true }); } catch (e) { first.focus(); } }
      }, 60);
    }
  };

  NekoChatWidget.prototype._openAction = function (tab) {
    if (!this.isOpen) this.open();
    if (this.isStreaming) return;
    if (!ACTION_TAB_META[tab]) tab = 'estimasi';
    this._toggleEmoji(false);
    var overlay = this.el.actionOverlay;
    clearTimeout(this._actionCloseTimer);
    /* tanggal minimum & default konsultasi = hari kerja terdekat */
    var dateInput = this.root.querySelector('#neko-kon-tanggal');
    if (dateInput) {
      var min = this._wibTodayKey(0);
      dateInput.min = min;
      if (!dateInput.value || dateInput.value < min) dateInput.value = this._nextWorkingDateKey();
    }
    overlay.hidden = false;
    this._setActionTab(tab);
    var self = this;
    /* paksa reflow agar transisi slide-up berjalan */
    void overlay.offsetWidth;
    requestAnimationFrame(function () { overlay.classList.add('is-open'); });
    return this;
  };

  NekoChatWidget.prototype._closeAction = function (skipFocus) {
    var overlay = this.el.actionOverlay;
    if (!overlay || overlay.hidden) return;
    clearTimeout(this._actionCloseTimer);
    overlay.classList.remove('is-open');
    this._actionCloseTimer = setTimeout(function () { overlay.hidden = true; }, 190);
    this._actionTab = null;
    this._showActionError('');
    if (!skipFocus && this.isOpen && !this.isStreaming) this._focusInput();
  };

  NekoChatWidget.prototype._activeActionPanel = function () {
    if (!this._actionTab) return null;
    return this.el.actionForm.querySelector('[data-action-panel="' + this._actionTab + '"]');
  };

  NekoChatWidget.prototype._selectedAddons = function (panel) {
    var out = [];
    if (!panel) return out;
    Array.prototype.forEach.call(panel.querySelectorAll('input[name="addon"]:checked'), function (cb) {
      out.push(cb.value);
    });
    return out;
  };

  NekoChatWidget.prototype._optionLabel = function (select) {
    if (!select || select.selectedIndex < 0) return '';
    return String(select.options[select.selectedIndex].textContent || '').split('—')[0].split('(')[0].trim();
  };

  NekoChatWidget.prototype._collectActionPayload = function () {
    var tab = this._actionTab;
    var panel = this._activeActionPanel();
    if (!tab || !panel) return { error: 'Pilih jenis aksi terlebih dahulu.' };
    var q = function (id) { return panel.querySelector('#' + id); };
    var val = function (id) { var el = q(id); return el ? String(el.value || '').trim() : ''; };

    if (tab === 'estimasi') {
      var estPkgSel = q('neko-est-paket');
      var estCompSel = q('neko-est-kompleksitas');
      var estPagesRaw = val('neko-est-halaman');
      var estPages = Number(estPagesRaw);
      if (!estPagesRaw || !isFinite(estPages) || Math.floor(estPages) !== estPages || estPages < 1 || estPages > 200) {
        return { error: 'Jumlah halaman harus berupa angka bulat 1–200.' };
      }
      var estAddons = this._selectedAddons(panel);
      return {
        apiAction: 'estimasi',
        payload: {
          package: val('neko-est-paket'),
          pages: estPages,
          complexity: val('neko-est-kompleksitas'),
          addons: estAddons
        },
        summary: 'Hitung estimasi paket ' + this._optionLabel(estPkgSel) + ', ' + estPages + ' halaman' +
          (estAddons.length ? ', add-on: ' + estAddons.map(function (k) { return ACTION_ADDON_LABELS[k] || k; }).join(', ') : '') +
          ' (kompleksitas ' + this._optionLabel(estCompSel).toLowerCase() + ')'
      };
    }

    if (tab === 'pesanan') {
      var ordName = val('neko-ord-nama');
      var ordContact = val('neko-ord-kontak');
      if (!ordName) return { error: 'Nama pemesan wajib diisi.' };
      if (!ordContact) return { error: 'Kontak WhatsApp atau email wajib diisi.' };
      var ordPkgSel = q('neko-ord-paket');
      var ordPagesRaw = val('neko-ord-halaman');
      var ordPages = ordPagesRaw ? Number(ordPagesRaw) : null;
      if (ordPagesRaw && (!isFinite(ordPages) || Math.floor(ordPages) !== ordPages || ordPages < 1 || ordPages > 200)) {
        return { error: 'Jumlah halaman harus berupa angka bulat 1–200.' };
      }
      return {
        apiAction: 'buat_pesanan',
        payload: {
          name: ordName,
          contact: ordContact,
          package: val('neko-ord-paket'),
          pages: ordPages == null ? '' : ordPages,
          complexity: val('neko-ord-kompleksitas'),
          addons: this._selectedAddons(panel),
          notes: val('neko-ord-catatan')
        },
        summary: 'Buat pesanan paket ' + this._optionLabel(ordPkgSel) + ' a.n. ' + ordName
      };
    }

    if (tab === 'konsultasi') {
      var konName = val('neko-kon-nama');
      var konContact = val('neko-kon-kontak');
      var konDate = val('neko-kon-tanggal');
      var konTime = val('neko-kon-jam');
      if (!konName) return { error: 'Nama peserta wajib diisi.' };
      if (!konContact) return { error: 'Kontak WhatsApp atau email wajib diisi.' };
      if (!konDate) return { error: 'Tanggal konsultasi wajib dipilih.' };
      if (!konTime) return { error: 'Jam konsultasi wajib dipilih.' };
      return {
        apiAction: 'jadwal_konsultasi',
        payload: {
          name: konName,
          contact: konContact,
          date: konDate,
          time: konTime,
          topic: val('neko-kon-topik'),
          channel: val('neko-kon-kanal')
        },
        summary: 'Jadwalkan konsultasi tanggal ' + konDate + ' jam ' + konTime + ' WIB'
      };
    }

    if (tab === 'status') {
      var stsCode = val('neko-sts-kode').toUpperCase();
      var stsContact = val('neko-sts-kontak');
      if (!stsCode && !stsContact) return { error: 'Isi kode pesanan/konsultasi atau kontak terdaftar.' };
      return {
        apiAction: 'status_pesanan',
        payload: { code: stsCode, contact: stsContact },
        summary: 'Cek status ' + (stsCode || 'pesanan untuk kontak saya')
      };
    }

    return { error: 'Aksi tidak dikenal.' };
  };

  NekoChatWidget.prototype._submitActionForm = function () {
    if (this.isStreaming) {
      this._showActionError('Tunggu balasan sebelumnya selesai ya.');
      return;
    }
    var collected = this._collectActionPayload();
    if (collected.error) {
      this._showActionError(collected.error);
      return;
    }
    this._closeAction(true);
    this._runAction(collected.apiAction, collected.payload, collected.summary);
  };

  NekoChatWidget.prototype._runAction = function (action, payload, summary) {
    var self = this;
    if (this.isStreaming || this._destroyed) return Promise.resolve();
    this._actionSeq = (this._actionSeq || 0) + 1;
    var seq = this._actionSeq;
    clearTimeout(this._idleTimer);
    this._setQuickRepliesVisible(false);
    this._toggleEmoji(false);

    /* 1. Tampilkan ringkasan aksi sebagai pesan pengguna */
    this.messages.push({ role: 'user', content: summary });
    this._appendMessage('user', summary);
    this._saveHistory();

    /* 2. State berpikir + indikator mengetik */
    this.isStreaming = true;
    this._setSendDisabled(true);
    this._syncState('thinking');
    this._showTyping();

    var endpoint = this.config.actionUrl;
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ action: action, payload: payload })
    }).then(function (response) {
      return response.text().then(function (bodyText) {
        var data = null;
        try { data = JSON.parse(bodyText); } catch (e) { data = null; }
        if (!response.ok) {
          var msg = data && data.error ? String(data.error) : '';
          var err = new Error(msg || ('HTTP ' + response.status));
          err.status = response.status;
          err.serverMessage = msg;
          throw err;
        }
        if (!data || typeof data.reply !== 'string') {
          var bad = new Error('Respons aksi tidak dikenali.');
          bad.code = 'BAD_ACTION_RESPONSE';
          throw bad;
        }
        return data;
      });
    }).then(function (json) {
      if (seq !== self._actionSeq || self._destroyed) return json;
      self._removeTyping();
      self.messages.push({ role: 'assistant', content: json.reply });
      self._saveHistory();
      self._appendMessage('assistant', json.reply, { error: !json.ok });
      self._scrollToBottom(true);
      self.isStreaming = false;
      self._setSendDisabled(false);
      self._syncState('speaking');
      clearTimeout(self._idleTimer);
      self._idleTimer = setTimeout(function () {
        if (self.isStreaming || self._destroyed) return;
        self._syncState(self.el.input === document.activeElement ? 'listening' : 'idle');
        if (self.el.input !== document.activeElement) self._syncState('idle');
      }, 900);
      return json;
    }).catch(function (err) {
      if (seq !== self._actionSeq || self._destroyed) return;
      var friendly = '';
      if (err && err.code === 'BAD_ACTION_RESPONSE') {
        friendly = FRIENDLY_GENERIC;
      } else if (err && err.status === 429) {
        friendly = 'Terlalu banyak aksi dalam waktu singkat. Tunggu sekitar 1 menit lalu coba lagi ya 😊';
      } else if (err && err.status === 400) {
        friendly = friendlyFromServer(err.serverMessage || '') || 'Permintaan aksi tidak valid. Coba lagi ya 🙏';
      } else if (err && err.status) {
        friendly = friendlyFromServer(err.serverMessage || '') || FRIENDLY_ACTION_ERROR;
      } else {
        friendly = FRIENDLY_ACTION_ERROR;
      }
      self._removeTyping();
      self._appendErrorMessage(friendly);
      self._finishStream();
    });
  };

  /* ---------- buka / tutup / reset ---------- */
  NekoChatWidget.prototype.open = function () {
    if (this.isOpen) return this;
    this.isOpen = true;
    this.root.classList.add('is-open');
    this.el.win.setAttribute('aria-hidden', 'false');
    this.el.launcher.setAttribute('aria-expanded', 'true');
    this._setUnread(0);
    if (this.el.badge) this.el.badge.hidden = true;
    this.el.launcher.classList.remove('has-unread');
    this._scrollToBottom(true);
    this._focusInput();
    return this;
  };

  NekoChatWidget.prototype.close = function () {
    if (!this.isOpen) return this;
    this.isOpen = false;
    this.root.classList.remove('is-open');
    this.el.win.setAttribute('aria-hidden', 'true');
    this.el.launcher.setAttribute('aria-expanded', 'false');
    this._closeAction(true);
    this._toggleEmoji(false);
    this._syncState('idle');
    return this;
  };

  NekoChatWidget.prototype.toggle = function () {
    return this.isOpen ? this.close() : this.open();
  };

  NekoChatWidget.prototype.reset = function () {
    /* Batalkan streaming yang berjalan & aksi yang masih menunggu respons */
    this._actionSeq = (this._actionSeq || 0) + 1;
    this._closeAction(true);
    if (this._abort) {
      try { this._abort.abort(); } catch (e) { /* ignore */ }
      this._abort = null;
    }
    this.isStreaming = false;
    this._removeTyping();
    this._streamBubble = null;
    this._streamRaw = '';
    this.messages = [];
    try { sessionStorage.removeItem(this.config.storageKey); } catch (e) { /* ignore */ }

    /* Bersihkan tampilan pesan, lalu tampilkan sapaan awal */
    this.el.messages.innerHTML = '';
    this._appendGreeting();
    this._setQuickRepliesVisible(true);
    this._syncState('idle');
    this.el.input.value = '';
    this._autoResize();
    this._setSendDisabled(false);
    this._toggleEmoji(false);
    this._updateSuggestButton();
    this._focusInput();
    return this;
  };

  /* ---------- quick replies ---------- */
  NekoChatWidget.prototype._setQuickRepliesVisible = function (visible) {
    this.el.quickWrap.classList.toggle('is-hidden', !visible);
    this._updateSuggestButton();
  };

  NekoChatWidget.prototype._updateSuggestButton = function () {
    var visible = !this.el.quickWrap.classList.contains('is-hidden');
    this.el.suggestBtn.setAttribute('aria-expanded', visible ? 'true' : 'false');
  };

  /* ---------- state animasi ---------- */
  NekoChatWidget.prototype._syncState = function (state) {
    this._state = state;
    var map = { idle: 'idle', listening: 'listening', thinking: 'thinking', speaking: 'speaking' };
    var s = map[state] || 'idle';
    var animators = this._animators;
    Object.keys(animators).forEach(function (k) {
      try { animators[k].setState(s); } catch (e) { /* ignore */ }
    });
    if (this.el.stateText) this.el.stateText.textContent = STATE_LABEL[s] || 'Online';
    if (this.el.status) {
      var baseLabel = (this.config && this.config.brandSubtitle) || 'Asisten Gas 3 kg • Online';
      var sub = s === 'idle' ? baseLabel :
        s === 'listening' ? 'Asisten Gas 3 kg • Mendengarkan…' :
        s === 'thinking' ? 'Asisten Gas 3 kg • Berpikir…' : 'Asisten Gas 3 kg • Menjawab…';
      this.el.status.textContent = sub;
    }
  };

  NekoChatWidget.prototype._onInput = function () {
    if (this.isStreaming) return;
    clearTimeout(this._idleTimer);
    if (this.el.input.value.trim().length > 0) {
      this._syncState('listening');
    }
    var self = this;
    this._idleTimer = setTimeout(function () {
      if (!self.isStreaming) self._syncState('idle');
    }, 2000);
  };

  NekoChatWidget.prototype._autoResize = function () {
    var ta = this.el.input;
    ta.style.height = 'auto';
    var next = Math.min(ta.scrollHeight, 96);
    ta.style.height = Math.max(next, 22) + 'px';
  };

  NekoChatWidget.prototype._setSendDisabled = function (disabled) {
    this.el.send.disabled = !!disabled;
  };

  /* ---------- riwayat & penyimpanan ---------- */
  NekoChatWidget.prototype._loadStored = function () {
    try {
      var raw = sessionStorage.getItem(this.config.storageKey);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (m) {
        return m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim();
      }).map(function (m) { return { role: m.role, content: m.content }; });
    } catch (e) {
      return [];
    }
  };

  NekoChatWidget.prototype._saveHistory = function () {
    try {
      var data = this.messages.filter(function (m) { return !m.error; }).map(function (m) {
        return { role: m.role, content: m.content };
      });
      sessionStorage.setItem(this.config.storageKey, JSON.stringify(data));
    } catch (e) { /* storage penuh / diblokir: abaikan */ }
  };

  NekoChatWidget.prototype._restoreHistory = function () {
    var stored = this._loadStored();
    var self = this;
    if (!stored.length) {
      this._appendGreeting();
      return;
    }
    stored.forEach(function (m) {
      self.messages.push({ role: m.role, content: m.content });
      self._appendMessage(m.role, m.content, { animate: false });
    });
    var hasUser = stored.some(function (m) { return m.role === 'user'; });
    this._setQuickRepliesVisible(!hasUser);
    this._updateSuggestButton();
    this._scrollToBottom(true);
  };

  NekoChatWidget.prototype._appendGreeting = function () {
    this.messages.push({ role: 'assistant', content: this.config.greeting });
    this._appendMessage('assistant', this.config.greeting, { animate: true });
  };

  /* ---------- render pesan ---------- */
  NekoChatWidget.prototype._botAvatarHtml = function () {
    /* Avatar bot kecil memakai gambar layer base_body + telinga via CSS sederhana */
    var base = this.config.assetBase.replace(/\/+$/, '');
    return '<span class="neko-msg-avatar" aria-hidden="true">' +
      '<img src="' + escapeHtml(base) + '/base_body.png" alt="" draggable="false" />' +
      '</span>';
  };

  NekoChatWidget.prototype._appendMessage = function (role, content, opts) {
    opts = opts || {};
    var row = document.createElement('div');
    row.className = 'neko-msg ' + (role === 'user' ? 'user' : 'bot');
    if (opts.error) row.classList.add('is-error-row');
    var html = '';
    if (role !== 'user') html += this._botAvatarHtml();
    html += '<div class="neko-bubble' + (opts.error ? ' is-error' : '') + '">' + renderMarkdown(content) + '</div>';
    row.innerHTML = html;
    if (opts.animate === false) row.style.animation = 'none';
    this.el.messages.appendChild(row);
    if (!opts.noScroll) this._scrollToBottom();
    return row.querySelector('.neko-bubble');
  };

  NekoChatWidget.prototype._isNearBottom = function () {
    var box = this.el.messages;
    return box.scrollHeight - box.scrollTop - box.clientHeight < 90;
  };

  NekoChatWidget.prototype._scrollToBottom = function (force) {
    var box = this.el.messages;
    if (force || this._isNearBottom()) {
      box.scrollTop = box.scrollHeight;
    }
  };

  /* ---------- indikator mengetik ---------- */
  NekoChatWidget.prototype._showTyping = function () {
    this._removeTyping();
    var row = document.createElement('div');
    row.className = 'neko-msg bot neko-typing-row';
    row.id = 'neko-typing-row';
    row.innerHTML = this._botAvatarHtml() +
      '<div class="neko-typing" role="status" aria-label="Neko E-LPG sedang mengetik"><span></span><span></span><span></span></div>';
    this.el.messages.appendChild(row);
    this._typingRow = row;
    this._scrollToBottom(true);
  };

  NekoChatWidget.prototype._removeTyping = function () {
    if (this._typingRow && this._typingRow.parentNode) this._typingRow.parentNode.removeChild(this._typingRow);
    this._typingRow = null;
    var leftover = this.el.messages.querySelector('#neko-typing-row');
    if (leftover && leftover.parentNode) leftover.parentNode.removeChild(leftover);
  };

  /* ---------- badge / unread ---------- */
  NekoChatWidget.prototype._setUnread = function (n) {
    this._unread = Math.max(0, n);
    this._updateBadge();
  };

  NekoChatWidget.prototype._updateBadge = function () {
    if (!this.el.badge) return;
    var show = this._unread > 0 && !this.isOpen;
    this.el.badge.hidden = !show;
    this.el.badge.textContent = this._unread > 9 ? '9+' : String(this._unread);
    this.el.launcher.classList.toggle('has-unread', show);
  };

  /* ---------- kirim pesan & streaming SSE ---------- */
  NekoChatWidget.prototype._submit = function () {
    var text = this.el.input.value.trim();
    if (!text || this.isStreaming) return;
    this.el.input.value = '';
    this._autoResize();
    this.sendMessage(text);
  };

  NekoChatWidget.prototype.sendMessage = function (rawText) {
    var text = String(rawText == null ? '' : rawText).trim();
    if (!text || this.isStreaming || this._destroyed) return Promise.resolve();
    if (text.length > 1000) text = text.slice(0, 1000);

    var self = this;
    this._closeAction(true);
    clearTimeout(this._idleTimer);
    this._setQuickRepliesVisible(false);
    this._toggleEmoji(false);

    /* 1. Tampilkan pesan pengguna */
    this.messages.push({ role: 'user', content: text });
    this._appendMessage('user', text);
    this._saveHistory();

    /* 2. State thinking + indikator mengetik */
    this.isStreaming = true;
    this._setSendDisabled(true);
    this._syncState('thinking');
    this._showTyping();

    /* 3. Susun payload: maks. 12 pesan terakhir (6 giliran) */
    var turns = this.messages.filter(function (m) { return !m.error; }).slice(-MAX_HISTORY_TURNS).map(function (m) {
      return { role: m.role === 'assistant' ? 'assistant' : 'user', content: m.content };
    });

    /* 4. Streaming fetch + SSE */
    this._abort = (typeof AbortController !== 'undefined') ? new AbortController() : null;
    var streamState = { bubble: null, raw: '', started: false, finished: false, gotAny: false };

    function finishError(message) {
      if (streamState.finished) return;
      streamState.finished = true;
      self._removeTyping();
      if (streamState.bubble) {
        /* sudah ada sebagian jawaban: tampilkan potongan yang ada + tandai terputus */
        if (!streamState.raw.trim()) {
          streamState.bubble.parentNode.parentNode.removeChild(streamState.bubble.parentNode);
          self._appendErrorMessage(message);
        } else {
          streamState.bubble.classList.remove('is-streaming');
          self._appendErrorMessage(message, true);
        }
      } else {
        self._appendErrorMessage(message);
      }
      self._finishStream();
    }

    function handleChunk(chunkText) {
      if (!streamState.started) {
        streamState.started = true;
        self._removeTyping();
        self._syncState('speaking');
      }
      streamState.raw += chunkText;
      if (!streamState.bubble) {
        var row = document.createElement('div');
        row.className = 'neko-msg bot';
        row.innerHTML = self._botAvatarHtml() + '<div class="neko-bubble is-streaming"></div>';
        self.el.messages.appendChild(row);
        streamState.bubble = row.querySelector('.neko-bubble');
      }
      streamState.bubble.innerHTML = renderMarkdown(streamState.raw);
      self._scrollToBottom();
    }

    function handleDone() {
      if (streamState.finished) return;
      streamState.finished = true;
      self._removeTyping();
      var finalText = streamState.raw.trim();
      if (!finalText) {
        if (streamState.bubble && streamState.bubble.parentNode) {
          streamState.bubble.parentNode.parentNode.removeChild(streamState.bubble.parentNode);
        }
        self._appendErrorMessage('Maaf, Neko belum mendapat jawaban. Coba kirim ulang pertanyaanmu ya 🙏');
      } else {
        if (streamState.bubble) {
          streamState.bubble.classList.remove('is-streaming');
          streamState.bubble.innerHTML = renderMarkdown(streamState.raw);
        }
        self.messages.push({ role: 'assistant', content: streamState.raw });
        self._saveHistory();
        self._scrollToBottom();
      }
      self._finishStream();
    }

    var headers = { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' };
    return fetch(this.config.apiUrl, {
      method: 'POST',
      headers: headers,
      body: JSON.stringify({ messages: turns }),
      signal: this._abort ? this._abort.signal : undefined
    }).then(function (response) {
      if (!response.ok) {
        return response.text().then(function (bodyText) {
          var msg = '';
          try {
            var json = JSON.parse(bodyText);
            if (json && json.error) msg = String(json.error);
          } catch (e) { /* bukan JSON */ }
          var err = new Error(msg || ('HTTP ' + response.status));
          err.status = response.status;
          err.serverMessage = msg;
          throw err;
        });
      }
      var ctype = (response.headers.get('content-type') || '').toLowerCase();
      if (!response.body || typeof response.body.getReader !== 'function' || ctype.indexOf('text/event-stream') === -1) {
        /* Fallback non-streaming (mis. server mengembalikan JSON { reply }) */
        return response.text().then(function (full) {
          if (ctype.indexOf('application/json') !== -1) {
            var data = JSON.parse(full);
            if (data && data.error) throw new Error(String(data.error));
            if (data && typeof data.reply === 'string') {
              handleChunk(data.reply);
              handleDone();
              return;
            }
          }
          throw new Error('Format respons tidak dikenali.');
        });
      }
      var reader = response.body.getReader();
      var decoder = new TextDecoder('utf-8');
      var buffer = '';
      var streamError = null;

      function processEvent(block) {
        var lines = block.split('\n');
        var dataLines = [];
        lines.forEach(function (line) {
          line = line.replace(/\r$/, '');
          if (line.indexOf('data:') === 0) dataLines.push(line.slice(5).replace(/^ /, ''));
        });
        if (!dataLines.length) return;
        var payload = dataLines.join('\n').trim();
        if (!payload) return;
        if (payload === '[DONE]') { handleDone(); return; }
        try {
          var obj = JSON.parse(payload);
          if (obj && typeof obj.error === 'string') {
            streamError = obj.error;
            return;
          }
          if (obj && typeof obj.chunk === 'string') handleChunk(obj.chunk);
        } catch (e) {
          /* abaikan event yang rusak */
        }
      }

      function pump() {
        return reader.read().then(function (res) {
          if (res.done) {
            if (buffer.trim()) {
              var rest = buffer;
              buffer = '';
              rest.split(/\n\n+/).forEach(processEvent);
            }
            if (streamError) {
              finishError(friendlyFromServer(streamError));
            } else if (streamState.bubble && !streamState.finished) {
              handleDone();
            } else if (!streamState.finished) {
              finishError('Maaf, koneksi terputus sebelum jawaban selesai diterima. Coba lagi ya 🙏');
            }
            return;
          }
          buffer += decoder.decode(res.value, { stream: true }).replace(/\r\n/g, '\n');
          var sep;
          while ((sep = buffer.indexOf('\n\n')) !== -1) {
            var block = buffer.slice(0, sep);
            buffer = buffer.slice(sep + 2);
            processEvent(block);
          }
          return pump();
        });
      }
      return pump();
    }).catch(function (err) {
      if (err && err.name === 'AbortError') {
        /* Dibatalkan karena reset: bersihkan tanpa pesan error */
        self._removeTyping();
        if (streamState.bubble && streamState.bubble.parentNode) {
          streamState.bubble.parentNode.parentNode.removeChild(streamState.bubble.parentNode);
        }
        self._finishStream();
        return;
      }
      if (streamState.finished) return;
      var friendly = '';
      if (err && err.status) {
        if (err.status === 429) {
          friendly = 'Terlalu banyak pesan dalam waktu singkat. Tunggu sebentar lalu coba lagi ya 😊';
        } else if (err.status === 503 || err.status === 500) {
          friendly = friendlyFromServer(err.serverMessage || '');
        } else if (err.status === 400) {
          friendly = friendlyFromServer(err.serverMessage || 'Pesan tidak valid.');
        } else {
          friendly = friendlyFromServer(err.serverMessage || '') || FRIENDLY_ERROR;
        }
      } else {
        /* Gagal jaringan / server tidak dapat dihubungi: selalu tampilkan pesan ramah,
           jangan bocorkan teks error teknis browser seperti "Failed to fetch". */
        friendly = FRIENDLY_ERROR;
      }
      finishError(friendly);
    });
  };

  function friendlyFromServer(message) {
    var m = String(message || '');
    var low = m.toLowerCase();
    if (!m) return '';
    if (low.indexOf('api key') !== -1 || low.indexOf('api_key') !== -1 || low.indexOf('gagal terhubung ke layanan ai') !== -1) {
      return FRIENDLY_CONFIG_ERROR;
    }
    if (low.indexOf('terlalu banyak') !== -1) return m;
    if (low.indexOf('tidak valid') !== -1) return 'Maaf, pesan tidak valid. ' + m;
    /* pesan error dari server yang ramah pengguna boleh ditampilkan */
    if (/^[\x20-\x7E\u00A0-\uFFFF]+$/.test(m) && m.length < 220) return m;
    return '';
  }

  NekoChatWidget.prototype._appendErrorMessage = function (message, isContinuation) {
    this._appendMessage('assistant', message, { error: true, noScroll: false });
    this._scrollToBottom(true);
  };

  NekoChatWidget.prototype._finishStream = function () {
    this.isStreaming = false;
    this._abort = null;
    this._streamBubble = null;
    this._setSendDisabled(false);
    if (!this._destroyed) {
      this._syncState(this.el.input === document.activeElement ? 'listening' : 'idle');
      if (this.el.input !== document.activeElement) this._syncState('idle');
    }
    clearTimeout(this._idleTimer);
    var self = this;
    this._idleTimer = setTimeout(function () {
      if (!self.isStreaming) self._syncState('idle');
    }, 2000);
  };

  /* ---------- destroy ---------- */
  NekoChatWidget.prototype.destroy = function () {
    this._destroyed = true;
    if (this._abort) { try { this._abort.abort(); } catch (e) {} }
    document.removeEventListener('keydown', this._onDocKeydown);
    clearTimeout(this._idleTimer);
    clearTimeout(this._actionCloseTimer);
    this._actionSeq = (this._actionSeq || 0) + 1;
    Object.keys(this._animators).forEach(function (k) { try { this._animators[k].destroy(); } catch (e) {} }, this);
    if (this.root && this.root.parentNode) this.root.parentNode.removeChild(this.root);
    if (global.__nekoChatWidgetInstance === this) global.__nekoChatWidgetInstance = null;
  };

  /* ---------- ekspor & auto-mount ---------- */
  NekoChatWidget.renderMarkdown = renderMarkdown;
  NekoChatWidget.STORAGE_KEY = STORAGE_KEY;
  NekoChatWidget.GREETING = GREETING;
  NekoChatWidget.QUICK_REPLIES = QUICK_REPLIES.slice();
  global.NekoChatWidget = NekoChatWidget;

  function autoMount() {
    var cfg = global.NekoChatbotConfig || {};
    if (cfg.autoMount === false) return;
    if (global.document.querySelector && !cfg.allowMultiple && global.__nekoChatWidgetInstance) return;
    var instance = new NekoChatWidget(cfg);
    global.nekoChat = instance;
  }

  if (global.document) {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', autoMount, { once: true });
    } else {
      autoMount();
    }
  }
})(typeof window !== 'undefined' ? window : this);
