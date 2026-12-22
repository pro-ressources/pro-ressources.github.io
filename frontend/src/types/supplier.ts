/**
 * supplier.ts — Définition des types pour l'Annuaire des Fournisseurs.
 */

export interface Supplier {
  docId: string;
  nom: string;
  categorie: string;
  desc?: string;
  produit?: string;
  lien?: string;
}

export type SortField = 'nom' | 'categorie' | 'produit' | 'desc';
export type SortOrder = 'asc' | 'desc';

export interface SortConfig {
  field: SortField;
  order: SortOrder;
}

export interface CategoryCount {
  name: string;
  count: number;
}
