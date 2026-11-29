// Onglet « Souvenirs » — provisoire, construit à l'étape 5.
import { shell } from '../ui.js';
import { soon } from './soon.js';

export default {
  mount(root) {
    const s = shell(root, { title: 'Souvenirs' });
    s.sub.textContent = 'Étape 5';
    s.body.append(soon('📸', 'Bientôt ici', ['Journal du jour (photo + texte)', 'Récap « Wrapped » du voyage', 'Sauvegarde des données du téléphone']));
  },
};
