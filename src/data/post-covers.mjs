// Shared by Astro and the local editor. Keys match symbols in public/img/icon/news.svg.
export const illustrations = {
  privacy: '隐私安全', policy: '协议更新', language: '语言翻译', video: '影音动态',
  mail: '站内来信', replies: '评论互动', website: '网站更新', launch: '全新启程',
};
export const tones = {
  pink: '樱花粉', aqua: '薄荷青', lilac: '丁香紫', peach: '蜜桃橙', sky: '晴空蓝', lemon: '柠檬黄',
};

export function resolvePostCover(meta) {
  const image = typeof meta.cover === 'string' ? meta.cover.trim() : '';
  const brand = image === '/images/moeqy-logo.svg' || image === '/images/moeqy-logo.png';
  const illustration = typeof meta.coverIllustration === 'string' && Object.hasOwn(illustrations, meta.coverIllustration)
    ? meta.coverIllustration : 'mail';
  const tone = typeof meta.coverTone === 'string' && Object.hasOwn(tones, meta.coverTone)
    ? meta.coverTone : 'auto';
  return { image, brand, illustration, tone };
}

// Reserve fixed colors first, even when the locked card is later in the list.
// Work on display copies so another list can render the same article independently.
/** @param {ReturnType<typeof resolvePostCover>[]} covers */
export function colorizeCovers(covers) {
  const palette = Object.keys(tones);
  const result = [];
  for (let start = 0; start < covers.length; start += palette.length) {
    const group = covers.slice(start, start + palette.length);
    const available = palette.filter(tone => !group.some(cover => cover.tone === tone));
    let next = 0;
    for (const cover of group) {
      result.push(cover.tone === 'auto' ? { ...cover, tone: available[next++] } : cover);
    }
  }
  return result;
}
