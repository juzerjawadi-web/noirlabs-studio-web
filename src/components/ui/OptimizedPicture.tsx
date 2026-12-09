import React from 'react';

interface OptimizedPictureProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  /** Base path relative to public/ without extension (e.g., "fl", "in", "new-sec/1") */
  baseName: string;
  /** Original fallback extension (e.g., "jpg", "jpeg", "png") */
  fallbackExt: 'jpg' | 'jpeg' | 'png';
  /** Responsive widths generated in public/ (e.g., [480, 768, 1280, 1920]) */
  widths?: number[];
  /** Sizes attribute for responsive selection */
  sizes?: string;
  /** Intrinsic width & height to prevent CLS */
  width: number;
  height: number;
  /** Optional priority loading for LCP */
  priority?: boolean;
}

export function OptimizedPicture({
  baseName,
  fallbackExt,
  widths = [480, 768, 1280, 1920],
  sizes = '100vw',
  width,
  height,
  priority = false,
  className,
  style,
  alt,
  ...rest
}: OptimizedPictureProps) {
  const baseUrl = import.meta.env.BASE_URL;

  const buildSrcSet = (format: 'avif' | 'webp') => {
    const entries = widths.map((w) => `${baseUrl}${baseName}-${w}w.${format} ${w}w`);
    entries.push(`${baseUrl}${baseName}.${format} ${width}w`);
    return entries.join(', ');
  };

  return (
    <picture className="contents">
      <source type="image/avif" srcSet={buildSrcSet('avif')} sizes={sizes} />
      <source type="image/webp" srcSet={buildSrcSet('webp')} sizes={sizes} />
      <img
        src={`${baseUrl}${baseName}.${fallbackExt}`}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding={priority ? 'sync' : 'async'}
        fetchPriority={priority ? 'high' : 'auto'}
        className={className}
        style={style}
        {...rest}
      />
    </picture>
  );
}
