/**
 * env.js — Détecte si le backend FastAPI est disponible.
 *
 * GitHub Pages n'héberge que des fichiers statiques : le backend n'existe
 * qu'en local, sur cette machine.
 */
export const BACKEND_AVAILABLE = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const API_URL = BACKEND_AVAILABLE ? 'http://127.0.0.1:8000/api' : null;
