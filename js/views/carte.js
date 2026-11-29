// Onglet « Carte » — provisoire, construit à l'étape 3.
import { h } from '../ui.js';

export default {
  mount(root) {
    root.append(h('div', { class: 'map-placeholder' },
      h('div', null, h('div', { class: 'glow' }, 'Carte'), h('div', { class: 'small', style: { opacity: 0.7, marginTop: '8px' } }, 'Arrive à l’étape 3'))));
  },
};
