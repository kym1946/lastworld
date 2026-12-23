# LASTWORLD, version 0.1

## Mise en ligne
1. Créez un projet sur supabase.com. Dans SQL Editor, exécutez `schema.sql`.
2. Authentication > Sign In / Providers : laissez « Confirm email » activé.
3. Authentication > URL Configuration : mettez l’adresse publique du site (Site URL et Redirect URLs).
4. Envoyez ce dossier dans un dépôt GitHub.
5. Sur render.com : New > Web Service. Build : `npm install`. Start : `npm start`.
6. Ajoutez les variables de `.env.example` (SUPABASE_URL, SUPABASE_ANON_KEY, TURN_*). HTTPS est fourni par Render.
7. Pour de vrais utilisateurs, configurez un SMTP dans Supabase (l’envoi intégré est très limité).

En local : `npm install`, puis `node --env-file=.env server.js`.

## Test à deux
Deux comptes, deux appareils, même partie, micro activé, casque conseillé. Testez aussi un téléphone en 4G (nécessite souvent TURN ; le déplacement exige un clavier).

## Fait (non testé)
Inscription, vérification e-mail, connexion, mot de passe oublié, profils, parties publiques et privées, codes, positions calculées par le serveur, chat, vocal de proximité.

## Reste à faire
Gameplay des 8 scénarios, 3D et avatars, React/TypeScript, gestion du compte (modification, suppression), reconnexion automatique, amis, progression, boutique, modération (blocage, signalement), réglages, pages légales, protection des mineurs, tests.

## Limites
Une seule instance serveur ; les parties disparaissent au redémarrage. Vocal en pair-à-pair : à éprouver quand beaucoup de joueurs sont proches.
