import type { NextConfig } from "next";

/** Pantallas del proyecto anterior que ya no se usan: mandan a su equivalente nuevo. */
const OLD_SCREENS: Record<string, string> = {
  "/dashboard/facil": "/dashboard",
  "/dashboard/mallas": "/dashboard",
  "/dashboard/ventas-ia": "/dashboard/vendedora",
  "/dashboard/agente": "/dashboard/vendedora",
  "/dashboard/logistica": "/dashboard/pedidos",
  "/dashboard/marketing-realista": "/dashboard/marketing",
  "/dashboard/integrations": "/dashboard/channels",
};

const nextConfig: NextConfig = {
  // Imagen mínima para Docker/Easypanel (ver Dockerfile).
  output: 'standalone',
  async redirects() {
    return Object.entries(OLD_SCREENS).map(([source, destination]) => ({ source, destination, permanent: false }));
  },
};

export default nextConfig;
