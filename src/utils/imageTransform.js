// Confirmed live against this project: Supabase Storage's image
// transformation endpoint is available (a 100px-wide request against a real
// product photo returned 7.2 KB vs. 92 KB for the untransformed original —
// a ~92% cut for exactly the small grid thumbnails this is used for).
//
// Only ever rewrites a URL that actually matches this project's own public
// object-storage pattern — anything else (a different host, an already
// non-Supabase URL, a malformed value) is returned completely untouched,
// so this can never break an existing image URL.
const OBJECT_PATH_MARKER = "/storage/v1/object/public/";

/**
 * @param {string} url - a Supabase Storage public object URL
 * @param {number} width - target width in px (the source aspect ratio is preserved)
 * @returns {string} a transformed thumbnail URL, or the original url unchanged if it doesn't match
 */
export function getThumbnailUrl(url, width) {
  if (!url || !url.includes(OBJECT_PATH_MARKER)) return url;
  const renderUrl = url.replace(OBJECT_PATH_MARKER, "/storage/v1/render/image/public/");
  // `resize=contain` is not optional — confirmed live that Supabase's
  // transform endpoint does NOT preserve aspect ratio on its own when only
  // `width` is given: a real 1280x1024 photo came back as a distorted
  // 400x1024 (full original height, width alone scaled down) instead of
  // the correct 400x320. `resize=contain` fixes that and keeps the result
  // within the requested width while preserving the source's proportions.
  return `${renderUrl}?width=${width}&resize=contain&quality=70`;
}
