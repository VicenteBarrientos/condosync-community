import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/edificios", "/portal/perfil", "/portal/reservas", "/portal/solicitudes", "/portal/votaciones", "/portal", "/api", "/pagos", "/offline"],
    },
    sitemap: "https://www.condosync.cl/sitemap.xml",
  };
}
