import { useMemo, useState } from "react";
import { Canvas } from "@react-three/fiber";
import { Float, OrbitControls } from "@react-three/drei";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Boxes,
  Clock,
  ExternalLink,
  Gauge,
  MapPin,
  Navigation,
  Package,
  Phone,
  Route,
  Store,
  Truck,
} from "lucide-react";
import { Circle, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip as LeafletTooltip } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Badge } from "@/components/ui/Badge";
import { Card, CardHeader } from "@/components/ui/Card";
import { ErrorState, PageLoader } from "@/components/ui/Feedback";
import { usePangkalan } from "@/hooks/queries";
import { cn, formatNumber } from "@/lib/format";
import { hapticTap } from "@/lib/native";
import { sfx } from "@/lib/audio";
import type { Reseller } from "@/lib/types";

const STATUS_META: Record<Reseller["status"], { label: string; color: string; tone: "teal" | "amber" | "slate" }> = {
  active: { label: "Aktif", color: "#00F5D4", tone: "teal" },
  low_stock: { label: "Stok rendah", color: "#F59E0B", tone: "amber" },
  maintenance: { label: "Maintenance", color: "#64748B", tone: "slate" },
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function markerIcon(color: string, label: string, pulse = false): L.DivIcon {
  return L.divIcon({
    className: "",
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    popupAnchor: [0, -16],
    html: `<div style="position:relative;display:flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:9999px;background:${color}22;border:1.5px solid ${color};box-shadow:0 0 0 5px ${color}12, 0 0 22px ${color}66;color:${color};font:700 9px/1 'Plus Jakarta Sans',sans-serif;">${escapeHtml(label)}${pulse ? `<span style="position:absolute;inset:-7px;border-radius:9999px;border:1px solid ${color};opacity:.5;animation:ping 1.8s cubic-bezier(0,0,.2,1) infinite;"></span>` : ""}</div>`,
  });
}

function CylinderScene() {
  return (
    <Canvas dpr={[1, 2]} camera={{ position: [0, 1.1, 4.2], fov: 38 }} gl={{ alpha: true, antialias: true }}>
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 5, 2]} intensity={2.1} color="#9ef7ea" />
      <pointLight position={[-3, -2, -2]} intensity={1.6} color="#8B5CF6" />
      <Float speed={1.3} rotationIntensity={0.25} floatIntensity={0.55}>
        <group rotation={[0.2, 0.6, 0.08]}>
          <mesh>
            <cylinderGeometry args={[1.03, 1.03, 2.15, 56]} />
            <meshStandardMaterial color="#103336" metalness={0.75} roughness={0.24} />
          </mesh>
          <mesh position={[0, 0.24, 0]}>
            <cylinderGeometry args={[1.045, 1.045, 0.46, 56, 1, true]} />
            <meshStandardMaterial color="#00F5D4" emissive="#00F5D4" emissiveIntensity={0.55} metalness={0.4} roughness={0.3} transparent opacity={0.9} />
          </mesh>
          <mesh position={[0, 1.08, 0]}>
            <sphereGeometry args={[0.86, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2]} />
            <meshStandardMaterial color="#123c3e" metalness={0.8} roughness={0.25} />
          </mesh>
          <mesh position={[0, 1.36, 0]}>
            <cylinderGeometry args={[0.2, 0.3, 0.4, 24]} />
            <meshStandardMaterial color="#94a3b8" metalness={0.95} roughness={0.18} />
          </mesh>
          <mesh position={[0, 1.58, 0]}>
            <torusGeometry args={[0.34, 0.055, 16, 40]} />
            <meshStandardMaterial color="#cbd5e1" metalness={0.95} roughness={0.15} />
          </mesh>
          <mesh position={[0, -1.1, 0]}>
            <cylinderGeometry args={[1.06, 1.06, 0.12, 56]} />
            <meshStandardMaterial color="#0a2224" metalness={0.6} roughness={0.4} />
          </mesh>
        </group>
      </Float>
      <OrbitControls enablePan={false} enableZoom={false} autoRotate autoRotateSpeed={0.6} />
    </Canvas>
  );
}

export function PangkalanPage() {
  const query = usePangkalan();
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "attention">("all");

  const data = query.data;
  const depot = data?.depot;
  const resellers = data?.resellers ?? [];
  const visible = useMemo(
    () => (filter === "all" ? resellers : resellers.filter((item) => item.status !== "active")),
    [resellers, filter],
  );
  const selectedReseller = resellers.find((item) => item.id === selected) ?? null;

  const stockRows = useMemo(
    () =>
      resellers
        .filter((item) => item.status !== "maintenance")
        .map((item) => ({
          name: item.area,
          stok3: item.stock_3kg,
          stok12: item.stock_12kg,
          color: STATUS_META[item.status].color,
        })),
    [resellers],
  );

  if (query.isLoading) return <PageLoader label="Memuat jaringan pangkalan..." />;
  if (query.isError || !data || !depot) {
    return <ErrorState message="Jaringan pangkalan tidak tersedia." onRetry={() => void query.refetch()} />;
  }

  const fill3kg = Math.round((data.stock["3kg"] / Math.max(depot.capacity_3kg, 1)) * 100);
  const fill12kg = Math.round((data.stock["12kg"] / Math.max(depot.capacity_12kg, 1)) * 100);

  return (
    <div className="space-y-4 pb-2">
      <section className="relative overflow-hidden rounded-2xl border border-white/8 bg-gradient-to-r from-teal/[0.07] via-emerald/[0.04] to-transparent p-4 sm:p-5">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-teal/10 blur-3xl" />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <MapPin className="h-4 w-4 text-teal" />
              <span className="font-mono text-[9px] uppercase tracking-[0.2em] text-teal/80">Pangkalan network · Palembang</span>
              <Badge tone="teal">{data.totals.resellers} titik</Badge>
              <Badge tone="violet">{data.totals.coverage_km} km coverage</Badge>
            </div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {depot.name}
              <span className="ml-2 hidden text-slate-500 sm:inline">· Leaflet live map</span>
            </h2>
            <p className="mt-1.5 max-w-2xl text-xs leading-relaxed text-slate-400">{depot.address}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
              <span className="flex items-center gap-1.5"><Phone className="h-3 w-3" /> {depot.phone}</span>
              <span className="flex items-center gap-1.5"><Clock className="h-3 w-3" /> {depot.operational_hours}</span>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-2">
            {[
              { label: "Stok 3 kg", value: `${formatNumber(data.stock["3kg"])}`, icon: Package, tone: "text-teal" },
              { label: "Stok 12 kg", value: `${formatNumber(data.stock["12kg"])}`, icon: Boxes, tone: "text-violet-300" },
              { label: "Order / bulan", value: formatNumber(data.totals.monthly_orders), icon: Store, tone: "text-emerald" },
              { label: "Rute aktif", value: `${data.routes.length}`, icon: Truck, tone: "text-amber" },
            ].map((item) => (
              <div key={item.label} className="rounded-xl border border-white/6 bg-white/[0.025] px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <item.icon className={cn("h-3 w-3", item.tone)} />
                  <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-slate-600">{item.label}</p>
                </div>
                <p className="mt-1 text-sm font-bold text-slate-100">{item.value}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[1.45fr_1fr]">
        <Card padded={false} className="overflow-hidden p-0" accent="teal">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/6 p-4">
            <div>
              <p className="label-eyebrow">OpenStreetMap · Leaflet</p>
              <h3 className="text-sm font-semibold text-slate-100">Sebaran reseller & radius depot</h3>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setFilter("all");
                  sfx.play("click");
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors",
                  filter === "all" ? "border-teal/40 bg-teal/10 text-teal" : "border-white/8 text-slate-500 hover:text-slate-300",
                )}
              >
                semua
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilter("attention");
                  sfx.play("click");
                }}
                className={cn(
                  "rounded-lg border px-2.5 py-1 font-mono text-[9px] uppercase tracking-[0.1em] transition-colors",
                  filter === "attention" ? "border-amber/40 bg-amber/10 text-amber" : "border-white/8 text-slate-500 hover:text-slate-300",
                )}
              >
                perlu aksi
              </button>
            </div>
          </div>
          <div className="h-[420px] w-full">
            <MapContainer
              center={[depot.latitude, depot.longitude]}
              zoom={12}
              scrollWheelZoom
              style={{ height: "100%", width: "100%" }}
              attributionControl={false}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              />
              <Circle
                center={[depot.latitude, depot.longitude]}
                radius={4200}
                pathOptions={{ color: "#00F5D4", weight: 1, opacity: 0.35, fillColor: "#00F5D4", fillOpacity: 0.05 }}
              />
              {visible.map((reseller) => (
                <Polyline
                  key={`line-${reseller.id}`}
                  positions={[
                    [depot.latitude, depot.longitude],
                    [reseller.latitude, reseller.longitude],
                  ]}
                  pathOptions={{
                    color: reseller.status === "active" ? "#00F5D4" : "#F59E0B",
                    weight: 1,
                    opacity: 0.28,
                    dashArray: "4 7",
                  }}
                />
              ))}
              <Marker
                position={[depot.latitude, depot.longitude]}
                icon={markerIcon("#8B5CF6", "HQ", true)}
                eventHandlers={{ click: () => setSelected(null) }}
              >
                <Popup>
                  <div className="min-w-[190px]">
                    <p className="text-xs font-bold text-white">{depot.name}</p>
                    <p className="mt-1 text-[10px] leading-relaxed text-slate-400">{depot.address}</p>
                    <p className="mt-1.5 font-mono text-[9px] uppercase tracking-wide text-teal">Depot · {depot.phone}</p>
                  </div>
                </Popup>
              </Marker>
              {visible.map((reseller) => {
                const meta = STATUS_META[reseller.status];
                return (
                  <Marker
                    key={reseller.id}
                    position={[reseller.latitude, reseller.longitude]}
                    icon={markerIcon(meta.color, reseller.area.split(" ")[0].slice(0, 4).toUpperCase())}
                    eventHandlers={{
                      click: () => {
                        setSelected(reseller.id);
                        void hapticTap();
                        sfx.play("click");
                      },
                    }}
                  >
                    <LeafletTooltip direction="top" offset={[0, -12]} opacity={1}>
                      {reseller.name} · {reseller.stock_3kg} tabung 3 kg
                    </LeafletTooltip>
                    <Popup>
                      <div className="min-w-[210px]">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-white">{reseller.name}</p>
                          <span className="font-mono text-[8px] uppercase" style={{ color: meta.color }}>{meta.label}</span>
                        </div>
                        <p className="mt-1 text-[10px] text-slate-400">{reseller.address}</p>
                        <div className="mt-2 grid grid-cols-2 gap-1.5">
                          <div className="rounded-md bg-white/5 px-2 py-1">
                            <p className="font-mono text-[8px] uppercase text-slate-500">3 kg</p>
                            <p className="text-xs font-bold text-teal">{reseller.stock_3kg}</p>
                          </div>
                          <div className="rounded-md bg-white/5 px-2 py-1">
                            <p className="font-mono text-[8px] uppercase text-slate-500">12 kg</p>
                            <p className="text-xs font-bold text-violet-300">{reseller.stock_12kg}</p>
                          </div>
                        </div>
                        <p className="mt-2 font-mono text-[8px] uppercase tracking-wide text-slate-500">{reseller.distance_km} km dari depot</p>
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
            </MapContainer>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/6 px-4 py-2.5 font-mono text-[8px] uppercase tracking-[0.12em] text-slate-600">
            <span>{visible.length} marker ditampilkan</span>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${depot.latitude},${depot.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1 text-teal hover:underline"
            >
              Buka Google Maps <ExternalLink className="h-2.5 w-2.5" />
            </a>
          </div>
        </Card>

        <div className="space-y-4">
          <Card padded={false} className="p-4" accent="violet">
            <CardHeader eyebrow="Three.js · live stock hologram" title="Tabung LPG 3 kg" />
            <div className="mt-1 h-[210px]">
              <CylinderScene />
            </div>
            <div className="space-y-3">
              <div>
                <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                  <span>Kapasitas depot · 3 kg</span>
                  <span className="text-teal">{fill3kg}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-teal to-emerald"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(fill3kg, 100)}%` }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                  />
                </div>
              </div>
              <div>
                <div className="mb-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.1em] text-slate-500">
                  <span>Kapasitas depot · 12 kg</span>
                  <span className="text-violet-300">{fill12kg}%</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-violet to-cyber"
                    initial={{ width: 0 }}
                    animate={{ width: `${Math.min(fill12kg, 100)}%` }}
                    transition={{ duration: 0.9, ease: "easeOut", delay: 0.1 }}
                  />
                </div>
              </div>
            </div>
          </Card>

          {selectedReseller ? (
            <Card padded={false} className="p-4" accent="teal">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="label-eyebrow">Reseller terpilih</p>
                  <h3 className="text-sm font-semibold text-slate-100">{selectedReseller.name}</h3>
                  <p className="mt-0.5 text-[10px] text-slate-400">{selectedReseller.address}</p>
                </div>
                <Badge tone={STATUS_META[selectedReseller.status].tone}>{STATUS_META[selectedReseller.status].label}</Badge>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {[
                  { label: "3 kg", value: selectedReseller.stock_3kg },
                  { label: "12 kg", value: selectedReseller.stock_12kg },
                  { label: "order/bln", value: selectedReseller.monthly_orders },
                ].map((item) => (
                  <div key={item.label} className="rounded-lg border border-white/6 bg-white/[0.02] px-2 py-1.5 text-center">
                    <p className="font-mono text-[8px] uppercase text-slate-600">{item.label}</p>
                    <p className="text-sm font-bold text-slate-100">{formatNumber(item.value)}</p>
                  </div>
                ))}
              </div>
              <div className="mt-2 flex items-center gap-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-slate-500">
                <Navigation className="h-2.5 w-2.5" /> {selectedReseller.distance_km} km · {selectedReseller.area}
              </div>
            </Card>
          ) : (
            <Card padded={false} className="p-4">
              <div className="flex items-start gap-2">
                <Gauge className="mt-0.5 h-4 w-4 text-teal" />
                <div>
                  <h3 className="text-sm font-semibold text-slate-100">Klik marker untuk detail</h3>
                  <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
                    Pilih reseller pada peta untuk melihat stok, jarak, dan volume order bulanan. Marker berdenyut menandai depot utama.
                  </p>
                </div>
              </div>
            </Card>
          )}

          {data.totals.low_stock > 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-amber/25 bg-amber/[0.06] px-3 py-2 text-[10px] text-amber">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {data.totals.low_stock} reseller perlu restock. Prioritaskan rute terdekat.
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr]">
        <Card padded={false} className="p-4 sm:p-5">
          <CardHeader eyebrow="Recharts · stok per area" title="Distribusi tabung" />
          <div className="mt-4 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stockRows} margin={{ top: 4, right: 8, left: -12, bottom: 0 }}>
                <CartesianGrid stroke="rgba(148,163,184,0.08)" strokeDasharray="3 6" vertical={false} />
                <XAxis dataKey="name" tick={{ fill: "#64748b", fontSize: 8 }} axisLine={false} tickLine={false} interval={0} angle={-12} height={38} />
                <YAxis tick={{ fill: "#64748b", fontSize: 9 }} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: "rgba(255,255,255,0.03)" }}
                  contentStyle={{ background: "#0b1220", border: "1px solid rgba(255,255,255,0.1)", borderRadius: 10, fontSize: 10 }}
                />
                <Bar
                  dataKey="stok3"
                  name="3 kg"
                  radius={[5, 5, 0, 0]}
                  onClick={() => {
                    void hapticTap();
                    sfx.play("click");
                  }}
                >
                  {stockRows.map((row) => (
                    <Cell key={`3-${row.name}`} fill={row.color} fillOpacity={0.85} />
                  ))}
                </Bar>
                <Bar
                  dataKey="stok12"
                  name="12 kg"
                  radius={[5, 5, 0, 0]}
                  fill="#8B5CF6"
                  fillOpacity={0.65}
                  onClick={() => {
                    void hapticTap();
                    sfx.play("click");
                  }}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card padded={false} className="p-4 sm:p-5">
          <CardHeader eyebrow="Jadwal distribusi" title="Rute mingguan" action={<Route className="h-4 w-4 text-teal" />} />
          <div className="mt-3 space-y-2">
            {data.routes.map((route) => (
              <div key={route.id} className="rounded-xl border border-white/6 bg-white/[0.02] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-100">{route.day}</p>
                  <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-teal">{route.departure} → {route.estimated_return}</span>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                  <Truck className="h-3 w-3 text-slate-600" /> {route.vehicle}
                </p>
                <div className="mt-2 flex flex-wrap gap-1">
                  {route.reseller_ids.map((id) => {
                    const reseller = resellers.find((item) => item.id === id);
                    return (
                      <span key={id} className="rounded-md border border-white/6 bg-void/40 px-1.5 py-0.5 font-mono text-[8px] text-slate-400">
                        {reseller?.area ?? id}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
