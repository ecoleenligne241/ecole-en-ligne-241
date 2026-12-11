# Web School 241 — Référentiel fonctionnel

## Règles générales
- Plateforme multi-établissements, mobile-first, en français.
- Nom visible : **École en ligne 241 / Web School 241**.
- Signature : **Suivi, rigueur et discipline**.
- Couleurs de marque : vert, jaune et bleu.
- Hébergement cible : Netlify. Backend : Supabase. Dépôt source : GitHub.
- Aucun déploiement Netlify sans validation explicite du propriétaire.

## Connexion et comptes
- Aucune inscription publique : aucun bouton « S'inscrire » ou « Créer un compte » sur l'écran public.
- Une page de connexion commune sert tous les profils.
- Les comptes sont créés uniquement par une personne habilitée.
- L'utilisateur choisit son établissement lorsqu'il s'agit d'un compte rattaché à une école, puis saisit son identifiant et son mot de passe.
- Le compte Webmaster est global, sans établissement, et peut se connecter sans sélectionner d'école.
- Après authentification, le rôle et l'établissement déterminent l'espace et les permissions.
- Les mots de passe ne sont jamais stockés dans les tables applicatives.

## Webmaster administrateur principal
- Le premier compte autorisé est le Webmaster administrateur principal.
- Il peut créer des établissements et consulter tous les établissements.
- Il peut activer, mettre en pause, suspendre ou bannir un établissement en cas de manquement contractuel.
- Toute modification de statut doit exiger un motif et être conservée dans un journal d'audit indiquant l'auteur et la date.
- Le Webmaster peut réactiver un établissement lorsque la situation est régularisée.
- Les actions Webmaster sont interdites aux comptes d'établissement.

## Cloisonnement
- Chaque établissement ne voit que ses propres données.
- Les directeurs et personnels autorisés administrent leur établissement selon leurs permissions.
- Les enseignants voient uniquement les classes et élèves qui leur sont affectés.
- Les parents voient uniquement les enfants qui leur sont liés.
- Les règles doivent être imposées au niveau de la base par Row Level Security (RLS), et pas uniquement par des filtres d'interface.

## Périmètre fonctionnel à construire
- Gestion des établissements, utilisateurs, rôles et permissions.
- Élèves, classes, enseignants, parents et délégations parentales.
- Présences, absences, notes, devoirs et rattrapages sous 24 heures.
- Communications, convocations, événements et accusés de réception.
- Cantine, garderie, transport, comptabilité et suivi des paiements.
- Services facultatifs, discipline, urgences, archives et tableaux de bord.
- Capacité et stockage par établissement, alertes et journal des erreurs.

## État de réalisation
- Première fondation Supabase : profils, registre des établissements et journal des changements de statut.
- Le compte Webmaster initial est associé au rôle global `webmaster_admin`.
- Les autres modules et leurs politiques RLS doivent être construits et testés avant utilisation réelle.
- Le prototype HTML existant est une démonstration et ne constitue pas une version fonctionnelle conforme au cahier des charges.
