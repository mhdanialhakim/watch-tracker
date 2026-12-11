import type { NextConfig } from "next";

// Only images from OUR Supabase project's public "covers" bucket go through the image optimizer.
// No wildcards: the optimizer fetches images on our server's behalf, so allowing any domain would
// turn this app into a free image proxy. Pasted URLs from other sites render with `unoptimized`
// (the browser loads them directly; our server never fetches them).
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const coverImagePattern = supabaseUrl
  ? [new URL("/storage/v1/object/public/covers/**", supabaseUrl)]
  : [];

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: coverImagePattern,
  },
  experimental: {
    serverActions: {
      // Default is 1 MB. Covers are limited to 2 MB, plus room for the other form fields and
      // multipart overhead. The real per-file limit is enforced by our action and the bucket.
      bodySizeLimit: "3mb",
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
