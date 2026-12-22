/**
 * Représentation d'un matériau tel que retourné par GET /api/materials.
 */
export interface Material {
  id: number;
  nom: string;
  fabricant: string | null;
  categorie: string;
  densite: number;
  reference: string | null;
  epaisseurs_mm: string | null;
  actif: boolean;
  created_at: string;
  updated_at: string;
}
