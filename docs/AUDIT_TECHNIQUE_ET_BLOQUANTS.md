# Web School 241 — Audit technique de la branche prototype-tests

Date de l'audit : 11 décembre 2026  
Périmètre : `index.html`, `prototype-test.html`, ressources PWA, fonction Edge et migrations SQL présentes dans cette branche.

## 1. Inventaire

- `index.html` : interface principale, environ 249 Ko, application HTML/CSS/JavaScript intégrée.
- `prototype-test.html` : petite simulation locale séparée. Elle n'est pas le même produit que l'application principale.
- `manifest.webmanifest`, `sw.js`, trois icônes SVG : socle PWA.
- `supabase/functions/create-school-head-invite/index.ts` : une fonction Edge.
- Plusieurs migrations SQL : registre élèves/classes, identifiants, branding, capacité de stockage, espaces de travail.
- Référentiel fonctionnel décrivant le périmètre visé et les modules qui restent à construire.

## 2. Fonctions repérées dans l'application principale

- Connexion Supabase Auth et résolution du profil/rôle.
- Espaces Webmaster et établissement, navigation mobile et notifications.
- Création d'établissements, logos, responsables et fiches établissement.
- Liste/recherche d'élèves, classes et détails d'élèves.
- Liens parent-enfant, espace parent et consultation des établissements associés.
- Présences et sorties, cantine/réservations, blog, assistance et notifications.
- Compression/conversion d'images, personnalisation de l'identité visuelle et installation PWA.
- Statistiques, mesure de stockage, gestion de statut, export JSON d'archive.
- Le fichier contient une clé Supabase publique de type publishable. Aucune clé service-role n'a été détectée dans le code client examiné. Une clé publique n'est sûre que si toutes les tables et fonctions sont correctement protégées par RLS et autorisations serveur.

## 3. Points positifs

- L'application est livrée sous forme de fichier HTML autonome côté interface.
- Le service worker et le manifeste fournissent une base d'installation PWA.
- Les valeurs de plusieurs zones dynamiques sont échappées avec `escapeHtml`.
- La logique de séparation des vues par rôle est déjà présente.
- Les numéros d'élèves et d'établissements sont générés côté base dans les migrations correspondantes.
- Le bouton de suppression définitive affiche explicitement qu'elle n'est pas activée : il ne lance pas une suppression risquée.

## 4. Bloquants avant production

### Bloquant A — Contrat de la fonction Edge incomplet
L'interface appelle `create-school-head-invite` avec plusieurs actions : invitation, mise à jour du responsable, réinitialisation du mot de passe, statistiques/stockage, assistance et autres opérations. Le fichier Edge présent ne traite que le flux d'invitation initiale et ignore les autres actions. Ces parcours échoueront ou recevront une réponse incohérente tant que les actions ne seront pas séparées ou implémentées avec leurs validations serveur.

### Bloquant B — Création et activation du responsable
Le formulaire transmet un mot de passe initial, mais la fonction Edge examinée génère un lien d'invitation Supabase et ne définit pas ce mot de passe reçu. L'interface annonce pourtant que le responsable peut se connecter immédiatement avec le mot de passe saisi. Ce message ne correspond pas au comportement serveur observé. Le lien d'activation redirige en outre vers la branche `main`, pas vers la branche de test.

### Bloquant C — Suppression multi-établissements non implémentée
Le bouton Supprimer est volontairement inactif. Aucune fonction serveur transactionnelle de suppression d'établissement et de nettoyage des relations/comptes/fichiers n'a été trouvée dans les fichiers examinés. La règle demandée (préserver un parent ou un membre encore lié à une autre école, supprimer les comptes devenus orphelins uniquement après contrôle) doit être codée et testée côté serveur. Ne pas la remplacer par des suppressions directes depuis le navigateur.

### Bloquant D — Autorisations RLS à revoir
Une migration crée une politique de mise à jour de profil permettant à un utilisateur de mettre à jour sa propre ligne, sans restriction de colonnes dans cette politique. À elle seule, cette règle ne limite pas les champs modifiables comme le rôle ou l'établissement. Il faut vérifier les politiques existantes, ajouter une protection serveur/trigger ou une RPC restreinte, puis tester qu'un utilisateur ne peut jamais s'attribuer un rôle supérieur ni changer son école.

### Bloquant E — Migrations incomplètes pour une base neuve
Les migrations de cette branche s'appuient sur des objets préexistants, par exemple `schools`, `profiles`, `private.is_webmaster_admin()` et `student_guardians`. D'autres tables utilisées par l'interface ne sont pas créées par les migrations présentes dans cette branche (notamment certains objets de cantine, notifications, présence, blog et demandes d'assistance). Cette branche n'est donc pas un kit d'installation Supabase complet.

### Bloquant F — Comptabilité et stock
La migration de l'espace personnel ajoute des tables de caisse et d'inventaire, mais la partie comptabilité de l'interface Webmaster utilise aussi des objets financiers de plateforme qui ne sont pas créés dans les migrations fournies ici. Vérifier les tables, les fonctions d'agrégation, les règles de rôle et la cohérence des montants avant usage réel.

## 5. Risques et améliorations à traiter

- La fonction Edge utilise `Access-Control-Allow-Origin: *`. Même avec authentification, il est préférable de limiter les origines aux domaines de test et de production autorisés.
- Le flux d'activation accepte un minimum de 8 caractères dans l'interface alors que le référentiel exige 12 caractères.
- Le fichier HTML comporte de nombreuses constructions `innerHTML` et `insertAdjacentHTML`. Plusieurs données sont échappées, mais chaque chemin doit être audité pour éviter les injections XSS, en particulier les noms, descriptions, commentaires, URL et attributs.
- Les ressources HEIC et Supabase JS sont chargées depuis jsDelivr : le chargement dépend donc de ce CDN et d'une connexion réseau.
- Le service worker met en cache le shell de l'application. Il faut tester la mise à jour du cache et les scénarios hors-ligne après chaque version.
- Le manifeste utilise des icônes distantes du stockage Supabase alors que des icônes locales sont aussi présentes. Harmoniser les sources pour rendre l'installation plus résiliente.
- La fonction de sauvegarde indique elle-même que les fichiers binaires du stockage ne sont pas exportés.
- La protection contre la sélection de texte est présente, avec exceptions pour les champs éditables. Elle ne constitue pas une protection de confidentialité : les données restent accessibles par les outils du navigateur et les API autorisées.

## 6. Tests à exécuter avant validation

1. Connexion, déconnexion, session expirée, activation et réinitialisation.
2. Tentatives d'accès croisé entre deux écoles avec chaque rôle.
3. Modification de profil par un utilisateur standard : interdiction de changer son rôle ou son école.
4. Création d'école avec logo, responsable et coordonnées GPS, y compris en cas d'échec partiel.
5. Attribution d'enseignants et restriction aux classes affectées.
6. Parents liés à plusieurs écoles et consultation de leurs enfants.
7. Présences, sorties, notifications, cantine et blog.
8. Comptabilité, paiements, dépenses, stock et exports.
9. Pause, reprise, archivage et suppression simulée.
10. Installation PWA, cache, mise à jour et affichage sur Android.
11. Vérification des erreurs réseau, erreurs Supabase et journaux serveur.

## 7. Conclusion

La branche est une base front-end riche et un prototype connecté à Supabase, mais elle n'est pas encore prête pour une exploitation scolaire réelle. La publication statique sur un site Netlify de test est possible avec la configuration fournie ; elle ne rend pas les fonctions backend manquantes opérationnelles et ne vaut pas validation de sécurité.

Aucune suppression réelle ni aucun déploiement de production n'a été exécuté pendant cet audit.
