// Prononciation en chinois avec la synthèse vocale du téléphone (voix zh-CN si disponible).
import { toast } from './ui.js';

let voixZh = null;
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { voixZh = null; });

export function parler(txt) {
  if (!('speechSynthesis' in window)) return toast('Synthèse vocale indisponible');
  const synth = window.speechSynthesis;
  voixZh ||= synth.getVoices().find((v) => /zh[-_]CN/i.test(v.lang)) || synth.getVoices().find((v) => /^zh/i.test(v.lang)) || null;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(txt.replace(/[/／]/g, '，'));
  u.lang = 'zh-CN'; u.rate = 0.8;
  if (voixZh) u.voice = voixZh;
  synth.speak(u);
}
