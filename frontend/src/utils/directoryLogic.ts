/**
 * directoryLogic.ts — Utilitaires de présentation et de logique pour l'Annuaire.
 */

const SOFT_PALETTE = [
  'badge-purple',
  'badge-blue',
  'badge-orange',
  'badge-green',
  'badge-teal',
  'badge-amber',
  'badge-pink',
];

/**
 * Retourne la classe CSS du badge selon la catégorie du fournisseur.
 * Attribue une couleur déterministe et harmonieuse même aux nouvelles catégories.
 */
export function getSupplierBadgeClass(category?: string | null): string {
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
