import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";

import { inter, jost } from "@/lib/ui/fonts";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Tidewalk Sales Rep", template: "%s | Tidewalk Sales Rep" },
  description: "Tidewalk Footwear sales rep ordering: pick a customer and order on their behalf.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  themeColor: "#123c32",
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-US" className={`${jost.variable} ${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
