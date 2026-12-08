import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Receita de geladeira",
  description: "Protocolos de medicação do consultório, com lembretes na hora de cada remédio.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = { themeColor: "#006DCC" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className={`${inter.variable} h-full antialiased`}>
      <body className="min-h-full font-sans">{children}</body>
    </html>
  );
}
