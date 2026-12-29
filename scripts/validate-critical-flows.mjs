import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync("public/js/app.js", "utf8");
const html = readFileSync("public/index.html", "utf8");

const loginStart = app.indexOf('$("loginForm").addEventListener');
const loginEnd = app.indexOf("let currentUser=", loginStart);
assert.ok(loginStart >= 0 && loginEnd > loginStart, "Le gestionnaire de connexion doit exister.");
const login = app.slice(loginStart, loginEnd);
assert.match(login, /client\.auth\.signInWithPassword\(/, "La connexion par e-mail doit utiliser Supabase Password Auth.");
assert.match(login, /client\.functions\.invoke\("login-with-phone"/, "La connexion par téléphone doit utiliser la fonction dédiée.");
assert.match(login, /client\.auth\.setSession\(/, "La session issue de la connexion par téléphone doit être installée.");
assert.match(login, /authenticated\s*=\s*true/, "La réussite de l’authentification doit être mémorisée avant le routage.");
assert.match(login, /if\s*\(authenticated\)/, "Une erreur de routage ne doit pas être présentée comme un échec d’identifiants.");

const sessionStart = app.indexOf("async function renderSession(user)");
const sessionEnd = app.indexOf("function applySchoolTheme", sessionStart);
assert.ok(sessionStart >= 0 && sessionEnd > sessionStart, "Le routeur de session doit exister.");
const session = app.slice(sessionStart, sessionEnd);
assert.match(session, /currentUser\s*=\s*user/, "La session authentifiée doit rester disponible.");
assert.match(session, /cover_url/, "La lecture du profil doit utiliser le champ de couverture existant.");
assert.doesNotMatch(session, /auth\.signOut\s*\(/, "Le routage ne doit pas déconnecter automatiquement un compte authentifié.");
assert.match(app, /async function wsSessionTask\([\s\S]*?catch\(err\)/, "Les tâches secondaires doivent isoler leurs erreurs.");

assert.match(app, /currentProfile=profile;currentSchoolData=null;[\s\S]{0,220}loadWebmasterPreferences\(\)/, "Les préférences personnelles doivent être restaurées à chaque connexion.");
assert.match(app, /function webmasterPreferenceKey\(\)\{return "ws-user-preferences-"/, "Les préférences doivent être isolées par compte.");
assert.match(app, /if\(!currentUser\?\.id\|\|!currentProfile\)return;[\s\S]{0,180}collectWebmasterPreferences\(\)/, "Tous les comptes connectés doivent pouvoir enregistrer leurs préférences.");
assert.match(html, /id="accountSettingsPanel"/, "Le panneau Paramètres commun doit exister.");
assert.match(html, /id="settingsAvatarFile"/, "La photo de profil personnelle doit rester modifiable.");
assert.match(html, /id="settingsPersonalCoverFile"/, "La couverture personnelle doit rester indépendante.");
assert.match(html, /id="settingsSchoolLogoFile"/, "Le logo de l’établissement doit rester configurable.");
assert.match(html, /id="settingsSchoolCoverFile"/, "La couverture de l’établissement doit rester configurable.");

console.log("Critical login/session and shared-settings regression checks passed.");


const adminModule = readFileSync("public/js/10-module-10.js", "utf8");
assert.ok(html.includes('<select id="adminStaffRole" required><option value="school_staff">'), "Le sélecteur de fonction doit contenir des options de secours dès le chargement HTML.");
assert.ok(adminModule.includes("function adminEnsureRoleOptions()"), "Les options de fonction doivent être restaurées avant l’ouverture du menu.");
assert.ok(adminModule.includes('addEventListener("pointerdown",adminEnsureRoleOptions)'), "Le menu doit être alimenté avant le clic natif sur mobile.");
assert.ok(adminModule.includes('if(role==="school_director"||adminIsSecretary())'), "Le directeur et la secrétaire doivent pouvoir créer les rôles subordonnés autorisés.");

const plus = readFileSync("public/js/15-universal-plus.js", "utf8");
const styles = readFileSync("public/css/app.css", "utf8");
assert.ok(styles.includes("#adminStaffRole{") && styles.includes("appearance:auto"), "Le sélecteur doit conserver son affichage natif sur mobile.");
assert.match(html, /webschool-universal-plus/, "Le raccourci universel doit être chargé.");
assert.match(plus, /window\.__ws241IsWebmaster/, "Le raccourci doit reconnaître le Webmaster.");
assert.match(plus, /adminCreateStaffBox/, "Le raccourci administrateur doit ouvrir le formulaire de création de personnel existant.");
assert.match(plus, /personnelAddButton/, "Le raccourci Webmaster doit réutiliser l’ajout d’agent existant.");
assert.match(plus, /pointermove/, "Le bouton PLUS doit être déplaçable au pointeur.");
assert.match(plus, /commercial_agent|isAgent/, "Le raccourci doit traiter explicitement le rôle agent.");
assert.doesNotMatch(plus, /Créer un agent.*openAssistantWithPrompt/, "Un administrateur d’établissement ne doit pas pouvoir créer un agent.");
assert.match(plus, /openSchoolAdminAction\("student"\)/, "Le raccourci élève doit ouvrir le formulaire d’inscription existant.");
assert.match(plus, /openSchoolAdminAction\("class"\)/, "Le raccourci classe doit ouvrir la gestion des classes.");
assert.match(styles, /#ws241UniversalPlus\.is-visible/, "Le bouton PLUS doit avoir un état visible.");
assert.match(styles, /data-national-tone="green"/, "Le menu doit proposer l’accent vert.");
assert.match(styles, /data-national-tone="yellow"/, "Le menu doit proposer l’accent jaune.");
assert.match(styles, /data-national-tone="blue"/, "Le menu doit proposer l’accent bleu.");

const agentRequests = readFileSync("supabase/functions/manage-commercial-agent/index.ts", "utf8");
assert.match(agentRequests, /const canCreateAgents = isWebmaster;/, "Seul le Webmaster peut créer un agent.");
assert.doesNotMatch(agentRequests, /isSecretary|school_founder|school_director/, "Aucun rôle d’établissement ne peut créer un agent.");
const memberCreation = readFileSync("supabase/functions/create-school-member/index.ts", "utf8");
const schoolCreation = readFileSync("supabase/functions/create-school-head-invite/index.ts", "utf8");
const passwordActivation = readFileSync("supabase/functions/password-reset-requests/index.ts", "utf8");
assert.match(memberCreation, /const INITIAL_PASSWORD = Deno\.env\.get\("WS241_INITIAL_PASSWORD"\)/, "Le personnel et les parents utilisent le mot de passe initial commun.");
assert.match(memberCreation, /const password = INITIAL_PASSWORD/, "La création de personnel ne demande plus de mot de passe.");
assert.match(memberCreation, /temporaryPassword = INITIAL_PASSWORD/, "Les nouveaux parents reçoivent le mot de passe initial commun.");
assert.match(memberCreation, /canCreateSubordinateAccounts = isWebmaster \|\| isFounder \|\| isDirector \|\| isSecretary/, "Seuls les administrateurs autorisés peuvent créer les comptes subordonnés.");
assert.match(schoolCreation, /password: INITIAL_PASSWORD/, "Les comptes fondateur/directeur utilisent le mot de passe initial commun.");
assert.match(agentRequests, /must_change_password:true/, "Un nouvel agent doit changer son mot de passe à la première connexion.");
assert.match(passwordActivation, /auth\.admin\.updateUserById\(auth\.user\.id, \{ password: newPassword \}\)/, "L'activation enregistre réellement le nouveau mot de passe Auth.");
assert.match(passwordActivation, /new_password/, "Le serveur valide le nouveau mot de passe avant d'autoriser l'accès.");
assert.match(agentRequests, /phone_normalized:normalizedPhone/, "La création d’agent enregistre le téléphone normalisé.");
assert.match(agentRequests, /agentResult\(\{ success:true/, "Les résultats de création d’agent sont renvoyés dans une réponse JSON exploitable.");
assert.match(agentRequests, /const makeDefaultPassword =/, "Le mot de passe provisoire est généré de manière sécurisée côté serveur.");
const storageMigration = readFileSync("supabase/migrations/20261226105116_authorize_secure_school_storage_reallocation_rpc.sql", "utf8");
assert.match(app, /webmaster-position-count/, "Les cartes de postes affichent uniquement le nombre.");
assert.ok(styles.includes("background:linear-gradient(135deg,#f4faff 0%,#e8f3ff 100%)"), "Les cartes de postes doivent utiliser le fond bleu clair.");
assert.match(plus, /openAgentRequest/, "Le PLUS agent doit ouvrir une demande de recrutement.");
assert.match(agentRequests, /action === "request-agent"/, "La demande agent doit être traitée côté serveur.");
assert.match(agentRequests, /crypto.subtle.digest/, "Les références d’identité doivent être hachées.");

assert.match(plus, /Math\.random\(\)/, "La couleur du menu doit être tirée aléatoirement à chaque navigation.");
assert.match(plus, /choices=colors\.filter\(color=>color!==previousTone\)/, "Deux navigations successives ne doivent pas reprendre la même couleur.");
assert.match(app, /auth_user_id,first_name,last_name,phone,email,zone,status,agent_code/, "Le répertoire Webmaster doit relier les fiches agents à leurs comptes.");
assert.match(app, /Compte de connexion · fiche agent à régulariser/, "Les comptes agents sans fiche doivent rester visibles dans le répertoire.");
assert.match(agentRequests, /phoneDigits=phone\.replace\(\/\\D\/g/, "La validation téléphone agent doit retirer correctement les caractères non numériques.");
assert.match(agentRequests, /identityNumber=String\(body\.identity_number\|\|""\)\.trim\(\)\.replace\(\/\\s\+\/g/, "La normalisation du justificatif doit supprimer les espaces.");
assert.match(app, /webmaster-position-details\[open\]/, "Une seule carte de regroupement peut rester ouverte.");
assert.match(styles, /webmaster-position-count[\s\S]*text-align:right/, "Le nombre doit être aligné à droite dans la carte.");

assert.match(storageMigration, /app\.ws241_storage_allocation_rpc/, "La réallocation autorisée par RPC doit être identifiée transactionnellement.");
assert.match(storageMigration, /perform set_config\('app\.ws241_storage_allocation_rpc', 'on', true\)/, "Le marqueur de réallocation est posé uniquement après validation du Webmaster.");
assert.match(storageMigration, /role='webmaster_admin' and school_id is null/, "La RPC conserve le contrôle du rôle Webmaster global.");
assert.match(app, /response\?\.clone\?/, "Les erreurs Edge Function doivent exposer le message serveur utile.");
assert.match(app, /signedOutUrl/, "La déconnexion dispose d'une navigation de secours.");
assert.match(html, /@supabase\/supabase-js@2\.121\.0/, "Le client Auth utilise une version récente et corrigée.");

const webmasterPlus = readFileSync("public/js/15-universal-plus.js", "utf8");
const schoolCreateFunction = readFileSync("supabase/functions/create-school-head-invite/index.ts", "utf8");
assert.match(app, /else if\(page==="create"\)/, "Le routeur Webmaster doit réellement afficher le formulaire de création d’établissement.");
assert.match(plus, /__webschoolNavigate\?\.\("create"\)/, "Le bouton PLUS Webmaster doit ouvrir directement le formulaire de création.");
assert.match(app, /action:"create-school",school:payload/, "La fiche établissement et le responsable doivent être envoyés ensemble.");
assert.match(schoolCreateFunction, /body\.action === "create-school"/, "La fonction serveur doit traiter la création complète d’établissement.");
assert.match(schoolCreateFunction, /auth\.admin\.createUser/, "Le compte responsable doit être créé côté serveur.");
assert.match(schoolCreateFunction, /admin\.from\("profiles"\)\.insert/, "Le profil responsable doit être lié à l’établissement côté serveur.");

const supabaseConsole = readFileSync("public/js/supabase-console.js", "utf8");
assert.match(app, /supabaseButton\.dataset\.page="supabase"/, "Le menu Webmaster doit proposer Supabase.");
assert.match(app, /else if\(page==="supabase"\)/, "La rubrique Supabase doit être routée dans le menu Webmaster.");
assert.match(html, /id="webmasterSupabasePanel"/, "Le panneau de supervision Supabase doit exister.");
assert.match(supabaseConsole, /webmaster-storage-manager/, "La supervision doit utiliser la fonction serveur sécurisée existante.");
assert.match(supabaseConsole, /window\.__ws241IsWebmaster/, "L’accès à la supervision doit être réservé au Webmaster.");
assert.match(supabaseConsole, /bucket_usage/, "Le détail des buckets doit être consultable.");
assert.match(supabaseConsole, /database_usage_bytes/, "La taille réelle de la base doit être affichée.");
assert.match(supabaseConsole, /count:"exact",head:true/, "Le comptage des profils doit être exact sans charger leurs données.");
console.log("Supabase Webmaster read-only console checks passed.");
