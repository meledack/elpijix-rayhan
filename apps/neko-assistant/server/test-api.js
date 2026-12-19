/**
 * Uji integrasi API Neko Assistant (server Express) tanpa memanggil Gemini.
 * Menjalankan server sementara di port acak dengan NEKO_STORE_PATH sementara,
 * lalu menguji /api/health, /api/admin/action, /api/chat (SSE aksi + validasi),
 * CORS, 404, dan rate limit.
 *
 * Jalankan: node test-api.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const net = require('net');
const { spawn } = require('child_process');

const SERVER_DIR = __dirname;
const STORE_PATH = path.join(os.tmpdir(), `neko-api-test-store-${process.pid}-${Date.now()}.json`);

let passed = 0;
const failures = [];

function cleanupFiles() {
  [STORE_PATH, STORE_PATH + '.tmp'].forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* abaikan */ } });
}

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log('  ok  - ' + name);
  } catch (err) {
    failures.push({ name, err });
    console.error('  FAIL - ' + name + '\n        ' + (err && err.message));
  }
}

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const port = srv.address().port;
      srv.close(() => resolve(port));
    });
  });
}

function startServer(port) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['index.js'], {
      cwd: SERVER_DIR,
      env: Object.assign({}, process.env, {
        PORT: String(port),
        HOST: '127.0.0.1',
        NEKO_STORE_PATH: STORE_PATH,
        NEKO_ADMIN_ENGINE: 'on',
        ELPG_META_URL: 'off',
        GEMINI_API_KEY: ''
      }),
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true
    });
    let logs = '';
    child.stdout.on('data', (d) => { logs += String(d); });
    child.stderr.on('data', (d) => { logs += String(d); });
    let settled = false;
    child.on('exit', (code) => {
      if (!settled) {
        settled = true;
        reject(new Error(`Server berhenti lebih awal (kode ${code}).\n${logs}`));
      }
    });
    const deadline = Date.now() + 12000;
    (async function poll() {
      while (Date.now() < deadline) {
        try {
          const res = await fetch(`http://127.0.0.1:${port}/api/health`);
          if (res.ok) {
            if (!settled) { settled = true; resolve({ child, logs: () => logs }); }
            return;
          }
        } catch (e) { /* server belum siap */ }
        await new Promise((r) => setTimeout(r, 180));
      }
      if (!settled) {
        settled = true;
        try { child.kill(); } catch (e) { /* abaikan */ }
        reject(new Error(`Server tidak merespons dalam batas waktu.\n${logs}`));
      }
    })();
  });
}

function parseSse(text) {
  const events = [];
  let done = false;
  String(text).split(/\r?\n\r?\n/).forEach((block) => {
    const line = block.split(/\r?\n/).find((l) => l.startsWith('data: '));
    if (!line) return;
    const data = line.slice(6).trim();
    if (data === '[DONE]') { done = true; return; }
    try { events.push(JSON.parse(data)); } catch (e) { events.push({ __raw: data }); }
  });
  return { events, done };
}

(async function main() {
  cleanupFiles();
  const port = await getFreePort();
  const base = `http://127.0.0.1:${port}`;
  let server;
  try {
    server = await startServer(port);
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }

  const postJson = async (urlPath, body, raw) => {
    const res = await fetch(base + urlPath, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: raw != null ? raw : JSON.stringify(body)
    });
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (e) { json = null; }
    return { status: res.status, headers: res.headers, text, json };
  };
  const action = (name, payload) => postJson('/api/admin/action', { action: name, payload: payload || {} });

  console.log('\n[1] Health, konfigurasi & keamanan');
  await test('GET /api/health melaporkan mesin aksi & tanpa membocorkan key', async () => {
    const res = await fetch(base + '/api/health');
    assert.strictEqual(res.status, 200);
    const text = await res.text();
    const body = JSON.parse(text);
    assert.strictEqual(body.ok, true);
    assert.strictEqual(body.aiConfigured, false);
    assert.strictEqual(body.knowledgeBaseLoaded, true);
    assert.strictEqual(body.etaEngine, 'neko-admin-engine-v1');
    assert.deepStrictEqual(body.actions, ['estimasi', 'buat_pesanan', 'status_pesanan', 'batal_pesanan', 'jadwal_konsultasi', 'ringkasan_admin']);
    assert.ok(!/api[_-]?key/i.test(text.replace(/knowledgeBaseLoaded|aiConfigured/g, '')));
  });

  console.log('\n[2] REST /api/admin/action');
  await test('buat_pesanan membuat kode NW & menyimpan ke store', async () => {
    const r = await action('buat_pesanan', {
      name: 'Budi Santoso', contact: '081234567890', package: 'bisnis', pages: 8,
      addons: ['chatbot'], notes: 'dominan pink'
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, true);
    assert.ok(/^NW-\d{8}-\d{3}$/.test(r.json.data.order.code));
    assert.strictEqual(r.json.data.order.totalCost, 4550000);
    assert.ok(r.json.reply.includes(r.json.data.order.code));
    assert.ok(!r.json.reply.includes('081234567890'), 'nomor lengkap tidak boleh tampil');
    assert.ok(r.json.reply.includes('+62 812-****-7890'));
    const raw = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
    assert.strictEqual(raw.orders.length, 1);
    assert.strictEqual(raw.orders[0].contact.key, '+6281234567890');
  });
  await test('buat_pesanan tanpa nama memberi panduan & tidak menyimpan', async () => {
    const before = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders.length;
    const r = await action('buat_pesanan', { contact: '081234567890', package: 'starter' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, false);
    assert.ok(/nama/i.test(r.json.reply));
    assert.strictEqual(JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders.length, before);
  });
  await test('estimasi mengembalikan total & tanggal selesai konsisten', async () => {
    const r = await action('estimasi', { package: 'bisnis', pages: 8, addons: ['chatbot'] });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, true);
    assert.strictEqual(r.json.data.cost.total, 4550000);
    assert.strictEqual(r.json.data.duration.projectDays, 13);
    assert.ok(r.json.reply.includes('Rp 4.550.000'));
    assert.ok(r.json.reply.includes('13 hari kerja'));
  });
  await test('status_pesanan dengan kode: kontak dimasking, bukan nomor lengkap', async () => {
    const orderCode = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders[0].code;
    const r = await action('status_pesanan', { code: orderCode.toLowerCase() });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, true);
    assert.ok(r.json.reply.includes('Budi Santoso'));
    assert.ok(r.json.reply.includes('Antre (15%)'));
    assert.ok(!r.json.reply.includes('081234567890'));
    assert.ok(r.json.reply.includes('Diperbarui:'));
  });
  await test('status_pesanan dengan kontak salah tidak membocorkan data', async () => {
    const r = await action('status_pesanan', { contact: '081200000000' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, false);
    assert.ok(!r.json.reply.includes('Budi Santoso'));
  });
  await test('jadwal_konsultasi: valid, idempoten, dan tolak slot terisi', async () => {
    const payload = { name: 'Sari Dewi', contact: 'sari@example.com', date: '2026-12-21', time: '14:30', topic: 'toko online', channel: 'Google Meet' };
    // Bila tes dijalankan setelah 2026-12-21, slot dianggap lewat; penolakan tetap harus terstruktur.
    const r = await action('jadwal_konsultasi', payload);
    assert.strictEqual(r.status, 200);
    if (r.json.ok) {
      assert.ok(/^KS-\d{8}-\d{3}$/.test(r.json.data.consultation.code));
      assert.ok(r.json.reply.includes('14:30–15:00 WIB'));
      const again = await action('jadwal_konsultasi', payload);
      assert.strictEqual(again.json.ok, true);
      assert.strictEqual(again.json.data.alreadyBooked, true);
      assert.strictEqual(again.json.data.consultation.code, r.json.data.consultation.code);
      const busy = await action('jadwal_konsultasi', { name: 'Budi', contact: '081298765432', date: '2026-12-21', time: '14:30' });
      assert.strictEqual(busy.json.ok, false);
      assert.ok(/sudah terisi/i.test(busy.json.error));
      assert.ok(/Slot terdekat yang masih tersedia/i.test(busy.json.error));
    } else {
      // Bila jam sistem sudah melewati slot uji, pastikan penolakan tetap terstruktur.
      assert.ok(/lewat|lalu|tidak valid|libur|akhir pekan/i.test(r.json.error || r.json.reply || ''));
    }
  });
  await test('jadwal_konsultasi menolak akhir pekan & jam di luar slot', async () => {
    const weekendDate = '2026-12-19'; // Sabtu
    const r1 = await action('jadwal_konsultasi', { name: 'Budi', contact: '081234567890', date: weekendDate, time: '10:00' });
    assert.strictEqual(r1.status, 200);
    assert.strictEqual(r1.json.ok, false);
    const r2 = await action('jadwal_konsultasi', { name: 'Budi', contact: '081234567890', date: '2026-12-22', time: '12:00' });
    assert.strictEqual(r2.json.ok, false);
  });
  await test('batal_pesanan butuh kontak yang cocok, lalu berhasil', async () => {
    const orderCode = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders[0].code;
    const wrong = await action('batal_pesanan', { code: orderCode, contact: '081200000000' });
    assert.strictEqual(wrong.status, 200);
    assert.strictEqual(wrong.json.ok, false);
    assert.strictEqual(JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders[0].status, 'antre');
    const ok = await action('batal_pesanan', { code: orderCode, contact: '081234567890' });
    assert.strictEqual(ok.json.ok, true);
    assert.strictEqual(JSON.parse(fs.readFileSync(STORE_PATH, 'utf8')).orders[0].status, 'dibatalkan');
  });
  await test('ringkasan_admin hanya agregat tanpa nama/kontak', async () => {
    const r = await action('ringkasan_admin', {});
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.json.ok, true);
    assert.ok(r.json.reply.includes('Ringkasan Administrasi'));
    assert.ok(!r.json.reply.includes('Budi'));
    assert.ok(!r.json.reply.includes('Sari'));
    assert.ok(!r.json.reply.includes('0812'));
  });
  await test('aksi tidak dikenal / payload bukan objek -> 400 JSON', async () => {
    const r1 = await action('drop_database', {});
    assert.strictEqual(r1.status, 400);
    assert.ok(/tidak dikenal/i.test(r1.json.error));
    assert.ok(Array.isArray(r1.json.actions));
    const r2 = await postJson('/api/admin/action', { action: 'estimasi', payload: [1, 2] });
    assert.strictEqual(r2.status, 400);
    assert.ok(/payload/i.test(r2.json.error));
    const r3 = await postJson('/api/admin/action', null, '{tidak valid');
    assert.strictEqual(r3.status, 400);
    assert.ok(r3.json && typeof r3.json.error === 'string');
  });

  console.log('\n[3] POST /api/chat (SSE aksi deterministik & validasi)');
  await test('perintah aksi di chat dialirkan SSE tanpa Gemini', async () => {
    const res = await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Ringkasan admin' }] })
    });
    assert.strictEqual(res.status, 200);
    assert.ok((res.headers.get('content-type') || '').includes('text/event-stream'));
    const { events, done } = parseSse(await res.text());
    assert.strictEqual(done, true);
    assert.ok(events[0] && events[0].action && events[0].action.type === 'ringkasan_admin');
    const text = events.map((e) => e.chunk || '').join('');
    assert.ok(text.includes('Ringkasan Administrasi'));
    assert.ok(!text.includes('Budi'));
    assert.ok(!text.includes('0812'));
  });
  await test('perintah estimasi di chat dialirkan SSE dengan angka benar', async () => {
    const res = await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Hitung estimasi paket Bisnis 8 halaman + chatbot' }] })
    });
    assert.strictEqual(res.status, 200);
    const { events, done } = parseSse(await res.text());
    assert.strictEqual(done, true);
    assert.strictEqual(events[0].action.type, 'estimasi');
    const text = events.map((e) => e.chunk || '').join('');
    assert.ok(text.includes('Rp 4.550.000'));
  });
  await test('pesan biasa tanpa API key -> 503 JSON ramah (bukan SSE)', async () => {
    const res = await fetch(base + '/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: [{ role: 'user', content: 'Apa itu chatbot AI?' }] })
    });
    assert.strictEqual(res.status, 503);
    const body = await res.json();
    assert.ok(body.error && /belum dikonfigurasi/i.test(body.error));
  });
  await test('validasi payload /api/chat -> 400 JSON', async () => {
    const r1 = await postJson('/api/chat', { messages: [] });
    assert.strictEqual(r1.status, 400);
    const r2 = await postJson('/api/chat', { messages: [{ role: 'system', content: 'x' }] });
    assert.strictEqual(r2.status, 400);
    const r3 = await postJson('/api/chat', { messages: [{ role: 'user', content: 'x'.repeat(1001) }] });
    assert.strictEqual(r3.status, 400);
    const r4 = await postJson('/api/chat', null, '{rusak');
    assert.strictEqual(r4.status, 400);
    assert.ok(r4.json && typeof r4.json.error === 'string');
  });

  console.log('\n[4] CORS, 404, dan rate limit');
  await test('preflight CORS /api/admin/action diizinkan', async () => {
    const res = await fetch(base + '/api/admin/action', {
      method: 'OPTIONS',
      headers: { Origin: 'http://127.0.0.1:5181', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'content-type' }
    });
    assert.ok(res.status === 204 || res.status === 200);
    assert.strictEqual(res.headers.get('access-control-allow-origin'), '*');
    assert.ok((res.headers.get('access-control-allow-methods') || '').includes('POST'));
  });
  await test('rute API tidak dikenal -> 404 JSON', async () => {
    const res = await fetch(base + '/api/tidak-ada');
    assert.strictEqual(res.status, 404);
    const body = await res.json();
    assert.ok(/tidak ditemukan/i.test(body.error));
  });
  await test('rate limit /api/admin/action (30/menit) -> 429 JSON', async () => {
    let got429 = false;
    let last = null;
    for (let i = 0; i < 30; i += 1) {
      const res = await fetch(base + '/api/admin/action', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'estimasi', payload: { package: 'starter' } })
      });
      last = res;
      if (res.status === 429) {
        got429 = true;
        assert.ok(res.headers.get('ratelimit-limit'));
        const body = await res.json();
        assert.ok(/terlalu banyak aksi/i.test(body.error));
        break;
      }
    }
    assert.ok(got429, `tidak pernah mendapat 429 (status terakhir ${last && last.status})`);
  });

  console.log('\n[5] Pembersihan');
  await test('store sementara berisi data uji & dibersihkan', async () => {
    assert.ok(fs.existsSync(STORE_PATH));
    cleanupFiles();
    assert.strictEqual(fs.existsSync(STORE_PATH), false);
  });

  try { server.child.kill(); } catch (e) { /* abaikan */ }
  cleanupFiles();

  console.log(`\nHasil: ${passed} lolos, ${failures.length} gagal.`);
  if (failures.length) {
    failures.forEach((f) => console.error('\n- ' + f.name + '\n  ' + (f.err && f.err.stack)));
    process.exit(1);
  }
  process.exit(0);
})().catch((err) => {
  console.error(err);
  cleanupFiles();
  process.exit(1);
});
