/**
 * Client API — toutes les requêtes vers le backend ProRessources.
 *
 * En développement, VITE_API_URL est vide et le proxy Vite redirige /api vers localhost:8000.
 * En production, VITE_API_URL pointe vers l'URL du backend déployé.
 */

import type { Material } from '../types/material';

const API_BASE = import.meta.env.VITE_API_URL || '';

async function fetchJson<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({ detail: `Erreur ${response.status}` }));
    throw new Error(body.detail || `Erreur ${response.status}`);
  }

  return response.json() as Promise<T>;
}

/**
 * Récupère la liste des matériaux actifs.
 * Optionnellement filtrable par catégorie.
 */
export async function fetchMaterials(categorie?: string): Promise<Material[]> {
  const params = new URLSearchParams();
  if (categorie) params.set('categorie', categorie);
  const qs = params.toString();
  return fetchJson<Material[]>(`/api/materials${qs ? `?${qs}` : ''}`);
}
