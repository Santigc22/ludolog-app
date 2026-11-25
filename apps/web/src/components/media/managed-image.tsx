"use client";

import Image from "next/image";
import type { ReactNode } from "react";
import { useState } from "react";

import { mediaUrl } from "../../lib/api/media";

export function ManagedImage({
  mediaId,
  variant = "primary",
  alt,
  width,
  height,
  className,
  fallback,
}: {
  mediaId: string;
  variant?: "primary" | "thumbnail";
  alt: string;
  width: number;
  height: number;
  className?: string;
  fallback?: ReactNode;
}) {
  const [failedMediaId, setFailedMediaId] = useState<string | null>(null);

  if (failedMediaId === mediaId) return fallback ?? null;

  return (
    <Image
      unoptimized
      src={mediaUrl(mediaId, variant)}
      alt={alt}
      width={width}
      height={height}
      className={className}
      onError={() => setFailedMediaId(mediaId)}
    />
  );
}
