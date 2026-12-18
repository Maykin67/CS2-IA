import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "Counter-Strike Web — FPS tático",
  description: "FPS tático inspirado em Counter-Strike 2: Dust II, Mirage, bots, multiplayer online, skins e ragdoll físico.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="bg-black text-white antialiased">{children}</body>
    </html>
  );
}
