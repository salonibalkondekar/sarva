import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const img = 'M4 5h16v14H4zM4 15l4-4 4 4 3-3 5 5M15 9h.01';
const r = (d: string) => t('social-image-resizer', d, img);

const tools: Record<string, ReadyInfo> = {
  'social-image-maker': t('social-image-maker', 'Make a post image from words: headline, smaller text, your handle and logo on a colour, gradient or photo. Any platform size.', 'M4 5h16v14H4zM8 10h8M8 14h5'),
  'social-image-resizer': r('Fit one picture to every platform: crop it yourself or keep it whole with blurred or coloured edges. Shows what each app covers. Many sizes at once as a ZIP.'),
  'instagram-post-image': r('Instagram posts at 1080×1080, 1080×1350 or 3:4, with the part your profile grid shows marked.'),
  'instagram-story-image': r('Instagram stories and reels at 1080×1920, with the top and bottom the app covers marked.'),
  'x-post-image': r('X (Twitter) post images at 1600×900: crop or fit with blurred edges so nothing important is cut.'),
  'x-header-image': r('X (Twitter) headers at 1500×500, showing where your profile photo sits over it.'),
  'linkedin-post-image': r('LinkedIn post images at 1200×627 or square, cropped or fitted.'),
  'linkedin-banner-image': r('LinkedIn profile banners at 1584×396, showing the corner your photo covers.'),
  'youtube-thumbnail-image': r('YouTube thumbnails at 1280×720 under the 2 MB limit, with the video-length badge marked.'),
  'youtube-banner-image': r('YouTube channel banners at 2560×1440, with the safe area for text that every device shows.'),
  'og-image-maker': t('social-image-maker', 'Link preview images (Open Graph) at 1200×630: title, description and site name, with a preview of the shared link.', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'),
  'profile-picture-maker': t('profile-picture-maker', 'A round profile picture: crop, swap the background for a colour (done on your device), add a ring or words round the edge.', 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c1-4 4-6 8-6s7 2 8 6'),
};

export default tools;
