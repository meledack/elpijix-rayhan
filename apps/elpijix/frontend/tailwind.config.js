/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#F8FAFC",
        charcoal: "#0F172A",
        muted: "#475569",
        melon: { DEFAULT: "#16A34A", bright: "#22C55E", dark: "#15803D" },
        flame: { DEFAULT: "#0284C7", sky: "#0EA5E9", blue: "#38BDF8" },
        bright: "#DB2777",
        safety: { DEFAULT: "#EA580C", crimson: "#DC2626" },
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "Segoe UI", "sans-serif"],
        display: ["Georgia", "Cambria", "serif"],
        mono: ["JetBrains Mono", "SFMono-Regular", "Consolas", "monospace"],
      },
      boxShadow: {
        glass: "0 8px 30px rgb(15, 23, 42, 0.06)",
        lift: "0 18px 50px rgb(15, 23, 42, 0.10)",
      },
      keyframes: {
        pulseSoft: { "0%,100%": { opacity: "1" }, "50%": { opacity: ".45" } },
        floaty: { "0%,100%": { transform: "translateY(0)" }, "50%": { transform: "translateY(-8px)" } },
      },
      animation: { pulseSoft: "pulseSoft 1.8s ease-in-out infinite", floaty: "floaty 4s ease-in-out infinite" },
    },
  },
  plugins: [],
};
