import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "sonner";
import { THEME_BOOT_SCRIPT } from "@/components/ThemeToggle";
import { getSiteUrl } from "@/lib/seo/site-url";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
});

const SITE_DESCRIPTION =
  "Catálogo con foto, vendedora IA en WhatsApp y publicaciones listas para Facebook, para negocios pequeños de México.";

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: {
    default: "BLITZR",
    template: "%s · BLITZR",
  },
  description: SITE_DESCRIPTION,
  applicationName: "BLITZR",
  openGraph: {
    title: "BLITZR — Vende por WhatsApp y Facebook con IA",
    description: SITE_DESCRIPTION,
    type: "website",
    locale: "es_MX",
    siteName: "BLITZR",
    url: "/",
  },
  twitter: {
    card: "summary_large_image",
    title: "BLITZR — Vende por WhatsApp y Facebook con IA",
    description: SITE_DESCRIPTION,
  },
  appleWebApp: { capable: true, title: "BLITZR", statusBarStyle: "black-translucent" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = { themeColor: "#080707" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es"
      className={`${geistSans.variable} ${geistMono.variable} ${bricolage.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo claro guardado antes de pintar, para que no parpadee en oscuro */}
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {children}
        {/* Sistema de notificaciones global (arriba para no tapar la barra inferior ni botones en móvil) */}
        <Toaster theme="dark" closeButton position="top-center" richColors />
      </body>
    </html>
  );
}
