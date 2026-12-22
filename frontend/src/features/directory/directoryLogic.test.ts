import { describe, it, expect } from 'vitest';
import {
  escapeHtml,
  getSupplierBadgeClass,
  extractUniqueCategories,
  filterAndSortSuppliers
} from '../../../../src/utils/directoryLogic.js';

describe('Suite de tests unitaires — Annuaire Fournisseurs', () => {

  const mockSuppliers = [
    { docId: '1', nom: 'Würth France', categorie: 'Quincaillerie', desc: 'Fixation et outillage pro' },
    { docId: '2', nom: 'Dispano', categorie: 'Bois', desc: 'Panneaux et bois massif' },
    { docId: '3', nom: 'Isover', categorie: 'Isolation', desc: 'Laine de verre' },
    { docId: '4', nom: 'Legrand', categorie: 'Électricité', desc: 'Appareillage' },
    { docId: '5', nom: 'ArcelorMittal', categorie: 'Métal', desc: 'Profilés acier' },
    { docId: '6', nom: 'Blum', categorie: 'Quincaillerie', desc: 'Charnières et tiroirs' },
  ];

  // ── 1. Échappement HTML (Sécurité XSS) ─────────────────────────
  describe('Sécurité XSS (escapeHtml)', () => {
    it('échappe les balises script et attributs malveillants', () => {
      expect(escapeHtml('<script>alert("xss")</script>')).toBe('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(escapeHtml('Fournisseur "test" & fils')).toBe('Fournisseur &quot;test&quot; &amp; fils');
      expect(escapeHtml("<img src='x' onerror='alert(1)'>")).toBe('&lt;img src=&#039;x&#039; onerror=&#039;alert(1)&#039;&gt;');
    });

    it('gère les valeurs non-chaînes sans planter', () => {
      expect(escapeHtml(null)).toBe('');
      expect(escapeHtml(undefined)).toBe('');
      expect(escapeHtml(123)).toBe('');
    });
  });

  // ── 2. Couleurs des Badges ─────────────────────────────────────
  describe('Classes de badges (getSupplierBadgeClass)', () => {
    it('attribue les bonnes couleurs selon la catégorie', () => {
      expect(getSupplierBadgeClass('Quincaillerie')).toBe('badge-purple');
      expect(getSupplierBadgeClass('Bois')).toBe('badge-orange');
      expect(getSupplierBadgeClass('Isolation')).toBe('badge-green');
      expect(getSupplierBadgeClass('Électricité')).toBe('badge-blue');
      expect(getSupplierBadgeClass('Métal')).toBe('badge-blue');
      expect(getSupplierBadgeClass('Carrelage')).toBe('badge-teal');
    });

    it('attribue une couleur harmonieuse et déterministe pour une nouvelle catégorie personnalisée', () => {
      const b1 = getSupplierBadgeClass('Outillage');
      const b2 = getSupplierBadgeClass('Outillage');
      expect(b1).toBe(b2);
      expect(b1.startsWith('badge-')).toBe(true);
    });
  });

  // ── 3. Extraction dynamique des catégories ─────────────────────
  describe('Extraction des catégories uniques (extractUniqueCategories)', () => {
    it('extrait toutes les catégories uniques et triées sans doublons', () => {
      const cats = extractUniqueCategories(mockSuppliers);
      expect(cats).toEqual(['Bois', 'Électricité', 'Isolation', 'Métal', 'Quincaillerie']);
    });

    it('ignore les catégories nulles ou vides', () => {
      const mixed = [{ categorie: 'Bois' }, { categorie: '' }, { categorie: null }, { categorie: 'Bois' }];
      expect(extractUniqueCategories(mixed)).toEqual(['Bois']);
    });
  });

  // ── 4. Filtrage et Tri ─────────────────────────────────────────
  describe('Filtrage et Tri (filterAndSortSuppliers)', () => {
    it('filtre par recherche textuelle (insensible à la casse)', () => {
      const res = filterAndSortSuppliers(mockSuppliers, { search: 'wü' });
      expect(res).toHaveLength(1);
      expect(res[0].nom).toBe('Würth France');
    });

    it('filtre par catégorie', () => {
      const res = filterAndSortSuppliers(mockSuppliers, { category: 'Quincaillerie' });
      expect(res).toHaveLength(2);
      expect(res.map(s => s.nom)).toEqual(['Blum', 'Würth France']);
    });

    it('combine recherche et catégorie', () => {
      const res = filterAndSortSuppliers(mockSuppliers, { search: 'bl', category: 'Quincaillerie' });
      expect(res).toHaveLength(1);
      expect(res[0].nom).toBe('Blum');
    });

    it('trie par nom de Z à A quand sortOrder = -1', () => {
      const res = filterAndSortSuppliers(mockSuppliers, { sortCol: 'nom', sortOrder: -1 });
      expect(res[0].nom).toBe('Würth France');
      expect(res[res.length - 1].nom).toBe('ArcelorMittal');
    });

    it('trie par catégorie', () => {
      const res = filterAndSortSuppliers(mockSuppliers, { sortCol: 'categorie', sortOrder: 1 });
      expect(res[0].categorie).toBe('Bois');
    });

    it('cherche simultanément dans le nom, la description et les produits avec insensibilité aux accents', () => {
      // Recherche 'outillage' présent dans la description de Würth
      const resDesc = filterAndSortSuppliers(mockSuppliers, { search: 'outillage' });
      expect(resDesc).toHaveLength(1);
      expect(resDesc[0].nom).toBe('Würth France');

      // Recherche sans accent 'electricite' qui trouve 'Électricité'
      const resAccent = filterAndSortSuppliers(mockSuppliers, { search: 'electricite' });
      expect(resAccent).toHaveLength(1);
      expect(resAccent[0].nom).toBe('Legrand');

      // Recherche 'acier' présent dans la description d'ArcelorMittal
      const resAcier = filterAndSortSuppliers(mockSuppliers, { search: 'acier' });
      expect(resAcier).toHaveLength(1);
      expect(resAcier[0].nom).toBe('ArcelorMittal');
    });

    it('filtre uniquement les favoris quand favoritesOnly est actif', () => {
      const favSet = new Set(['1', '3']);
      const res = filterAndSortSuppliers(mockSuppliers, { favoritesOnly: true, favoriteIds: favSet });
      expect(res).toHaveLength(2);
      expect(res.map(s => s.nom)).toEqual(['Isover', 'Würth France']);
    });

    it('exclut rigoureusement les propositions pending et rejected de la vue publique', () => {
      const mixed = [
        { docId: '1', nom: 'Fournisseur Approuvé', status: 'approved', categorie: 'Bois' },
        { docId: '2', nom: 'Proposition En Attente', status: 'pending', categorie: 'Quincaillerie' },
        { docId: '3', nom: 'Proposition Refusée', status: 'rejected', categorie: 'Isolation' },
        { docId: '4', nom: 'Fournisseur Historique Sans Statut', categorie: 'Métal' },
      ];

      // Vue publique par défaut (includePending = false) : seuls approved et historiques
      const publicRes = filterAndSortSuppliers(mixed);
      expect(publicRes).toHaveLength(2);
      expect(publicRes.map(s => s.nom)).toEqual(['Fournisseur Approuvé', 'Fournisseur Historique Sans Statut']);

      // Vue modération admin (includePending = true)
      const adminRes = filterAndSortSuppliers(mixed, { includePending: true });
      expect(adminRes).toHaveLength(4);
    });

    it('ignore les catégories des propositions non approuvées dans extractUniqueCategories par défaut', () => {
      const mixed = [
        { nom: 'A', categorie: 'Bois', status: 'approved' },
        { nom: 'B', categorie: 'NouvelleCatEnAttente', status: 'pending' },
        { nom: 'C', categorie: 'CatRefusee', status: 'rejected' },
      ];
      expect(extractUniqueCategories(mixed)).toEqual(['Bois']);
      expect(extractUniqueCategories(mixed, true)).toEqual(['Bois', 'CatRefusee', 'NouvelleCatEnAttente']);
    });

    it('retourne un tableau vide si les données sont invalides', () => {
      expect(filterAndSortSuppliers(null)).toEqual([]);
      expect(filterAndSortSuppliers(undefined)).toEqual([]);
    });
  });
});

