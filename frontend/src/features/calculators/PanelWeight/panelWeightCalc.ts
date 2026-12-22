/**
 * Calcule le poids d'un panneau rectangulaire plein.
 *
 * ## Formule
 *
 *     poids (kg) = volume (m³) × densité (kg/m³)
 *     volume = (L / 1000) × (l / 1000) × (ep / 1000)
 *
 * ## Source
 *
 * Masse volumique standard des matériaux de construction.
 *
 * ## Hypothèses
 *
 * - Panneau rectangulaire plein, non alvéolaire.
 * - Densité uniforme sur tout le volume.
 *
 * ## Limites
 *
 * - Ne tient pas compte des panneaux alvéolaires, composites ou perforés.
 * - La densité réelle peut varier selon le fabricant, le lot et l'humidité.
 *
 * @param lengthMm    Longueur en millimètres (doit être > 0)
 * @param widthMm     Largeur en millimètres (doit être > 0)
 * @param thicknessMm Épaisseur en millimètres (doit être > 0)
 * @param densityKgM3 Densité du matériau en kg/m³ (doit être > 0)
 * @returns Poids en kilogrammes, arrondi à 2 décimales. Retourne 0 si une entrée est invalide.
 */
export function calculatePanelWeight(
  lengthMm: number,
  widthMm: number,
  thicknessMm: number,
  densityKgM3: number,
): number {
  // Validation des entrées
  if (
    !Number.isFinite(lengthMm) ||
    !Number.isFinite(widthMm) ||
    !Number.isFinite(thicknessMm) ||
    !Number.isFinite(densityKgM3)
  ) {
    return 0;
  }

  if (lengthMm <= 0 || widthMm <= 0 || thicknessMm <= 0 || densityKgM3 <= 0) {
    return 0;
  }

  // Calcul
  const volumeM3 = (lengthMm / 1000) * (widthMm / 1000) * (thicknessMm / 1000);
  const weightKg = volumeM3 * densityKgM3;

  // Arrondi à 2 décimales
  return Math.round(weightKg * 100) / 100;
}
