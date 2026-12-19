/**
 * Uji unit mesin administrasi & prediksi estimasi waktu Neko Assistant.
 * Jalankan: node test-admin-engine.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const engine = require('./admin-engine');

const NOW = new Date('2026-12-18T03:00:00Z'); // Jumat, 18 Des 2026, 10:00 WIB
let passed = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ok  - ' + name);
  } catch (err) {
    failures.push({ name, err });
    console.error('  FAIL - ' + name + '\n        ' + (err && err.message));
  }
}

function freshStore(label) {
  const file = path.join(os.tmpdir(), `neko-admin-test-${label}-${process.pid}-${Date.now()}.json`);
  try { fs.unlinkSync(file); } catch (e) { /* belum ada */ }
  return file;
}

function cleanup(file) {
  [file, file + '.tmp'].forEach((f) => { try { fs.unlinkSync(f); } catch (e) { /* ignore */ } });
}

const files = [];
function makeStore(label) {
  const file = freshStore(label);
  files.push(file);
  return file;
}

console.log('\n[1] Tanggal, hari kerja & antrean');
test('hari kerja: mulai Jumat, 5 hari kerja selesai Kamis berikutnya', () => {
  const s = engine.computeSchedule(5, 0, NOW, new Set());
  assert.strictEqual(engine.todayKey(NOW), '2026-12-18');
  assert.strictEqual(s.start, '2026-12-18');
  assert.strictEqual(s.finish, '2026-12-24');
});
test('setelah jam 17.00 WIB mulai di hari kerja berikutnya', () => {
  const s = engine.computeSchedule(5, 0, new Date('2026-12-18T10:30:00Z'), new Set()); // 17:30 WIB
  assert.strictEqual(s.start, '2026-12-21');
  assert.strictEqual(s.finish, '2026-12-25');
});
test('permintaan di akhir pekan mulai Senin', () => {
  const s = engine.computeSchedule(5, 0, new Date('2026-12-19T03:00:00Z'), new Set()); // Sabtu
  assert.strictEqual(s.start, '2026-12-21');
  assert.strictEqual(s.finish, '2026-12-25');
});
test('antrean 2 hari menggeser mulai & selesai', () => {
  const s = engine.computeSchedule(5, 2, NOW, new Set());
  assert.strictEqual(s.start, '2026-12-22');
  assert.strictEqual(s.finish, '2026-12-28');
});
test('hari libur dari NEKO_HOLIDAYS dilewati', () => {
  const prev = process.env.NEKO_HOLIDAYS;
  process.env.NEKO_HOLIDAYS = '2026-12-25';
  try {
    const s = engine.computeSchedule(5, 0, new Date('2026-12-19T03:00:00Z'), new Set(['2026-12-25']));
    assert.strictEqual(s.start, '2026-12-21');
    assert.strictEqual(s.finish, '2026-12-28');
  } finally {
    if (prev == null) delete process.env.NEKO_HOLIDAYS; else process.env.NEKO_HOLIDAYS = prev;
  }
});

console.log('\n[2] Estimasi biaya & waktu');
test('buildEstimate: paket default Starter', () => {
  const est = engine.buildEstimate({}, engine.emptyStore(), NOW);
  assert.strictEqual(est.ok, true);
  assert.strictEqual(est.package, 'starter');
  assert.strictEqual(est.cost.total, 1500000);
  assert.strictEqual(est.duration.projectDays, 5);
});
test('buildEstimate: Bisnis 8 halaman + chatbot', () => {
  const est = engine.buildEstimate({ package: 'bisnis', pages: 8, addons: ['chatbot'] }, engine.emptyStore(), NOW);
  assert.strictEqual(est.ok, true);
  assert.strictEqual(est.extraPages, 2);
  assert.strictEqual(est.cost.extraPages, 300000);
  assert.strictEqual(est.cost.total, 4550000);
  assert.strictEqual(est.duration.projectDays, 13);
  assert.strictEqual(est.dates.finish, '2027-01-05');
});
test('buildEstimate: kompleksitas mendesak menaikkan biaya, mempercepat durasi', () => {
  const est = engine.buildEstimate({ package: 'bisnis', addons: 'seo', complexity: 'mendesak' }, engine.emptyStore(), NOW);
  assert.strictEqual(est.ok, true);
  assert.strictEqual(est.cost.total, 5400000); // (3.5jt + 500rb) * 1.35
  assert.strictEqual(est.duration.projectDays, 9); // ceil((10+1) * 0.75)
});
test('buildEstimate: kompleksitas tinggi', () => {
  const est = engine.buildEstimate({ package: 'premium', complexity: 'tinggi' }, engine.emptyStore(), NOW);
  assert.strictEqual(est.ok, true);
  assert.strictEqual(est.cost.total, 8050000); // 7jt * 1.15
  assert.strictEqual(est.duration.projectDays, 23); // ceil(18 * 1.25)
});
test('buildEstimate: halaman tambahan Starter & validasi batas', () => {
  const est = engine.buildEstimate({ package: 'starter', pages: 3 }, engine.emptyStore(), NOW);
  assert.strictEqual(est.cost.total, 1800000);
  assert.strictEqual(est.duration.projectDays, 6);
  assert.strictEqual(engine.buildEstimate({ pages: 0 }, engine.emptyStore(), NOW).ok, false);
  assert.strictEqual(engine.buildEstimate({ pages: 201 }, engine.emptyStore(), NOW).ok, false);
  assert.strictEqual(engine.buildEstimate({ addons: ['tidak-ada'] }, engine.emptyStore(), NOW).ok, false);
});
test('buildEstimate: antrean aktif menambah delay (maks 10 hari)', () => {
  const store = engine.emptyStore();
  store.orders.push({ status: 'antre', remainingDays: 13 }, { status: 'dikerjakan', remainingDays: 7 }, { status: 'dibatalkan', remainingDays: 99 });
  const est = engine.buildEstimate({ package: 'starter' }, store, NOW);
  assert.strictEqual(est.queue.activeOrders, 2);
  assert.strictEqual(est.queue.delayDays, 4); // ceil(20/5)
  assert.strictEqual(est.duration.totalWorkDays, 9);
  const big = engine.emptyStore();
  for (let i = 0; i < 20; i += 1) big.orders.push({ status: 'antre', remainingDays: 10 });
  assert.strictEqual(engine.buildEstimate({}, big, NOW).queue.delayDays, 10);
});
test('formatEstimateReply: memuat total, tanggal, dan catatan', () => {
  const est = engine.buildEstimate({ package: 'bisnis', pages: 8, addons: ['chatbot'] }, engine.emptyStore(), NOW);
  const text = engine.formatEstimateReply(est);
  assert.ok(text.includes('Rp 4.550.000'));
  assert.ok(text.includes('13 hari kerja'));
  assert.ok(text.includes('Selasa, 5 Januari 2027'));
  assert.ok(text.includes('belum termasuk hari libur nasional'));
});

console.log('\n[3] Pesanan: buat, cek, batalkan, privasi');
test('parser membuat pesanan lengkap & menyimpan ke store', () => {
  const file = makeStore('order');
  const res = engine.tryHandleText('Buat pesanan paket Bisnis a.n. Budi Santoso, WA 0812-3456-7890 8 halaman + chatbot, catatan: dominan pink', { storePath: file, now: NOW });
  assert.ok(res);
  assert.strictEqual(res.action, 'buat_pesanan');
  assert.strictEqual(res.ok, true);
  assert.ok(res.reply.includes('NW-20261218-001'));
  assert.ok(res.reply.includes('Rp 4.550.000'));
  assert.ok(res.reply.includes('Selasa, 5 Januari 2027'));
  assert.ok(!res.reply.includes('081234567890'), 'kontak lengkap tidak boleh tampil di balasan');
  assert.ok(res.reply.includes('+62 812-****-7890'));
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.strictEqual(raw.orders.length, 1);
  assert.strictEqual(raw.orders[0].contact.key, '+6281234567890');
  assert.strictEqual(raw.orders[0].estimate.totalCost, 4550000);
  assert.strictEqual(raw.orders[0].estimate.finishDate, '2027-01-05');
});
test('pesanan kedua mendapat kode urut & antrean dihitung dari pesanan aktif', () => {
  const file = makeStore('order2');
  const r1 = engine.tryHandleText('Buat pesanan paket Bisnis a.n. Budi Santoso, WA 081234567890, 8 halaman + chatbot', { storePath: file, now: NOW });
  assert.strictEqual(r1.ok, true);
  const r2 = engine.tryHandleText('Buat pesanan paket Starter a.n. Sari, WA 081298765432, 1 halaman', { storePath: file, now: NOW });
  assert.strictEqual(r2.ok, true);
  assert.ok(r2.reply.includes('NW-20261218-002'));
  assert.strictEqual(r2.data.order.startDate, '2026-12-23');
  assert.strictEqual(r2.data.order.finishDate, '2026-12-29');
  assert.strictEqual(r2.data.order.totalWorkDays, 8); // 5 hari + antrean 3 hari
});
test('pesanan tanpa data lengkap memberi panduan, bukan eksekusi', () => {
  const file = makeStore('order-incomplete');
  const res = engine.tryHandleText('Buat pesanan paket Bisnis', { storePath: file, now: NOW });
  assert.ok(res);
  assert.strictEqual(res.ok, false);
  assert.ok(res.reply.includes('nama pemesan'));
  assert.ok(res.reply.includes('kontak'));
  assert.strictEqual(fs.existsSync(file), false, 'store tidak boleh dibuat saat validasi gagal');
});
test('nomor telepon tidak menelan angka halaman setelah spasi', () => {
  const p = engine.detectTextAction('Buat pesanan paket Bisnis a.n. Budi, WA 081234567890 8 halaman', NOW).payload;
  assert.strictEqual(engine.normalizeContact(p.contact).key, '+6281234567890');
  assert.strictEqual(p.pages, '8');
});
test('cek status dengan kode, dan privasi kontak salah', () => {
  const file = makeStore('status');
  engine.tryHandleText('Buat pesanan paket Bisnis a.n. Budi Santoso, WA 081234567890', { storePath: file, now: NOW });
  const ok = engine.tryHandleText('Cek status NW-20261218-001', { storePath: file, now: NOW });
  assert.strictEqual(ok.ok, true);
  assert.ok(ok.reply.includes('Budi Santoso'));
  assert.ok(ok.reply.includes('Antre (15%)'));
  assert.ok(ok.reply.includes('Diperbarui: 18 Desember 2026'));
  const wrong = engine.tryHandleText('Cek status NW-20261218-001, WA 081200000000', { storePath: file, now: NOW });
  assert.strictEqual(wrong.ok, false);
  assert.ok(!wrong.reply.includes('Budi Santoso'));
  const other = engine.tryHandleText('Cek status pesanan saya, WA 081211112222', { storePath: file, now: NOW });
  assert.strictEqual(other.ok, false);
  assert.ok(!other.reply.includes('Budi Santoso'));
});
test('cek status via kontak sendiri (tanpa kode) hanya mengembalikan miliknya', () => {
  const file = makeStore('status-contact');
  engine.executeAction('buat_pesanan', { name: 'Budi Santoso', contact: '081234567890', package: 'bisnis' }, { storePath: file, now: NOW });
  engine.executeAction('buat_pesanan', { name: 'Sari Dewi', contact: '081298765432', package: 'starter' }, { storePath: file, now: NOW });
  const res = engine.executeAction('status_pesanan', { contact: '+62 812-3456-7890' }, { storePath: file, now: NOW });
  assert.strictEqual(res.ok, true);
  assert.ok(res.reply.includes('Budi Santoso'));
  assert.ok(!res.reply.includes('Sari Dewi'));
});
test('batalkan pesanan butuh kode + kontak yang cocok', () => {
  const file = makeStore('cancel');
  engine.executeAction('buat_pesanan', { name: 'Budi Santoso', contact: '081234567890', package: 'bisnis' }, { storePath: file, now: NOW });
  const fail = engine.tryHandleText('Batalkan pesanan NW-20261218-001, WA 081200000000', { storePath: file, now: NOW });
  assert.strictEqual(fail.ok, false);
  assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).orders[0].status, 'antre');
  const ok = engine.tryHandleText('Batalkan pesanan NW-20261218-001, WA 081234567890', { storePath: file, now: NOW });
  assert.strictEqual(ok.ok, true);
  assert.ok(ok.reply.includes('berhasil dibatalkan'));
  const again = engine.tryHandleText('Batalkan pesanan NW-20261218-001, WA 081234567890', { storePath: file, now: NOW });
  assert.strictEqual(again.ok, true);
  assert.strictEqual(again.data.alreadyCanceled, true);
  const status = engine.tryHandleText('Cek status NW-20261218-001', { storePath: file, now: NOW });
  assert.ok(status.reply.includes('Dibatalkan (0%)'));
});
test('pesanan yang sudah selesai tidak bisa dibatalkan', () => {
  const file = makeStore('cancel-done');
  engine.executeAction('buat_pesanan', { name: 'Budi', contact: '081234567890', package: 'starter' }, { storePath: file, now: NOW });
  const store = JSON.parse(fs.readFileSync(file, 'utf8'));
  store.orders[0].status = 'selesai';
  fs.writeFileSync(file, JSON.stringify(store));
  const res = engine.executeAction('batal_pesanan', { code: 'NW-20261218-001', contact: '081234567890' }, { storePath: file, now: NOW });
  assert.strictEqual(res.ok, false);
});

console.log('\n[4] Konsultasi');
test('jadwal konsultasi valid (Senin 14.30) & kode KS', () => {
  const file = makeStore('consult');
  const res = engine.tryHandleText('Jadwalkan konsultasi a.n. Sari Dewi, WA 0812-3456-7890, Senin jam 14.30, topik: toko online', { storePath: file, now: NOW });
  assert.ok(res);
  assert.strictEqual(res.action, 'jadwal_konsultasi');
  assert.strictEqual(res.ok, true, res.error);
  assert.ok(res.reply.includes('KS-20261218-001'));
  assert.ok(res.reply.includes('Senin, 21 Desember 2026'));
  assert.ok(res.reply.includes('14:30–15:00 WIB'));
  assert.ok(res.reply.includes('Topik:** toko online'));
  assert.strictEqual(res.data.consultation.channel, 'WhatsApp');
});
test('slot yang sama untuk kontak yang sama idempoten (tidak dobel)', () => {
  const file = makeStore('consult-dup');
  const payload = { name: 'Sari', contact: '081234567890', date: '2026-12-21', time: '14:30', topic: 'website' };
  const r1 = engine.executeAction('jadwal_konsultasi', payload, { storePath: file, now: NOW });
  const r2 = engine.executeAction('jadwal_konsultasi', payload, { storePath: file, now: NOW });
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.data.alreadyBooked, true);
  assert.strictEqual(r2.data.consultation.code, r1.data.consultation.code);
  assert.strictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).consultations.length, 1);
});
test('slot terisi oleh orang lain ditolak + saran slot terdekat', () => {
  const file = makeStore('consult-busy');
  engine.executeAction('jadwal_konsultasi', { name: 'Sari', contact: '081234567890', date: '2026-12-21', time: '14:30' }, { storePath: file, now: NOW });
  const res = engine.executeAction('jadwal_konsultasi', { name: 'Budi', contact: '081298765432', date: '2026-12-21', time: '14:30' }, { storePath: file, now: NOW });
  assert.strictEqual(res.ok, false);
  assert.ok(res.error.includes('sudah terisi'));
  assert.ok(res.error.includes('15:00 WIB'));
  assert.ok(Array.isArray(res.suggestions) && res.suggestions[0].time === '15:00');
});
test('akhir pekan, jam di luar slot, dan waktu lewat ditolak', () => {
  const file = makeStore('consult-invalid');
  const weekend = engine.tryHandleText('Jadwalkan konsultasi a.n. Budi, WA 081234567890, besok jam 10:00', { storePath: file, now: NOW });
  assert.strictEqual(weekend.ok, false);
  assert.ok(weekend.error.includes('Sabtu'));
  assert.ok(weekend.error.includes('Senin, 21 Desember 2026'));
  const lunch = engine.executeAction('jadwal_konsultasi', { name: 'Budi', contact: '081234567890', date: '2026-12-21', time: '12:00' }, { storePath: file, now: NOW });
  assert.strictEqual(lunch.ok, false);
  const past = engine.executeAction('jadwal_konsultasi', { name: 'Budi', contact: '081234567890', date: '2026-12-18', time: '09:00' }, { storePath: file, now: NOW });
  assert.strictEqual(past.ok, false);
  assert.ok(past.error.includes('sudah lewat'));
  const missing = engine.executeAction('jadwal_konsultasi', { name: 'Budi' }, { storePath: file, now: NOW });
  assert.strictEqual(missing.ok, false);
  assert.ok(missing.reply.includes('kontak'));
  assert.ok(missing.reply.includes('tanggal'));
  assert.ok(missing.reply.includes('jam'));
});
test('kanal default Google Meet untuk kontak email & cek status KS', () => {
  const file = makeStore('consult-email');
  const res = engine.executeAction('jadwal_konsultasi', { name: 'Budi', contact: 'budi@example.com', date: '2026-12-22', time: '10:00' }, { storePath: file, now: NOW });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.data.consultation.channel, 'Google Meet');
  assert.ok(res.data.consultation.contactMasked.includes('@example.com'));
  const status = engine.tryHandleText('Cek status konsultasi KS-20261218-001', { storePath: file, now: NOW });
  assert.strictEqual(status.ok, true);
  assert.ok(status.reply.includes('Terjadwal'));
});

console.log('\n[5] Ringkasan admin & parser');
test('ringkasan admin hanya agregat tanpa nama/kontak', () => {
  const file = makeStore('summary');
  engine.executeAction('buat_pesanan', { name: 'Budi Santoso', contact: '081234567890', package: 'bisnis' }, { storePath: file, now: NOW });
  engine.executeAction('buat_pesanan', { name: 'Sari Dewi', contact: '081298765432', package: 'starter' }, { storePath: file, now: NOW });
  engine.executeAction('jadwal_konsultasi', { name: 'Budi Santoso', contact: '081234567890', date: '2026-12-21', time: '10:00' }, { storePath: file, now: NOW });
  const res = engine.tryHandleText('Ringkasan admin', { storePath: file, now: NOW });
  assert.strictEqual(res.action, 'ringkasan_admin');
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.data.totalOrders, 2);
  assert.strictEqual(res.data.activeOrders, 2);
  assert.strictEqual(res.data.upcomingConsultations, 1);
  assert.strictEqual(res.data.totalConsultations, 1);
  assert.ok(res.reply.includes('Ringkasan Administrasi'));
  assert.ok(!res.reply.includes('Budi'));
  assert.ok(!res.reply.includes('Sari'));
  assert.ok(!res.reply.includes('0812'));
  assert.ok(!res.reply.includes('62812'));
});
test('"berapa pesanan saya" bukan ringkasan admin', () => {
  assert.strictEqual(engine.detectTextAction('Berapa pesanan saya?', NOW), null);
});
test('parser tidak salah menangkap pertanyaan umum', () => {
  assert.strictEqual(engine.detectTextAction('Apa itu chatbot AI?', NOW), null);
  assert.strictEqual(engine.detectTextAction('Halo Neko, apa kabar?', NOW), null);
  assert.strictEqual(engine.detectTextAction('Bagaimana cara embed widget?', NOW), null);
  assert.strictEqual(engine.detectTextAction('Apa itu konsultasi layanan?', NOW), null);
});
test('parser estimasi tanpa paket memakai default + catatan asumsi', () => {
  const file = makeStore('estimate-parser');
  const res = engine.tryHandleText('Berapa lama pembuatan website 4 halaman?', { storePath: file, now: NOW });
  assert.ok(res);
  assert.strictEqual(res.action, 'estimasi');
  assert.strictEqual(res.ok, true);
  assert.ok(res.reply.includes('paket Starter sebagai contoh'));
  assert.ok(res.reply.includes('3 halaman tambahan') || res.reply.includes('(3 tambahan)'));
});
test('parser estimasi paket Bisnis 8 halaman + chatbot', () => {
  const file = makeStore('estimate-parser2');
  const res = engine.tryHandleText('Hitung estimasi paket Bisnis 8 halaman + chatbot', { storePath: file, now: NOW });
  assert.strictEqual(res.action, 'estimasi');
  assert.ok(res.reply.includes('Rp 4.550.000'));
  assert.ok(res.reply.includes('13 hari kerja'));
});
test('parser "cek status" tanpa argumen memberi panduan', () => {
  const res = engine.tryHandleText('cek status', { storePath: makeStore('bare-status'), now: NOW });
  assert.ok(res);
  assert.strictEqual(res.action, 'status_pesanan');
  assert.strictEqual(res.ok, false);
  assert.ok(res.reply.includes('Cek Status'));
});
test('aksi tidak dikenal via executeAction ditolak aman', () => {
  const res = engine.executeAction('drop_database', {}, { storePath: makeStore('unknown'), now: NOW });
  assert.strictEqual(res.ok, false);
  assert.ok(res.reply.includes('Aksi tidak dikenal'));
});

files.forEach(cleanup);
console.log(`\nHasil: ${passed} lolos, ${failures.length} gagal.`);
if (failures.length) {
  failures.forEach((f) => console.error('\n- ' + f.name + '\n  ' + (f.err && f.err.stack)));
  process.exit(1);
}
