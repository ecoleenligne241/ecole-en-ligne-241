# Web School 241 — Déploiement Netlify (secours)

Cloudflare Workers est la cible de déploiement officielle. Netlify reste une solution de secours historique et ne doit pas être configuré comme déploiement de production concurrent.

## Paramètres Netlify
- Dépôt : `ecoleenligne241/ecole-en-ligne-241`
- Branche : `main`
- Répertoire à publier : `public`
- Commande de build : aucune (site HTML statique)
- Fichier de configuration : `netlify.toml`

La publication est limitée aux ressources du site dans `public/`; ne pas remplacer ce répertoire par la racine du dépôt.

## Déploiement officiel Cloudflare
Le déploiement Cloudflare Workers est lancé automatiquement par GitHub Actions lors d'un push sur `main`. Voir [`DEPLOIEMENT_CLOUDFLARE.md`](DEPLOIEMENT_CLOUDFLARE.md) pour les prérequis et secrets.

## Avant tout usage réel
1. Vérifier les politiques RLS et les migrations sur un projet Supabase de test distinct.
2. Corriger et tester les actions Edge Function appelées par l'interface.
3. Vérifier l'invitation et l'activation des responsables, sans supposer qu'un mot de passe saisi dans le formulaire est déjà appliqué.
4. Tester les parcours Webmaster, direction, personnel, enseignant et parent avec des comptes fictifs.
5. Tester les photos, le stockage, les notifications et la PWA sur téléphone.
6. Faire une sauvegarde et obtenir une validation explicite avant tout déploiement de production.

## Limites de sécurité connues
- Le bouton de suppression définitive d'un établissement est volontairement inactif dans l'interface.
- L'archive JSON actuellement proposée ne contient pas les fichiers binaires du stockage.
- La fonction `create-school-head-invite` ne couvre pas toutes les actions que l'interface lui envoie. Voir `AUDIT_TECHNIQUE_ET_BLOQUANTS.md`.
- Les migrations présentes ne constituent pas à elles seules une installation complète d'une base Supabase vierge.
- Ne jamais ajouter une clé Supabase `service_role` dans le navigateur, dans ce dépôt ou dans Netlify.

## Nature du déploiement
Netlify sert les fichiers front-end. Il ne crée pas automatiquement les tables Supabase, les politiques RLS ou les fonctions Edge. Ces éléments doivent être déployés et vérifiés séparément dans un environnement de test avant toute mise en production.
