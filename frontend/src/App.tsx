import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Navbar from './components/layout/Navbar';
import PanelWeightPage from './features/calculators/PanelWeight/PanelWeightPage';
import SupplierDirectory from './features/directory/SupplierDirectory';

export default function App() {
  return (
    <BrowserRouter>
      <Navbar />
      <main className="container py-4" style={{ minHeight: '80vh' }}>
        <Routes>
          <Route path="/" element={<Navigate to="/annuaire" replace />} />
          <Route path="/annuaire" element={<SupplierDirectory />} />
          <Route path="/outils/poids-panneau" element={<PanelWeightPage />} />
        </Routes>
      </main>
      <footer className="py-4 bg-white border-top text-center text-muted small">
        ProRessources &copy; 2025–2026 — v2.0 (React + TypeScript)
      </footer>
    </BrowserRouter>
  );
}
