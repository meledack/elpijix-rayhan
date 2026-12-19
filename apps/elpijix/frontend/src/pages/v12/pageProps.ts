export interface V12PageProps {
  /** Query pencarian global dari topbar (dipakai Wallet & Live). */
  search: string;
  /** Dinaikkan tiap transisi `ouvrir()` agar counter, chart, heatmap & radar replay dari 0. */
  revealVersion: number;
  /** Reset / ubah query topbar (dipakai tombol reset pencarian Wallet). */
  onSearchChange?: (value: string) => void;
}
