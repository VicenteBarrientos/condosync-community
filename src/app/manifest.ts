import type { MetadataRoute } from "next";

const appIcon = { src: "/pwa-icon-192", sizes: "192x192", type: "image/png" };

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CondoSync",
    short_name: "CondoSync",
    description: "Gestión de gastos comunes para administradores de condominios en Chile",
    start_url: "/",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "browser"],
    background_color: "#ffffff",
    theme_color: "#2563eb",
    lang: "es-CL",
    orientation: "any",
    categories: ["business", "finance", "productivity"],
    icons: [
      { ...appIcon, purpose: "any" },
      { ...appIcon, purpose: "maskable" },
      { src: "/pwa-icon-512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa-icon-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Panel administrador",
        short_name: "Admin",
        description: "Abrir la administración de edificios",
        url: "/edificios",
        icons: [appIcon],
      },
      {
        name: "Portal residentes",
        short_name: "Portal",
        description: "Ingresar al portal de residentes",
        url: "/portal/login",
        icons: [appIcon],
      },
    ],
  };
}
