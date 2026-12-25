import { mascots, type MascotMood } from './mascots';
export const interests = [
  { id: 'acgn', mood: 'cat', color: '#e65097', paper: '#fdeaf3', icon: 'comic', accent: 'open-book', accentColor: '#3cb6c0' },
  { id: 'video', mood: 'good', color: '#45b9c8', paper: '#e8f8f8', icon: 'camcorder', accent: 'notes', accentColor: '#ef749d' },
  { id: 'game', mood: 'smile', color: '#785978', paper: '#f0eaf4', icon: 'gamepad', accent: 'pixel-heart', accentColor: '#ff6787' },
  { id: 'more', mood: 'thinking', color: '#ed9ec2', paper: '#fff0f6', icon: 'bulb', accent: 'pencil', accentColor: '#d96b9c' },
] as const satisfies readonly {
  id: string; mood: MascotMood; color: string; paper: string; icon: string; accent: string; accentColor: string;
}[];
export const interestImage = (mood: MascotMood) => `/images/moeqyGirl/${mascots[mood]}`;
