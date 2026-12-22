interface ResultBoxProps {
  label: string;
  value: string;
  unit: string;
  variant?: 'primary' | 'success' | 'warning' | 'danger' | 'info';
}

/**
 * Boîte de résultat réutilisable pour les calculatrices.
 * Affichage clair avec label, valeur et unité.
 */
export default function ResultBox({
  label,
  value,
  unit,
  variant = 'primary',
}: ResultBoxProps) {
  return (
    <div
      className={`p-3 rounded text-center mt-3 bg-light border-start border-4 border-${variant}`}
    >
      <span className="text-muted">{label} : </span>
      <span className={`fw-bold fs-5 text-${variant}`}>{value}</span>
      <span className="text-muted ms-1">{unit}</span>
    </div>
  );
}
