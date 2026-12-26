// Shared by Astro and the local editor. Keys match symbols in public/img/icon/news.svg.
export const illustrations = {
  privacy: '隐私安全', policy: '协议更新', language: '语言翻译', video: '影音动态',
  mail: '站内来信', replies: '评论互动', website: '网站更新', launch: '全新启程',
};
export const tones = {
  pink: '樱花粉', aqua: '薄荷青', lilac: '丁香紫', peach: '蜜桃橙', lemon: '柠檬黄',
};

export function resolvePostCover(meta) {
  const image = typeof meta.cover === 'string' ? meta.cover.trim() : '';
  const brand = image === '/images/moeqy-logo.svg' || image === '/images/moeqy-logo.png';
  const illustration = typeof meta.coverIllustration === 'string' && Object.hasOwn(illustrations, meta.coverIllustration)
    ? meta.coverIllustration : 'mail';
  const tone = typeof meta.coverTone === 'string' && Object.hasOwn(tones, meta.coverTone)
    ? meta.coverTone : 'pink';
  return { image, brand, illustration, tone };
}
