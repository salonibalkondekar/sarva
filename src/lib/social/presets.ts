// Image sizes for social platforms, with the parts each app covers or crops.

export type Guide =
  | { kind: 'rect'; x: number; y: number; w: number; h: number; label: string; keep?: boolean }
  | { kind: 'circle'; cx: number; cy: number; r: number; label: string };

export interface Preset {
  id: string;
  platform: string;
  name: string;
  w: number;
  h: number;
  /** Largest file the platform takes, in bytes. */
  maxBytes?: number;
  guides?: Guide[];
}

export const PRESETS: Preset[] = [
  { id: 'ig-square', platform: 'Instagram', name: 'Post, square', w: 1080, h: 1080, guides: [{ kind: 'rect', x: 135, y: 0, w: 810, h: 1080, label: 'Shown in your profile grid', keep: true }] },
  { id: 'ig-portrait', platform: 'Instagram', name: 'Post, portrait', w: 1080, h: 1350, guides: [{ kind: 'rect', x: 34, y: 0, w: 1012, h: 1350, label: 'Shown in your profile grid', keep: true }] },
  { id: 'ig-grid', platform: 'Instagram', name: 'Post, 3:4', w: 1080, h: 1440 },
  { id: 'ig-story', platform: 'Instagram', name: 'Story or reel', w: 1080, h: 1920, guides: [{ kind: 'rect', x: 0, y: 0, w: 1080, h: 250, label: 'Covered by name and buttons' }, { kind: 'rect', x: 0, y: 1580, w: 1080, h: 340, label: 'Covered by reply box and caption' }] },
  { id: 'x-post', platform: 'X', name: 'Post image', w: 1600, h: 900, maxBytes: 5 * 1024 * 1024 },
  { id: 'x-header', platform: 'X', name: 'Header', w: 1500, h: 500, maxBytes: 5 * 1024 * 1024, guides: [{ kind: 'circle', cx: 170, cy: 470, r: 135, label: 'Profile photo' }, { kind: 'rect', x: 0, y: 0, w: 1500, h: 60, label: 'May be cut off' }, { kind: 'rect', x: 0, y: 440, w: 1500, h: 60, label: '' }] },
  { id: 'li-post', platform: 'LinkedIn', name: 'Post image', w: 1200, h: 627 },
  { id: 'li-square', platform: 'LinkedIn', name: 'Post, square', w: 1200, h: 1200 },
  { id: 'li-banner', platform: 'LinkedIn', name: 'Profile banner', w: 1584, h: 396, maxBytes: 8 * 1024 * 1024, guides: [{ kind: 'rect', x: 0, y: 190, w: 560, h: 206, label: 'Profile photo' }] },
  { id: 'yt-thumb', platform: 'YouTube', name: 'Thumbnail', w: 1280, h: 720, maxBytes: 2 * 1024 * 1024, guides: [{ kind: 'rect', x: 1080, y: 640, w: 180, h: 64, label: 'Video length' }] },
  { id: 'yt-banner', platform: 'YouTube', name: 'Channel banner', w: 2560, h: 1440, maxBytes: 6 * 1024 * 1024, guides: [{ kind: 'rect', x: 0, y: 508, w: 2560, h: 423, label: 'Seen on computers', keep: true }, { kind: 'rect', x: 507, y: 508, w: 1546, h: 423, label: 'Seen everywhere: keep text and logo here', keep: true }] },
  { id: 'fb-post', platform: 'Facebook', name: 'Post image', w: 1200, h: 630 },
  { id: 'fb-cover', platform: 'Facebook', name: 'Page cover', w: 1640, h: 624, guides: [{ kind: 'rect', x: 280, y: 0, w: 1080, h: 624, label: 'Seen on phones', keep: true }] },
  { id: 'pin', platform: 'Pinterest', name: 'Pin', w: 1000, h: 1500 },
  { id: 'tiktok', platform: 'TikTok', name: 'Video cover', w: 1080, h: 1920, guides: [{ kind: 'rect', x: 0, y: 0, w: 1080, h: 160, label: 'Covered by tabs' }, { kind: 'rect', x: 0, y: 1440, w: 1080, h: 480, label: 'Covered by caption' }, { kind: 'rect', x: 940, y: 600, w: 140, h: 840, label: '' }] },
  { id: 'wa-status', platform: 'WhatsApp', name: 'Status', w: 1080, h: 1920 },
  { id: 'og', platform: 'Web', name: 'Link preview (Open Graph)', w: 1200, h: 630 },
];

export const preset = (id: string) => PRESETS.find((p) => p.id === id) ?? PRESETS[0];
