import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSupplierSearch, normalizeText } from './useSupplierSearch';
import type { Supplier } from '../../types/supplier';

const mockSuppliers: Supplier[] = [
  {
    docId: '1',
    nom: 'Würth France',
    categorie: 'Quincaillerie',
    desc: 'Outillage professionnel et fixation',
    produit: 'Vis à bois, chevilles nylon',
  },
  {
    docId: '2',
    nom: 'Dispano',
    categorie: 'Bois',
    desc: 'Spécialiste panneaux et parquets',
    produit: 'MDF 19mm, contreplaqué okoumé',
  },
  {
    docId: '3',
    nom: 'Legrand Électricité',
    categorie: 'Électricité',
    desc: 'Appareillage et tableaux électriques',
    produit: 'Prises Céliane, disjoncteurs',
  },
  {
    docId: '4',
    nom: 'ArcelorMittal',
    categorie: 'Métal',
    desc: 'Profilés et poutrelles en acier',
    produit: 'Cornières métalliques',
  },
];

describe('useSupplierSearch — Hook de recherche et filtrage avancé', () => {

  // ── 1. Normalisation NFD ──────────────────────────────────────────
  describe('normalizeText', () => {
    it('supprime les accents et met en minuscules', () => {
      expect(normalizeText('Électricité')).toBe('electricite');
      expect(normalizeText('WÜRTH')).toBe('wurth');
      expect(normalizeText('Façade & Châssis')).toBe('facade & chassis');
    });

    it('gère les chaînes vides ou nulles', () => {
      expect(normalizeText(null)).toBe('');
      expect(normalizeText(undefined)).toBe('');
      expect(normalizeText('   ')).toBe('');
    });
  });

  // ── 2. Recherche multi-champs & Tolérance aux fautes (Fuzzy) ────────
  describe('Fuzzy Search multi-champs', () => {
    it('trouve par le nom insensible aux accents', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSearchQuery('electricite');
      });

      expect(result.current.filteredSuppliers).toHaveLength(1);
      expect(result.current.filteredSuppliers[0]?.nom).toBe('Legrand Électricité');
    });

    it('trouve par la description', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSearchQuery('poutrelles');
      });

      expect(result.current.filteredSuppliers).toHaveLength(1);
      expect(result.current.filteredSuppliers[0]?.nom).toBe('ArcelorMittal');
    });

    it('trouve par le champ produit', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSearchQuery('okoume');
      });

      expect(result.current.filteredSuppliers).toHaveLength(1);
      expect(result.current.filteredSuppliers[0]?.nom).toBe('Dispano');
    });

    it('tolère les fautes de frappe légères (ex: "wurt" pour "Würth")', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSearchQuery('wurt');
      });

      expect(result.current.filteredSuppliers).toHaveLength(1);
      expect(result.current.filteredSuppliers[0]?.nom).toBe('Würth France');
    });
  });

  // ── 3. Puces de catégories & Compteurs ──────────────────────────────
  describe('Puces de catégories & Compteurs', () => {
    it('calcule correctement les catégories et leurs compteurs', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      const counts = result.current.categoriesWithCounts;
      const allCount = counts.find((c) => c.name === 'ALL');
      const boisCount = counts.find((c) => c.name === 'Bois');

      expect(allCount?.count).toBe(4);
      expect(boisCount?.count).toBe(1);
    });

    it('filtre par catégorie sélectionnée', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSelectedCategory('Bois');
      });

      expect(result.current.filteredSuppliers).toHaveLength(1);
      expect(result.current.filteredSuppliers[0]?.nom).toBe('Dispano');
    });
  });

  // ── 4. Filtre Favoris uniquement ──────────────────────────────────
  describe('Filtre Favoris', () => {
    it('filtre uniquement sur les favoris actifs', () => {
      const initialFavs = new Set(['2', '3']);
      const { result } = renderHook(() =>
        useSupplierSearch({
          suppliers: mockSuppliers,
          initialFavorites: initialFavs,
        }),
      );

      expect(result.current.totalFavoritesCount).toBe(2);

      act(() => {
        result.current.setFavoritesOnly(true);
      });

      expect(result.current.filteredSuppliers).toHaveLength(2);
      expect(result.current.filteredSuppliers.map((s) => s.docId)).toEqual(['2', '3']);
    });

    it('permet de basculer un favori en direct', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      expect(result.current.favorites.has('1')).toBe(false);

      act(() => {
        result.current.toggleFavorite('1');
      });

      expect(result.current.favorites.has('1')).toBe(true);
      expect(result.current.totalFavoritesCount).toBe(1);
    });
  });

  // ── 5. Tri et Réinitialisation ────────────────────────────────────
  describe('Tri et Réinitialisation', () => {
    it('trie par ordre alphabétique croissant puis décroissant', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      // Tri initial A-Z par nom
      expect(result.current.filteredSuppliers[0]?.nom).toBe('ArcelorMittal');

      // Basculer en Z-A
      act(() => {
        result.current.toggleSort('nom');
      });

      expect(result.current.filteredSuppliers[0]?.nom).toBe('Würth France');
    });

    it('réinitialise tous les filtres en un appel', () => {
      const { result } = renderHook(() =>
        useSupplierSearch({ suppliers: mockSuppliers }),
      );

      act(() => {
        result.current.setSearchQuery('test');
        result.current.setSelectedCategory('Bois');
        result.current.setFavoritesOnly(true);
      });

      expect(result.current.hasActiveFilters).toBe(true);

      act(() => {
        result.current.resetFilters();
      });

      expect(result.current.searchQuery).toBe('');
      expect(result.current.selectedCategory).toBe('ALL');
      expect(result.current.favoritesOnly).toBe(false);
      expect(result.current.hasActiveFilters).toBe(false);
      expect(result.current.filteredSuppliers).toHaveLength(4);
    });
  });
});
