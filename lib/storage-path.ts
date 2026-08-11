export const BUCKET_URL_MARKER = "/storage/v1/object/public/images/";

/** Caminho dentro do bucket `images`, ou null se a URL não for nossa. */
export function storagePathFromUrl(url: string): string | null {
  const index = url.indexOf(BUCKET_URL_MARKER);
  if (index === -1) return null;
  const path = url.slice(index + BUCKET_URL_MARKER.length);
  if (!path) return null;
  return decodeURIComponent(path);
}
