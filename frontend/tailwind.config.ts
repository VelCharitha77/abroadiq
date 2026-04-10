import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        sand: {
          50: "#FAF8F4",
          100: "#F5F0E8",
          200: "#EDE5D6",
          300: "#E0D4BF",
          400: "#C9B99A",
          500: "#B09E78",
        },
        forest: {
          50: "#E8EDE8",
          100: "#C4D1C4",
          200: "#8FA88A",
          300: "#5A7D55",
          400: "#2D522A",
          500: "#1A2E1A",
          600: "#0F1D0F",
        },
        terracotta: {
          50: "#FDF0E9",
          100: "#F9D8C5",
          200: "#F0B18A",
          300: "#E08A52",
          400: "#C75B2A",
          500: "#A84B22",
          600: "#7A3618",
        },
        ocean: {
          50: "#E8F2F6",
          100: "#C4DEE9",
          200: "#7FBAD4",
          300: "#4A9ABD",
          400: "#2B6B8A",
          500: "#1E4E65",
          600: "#143644",
        },
        sage: {
          50: "#F0F4F0",
          100: "#D8E2D8",
          200: "#B8CDB8",
          300: "#8FA88A",
          400: "#6E8A69",
          500: "#4F6B4B",
        },
        charcoal: {
          50: "#2A2A2A",
          100: "#1F1F1F",
          200: "#1A1A1A",
          300: "#141414",
          400: "#0F0F0F",
        },
        cream: "#E8E0D0",
      },
      fontFamily: {
        display: ["Fraunces", "Georgia", "serif"],
        body: ["Source Serif 4", "Georgia", "serif"],
        mono: ["IBM Plex Mono", "Menlo", "monospace"],
      },
      backgroundImage: {
        "paper-grain": "url('/noise.svg')",
      },
      keyframes: {
        "fade-in-up": {
          "0%": { opacity: "0", transform: "translateY(16px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "pulse-soft": {
          "0%, 100%": { opacity: "1" },
          "50%": { opacity: "0.6" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-200% 0" },
          "100%": { backgroundPosition: "200% 0" },
        },
      },
      animation: {
        "fade-in-up": "fade-in-up 0.5s ease-out",
        "pulse-soft": "pulse-soft 2s ease-in-out infinite",
        shimmer: "shimmer 1.5s linear infinite",
      },
    },
  },
  plugins: [],
};

export default config;
