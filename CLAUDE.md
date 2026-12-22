# ProRessources

Ressources techniques et outils métier pour l'agencement et la menuiserie : annuaire fournisseurs, calculatrices, devis PDF, bibliothèque 3D, administration. Répondre en français.

Détail complet : `CONTEXTE.md` (local, non versionné).

## Structure
- **V1 active** : `index.html` + `src/` (Bootstrap 5, JS natif, Firebase Auth et Firestore).
- **V2 en migration, partielle** : `frontend/` (React 18, TypeScript, Vite, Vitest).
- **API** : `backend/` (FastAPI, SQLAlchemy, ReportLab, SQLite en local).
- **Legacy** : `api/` (ancien serveur Flask).

## Lancer
```powershell
cd backend; .\.venv\Scripts\uvicorn app.main:app --host 127.0.0.1 --port 8000
```
```powershell
python -m http.server 3000 --bind 127.0.0.1
```
Aperçu comme en ligne (sans backend) : `http://pages.localhost:3000`
```powershell
cd frontend; npm.cmd run dev
```
Tests : `cd frontend; npm.cmd run test:run`

## Règles
- Sauvegarder la base avant de la modifier.
- Ne rien supprimer sans mon accord.
- Tester après chaque correction.
- Aucun push sans ma demande.
- Au début d'une tâche sur un bug, lire `AUDIT.md` (local, non versionné) si besoin.

## Git
- Dépôt : `pro-ressources/pro-ressources.github.io` (public).
- Aucun push sans demande explicite. Jamais de push forcé.
- Le tag local `v-2025` marque la version publiée en 2025 : ne pas le déplacer.
- Les fichiers de la version 2025 absents du dossier (`app.js`, `style.css`, `logo*.png`, `3d/`, `LICENSE`, `README.md`) restent suivis : ne pas committer leur suppression (`git add -A`, `git commit -a`) sans accord.

## Données
Ne jamais versionner : `*.db`, `.env`, `api/data/`, clés de compte de service, `CONTEXTE.md`, données clients.

## Avant mise en ligne
- L'API accepte des identités non vérifiées (`backend/app/core/security.py`) : ne pas l'exposer en l'état.
- Upload du logo : `src/app.js` envoie `logo`, l'API attend `file`.
- `manifest.json` et `sw.js` pointent vers `logo.png` à la racine.
