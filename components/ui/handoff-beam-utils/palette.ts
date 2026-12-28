export type BjorkTone = "light" | "dark";

export interface BjorkPaletteTokens {
  accent: string;
  text: string;
  textMedium: string;
  textSoft: string;
  surface: string;
  surfaceActive: string;
  border: string;
}

export const BJORK_PALETTE: Record<BjorkTone, BjorkPaletteTokens> = {
  dark: {
    accent: "#ec5c13",
    text: "#ededed",
    textMedium: "rgba(237, 237, 237, 0.72)",
    textSoft: "rgba(237, 237, 237, 0.5)",
    surface: "#121212",
    surfaceActive: "#202020",
    border: "#232323",
  },
  light: {
    accent: "#dc4a0c",
    text: "#171717",
    textMedium: "rgba(23, 23, 23, 0.72)",
    textSoft: "rgba(23, 23, 23, 0.5)",
    surface: "#ffffff",
    surfaceActive: "#f4f4f5",
    border: "#e4e4e7",
  },
};
