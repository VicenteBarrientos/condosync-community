import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = "https://www.condosync.cl";
  const ahora = new Date();
  return [
    { url: `${base}/`, lastModified: ahora, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/login`, lastModified: ahora, changeFrequency: "yearly", priority: 0.6 },
    { url: `${base}/portal/login`, lastModified: ahora, changeFrequency: "yearly", priority: 0.6 },
  ];
}
