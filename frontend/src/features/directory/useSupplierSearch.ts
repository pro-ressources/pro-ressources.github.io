import { useMemo, useState, useCallback } from 'react';
import Fuse from 'fuse.js';
import type { Supplier, SortField, SortOrder, SortConfig, CategoryCount } from '../../types/supplier';

/**
 * Normalise une chaîne de caractères en supprimant les accents et en passant en minuscules.
 * Ex : "Électricité" -> "electricite"
 */
export function normalizeText(text?: string | null): string {
  if (!text) return '';
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

interface IndexedSupplier extends Supplier {
  _nomNorm: string;
  _descNorm: string;
  _produitNorm: string;
}

interface UseSupplierSearchProps {
  suppliers: Supplier[];
  initialCategory?: string;
  initialSortField?: SortField;
  initialSortOrder?: SortOrder;
  initialFavorites?: Set<string>;
  onToggleFavorite?: (docId: string, isFav: boolean) => void;
}

export function useSupplierSearch({
  suppliers,
  initialCategory = 'ALL',
  initialSortField = 'nom',
  initialSortOrder = 'asc',
  initialFavorites = new Set<string>(),
  onToggleFavorite,
}: UseSupplierSearchProps) {
  // États de filtrage et recherche
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(initialFavorites);
  const [sortConfig, setSortConfig] = useState<SortConfig>({
    field: initialSortField,
    order: initialSortOrder,
  });

  // Gestion des favoris
  const toggleFavorite = useCallback(
    (docId: string) => {
      setFavorites((prev) => {
        const next = new Set(prev);
        const willBeFav = !next.has(docId);
        if (willBeFav) {
          next.add(docId);
        } else {
          next.delete(docId);
        }
        if (onToggleFavorite) {
          onToggleFavorite(docId, willBeFav);
        }
        return next;
      });
    },
    [onToggleFavorite],
  );

  // Pré-indexation avec normalisation NFD pour Fuse.js
  const indexedSuppliers = useMemo<IndexedSupplier[]>(() => {
    return suppliers.map((s) => ({
      ...s,
      _nomNorm: normalizeText(s.nom),
      _descNorm: normalizeText(s.desc),
      _produitNorm: normalizeText(s.produit),
    }));
  }, [suppliers]);

  // Initialisation de l'instance Fuse.js
  const fuse = useMemo(() => {
    return new Fuse(indexedSuppliers, {
      keys: [
        { name: '_nomNorm', weight: 0.5 },
        { name: '_produitNorm', weight: 0.3 },
        { name: '_descNorm', weight: 0.2 },
      ],
      threshold: 0.35, // Tolérance aux fautes de frappe
      ignoreLocation: true,
      minMatchCharLength: 2,
    });
  }, [indexedSuppliers]);

  // Comptage dynamique des éléments par catégorie
  const categoriesWithCounts = useMemo<CategoryCount[]>(() => {
    const countsMap = new Map<string, number>();

    // Base : les fournisseurs qui respectent le filtre favoris (si activé)
    const baseList = favoritesOnly
      ? suppliers.filter((s) => favorites.has(s.docId))
      : suppliers;

    baseList.forEach((s) => {
      const cat = s.categorie?.trim();
      if (cat) {
        countsMap.set(cat, (countsMap.get(cat) || 0) + 1);
      }
    });

    const list: CategoryCount[] = Array.from(countsMap.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

    return [{ name: 'ALL', count: baseList.length }, ...list];
  }, [suppliers, favoritesOnly, favorites]);

  // Filtrage et Tri combinés optimisés par useMemo
  const filteredSuppliers = useMemo(() => {
    let result: IndexedSupplier[] = indexedSuppliers;

    // 1. Filtre Favoris uniquement
    if (favoritesOnly) {
      result = result.filter((s) => favorites.has(s.docId));
    }

    // 2. Filtre par Catégorie
    if (selectedCategory && selectedCategory !== 'ALL') {
      result = result.filter((s) => s.categorie === selectedCategory);
    }

    // 3. Recherche plein texte & Fuzzy Search
    const trimmedQuery = searchQuery.trim();
    if (trimmedQuery) {
      const normalizedQuery = normalizeText(trimmedQuery);
      // Recherche Fuse
      const fuseResults = fuse.search(normalizedQuery);
      const matchedIds = new Set(fuseResults.map((r) => r.item.docId));
      result = result.filter((s) => matchedIds.has(s.docId));
    }

    // 4. Tri multi-colonnes
    const { field, order } = sortConfig;
    const sorted = [...result].sort((a, b) => {
      const valA = (a[field] || '').toString().toLowerCase();
      const valB = (b[field] || '').toString().toLowerCase();
      const cmp = valA.localeCompare(valB, 'fr', { sensitivity: 'base' });
      return order === 'asc' ? cmp : -cmp;
    });

    return sorted;
  }, [indexedSuppliers, favoritesOnly, favorites, selectedCategory, searchQuery, fuse, sortConfig]);

  // Changement de colonne de tri
  const toggleSort = useCallback((field: SortField) => {
    setSortConfig((prev) => {
      if (prev.field === field) {
        return { field, order: prev.order === 'asc' ? 'desc' : 'asc' };
      }
      return { field, order: 'asc' };
    });
  }, []);

  // Réinitialisation de tous les filtres
  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('ALL');
    setFavoritesOnly(false);
    setSortConfig({ field: 'nom', order: 'asc' });
  }, []);

  const totalFavoritesCount = useMemo(() => {
    return suppliers.filter((s) => favorites.has(s.docId)).length;
  }, [suppliers, favorites]);

  const hasActiveFilters = searchQuery.trim() !== '' || selectedCategory !== 'ALL' || favoritesOnly;

  return {
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    favoritesOnly,
    setFavoritesOnly,
    favorites,
    toggleFavorite,
    sortConfig,
    toggleSort,
    categoriesWithCounts,
    filteredSuppliers,
    totalSuppliersCount: suppliers.length,
    filteredCount: filteredSuppliers.length,
    totalFavoritesCount,
    hasActiveFilters,
    resetFilters,
  };
}
