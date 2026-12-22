import { describe, it, expect } from 'vitest';
import {
  calculatePanelWeight,
  calculatePaintSurface,
  convertInchToMm,
  convertMmToInch,
  calculateStairExpert,
  calculateCeilingGrid,
  calculateFloorTiling
} from '../../../../src/utils/pureCalculators.js';

describe('Suite de tests unitaires — Moteur de Calcul ProRessources', () => {

  // ── 1. Poids Panneau ──────────────────────────────────────────
  describe('Poids Panneau', () => {
    it('calcule correctement un panneau standard 2500x1200x19mm en MDF (750 kg/m3)', () => {
      expect(calculatePanelWeight(2500, 1200, 19, 750)).toBe(42.75);
    });

    it('gère les entrées nulles ou négatives en retournant 0', () => {
      expect(calculatePanelWeight(0, 1200, 19, 750)).toBe(0);
      expect(calculatePanelWeight(2500, -100, 19, 750)).toBe(0);
    });
  });

  // ── 2. Surface Peinture ───────────────────────────────────────
  describe('Surface Peinture', () => {
    it('calcule la surface nette mur - déductions', () => {
      // Mur de 5m x 2.5m = 12.5m2, déduction porte 2.1m2 -> 10.4m2
      expect(calculatePaintSurface(5, 2.5, 2.1)).toBe(10.4);
    });

    it('ne retourne jamais de surface négative', () => {
      expect(calculatePaintSurface(2, 2, 10)).toBe(0);
    });
  });

  // ── 3. Convertisseur Pouces / Millimètres ──────────────────────
  describe('Convertisseur Inch / Mm', () => {
    it('convertit 1 pouce en 25.40 mm', () => {
      expect(convertInchToMm(1)).toBe('25.40');
      expect(convertInchToMm(2.5)).toBe('63.50');
    });

    it('convertit 25.4 mm en 1.000 pouce', () => {
      expect(convertMmToInch(25.4)).toBe('1.000');
    });

    it('gère les valeurs vides ou invalides', () => {
      expect(convertInchToMm(NaN)).toBe('');
      expect(convertMmToInch(NaN)).toBe('');
    });
  });

  // ── 4. Escalier Expert (Blondel) ──────────────────────────────
  describe('Escalier Expert', () => {
    it('calcule un escalier droit standard (2700mm sol-à-sol, 3500mm reculement)', () => {
      const res = calculateStairExpert({
        heightMm: 2700,
        widthMm: 900,
        runMm: 3500,
        type: 'droit'
      });
      expect(res).not.toBeNull();
      expect(res.nbHauteurs).toBeGreaterThanOrEqual(14);
      expect(res.pasFoulee).toBeGreaterThanOrEqual(580);
      expect(res.pasFoulee).toBeLessThanOrEqual(650);
      expect(res.angleDeg).toBeGreaterThan(25);
      expect(res.angleDeg).toBeLessThan(42);
      expect(res.limonIntM).toBeGreaterThan(4);
    });

    it('retourne null si la hauteur est <= 0', () => {
      expect(calculateStairExpert({ heightMm: 0 })).toBeNull();
    });
  });

  // ── 5. Faux Plafond ───────────────────────────────────────────
  describe('Faux Plafond', () => {
    it('calcule le calepinage et le matériel pour une pièce de 4500x3200mm (dalles 600x600)', () => {
      const res = calculateCeilingGrid({ lengthMm: 4500, widthMm: 3200, tileType: '600-600' });
      expect(res).not.toBeNull();
      expect(res.surfaceM2).toBeCloseTo(14.4, 1);
      expect(res.nbDalles).toBeGreaterThan(0);
      expect(res.nbCornieres).toBe(Math.ceil((4.5 + 3.2) * 2 / 3));
      expect(res.nbPorteurs).toBeGreaterThan(0);
    });
  });

  // ── 6. Carrelage Sol ──────────────────────────────────────────
  describe('Carrelage Sol', () => {
    it('calcule carreaux + colle + plinthes pour 5000x4500mm carreaux 60x60cm', () => {
      const res = calculateFloorTiling({
        roomLengthMm: 5000,
        roomWidthMm: 4500,
        tileLengthCm: 60,
        tileWidthCm: 60
      });
      expect(res).not.toBeNull();
      expect(res.surfaceReelleM2).toBe(22.5);
      expect(res.nbCarreauxFinal).toBeGreaterThan(res.totalCarreauxNet);
      expect(res.typeEnc).toBe('Double (8kg)');
      expect(res.qtyColleKg).toBeGreaterThan(150);
      expect(res.nbPlinthesFinal).toBeGreaterThan(0);
    });
  });
});
