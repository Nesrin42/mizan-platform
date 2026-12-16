import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteConfig";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/branslar", "/demo", "/gizlilik", "/analiz"],
        disallow: ["/api/", "/kurum", "/sporcular", "/giris", "/profil"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}
