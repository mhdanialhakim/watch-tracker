import Image from "next/image";

import { isOurCoverUrl } from "@/lib/covers/shared";
import { cn } from "@/lib/utils";

type CoverImageProps = {
  url: string;
  alt: string;
  width: number;
  height: number;
  className?: string;
};

/**
 * Covers from OUR bucket go through the Next.js image optimizer (allowed by remotePatterns).
 * Anything else (a pasted link, a local preview blob) is `unoptimized`: the browser loads it
 * directly, so our server never fetches arbitrary URLs on someone's behalf.
 */
export function CoverImage({ url, alt, width, height, className }: CoverImageProps) {
  return (
    <Image
      src={url}
      alt={alt}
      width={width}
      height={height}
      unoptimized={!isOurCoverUrl(url)}
      className={cn("rounded-md bg-muted object-cover", className)}
      style={{ width, height }}
    />
  );
}
