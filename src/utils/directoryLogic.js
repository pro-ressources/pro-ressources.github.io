/**
 * directoryLogic.js — Logique métier pure pour l'Annuaire Fournisseurs.
 *
 * Découplée du DOM pour permettre tests unitaires et réutilisabilité.
 */

/**
 * N'accepte que les liens web (http, https ou relatifs). Un lien « javascript: »
 * ou « data: » est remplacé par « # ». Le résultat reste à échapper avant insertion.
 * @param {string} url
 * @returns {string}
 */
export function safeUrl(url) {
    if (typeof url !== 'string' || !url.trim()) return '#';
    try {
        const protocole = new URL(url.trim(), 'https://exemple.invalid/').protocol;
        return protocole === 'http:' || protocole === 'https:' ? url.trim() : '#';
    } catch {
        return '#';
    }
}

/**
 * Échappe les caractères HTML dangereux pour prévenir les failles XSS.
 * @param {string} str 
 * @returns {string}
 */
export function escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

/**
 * Normalise une chaîne de caractères en supprimant accents, ponctuation et casse.
 * Ex : "Électricité" -> "electricite"
 * @param {string} text 
 * @returns {string}
 */
export function normalizeText(text) {
    if (!text || typeof text !== 'string') return '';
    return text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
}

const SOFT_PALETTE = ['badge-purple', 'badge-blue', 'badge-orange', 'badge-green', 'badge-teal', 'badge-amber', 'badge-pink'];

/**
 * Retourne la classe CSS du badge selon la catégorie du fournisseur.
 * Attribue une couleur déterministe et harmonieuse même aux nouvelles catégories.
 * @param {string} category 
 * @returns {string}
 */
export function getSupplierBadgeClass(category) {
    if (!category || typeof category !== 'string') return 'badge-gray';

    const normalized = category.trim();

    switch (normalized) {
        case 'Quincaillerie':
            return 'badge-purple';
        case 'Bois':
            return 'badge-orange';
        case 'Isolation':
            return 'badge-green';
        case 'Électricité':
        case 'Electricité':
        case 'Métal':
            return 'badge-blue';
        case 'Carrelage':
            return 'badge-teal';
        default: {
            let hash = 0;
            for (let i = 0; i < normalized.length; i++) {
                hash = (hash << 5) - hash + normalized.charCodeAt(i);
                hash |= 0;
            }
            const index = Math.abs(hash) % SOFT_PALETTE.length;
            return SOFT_PALETTE[index] || 'badge-gray';
        }
    }
}

/**
 * Extrait la liste unique et triée des catégories d'une liste de fournisseurs.
 * @param {Array<Object>} suppliers 
 * @returns {Array<string>}
 */
export function extractUniqueCategories(suppliers, includePending = false) {
    if (!Array.isArray(suppliers)) return [];
    const set = new Set();
    suppliers.forEach(s => {
        const isApprovedOrLegacy = !s.status || s.status === 'approved';
        if (s && (isApprovedOrLegacy || includePending)) {
            if (s.categorie && typeof s.categorie === 'string') {
                const trimmed = s.categorie.trim();
                if (trimmed) set.add(trimmed);
            }
        }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
}

/**
 * Filtre et trie une liste de fournisseurs avec recherche multi-champs,
 * insensibilité aux accents, tolérance et filtre favoris.
 *
 * @param {Array<Object>} suppliers 
 * @param {Object} options 
 * @param {string} options.search Texte recherché (scanné dans nom, desc, produit)
 * @param {string} options.category Catégorie sélectionnée (ou vide pour toutes)
 * @param {string} options.sortCol Colonne de tri ('nom', 'categorie', 'produit', 'desc')
 * @param {number} options.sortOrder 1 pour croissant, -1 pour décroissant
 * @param {boolean} options.favoritesOnly Filtrer uniquement les favoris
 * @param {Set<string>} options.favoriteIds Ensemble des IDs favoris
 * @param {boolean} options.includePending Inclure les propositions non approuvées (admin)
 * @returns {Array<Object>}
 */
export function filterAndSortSuppliers(suppliers, {
    search = '',
    category = '',
    sortCol = 'nom',
    sortOrder = 1,
    favoritesOnly = false,
    favoriteIds = new Set(),
    includePending = false
} = {}) {
    if (!Array.isArray(suppliers)) return [];

    const normSearch = normalizeText(search);
    const searchWords = normSearch ? normSearch.split(/\s+/).filter(Boolean) : [];
    const cat = category ? category.trim() : '';

    // 1. Filtrage
    const filtered = suppliers.filter(item => {
        if (!item) return false;

        // Exclusion stricte des propositions non approuvées (pending, rejected) pour la vue publique
        if (!includePending && item.status && item.status !== 'approved') {
            return false;
        }

        // Filtre Favoris uniquement
        if (favoritesOnly && !favoriteIds.has(item.docId)) {
            return false;
        }

        // Filtre par catégorie
        if (cat && item.categorie !== cat) {
            return false;
        }

        // Recherche multi-champs sans accents
        if (searchWords.length > 0) {
            const haystack = normalizeText(
                (item.nom || '') + ' ' + (item.categorie || '') + ' ' + (item.desc || '') + ' ' + (item.produit || '')
            );

            // Chaque mot saisi doit être présent dans l'un des champs
            const allWordsMatch = searchWords.every(word => haystack.includes(word));
            if (!allWordsMatch) return false;
        }

        return true;
    });

    // 2. Tri multi-colonnes
    filtered.sort((a, b) => {
        const valA = (a[sortCol] || '').toString().toLowerCase();
        const valB = (b[sortCol] || '').toString().toLowerCase();
        return valA.localeCompare(valB, 'fr', { sensitivity: 'base' }) * sortOrder;
    });

    return filtered;
}
