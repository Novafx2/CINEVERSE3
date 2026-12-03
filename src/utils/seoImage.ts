import { MovieItem } from '../types/movie';

/**
 * Optimizes Cloudinary asset URLs cleanly via `f_auto,q_auto` (WebP/AVIF + smart compression)
 * and responsive width transforms while leaving local or non-Cloudinary URLs untouched.
 */
export function getOptimizedImageUrl(url: string | undefined, width?: number): string {
  if (!url) return '';
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return url;
  }

  // Avoid double-transforming URLs that already include f_auto or q_auto
  const [prefix, rest] = url.split('/image/upload/');
  if (!rest || rest.startsWith('f_auto') || rest.includes('/f_auto,')) {
    return url;
  }

  const transforms = ['f_auto', 'q_auto'];
  if (width && width > 0) {
    transforms.push(`c_limit,w_${width}`);
  }
  return `${prefix}/image/upload/${transforms.join(',')}/${rest}`;
}

export function getOptimizedSrcSet(url: string | undefined, widths: number[] = [320, 480, 640]): string | undefined {
  if (!url || !url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) {
    return undefined;
  }
  return widths
    .map(w => `${getOptimizedImageUrl(url, w)} ${w}w`)
    .join(', ');
}

export function getDescriptivePosterAlt(movie: Pick<MovieItem, 'title' | 'releaseYear' | 'genres' | 'type'>): string {
  const genreLabel = (movie.genres || []).slice(0, 2).join(' & ');
  const mediaKind = movie.type === 'tv' ? 'TV series' : 'movie';
  const yearPart = movie.releaseYear ? ` (${movie.releaseYear})` : '';
  return genreLabel
    ? `${movie.title}${yearPart} — ${genreLabel} ${mediaKind} poster`
    : `${movie.title}${yearPart} — ${mediaKind} poster`;
}

export function getDescriptiveBackdropAlt(movie: Pick<MovieItem, 'title' | 'releaseYear' | 'genres' | 'type'>): string {
  const mediaKind = movie.type === 'tv' ? 'TV series' : 'movie';
  const yearPart = movie.releaseYear ? ` (${movie.releaseYear})` : '';
  return `${movie.title}${yearPart} — ${mediaKind} scene backdrop`;
}
