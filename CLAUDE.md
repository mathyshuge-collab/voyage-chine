# Voyage Chine — consignes pour Claude

PWA statique (GitHub Pages) pour un voyage en Chine du 25.12.2026 au 08.01.2027 : Chongqing puis Shanghai, au départ de Genève.
Un seul utilisateur, sur iPhone. L'utilisateur est débutant avec Git : c'est toi qui fais tout (validation, commit, push).
**Réponds en français. N'écris jamais le prénom de l'utilisateur, ni dans l'app ni dans les données.**

## Ajouter ou modifier un élément (cas le plus fréquent)

Objectif : très peu de tokens. **Ne relis pas le projet.** Ne touche qu'à `data/voyage.json`.
Pour voir les ids existants et la fin d'une section, utilise `grep -n '"id"' data/voyage.json` plutôt que de lire tout le fichier.

1. **Choisir la section** :
   - `vols` : un vol ;
   - `hotels` : un hôtel ;
   - `activites` : quelque chose avec une **date** (l'heure est facultative) ;
   - `idees` : quelque chose sans date, pas encore placé dans un jour.
2. **Trouver les infos du lieu** (recherche web si besoin) :
   - le nom en caractères chinois et l'adresse en chinois, au format `城市+区+路+号`, par exemple `重庆市渝中区民族路177号` ;
   - les coordonnées **WGS-84** (celles d'OpenStreetMap ou de Wikipédia) avec 4 décimales. **Pas** celles d'Amap/Gaode, qui sont en GCJ-02 et décalées de quelques centaines de mètres. Une source Amap ou Baidu donne des coordonnées décalées, cherche plutôt sur OSM ou Wikipédia ;
   - les horaires et le prix si on les trouve. Sinon, laisse `""` ;
   - `site` : une page qui explique le lieu. Prends Wikipédia (en français si elle existe), un site officiel ou un article fiable. Sinon, mets une recherche Bing `https://www.bing.com/search?q=<nomZh nom ville>`, qui fonctionne aussi en Chine.
3. **Choisir la catégorie** parmi les `id` de `categories` : `restos`, `cafes` (cafés et desserts), `sorties` (bars), `shopping`, `visite` (visites et culture), `spectacles` (spectacles et parcs d'attractions), `excursions` (hors de la ville). La couleur néon de chaque catégorie n'est définie qu'à cet endroit. Elle sert à la carte, à la légende, aux filtres et à l'agenda. Pour ajouter une catégorie, ajoute une ligne avec `id`, `nom`, `emoji` et `couleur` (`#RRGGBB` vif, lisible sur fond sombre). La couleur des idées et des hôtels se règle dans `affichage`.
   **Statut** : un élément daté dont l'horaire n'est pas définitif porte `"provisoire": true`, et l'app affiche alors « à confirmer ». Quand l'utilisateur donne une date ou une heure définitive, **retire `provisoire`** de cet élément. Pour un vol pas encore acheté, mets `"statut": "a-reserver"`, et l'app affiche « à réserver ». Retire-le quand le vol est réservé.
4. **Choisir un `id` stable** : en minuscules, avec des tirets, préfixé par `vol-`, `hot-`, `act-` ou `idee-`, par exemple `act-temple-jade`.
   **Ne change jamais l'id d'un élément existant** : le téléphone y rattache les cases cochées, les photos et les dépenses.
   Pour transformer une idée en activité, déplace l'objet de `idees` vers `activites` **en gardant son id `idee-…`** (accepté dans `activites`), puis ajoute `date` (et `heure`).
5. **Vérifier** : `node scripts/check-data.mjs`. Ça doit afficher `✓ voyage.json valide`. Corrige toute ligne `✗`.
6. **Publier** :
   ```bash
   git add data/voyage.json && git commit -m "Ajout : <quoi>" && git push
   ```
   Le push demande d'être lancé hors bac à sable : le jeton GitHub est dans le gestionnaire d'identifiants Windows.
7. **Confirmer en une phrase**, par exemple : « Ajouté : Temple de Jade (visite, Chongqing, 28 déc. à 10:00). Rafraîchis l'app d'ici une minute. »

Inutile de changer `VERSION` dans `sw.js` pour une modification de données.

## Formats

Heures : toujours en **heure locale** du lieu, au format `HH:MM`. Dates : `AAAA-MM-JJ`. Durées : en minutes.

```jsonc
// vols : depart/arrivee en heure locale de chaque aéroport ; terminal facultatif
{ "id": "vol-gva-pek", "numero": "LX 196", "compagnie": "Swiss",
  "de":   { "iata": "GVA", "ville": "Genève", "aeroport": "Aéroport de Genève", "terminal": "M", "fuseau": "Europe/Zurich", "lat": 46.2381, "lng": 6.1090 },
  "vers": { "iata": "CKG", "ville": "Chongqing", "aeroport": "Chongqing Jiangbei", "terminal": "T3", "fuseau": "Asia/Shanghai", "lat": 29.7192, "lng": 106.6417 },
  "depart": "2026-12-25T12:30", "arrivee": "2026-12-26T07:45", "notes": "" }

// hotels : départ = jour où l'on quitte l'hôtel ; ville = id de "villes"
{ "id": "hot-xxx", "nom": "", "nomZh": "", "adresseZh": "", "ville": "chongqing",
  "lat": 0, "lng": 0, "arrivee": "2026-12-26", "depart": "2027-01-02", "tel": "", "notes": "" }

// activites (date obligatoire) — idees : même format SANS date ni heure
{ "id": "act-xxx", "nom": "", "nomZh": "", "categorie": "visite", "ville": "chongqing",
  "date": "2026-12-27", "heure": "10:00", "duree": 60,
  "adresseZh": "", "lat": 0, "lng": 0, "prix": "", "horaires": "", "notes": "" }
```

Autres sections :
- `jours` : une note par date, affichée dans l'agenda et sur Aujourd'hui, par exemple `"2026-12-31": "Éviter le Bund le soir"` ;
- `rappels` : `{ "id": "rap-…", "date", "heure", "texte", "lie": "vol-retour" }`, affiché dans l'agenda. Un rappel lié à un vol fixe l'heure de l'alerte « il est temps de partir » de ce vol ;
- `villes` : ajoute une ville si un lieu en est hors, comme pour Chengdu. Si elle n'est pas couverte par `scripts/fetch-tiles.mjs`, ajoute la zone et relance le script.

Coordonnées : OpenStreetMap via Nominatim (`https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=cn&q=…`, 1 requête par seconde) donne directement du WGS-84. Une adresse introuvable va dans les notes avec ⚠️. Un lieu sans coordonnées n'apparaît pas sur la carte.

Fuseaux : `Asia/Shanghai` pour toute la Chine (UTC+8, sans heure d'été), `Europe/Zurich` pour Genève (UTC+1 en hiver).
Dans une même journée, l'ordre est donné par `heure`, puis par le champ facultatif `ordre` (nombre).

## Section `pratique` de voyage.json

`urgences`, `consulats` (source : eda.admin.ch), `checklists` (listes par défaut ; ids `chk-…`/`val-…` stables, l'utilisateur peut en ajouter ou masquer dans l'app), `phrases` (`cat`, `fr`, `zh`, `py` = pinyin avec tons), `metro` (fichiers SVG dans `metro/`). Pour ajouter une phrase ou un élément de check-list, ajoute une ligne au même format.

## Décodeur de menus

Source : `scripts/plats-source.mjs` (une ligne `P(...)` par plat, plus le lexique). Après une modification, lance `node scripts/build-plats.mjs` (hors bac à sable). Il cherche les photos libres Wikimedia Commons et les liens Wikipédia, puis écrit `data/plats.json` et `plats/img/`. Ne modifie pas `data/plats.json` à la main.

## Thèmes, qualité de l'air, carte à découvrir

- `themes` dans voyage.json, plus `"theme"` sur chaque ville. Un thème = `accent`, `accent2`, `accent3`, `accentClair` (mode clair) et `encre` (texte des boutons). Code : `js/theme.js`.
- Qualité de l'air : `js/air.js` (Open-Meteo Air Quality, cache 2 h).
- Carte à découvrir : `js/decouverte.js`. La trace GPS est stockée dans IndexedDB (magasin `trace`), jamais dans le dépôt.

## Données d'exemple

Les éléments avec `"exemple": true` sont fictifs. Quand l'utilisateur demande de les supprimer, retire tous les objets portant `"exemple": true` dans `vols`, `hotels`, `activites` et `idees`, puis vérifie et publie.

## Ce qui ne va JAMAIS dans le dépôt (public)

Codes de réservation, cartes d'embarquement, numéros de passeport ou d'assurance, documents, données personnelles.
L'utilisateur les saisit dans l'app, et ils restent sur l'iPhone (IndexedDB). Si l'utilisateur t'en donne un, rappelle-lui de le saisir dans l'app.

## Architecture (seulement si on modifie le code)

- `index.html`, `css/app.css` (base) + `css/hud.css` (thème futuriste, titre néon « Voyage des croquettes »), `js/app.js` (démarrage, onglets), `js/data.js` (modèle et fuseaux horaires), `js/store.js` (IndexedDB), `js/ui.js` (feuilles, icônes, sons), `js/views/*.js` (un fichier par onglet).
- `sw.js` : hors ligne. **Incrémente `VERSION` et mets à jour la liste `SHELL` à chaque changement de code.**
- Aucune ressource externe (CDN, Google Fonts…) : tout est dans le dépôt, à cause des blocages en Chine. Police système `-apple-system`.
- Données du téléphone : magasin `etat`, qui associe un id à `{ fait, plan:{date,heure} }`, plus `depenses`, `journal`, `documents`, `prive`, `cache`, `reglages`.
- Carte : MapLibre 5.24 dans `vendor/maplibre/`, style dans `js/map-style.js`, onglet dans `js/views/carte.js`. Les tuiles OSM (build Protomaps) sont dans `tiles/` et sont générées par `node scripts/fetch-tiles.mjs` (zones : monde z0-4, Chine z5-7, Chongqing, Shanghai et Chengdu z8-14). Après `npm i`, il suffit d'ajouter une zone dans ce script et de le relancer pour couvrir un nouveau lieu, par exemple une excursion. Polices des étiquettes : `vendor/fonts/` ; le chinois est rendu par la police système.
- Tester en local : `node scripts/serve.mjs` → http://localhost:5173. Pour simuler une date, ajoute `?now=2026-12-28T10:00:00%2B08:00` à l'adresse.
- Le site : https://mathyshuge-collab.github.io/voyage-chine/
