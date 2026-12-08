import type { MetadataRoute } from "next";
import { policySiteOrigin } from "@/lib/policy-article-config";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/sxjvbcontrol/" },
    sitemap: `${policySiteOrigin}/sitemap.xml`
  };
}
