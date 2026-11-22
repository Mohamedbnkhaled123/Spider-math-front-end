/**
 * Optimizes a Cloudinary delivery URL by injecting automatic format (`f_auto`),
 * quality (`q_auto`), and width limit (`w_<maxWidth>,c_limit`) transformations.
 * Pure core utility with zero UI/feature dependencies.
 */
export function optimizeCloudinaryUrl(url: string, maxWidth: number = 1000): string {
  if (!url || typeof url !== 'string') return url;
  if (!url.includes('res.cloudinary.com') || !url.includes('/image/upload/')) return url;
  if (url.includes('/image/upload/f_auto') || url.includes('/image/upload/q_auto')) return url;
  return url.replace('/image/upload/', `/image/upload/f_auto,q_auto,w_${maxWidth},c_limit/`);
}
