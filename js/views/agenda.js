// Onglet « Agenda » — provisoire, construit à l'étape 2.
import { shell } from '../ui.js';
import { soon } from './soon.js';

export default {
  mount(root) {
    const s = shell(root, { title: 'Agenda' });
    s.sub.textContent = 'Étape 2';
    s.body.append(soon('🗓️', 'Bientôt ici', [
      'Frise jour par jour', 'Cocher une activité comme faite', 'Placer une idée dans un jour', 'Alerte « il est temps de partir »',
    ]));
  },
};
