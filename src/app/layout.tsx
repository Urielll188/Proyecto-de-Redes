import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "BLITZR IA — Estudio Creativo y Publicación Multicanal",
  description:
    "Plataforma multi-negocio de creación de contenido con IA, edición fotográfica de estudio y publicación directa en Instagram, Facebook, TikTok y WhatsApp.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {children}
        {/* Sistema de notificaciones global */}
        <Toaster closeButton position="bottom-right" richColors />
      </body>
    </html>
  );
}
