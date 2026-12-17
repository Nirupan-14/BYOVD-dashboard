import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        bg: "#0B1220",
        bg2: "#111827",
        card: "#172033",
        primary: "#38BDF8",
        success: "#22C55E",
        warning: "#F59E0B",
        critical: "#EF4444",
        text: "#F8FAFC",
        muted: "#94A3B8",
        border: "#24324A",
      },
      boxShadow: {
        panel: "0 1px 2px rgba(0,0,0,0.35), 0 8px 24px rgba(0,0,0,0.25)",
      },
    },
  },
  plugins: [],
};
export default config;
