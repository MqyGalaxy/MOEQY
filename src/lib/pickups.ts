import data from '../data/pickups.json';
import { translations, type Lang } from './content';
import { pickupText, playerId } from './pickup-data.mjs';

export interface Pickup {
  id: string;
  poster: string;
  video?: string;
  title: string;
  category: string;
  status: string;
  date?: string;
  description: string;
  cta: string;
  href: string;
  titleHref: string;
  mediaLabel: string;
  player?: string;
  watchHref?: string;
}

export function getPickups(lang: Lang): Pickup[] {
  const items = data.filter((item: { enabled?: boolean; id: string }) => item.enabled !== false);
  if (!items.length) throw new Error('首页大屏至少需要一张启用的画面。');
  return items.map((item: { id: string; poster: string; video?: string; date?: string; player?: string }) => {
    const copy = pickupText(item, lang, translations[lang]);
    const bv = item.video && playerId(item.player);
    return {
      id: item.id,
      poster: item.poster,
      video: item.video,
      date: item.date,
      ...copy,
      status: item.date ? item.date.replaceAll('-', '.') : copy.status,
      titleHref: copy.titleHref || copy.href,
      mediaLabel: copy.mediaLabel || copy.title,
      player: bv ? item.player : undefined,
      watchHref: bv ? 'https://www.bilibili.com/video/' + bv + '/' : undefined,
    };
  });
}
