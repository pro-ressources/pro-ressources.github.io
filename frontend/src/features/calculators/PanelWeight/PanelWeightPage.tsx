import { useState, useEffect, useCallback } from 'react';
import { calculatePanelWeight } from './panelWeightCalc';
import { fetchMaterials } from '../../../services/api';
import ResultBox from '../../../components/ui/ResultBox';
import type { Material } from '../../../types/material';

/**
 * Page de la calculatrice "Poids Panneau".
 *
 * - Les matériaux sont chargés dynamiquement depuis l'API (PostgreSQL).
 * - La formule pure est isolée dans panelWeightCalc.ts (testée unitairement).
 * - Aucun usage de innerHTML — tout est rendu via JSX.
 */
export default function PanelWeightPage() {
  // ── État ───────────────────────────────────────────────────────
  const [materials, setMaterials] = useState<Material[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lengthMm, setLengthMm] = useState('');
  const [widthMm, setWidthMm] = useState('');
  const [thicknessMm, setThicknessMm] = useState('');
  const [selectedMaterialId, setSelectedMaterialId] = useState('');

  // ── Chargement des matériaux ──────────────────────────────────
  const loadMaterials = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await fetchMaterials();
      setMaterials(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Erreur inconnue';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMaterials();
  }, [loadMaterials]);

  // ── Calcul ────────────────────────────────────────────────────
  const selectedMaterial = materials.find(
    (m) => m.id === Number(selectedMaterialId),
  );
  const density = selectedMaterial?.densite ?? 0;

  const weight = calculatePanelWeight(
    parseFloat(lengthMm) || 0,
    parseFloat(widthMm) || 0,
    parseFloat(thicknessMm) || 0,
    density,
  );

  // ── Rendu ─────────────────────────────────────────────────────
  return (
    <div className="row justify-content-center">
      <div className="col-lg-6 col-md-8">
        <div className="card border-0 shadow-sm rounded-4 p-4">
          {/* En-tête */}
          <div className="d-flex align-items-center mb-4">
            <div className="rounded-circle bg-primary bg-opacity-10 p-3 me-3 text-primary">
              <i className="bi bi-calculator fs-4" />
            </div>
            <div>
              <h4 className="fw-bold m-0">Poids Panneau</h4>
              <small className="text-muted">
                Calcul du poids selon les dimensions et le matériau
              </small>
            </div>
          </div>

          {/* Avertissement */}
          <div
            className="alert alert-warning py-2 mb-4"
            style={{ fontSize: '0.8rem' }}
          >
            <i className="bi bi-exclamation-triangle-fill me-2" />
            <strong>Indicatif :</strong> La densité réelle peut varier selon le
            fabricant et le lot.
          </div>

          {/* Dimensions */}
          <label className="form-label text-muted small">Dimensions (mm)</label>
          <div className="input-group mb-3">
            <input
              type="number"
              className="form-control"
              placeholder="Longueur"
              aria-label="Longueur en mm"
              value={lengthMm}
              onChange={(e) => setLengthMm(e.target.value)}
              min={0}
            />
            <span className="input-group-text">×</span>
            <input
              type="number"
              className="form-control"
              placeholder="Largeur"
              aria-label="Largeur en mm"
              value={widthMm}
              onChange={(e) => setWidthMm(e.target.value)}
              min={0}
            />
          </div>

          {/* Épaisseur */}
          <label className="form-label text-muted small">Épaisseur (mm)</label>
          <input
            type="number"
            className="form-control mb-3"
            placeholder="Ex : 19"
            aria-label="Épaisseur en mm"
            value={thicknessMm}
            onChange={(e) => setThicknessMm(e.target.value)}
            min={0}
          />

          {/* Sélection du matériau */}
          <label className="form-label text-muted small">Matériau</label>
          {loading ? (
            <div className="text-center py-3">
              <div
                className="spinner-border spinner-border-sm text-primary"
                role="status"
              >
                <span className="visually-hidden">Chargement…</span>
              </div>
              <span className="ms-2 text-muted small">
                Chargement des matériaux…
              </span>
            </div>
          ) : error ? (
            <div className="alert alert-danger py-2 small">
              <i className="bi bi-exclamation-circle me-1" />
              {error}
              <button
                className="btn btn-sm btn-outline-danger ms-2"
                onClick={loadMaterials}
              >
                Réessayer
              </button>
            </div>
          ) : (
            <select
              className="form-select mb-3"
              value={selectedMaterialId}
              onChange={(e) => setSelectedMaterialId(e.target.value)}
              aria-label="Choix du matériau"
            >
              <option value="">— Choisir un matériau —</option>
              {materials.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nom} ({m.densite} kg/m³)
                  {m.fabricant ? ` — ${m.fabricant}` : ''}
                </option>
              ))}
            </select>
          )}

          {/* Résultat */}
          <ResultBox label="Poids" value={weight.toFixed(2)} unit="kg" />

          {/* Métadonnées du calcul */}
          {selectedMaterial && weight > 0 && (
            <div className="mt-3 small text-muted fst-italic">
              <div>Matériau : {selectedMaterial.nom}</div>
              <div>Densité utilisée : {selectedMaterial.densite} kg/m³</div>
              {selectedMaterial.reference && (
                <div>Référence : {selectedMaterial.reference}</div>
              )}
              <div className="mt-1">
                Formule : poids = (L × l × ep) / 10⁹ × densité
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
