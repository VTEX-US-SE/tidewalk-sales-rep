import { Inter, Jost } from "next/font/google";

/** Jost: display (headings, eyebrows, labels). Inter: UI and body. Same pairing as the reference store. */
export const jost = Jost({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-jost" });
export const inter = Inter({ subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap", variable: "--font-inter" });
