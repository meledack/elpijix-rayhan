import { motion } from "framer-motion";
import { useState } from "react";
import { WeighingDock } from "../components/landing/LpgCylinder";
import { Lpg3DViewer } from "../components/3d/Lpg3DViewer";
import { SplitRevealHeading } from "../components/motion/Motion";

export function ShowcasePage() {
  const [xRayMode, setXRayMode] = useState(false);
  const [flameOn, setFlameOn] = useState(true);
  return <div className="mx-auto max-w-[1540px] space-y-5 px-4 py-8 sm:px-6">
    <motion.section className="card p-5 sm:p-6" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}><SplitRevealHeading tag="h1" className="text-2xl font-black tracking-[-.03em]" text="Full 3D Smart Pangkalan Weighing Dock" /><p className="mt-2 text-sm text-slate-500">Pilih varian, ubah mode X-Ray Stok, dan hidupkan nyala api biru.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" className={xRayMode ? "rounded-full border border-melon bg-melon/10 px-4 py-2 text-xs font-bold text-melon-dark" : "rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-500"} onClick={() => setXRayMode((value) => !value)} aria-pressed={xRayMode}>Mode X-Ray Stok</button>
        <button type="button" className={flameOn ? "rounded-full border border-melon bg-melon/10 px-4 py-2 text-xs font-bold text-melon-dark" : "rounded-full border border-slate-200 px-4 py-2 text-xs font-bold text-slate-500"} onClick={() => setFlameOn((value) => !value)} aria-pressed={flameOn}>Nyala Api Biru</button>
      </div>
    </motion.section>
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="card p-4 sm:p-5"><div className="mb-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Smart Digital Weighing Platform</p><h3 className="text-sm font-black">Weighing dock</h3></div><WeighingDock weight={3} label="Tabung Gas Melon 3 kg" /></div>
      <div className="card p-4 sm:p-5"><div className="mb-3"><p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Studio 3D</p><h3 className="text-sm font-black">Tabung LPG interaktif</h3></div><div className="h-80"><Lpg3DViewer variant="LPG 3 kg (Melon)" xRayMode={xRayMode} showFlame={flameOn} /></div></div>
    </div>
  </div>;
}
