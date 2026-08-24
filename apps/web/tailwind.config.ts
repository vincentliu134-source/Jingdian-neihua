import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./lib/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "#F6F3EB",
        card: "#FBFAF6",
        ink: "#29332D",
        moss: "#617568",
        muted: "#6F7A73",
        wood: "#A58E6F",
        line: "#E5E5DE"
      },
      fontFamily: {
        classic: [
          "Iowan Old Style",
          "Songti SC",
          "STSong",
          "Noto Serif CJK SC",
          "serif"
        ],
        ui: [
          "Inter",
          "ui-sans-serif",
          "system-ui",
          "BlinkMacSystemFont",
          "Segoe UI",
          "sans-serif"
        ]
      },
      boxShadow: {
        calm: "0 18px 60px rgba(41, 51, 45, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
