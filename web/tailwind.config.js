/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        pixel: ['"Press Start 2P"', "monospace"],
        mono: ['"JetBrains Mono"', "monospace"],
        sans: ['"Inter"', "system-ui", "sans-serif"],
      },
      colors: {
        turf: {
          light: "#4e9a34",
          mid: "#3b7d26",
          dark: "#265917",
        },
        board: {
          bg: "#162118",
          trim: "#2d5a34",
          yellow: "#facc15",
          cream: "#f4edd8",
        },
        wood: {
          light: "#9c6633",
          mid: "#75471f",
          dark: "#4d2c10",
        },
      },
    },
  },
  plugins: [],
};
