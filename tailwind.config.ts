import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        terminal: {
          950: "#07110f",
          900: "#0b1714",
          850: "#10211c",
          800: "#172e27",
          700: "#23443a",
          600: "#356053",
          400: "#7aa093",
          200: "#cfe3da",
        },
        mint: {
          DEFAULT: "#3af2b0",
          light: "#6ef7c6",
          dark: "#12b881",
          ink: "#05140e",
          glow: "rgba(58, 242, 176, 0.16)",
        },
        ink: "#030806",
        bull: {
          DEFAULT: "#10b981",
          light: "#34d399",
          dark: "#059669",
          glow: "rgba(16, 185, 129, 0.2)",
        },
        bear: {
          DEFAULT: "#f43f5e",
          light: "#fb7185",
          dark: "#e11d48",
          glow: "rgba(244, 63, 94, 0.2)",
        },
        bandar: {
          DEFAULT: "#f59e0b",
          light: "#fbbf24",
          glow: "rgba(245, 158, 11, 0.2)",
        },
        wave: {
          DEFAULT: "#38bdf8",
          light: "#7dd3fc",
          glow: "rgba(56, 189, 248, 0.2)",
        },
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "Consolas", "Monaco", "monospace"],
      },
      boxShadow: {
        "tactile-xs": "2px 2px 0 #030806",
        "tactile-sm": "3px 3px 0 #030806",
        "tactile-md": "4px 4px 0 #030806",
        "tactile-lg": "6px 6px 0 #030806",
        "tactile-mint": "4px 4px 0 #3af2b0",
      },
    },
  },
  plugins: [],
};
export default config;
