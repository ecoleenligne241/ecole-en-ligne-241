# Web School 241 — Déploiement Cloudflare Workers

Cloudflare Workers est la cible officielle. Le Worker sert l'application statique depuis `public/`; les migrations Supabase, fonctions Edge, documents internes et fichiers de dépôt ne sont pas inclus dans les assets publiés.

## Configuration GitHub

Ajouter ces secrets au dépôt dans **Settings → Secrets and variables → Actions** :

- `CLOUDFLARE_API_TOKEN` : jeton de compte autorisé à modifier les Workers.
- `CLOUDFLARE_ACCOUNT_ID` : identifiant du compte Cloudflare qui héberge le Worker.

Le workflow `.github/workflows/deploy-cloudflare.yml` valide la configuration pour chaque pull request vers `main`, puis déploie automatiquement après un push ou un merge sur `main`. Un lancement manuel est également disponible dans l'onglet Actions, uniquement depuis `main`.

Le déploiement échoue explicitement si l'un des secrets manque. Les secrets ne sont utilisés que dans le travail de déploiement et ne sont jamais écrits dans le dépôt.

Le dépôt utilise des objets Git SHA-256; le workflow initialise donc le format correspondant avant de récupérer la référence à construire.

## Éviter les déploiements concurrents

Une intégration Cloudflare Workers Builds est déjà reliée au dépôt et son contrôle échoue actuellement. Comme GitHub Actions devient le mécanisme de déploiement officiel, désactiver l'ancien déclenchement Git Cloudflare avant d'activer les secrets, afin qu'un seul système publie le Worker. Les journaux détaillés de ce build ne sont pas accessibles depuis GitHub; consulter le tableau de bord Cloudflare pour diagnostiquer ou désactiver cette intégration.

Netlify reste configuré uniquement comme solution de secours. Désactiver sa publication automatique de production si elle est encore activée; conserver `netlify.toml` limite néanmoins toute publication manuelle de secours à `public/`.

## Ressources publiées

`wrangler.toml` pointe vers `public/`, qui contient uniquement la page d'application, le manifeste PWA, le service worker et les icônes. Garder les documents, migrations, fonctions Supabase et fichiers de développement hors de ce répertoire. Ne pas remplacer le chemin d'assets par la racine du dépôt.

## Vérification après configuration

Après avoir enregistré les secrets, lancer le workflow depuis `main` ou fusionner une pull request. Vérifier que le travail de validation et le déploiement réussissent dans **Actions**, puis contrôler l'URL `workers.dev` indiquée par Wrangler.
