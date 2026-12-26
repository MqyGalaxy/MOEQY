import type { Lang } from './content';

export const emailAddress = 'mail@moeqy.com';
export const mailto = `mailto:${emailAddress}`;
export const contactHref = (lang: Lang) => `${lang === 'zh-CN' ? '' : `/${lang}`}/about/#contact-us`;
export const contactCopy = {
  'zh-CN': { heading: '联系方式', send: '发送邮件', music: '网易云音乐' },
  en: { heading: 'Get in touch', send: 'Send an email', music: 'NetEase Music' },
  ja: { heading: 'お問い合わせ', send: 'メールを送る', music: 'NetEase Music' },
} as const;
