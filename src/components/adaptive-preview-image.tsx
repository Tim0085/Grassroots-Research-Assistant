"use client";

import Image from "next/image";
import type { CSSProperties } from "react";

type AdaptivePreviewImageProps = {
  src: string;
  alt: string;
  className?: string;
  width?: number;
  height?: number;
  sizes?: string;
  style?: CSSProperties;
  priority?: boolean;
  onLoad?: () => void;
};

function isLocalImage(src: string) {
  return src.startsWith("/") || src.startsWith("data:") || src.startsWith("blob:");
}

export function AdaptivePreviewImage({
  src,
  alt,
  className,
  width = 960,
  height = 540,
  sizes = "(max-width: 768px) 100vw, 640px",
  style,
  priority = false,
  onLoad,
}: AdaptivePreviewImageProps) {
  if (isLocalImage(src)) {
    return (
      <Image
        alt={alt}
        className={className}
        height={height}
        onLoad={() => onLoad?.()}
        priority={priority}
        sizes={sizes}
        src={src}
        style={style}
        unoptimized={src.startsWith("data:") || src.startsWith("blob:")}
        width={width}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      alt={alt}
      className={className}
      decoding="async"
      height={height}
      loading={priority ? "eager" : "lazy"}
      onLoad={() => onLoad?.()}
      src={src}
      style={style}
      width={width}
    />
  );
}
