import { motion } from "framer-motion";
import { ArrowRight, CheckCircle2, Flame, Gauge, LockKeyhole, PackageCheck, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { LandingShowcase } from "../components/landing/LpgCylinder";
import { LpgEmblem } from "../components/splash/SplashScreen";
import { LiquidFlameTypography } from "../components/landing/LiquidFlameTypography";
import { LisaAvatar } from "../components/lisa/LisaAvatar";
import { AnimatedCounter, SplitRevealHeading } from "../components/motion/Motion";
import { sfx } from "../lib/audio";
import { hapticTap } from "../lib/native";
import { loginPath, ROLE_META, ROLE_ORDER } from "../lib/roles";
import { useUiStore } from "../stores/uiStore";
import type { Role } from "../types";

export function LandingPage() {
  const navigate = useNavigate();
  const showcaseVisible = useUiStore((state) => state.showcaseVisible);
  const openShowcase = (): void => { document.getElementById("showcase")?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const openPortal = (role: Role): void => { sfx.playNavTick(); void hapticTap(); navigate(loginPath(role)); };
  const showcase3d = (): void => { openShowcase(); sfx.playCylinderClink(); };

  return <div className="app-grid-texture app-washes min-h-dvh bg-canvas text-slate-950">
    <header className="sticky top-0 z-50 border-b border-slate-200/75 bg-canvas/90 backdrop-blur-xl" style={{ paddingTop: "env(safe-area-inset-top)" }}><div className="mx-auto flex max-w-[1500px] items-center gap-4 px-4 py-3 sm:px-6">
      <button type="button" onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} className="flex items-center gap-2"><LpgEmblem size={36} layoutId="elpijix-logo" /><span className="text-sm font-black tracking-[-.02em]">E-LPG Rayhan</span></button>
      <nav className="ml-5 hidden items-center gap-5 text-xs font-semibold text-slate-500 md:flex"><a href="#showcase" className="hover:text-slate-950">Studio 3D</a><a href="#pillars" className="hover:text-slate-950">Prediksi Cerdas</a><a href="#lisa" className="hover:text-slate-950">LISA AI</a><button type="button" onClick={() => openPortal("admin")} className="hover:text-slate-950">Portal Admin</button></nav>
      <div className="ml-auto flex items-center gap-2"><button type="button" onClick={showcase3d} className="btn-secondary hidden px-3 py-2 text-xs sm:inline-flex">Studio 3D</button><button type="button" onClick={() => navigate("/auth")} className="btn-secondary px-3 py-2 text-xs">Pilih Portal</button><button type="button" onClick={() => openPortal("warga")} className="btn-primary px-3 py-2 text-xs">Masuk Warga</button></div>
    </div></header>

    <main>
      <section className="mx-auto grid max-w-[1500px] items-center gap-10 px-4 pb-8 pt-10 sm:px-6 lg:grid-cols-[1.05fr_.95fr] lg:pt-16">
        <motion.div initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .6 }}>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-melon/25 bg-melon/10 px-3 py-1.5 text-[11px] font-bold text-melon-dark"><Sparkles className="h-3.5 w-3.5" />Pangkalan Gas Pintar · E-LPG Rayhan</div>
          <SplitRevealHeading tag="h1" className="max-w-3xl text-4xl font-black leading-[1.05] tracking-[-.045em] text-slate-950 sm:text-6xl lg:text-7xl" text="STOK TERKENDALI · SUBSIDI TEPAT SASARAN" />
          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-500 sm:text-lg">Kelola pangkalan LPG Melon, Bright Gas, Elpiji, kuota warga, pesanan, armada, kas, dan prediksi operasi dalam satu ruang kerja cerdas dengan portal terpisah untuk agen, petugas, dan rumah tangga.</p>
          <div className="mt-7 flex flex-wrap gap-3"><button type="button" className="btn-primary px-5 py-3" onClick={() => openPortal("warga")}>Masuk sebagai Warga <ArrowRight className="h-4 w-4" /></button><button type="button" className="btn-secondary px-5 py-3" onClick={showcase3d}>Studio 3D</button></div>
          <div className="mt-8 grid max-w-2xl grid-cols-3 gap-3"><div className="card p-4"><AnimatedCounter value={3} format="number" className="text-2xl font-black" /><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Portal peran</p></div><div className="card p-4"><AnimatedCounter value={8} className="text-2xl font-black" /><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Modul terpadu</p></div><div className="card p-4"><AnimatedCounter value={4} className="text-2xl font-black" /><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Pilar analisis</p></div></div>
        </motion.div>
        <motion.div initial={{ opacity: 0, scale: .95 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: .65 }} className="relative"><div className="absolute inset-4 rounded-full bg-gradient-to-br from-melon/15 to-flame/15 blur-3xl" /><div className="relative grid place-items-center rounded-3xl border border-slate-200 bg-white/70 p-4 shadow-lift"><LisaAvatar emotion="happy" speech="Cek stok melon, pesan tabung, atau catat penjualan. Aku bisa membantu." className="justify-center" /></div></motion.div>
      </section>

      <LiquidFlameTypography text="STOK TERKENDALI · SUBSIDI TEPAT SASARAN" />

      <section id="showcase" className="mx-auto max-w-[1500px] scroll-mt-24 px-4 py-12 sm:px-6">{showcaseVisible ? <LandingShowcase /> : null}</section>

      <section id="pillars" className="mx-auto max-w-[1500px] px-4 py-14 sm:px-6">
        <div className="mb-8 max-w-2xl"><p className="text-[10px] font-bold uppercase tracking-[.18em] text-flame">Analisis yang mudah dipahami</p><SplitRevealHeading tag="h2" className="mt-2 text-3xl font-black tracking-[-.03em]" text="Keputusan harian, bukan istilah sulit." /></div>
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">{[{ icon: Gauge, title: "Arus kas lebih jelas", text: "Pemasukan, pengeluaran, kas bersih, dan sumber pendapatan LPG." }, { icon: PackageCheck, title: "Stok selalu presisi", text: "Tabung isi & kosong, kapasitas, multi-pangkalan, pesanan, dan restock." }, { icon: Flame, title: "Permintaan diprediksi", text: "Proyeksi pendek, faktor pola, confidence, dan target lebih cepat." }, { icon: CheckCircle2, title: "Anomali terungkap", text: "Penimbunan, nominal tidak wajar, volume, waktu, dan verifikasi." }].map((item) => <motion.article key={item.title} className="card card-hover p-5" whileInView={{ opacity: 1, y: 0 }} initial={{ opacity: 0, y: 12 }} viewport={{ once: true, amount: "some" }}><item.icon className="mb-4 h-5 w-5 text-melon-dark" /><h3 className="font-bold">{item.title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-500">{item.text}</p></motion.article>)}</div>
      </section>

      <section id="lisa" className="mx-auto max-w-4xl px-4 py-14 text-center sm:px-6"><motion.div className="card p-6 sm:p-10" initial={{ opacity: 0, y: 18 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true }}><LisaAvatar emotion="sarcastic" speech="Contoh: `Catat penjualan 15 tabung melon 300rb QRIS`." compact className="justify-center" /><h2 className="mx-auto mt-4 max-w-2xl text-3xl font-black tracking-[-.03em]">Ngobrol biasa. Eksekusi rapi.</h2><p className="mx-auto mt-3 max-w-xl text-sm text-slate-500">LISA memahami perintah pencatatan, stok, pesanan, kuota, prediksi, anomali, dan ringkasan — dengan kemampuan yang menyesuaikan peran akun.</p><div className="mt-6 flex flex-wrap justify-center gap-2"><button type="button" className="btn-primary px-5 py-3" onClick={() => openPortal("petugas")}>Masuk sebagai Petugas Pangkalan</button><button type="button" className="btn-secondary px-5 py-3" onClick={() => openPortal("admin")}>Masuk sebagai Admin Agen</button></div></motion.div></section>

      <section className="mx-auto max-w-4xl px-4 pb-16 pt-6 sm:px-6"><motion.div className="overflow-hidden rounded-3xl bg-slate-950 p-7 text-white shadow-lift sm:p-10" whileInView={{ opacity: 1, scale: 1 }} initial={{ opacity: .8, scale: .98 }} viewport={{ once: true }}><p className="text-[10px] font-bold uppercase tracking-[.2em] text-melon-bright">Tiga portal terpisah untuk setiap peran</p><h2 className="mt-3 text-3xl font-black">Admin · Petugas · Warga</h2><p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">Setiap akun hanya masuk lewat portal perannya sendiri dan langsung mendapatkan tampilan, menu, serta fitur sesuai perannya.</p><div className="mt-7 grid gap-3 sm:grid-cols-3">{ROLE_ORDER.map((role) => {
        const meta = ROLE_META[role];
        return <button key={role} type="button" className="rounded-2xl border border-white/15 bg-white/5 p-4 text-left transition hover:border-white/30 hover:bg-white/10" onClick={() => openPortal(role)}>
          <span className="flex items-center gap-1.5 text-[9px] font-bold uppercase tracking-[.14em] text-slate-400"><LockKeyhole className="h-3 w-3" />{meta.portalLabel}</span>
          <span className="mt-1.5 block text-sm font-bold">{meta.workspace}</span>
          <span className="mt-1 block text-[11px] text-slate-400">{meta.tagline}</span>
          <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-bold text-melon-bright">Masuk portal <ArrowRight className="h-3 w-3" /></span>
        </button>;
      })}</div></motion.div></section>
    </main>
  </div>;
}
