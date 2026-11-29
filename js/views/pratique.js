// Onglet « Pratique » — provisoire, construit à l'étape 4.
import { shell } from '../ui.js';
import { soon } from './soon.js';

export default {
  mount(root) {
    const s = shell(root, { title: 'Pratique' });
    s.sub.textContent = 'Étape 4';
    s.body.append(soon('🧳', 'Bientôt ici', [
      'Mode taxi', 'Fiche urgence', 'Météo', 'Documents', 'Budget et convertisseur', 'Check-lists', 'Phrases utiles', 'Plans de métro',
    ]));
  },
};
