// Carte « bientôt » utilisée par les onglets pas encore construits.
import { h } from '../ui.js';

export function soon(emoji, titre, items) {
  return h('div', { class: 'card' },
    h('div', { class: 'placeholder', style: { padding: '16px 0 20px' } },
      h('div', { class: 'big' }, emoji), h('div', { class: 'card-title' }, titre)),
    h('div', { class: 'list soon-list' }, items.map((t) => h('div', { class: 'row' }, h('div', { class: 'grow' }, t)))));
}
