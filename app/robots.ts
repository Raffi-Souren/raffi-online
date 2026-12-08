import type { MetadataRoute } from "next"

/** Everything public may be crawled; the API routes are data for the desktop, not pages. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: "/api/" },
    sitemap: "https://raffi.computer/sitemap.xml",
    host: "https://raffi.computer",
  }
}
