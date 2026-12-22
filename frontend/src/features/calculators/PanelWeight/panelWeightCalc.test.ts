import { describe, it, expect } from 'vitest';
import { calculatePanelWeight } from './panelWeightCalc';

describe('calculatePanelWeight', () => {
  // ── Cas nominaux ──────────────────────────────────────────────

  it('calcule le poids d\'un panneau MDF 2500×1200×19mm (densité 750)', () => {
    // V = 2.5 × 1.2 × 0.019 = 0.057 m³ → 0.057 × 750 = 42.75 kg
    expect(calculatePanelWeight(2500, 1200, 19, 750)).toBe(42.75);
  });

  it('calcule le poids d\'un panneau Aggloméré 2070×2800×16mm (densité 650)', () => {
    const result = calculatePanelWeight(2070, 2800, 16, 650);
    // V = 2.07 × 2.8 × 0.016 = 0.092736 m³ → × 650 = 60.2784 → arrondi 60.28
    expect(result).toBeCloseTo(60.28, 1);
  });

  it('calcule le poids d\'une tôle acier 1000×2000×2mm (densité 7850)', () => {
    // V = 1 × 2 × 0.002 = 0.004 m³ → × 7850 = 31.4 kg
    expect(calculatePanelWeight(1000, 2000, 2, 7850)).toBe(31.4);
  });

  it('calcule le poids d\'une plaque inox 500×500×1mm (densité 7930)', () => {
    // V = 0.5 × 0.5 × 0.001 = 0.00025 m³ → × 7930 = 1.9825 → arrondi 1.98
    expect(calculatePanelWeight(500, 500, 1, 7930)).toBe(1.98);
  });

  it('gère des petites dimensions (100×100×1mm, densité 750)', () => {
    // V = 0.1 × 0.1 × 0.001 = 0.00001 m³ → × 750 = 0.0075 → arrondi 0.01
    expect(calculatePanelWeight(100, 100, 1, 750)).toBe(0.01);
  });

  // ── Cas limites et validation ─────────────────────────────────

  it('retourne 0 si la longueur est 0', () => {
    expect(calculatePanelWeight(0, 1200, 19, 750)).toBe(0);
  });

  it('retourne 0 si la largeur est négative', () => {
    expect(calculatePanelWeight(2500, -100, 19, 750)).toBe(0);
  });

  it('retourne 0 si l\'épaisseur est 0', () => {
    expect(calculatePanelWeight(2500, 1200, 0, 750)).toBe(0);
  });

  it('retourne 0 si la densité est négative', () => {
    expect(calculatePanelWeight(2500, 1200, 19, -750)).toBe(0);
  });

  it('retourne 0 pour NaN', () => {
    expect(calculatePanelWeight(NaN, 1200, 19, 750)).toBe(0);
  });

  it('retourne 0 pour Infinity', () => {
    expect(calculatePanelWeight(Infinity, 1200, 19, 750)).toBe(0);
  });

  it('retourne 0 si toutes les valeurs sont 0', () => {
    expect(calculatePanelWeight(0, 0, 0, 0)).toBe(0);
  });
});
