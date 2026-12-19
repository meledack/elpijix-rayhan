/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        void: "#050811",
        obsidian: "#07111E",
        abyss: "#0B132B",
        deep: "#071A1E",
        teal: {
          DEFAULT: "#00F5D4",
          soft: "#38BDF8",
          dim: "#0E7C70",
        },
        cyber: "#3B82F6",
        emerald: "#10B981",
        crimson: "#FF3B6B",
        amber: "#F59E0B",
        violet: "#8B5CF6",
        slateGlass: "rgba(15,23,42,0.55)",
      },
      fontFamily: {
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        sans: ['"Plus Jakarta Sans"', "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      boxShadow: {
        glass: "0 24px 80px -24px rgba(0,0,0,0.75), inset 0 1px 0 rgba(255,255,255,0.08)",
        teal: "0 0 32px rgba(0,245,212,0.28)",
        crimson: "0 0 32px rgba(255,59,107,0.3)",
        violet: "0 0 32px rgba(139,92,246,0.3)",
      },
      backgroundImage: {
        "mesh-ambient":
          "radial-gradient(1200px 800px at 12% -10%, rgba(0,245,212,0.09), transparent 60%), radial-gradient(900px 700px at 92% 12%, rgba(139,92,246,0.11), transparent 62%), radial-gradient(1000px 900px at 50% 120%, rgba(59,130,246,0.1), transparent 65%)",
        "glass-sheen":
          "linear-gradient(120deg, rgba(255,255,255,0.14), rgba(255,255,255,0.02) 32%, transparent 55%)",
      },
      keyframes: {
        float: {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-14px)" },
        },
        pulseRing: {
          "0%": { transform: "scale(0.7)", opacity: "0.7" },
          "100%": { transform: "scale(2.4)", opacity: "0" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
        scanline: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },
        marquee: {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
        blink: {
          "0%, 92%, 100%": { transform: "scaleY(1)" },
          "95%": { transform: "scaleY(0.08)" },
        },
      },
      animation: {
        float: "float 7s ease-in-out infinite",
        "pulse-ring": "pulseRing 2.8s cubic-bezier(0.22,1,0.36,1) infinite",
        shimmer: "shimmer 3.2s linear infinite",
        scanline: "scanline 9s linear infinite",
        marquee: "marquee 32s linear infinite",
        blink: "blink 4.6s ease-in-out infinite",
      },
    },
  },
  plugins: [],
};
