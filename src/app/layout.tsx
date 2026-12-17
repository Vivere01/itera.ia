import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { MetaPixel, PurchaseTracker } from "@/components/meta-pixel";
import { SuporteWhatsAppFlutuante } from "@/components/suporte-whatsapp";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "ITERA.IA — Motor de Aprovação em Concursos",
  description:
    "Inteligença adaptativa para concursos: simulados gerados por IA, correção automática e um cérebro visual do seu aprendizado.",
  icons: {
    icon: "/icon.png",
    shortcut: "/favicon.ico",
    apple: "/apple-icon.png",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-dvh flex flex-col">
        <MetaPixel />
        <PurchaseTracker />
        {children}
        <SuporteWhatsAppFlutuante />
      </body>
    </html>
  );
}
