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
- À la création ou au renouvellement d'un compte, exiger un mot de passe personnel et unique, jamais réutilisé sur un autre site, d'au moins 12 caractères; conseiller une phrase secrète longue et difficile à deviner.
- La consigne d'unicité est obligatoire. L'application ne prétend pas pouvoir vérifier gratuitement qu'un mot de passe n'a jamais été utilisé ailleurs.
- Ne jamais exposer de création de compte publique; la création et la réinitialisation passent par des parcours réservés aux personnes habilitées et Supabase Auth.
- La protection automatique contre les mots de passe compromis n'est pas activée sur l'offre gratuite; elle pourra être réévaluée lors d'un passage à l'offre Pro.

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
- Une première interface de connexion commune est reliée à Supabase Auth; elle ne propose aucune inscription publique.
- Le rôle Webmaster global peut ouvrir une première page de gestion et créer un établissement; les autres espaces sont encore en construction.
- Les autres modules, le contrôle complet des permissions, les délégations parentales et leurs politiques RLS doivent être construits et testés avant utilisation réelle.
- Les modules non encore développés ne doivent pas être présentés comme fonctionnels.

## Identifiant unique et dossier élève
- Chaque élève reçoit automatiquement un identifiant permanent au format `EEL-AAAA-AAAA-0001`, par exemple `EEL-2026-2027-0001`.
- Le millésime correspond à l'année scolaire de première création du dossier; le compteur numérique est global à la plateforme, séquentiel et n'est jamais réutilisé.
- L'identifiant reste attaché à l'élève lors d'un changement de classe ou d'établissement. Les inscriptions scolaires sont enregistrées séparément du dossier permanent de l'élève.
- Une barre de recherche par identifiant, nom ou prénom est disponible dans les espaces du Webmaster, du fondateur, du directeur, du personnel administratif habilité et des enseignants.
- Les tableaux de bord affichent des indicateurs issus de Supabase. Le total des élèves et les classes accessibles sont cliquables et ouvrent les listes correspondantes.
- Cliquer sur un élève ouvre sa fiche avec les informations d'identité et les inscriptions visibles pour le rôle connecté.
- Le Webmaster peut consulter les dossiers de tous les établissements; l'administration d'un établissement est limitée à cet établissement; l'enseignant est limité aux classes qui lui sont affectées.
- Les notes, absences, devoirs, parents, paiements et autres rubriques de la fiche seront affichés uniquement après la construction de leurs modules et règles d'accès respectifs.
