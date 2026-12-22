/**
 * directoryService.js — Service d'accès aux données des Fournisseurs.
 *
 * Gère le cache en mémoire et le fallback localStorage pour un affichage instantané
 * et une résilience maximale contre les coupures réseau.
 */

import { fetchFournisseurs } from './firestore.js';

const CACHE_KEY = 'proressources_suppliers_public';
// L'ancien cache contenait toute la collection, propositions et e-mails compris.
try { localStorage.removeItem('proressources_suppliers_cache'); } catch { /* stockage indisponible */ }
let _memoryCache = null;

/**
 * Récupère la liste des fournisseurs avec mise en cache.
 * @param {boolean} force Rafraîchit les données depuis Firestore
 * @returns {Promise<Array<Object>>}
 */
export async function getSuppliers(force = false) {
    if (!force && _memoryCache && _memoryCache.length > 0) {
        return _memoryCache;
    }

    try {
        const remoteData = await fetchFournisseurs();
        if (Array.isArray(remoteData)) {
            _memoryCache = remoteData;
            try {
                localStorage.setItem(CACHE_KEY, JSON.stringify(remoteData));
            } catch {
                // Quota localStorage dépassé ou navigation privée
            }
            return remoteData;
        }
    } catch (err) {
        console.warn("Échec récupération distante des fournisseurs, tentative fallback cache local:", err);
    }

    // Fallback depuis localStorage si Firestore est temporairement inaccessible
    if (!_memoryCache) {
        try {
            const cached = localStorage.getItem(CACHE_KEY);
            if (cached) {
                _memoryCache = JSON.parse(cached);
                return _memoryCache;
            }
        } catch {
            // Cache invalide ou corrompu
        }
    }

    return _memoryCache || [];
}

/**
 * Invalide le cache local (après ajout, modification ou suppression par l'admin).
 */
export function invalidateSuppliersCache() {
    _memoryCache = null;
    try {
        localStorage.removeItem(CACHE_KEY);
    } catch {
        // Ignorer
    }
}
