import type { MetadataRoute } from "next";

/** Campanhas (/quiz) e o app não entram em indexação pública. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        disallow: ["/quiz", "/app/", "/api/"],
      },
    ],
  };
}
