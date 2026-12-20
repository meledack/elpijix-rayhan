export type DockVariantKey = "melon" | "bright" | "heavy";

export interface DockVariantConfig {
  key: DockVariantKey;
  name: string;
  brand: string;
  weightLabel: string;
  weight: number;
  stockPercent: number;
  /** Tinggi bodi tabung dalam satuan scene (tanpa kerah/valve). */
  height: number;
  radius: number;
  labelHeight: number;
  diameterCm: number;
  heightCm: number;
  het: number;
  bodyColor: string;
  bodyDeep: string;
  rimColor: string;
  labelBgTop: string;
  labelBgBottom: string;
  labelAccent: string;
  blurb: string;
}

export const DOCK_VARIANTS: Record<DockVariantKey, DockVariantConfig> = {
  melon: {
    key: "melon",
    name: "LPG 3 kg (Melon)",
    brand: "elpiji",
    weightLabel: "3 kg",
    weight: 3,
    stockPercent: 88,
    height: 1.04,
    radius: 0.5,
    labelHeight: 0.5,
    diameterCm: 25,
    heightCm: 38,
    het: 20000,
    bodyColor: "#8CCB6D",
    bodyDeep: "#3D7C3F",
    rimColor: "#16A34A",
    labelBgTop: "#1E9A4C",
    labelBgBottom: "#0E6337",
    labelAccent: "#FDE047",
    blurb: "Tabung hijau bersubsidi dengan kerah pelindung tiga bilah, regulator tekanan, dan selang ke kompor.",
  },
  bright: {
    key: "bright",
    name: "Bright Gas 5.5 kg",
    brand: "BRIGHT GAS",
    weightLabel: "5.5 kg",
    weight: 5.5,
    stockPercent: 64,
    height: 1.16,
    radius: 0.54,
    labelHeight: 0.54,
    diameterCm: 27,
    heightCm: 40,
    het: 95000,
    bodyColor: "#E35B9D",
    bodyDeep: "#9D174D",
    rimColor: "#EC4899",
    labelBgTop: "#D42C7E",
    labelBgBottom: "#8F1550",
    labelAccent: "#FDE047",
    blurb: "Tabung merah muda tanpa subsidi dengan badan lebih ramping dan isi 5,5 kg.",
  },
  heavy: {
    key: "heavy",
    name: "Elpiji 12 kg",
    brand: "elpiji",
    weightLabel: "12 kg",
    weight: 12,
    stockPercent: 92,
    height: 1.46,
    radius: 0.56,
    labelHeight: 0.6,
    diameterCm: 28,
    heightCm: 56,
    het: 195000,
    bodyColor: "#3B97DD",
    bodyDeep: "#075985",
    rimColor: "#0EA5E9",
    labelBgTop: "#0B8AD2",
    labelBgBottom: "#075985",
    labelAccent: "#FDE047",
    blurb: "Tabung biru berukuran tinggi untuk kebutuhan rumah tangga dan usaha, isi 12 kg.",
  },
};

export const DOCK_VARIANT_ORDER: DockVariantKey[] = ["melon", "bright", "heavy"];

export function formatHET(value: number): string {
  return `Rp ${value.toLocaleString("id-ID")}`;
}
