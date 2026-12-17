import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });

const tools: Record<string, ReadyInfo> = {
  'social-character-counter': t('social-character-counter', 'Count a post the way each platform does: X counts links as 23 and emoji as 2. Shows every limit and what appears before “more”.', 'M4 6h16M4 12h10M4 18h7'),
  'caption-formatter': t('caption-formatter', 'Bold, italic, strikethrough and lists that work in Instagram, LinkedIn and X captions. Select words and pick a style.', 'M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z'),
  'line-break-formatter': t('line-break-formatter', 'Keep the empty lines in your caption when you post it on Instagram or LinkedIn.', 'M4 6h16M4 12h16M4 18h10M18 15v6M15 18h6'),
  'hashtag-formatter': t('hashtag-formatter', 'Tidy hashtags: pull them from a caption or make them from words, remove repeats, CamelCase for reading, and keep to a limit.', 'M5 9h14M5 15h14M10 4 8 20M16 4l-2 16'),
  'thread-splitter': t('thread-splitter', 'Split long text into a numbered thread for X, Threads, Bluesky or Mastodon, broken at sentence ends.', 'M5 4h14v6H5zM5 14h14v6H5zM12 10v4'),
};

export default tools;
