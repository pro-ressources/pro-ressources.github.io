import React from 'react';
import type { Supplier, SortField } from '../../types/supplier';
import { useSupplierSearch } from './useSupplierSearch';
import { getSupplierBadgeClass } from '../../utils/directoryLogic';
import './directory.css';

interface SupplierDirectoryProps {
  suppliers?: Supplier[];
  isLoading?: boolean;
  isAdmin?: boolean;
  onEditSupplier?: (supplier: Supplier) => void;
  onDeleteSupplier?: (docId: string) => void;
}

// Jeu de données de démonstration / fallback si aucun prop n'est fourni
const DEFAULT_SUPPLIERS: Supplier[] = [
  {
    docId: '1',
    nom: 'Würth France',
    categorie: 'Quincaillerie',
    desc: 'Fournisseur de quincaillerie, fixation, visserie et outillage pour professionnels.',
    produit: 'Visserie, chevilles, charnières, consommables atelier',
    lien: 'https://www.wurth.fr',
  },
  {
    docId: '2',
    nom: 'Dispano',
    categorie: 'Bois',
    desc: 'Spécialiste du négoce de bois, panneaux, bardages et parquets.',
    produit: 'Panneaux MDF, contreplaqué, bois massif, mélaminé',
    lien: 'https://www.dispano.fr',
  },
  {
    docId: '3',
    nom: 'Blum',
    categorie: 'Quincaillerie',
    desc: 'Fabricant de ferrures pour meubles et systèmes de tiroirs coulissants haut de gamme.',
    produit: 'Charnières CLIP top, tiroirs LEGRABOX, coulisses MOVENTO',
    lien: 'https://www.blum.com',
  },
  {
    docId: '4',
    nom: 'Isover (Saint-Gobain)',
    categorie: 'Isolation',
    desc: 'Solutions d’isolation thermique et acoustique pour cloisons et plafonds.',
    produit: 'Laine de verre, laine de roche, membranes étanchéité',
    lien: 'https://www.isover.fr',
  },
  {
    docId: '5',
    nom: 'Legrand',
    categorie: 'Électricité',
    desc: 'Spécialiste mondial des infrastructures électriques et réseaux d’information du bâtiment.',
    produit: 'Appareillage Céliane/Mosaic, goulottes, disjoncteurs, éclairage',
    lien: 'https://www.legrand.fr',
  },
  {
    docId: '6',
    nom: 'Point.P',
    categorie: 'Carrelage',
    desc: 'Négoce de matériaux de construction, carrelage sol et mur pour agenceurs.',
    produit: 'Carrelages grand format, faïence, mortiers-colles, profilés',
    lien: 'https://www.pointp.fr',
  },
  {
    docId: '7',
    nom: 'ArcelorMittal Profil',
    categorie: 'Métal',
    desc: 'Fabricant de profilés métalliques, tôles et ossatures pour agencement.',
    produit: 'Cornières, tubes acier, profilés aluminium, tôles perforées',
    lien: 'https://constructalia.arcelormittal.com',
  },
  {
    docId: '8',
    nom: 'Finsa',
    categorie: 'Bois',
    desc: 'Fabricant de solutions en bois technique, MDF innovant et placages décoratifs.',
    produit: 'Fibracolor teinté dans la masse, panneaux hydrofuges',
    lien: 'https://www.finsa.com',
  },
];

export const SupplierDirectory: React.FC<SupplierDirectoryProps> = ({
  suppliers = DEFAULT_SUPPLIERS,
  isLoading = false,
  isAdmin = false,
  onEditSupplier,
  onDeleteSupplier,
}) => {
  const {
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
    totalSuppliersCount,
    filteredCount,
    totalFavoritesCount,
    hasActiveFilters,
    resetFilters,
  } = useSupplierSearch({ suppliers });

  // Rendu de l'indicateur de tri sur les colonnes
  const renderSortIndicator = (field: SortField) => {
    if (sortConfig.field !== field) {
      return <i className="bi bi-arrow-down-up ms-1 text-white-50" style={{ fontSize: '0.75rem' }} />;
    }
    return sortConfig.order === 'asc' ? (
      <i className="bi bi-sort-alpha-down ms-1 text-warning" />
    ) : (
      <i className="bi bi-sort-alpha-up ms-1 text-warning" />
    );
  };

  return (
    <div className="supplier-directory-container">
      {/* ── 1. En-tête & Barre de recherche multi-critères ────────────── */}
      <div className="card-custom mb-3 p-3">
        <div className="row g-2 align-items-center">
          {/* Champ de recherche avec bouton vider (✕) */}
          <div className="col-lg-8 col-md-7">
            <div className="position-relative">
              <div className="input-group">
                <span className="input-group-text bg-white border-end-0 ps-3">
                  <i className="bi bi-search text-muted" />
                </span>
                <input
                  type="text"
                  className="form-control form-control-custom border-start-0 pe-5"
                  placeholder="Recherche intelligente (nom, description, produit... tolérant aux fautes)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Rechercher un fournisseur"
                />
              </div>

              {/* Bouton ✕ pour effacer rapidement la saisie */}
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => setSearchQuery('')}
                  title="Effacer la recherche"
                  aria-label="Effacer la recherche"
                >
                  <i className="bi bi-x-circle-fill" />
                </button>
              )}
            </div>
          </div>

          {/* Bouton Toggle Favoris uniquement */}
          <div className="col-lg-4 col-md-5 d-flex gap-2">
            <button
              type="button"
              className={`btn w-100 d-flex align-items-center justify-content-center gap-2 ${
                favoritesOnly ? 'btn-warning text-dark fw-bold' : 'btn-outline-secondary'
              }`}
              style={{ borderRadius: '10px', height: '48px' }}
              onClick={() => setFavoritesOnly((prev) => !prev)}
              aria-pressed={favoritesOnly}
            >
              <i className={`bi ${favoritesOnly ? 'bi-star-fill text-dark' : 'bi-star'}`} />
              <span>Favoris uniquement</span>
              <span className={`badge ${favoritesOnly ? 'bg-dark text-white' : 'bg-light text-dark'} ms-1`}>
                {totalFavoritesCount}
              </span>
            </button>
          </div>
        </div>

        {/* ── 2. Puces de filtrage rapide par catégorie ────────────── */}
        <div className="mt-3 pt-3 border-top">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <span className="small text-muted fw-semibold">
              <i className="bi bi-tags me-1" />
              Filtrer par catégorie :
            </span>

            {/* Compteur dynamique */}
            <span className="small text-muted">
              <strong>{filteredCount}</strong> fournisseur{filteredCount > 1 ? 's' : ''} trouvé
              {filteredCount > 1 ? 's' : ''} sur {totalSuppliersCount}
            </span>
          </div>

          <div className="category-chips-bar" role="tablist">
            {categoriesWithCounts.map(({ name, count }) => {
              const isAll = name === 'ALL';
              const label = isAll ? 'Tous' : name;
              const isActive = selectedCategory === name;

              return (
                <button
                  key={name}
                  type="button"
                  className={`category-chip ${isActive ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(name)}
                  role="tab"
                  aria-selected={isActive}
                >
                  <span>{label}</span>
                  <span className="chip-count">({count})</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── 3. Tableau des fournisseurs ────────────────────────────── */}
      <div className="card-custom p-0 overflow-hidden shadow-sm">
        {isLoading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary mb-2" role="status">
              <span className="visually-hidden">Chargement...</span>
            </div>
            <p className="text-muted small">Chargement des fournisseurs...</p>
          </div>
        ) : filteredSuppliers.length === 0 ? (
          /* État vide propre et informatif */
          <div className="text-center py-5 px-3">
            <div className="mb-3 text-muted">
              <i className="bi bi-search display-5 text-secondary opacity-50" />
            </div>
            <h5 className="fw-bold mb-1">Aucun fournisseur trouvé</h5>
            <p className="text-muted small mb-4">
              {hasActiveFilters
                ? 'Aucun résultat ne correspond à votre recherche ou aux filtres sélectionnés.'
                : "Aucun fournisseur n'est encore enregistré dans la base de données."}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="btn btn-outline-primary btn-sm px-3"
                onClick={resetFilters}
              >
                <i className="bi bi-arrow-counterclockwise me-1" />
                Réinitialiser les filtres
              </button>
            )}
          </div>
        ) : (
          <div className="table-responsive">
            <table className="table table-custom table-hover m-0">
              <thead>
                <tr>
                  <th
                    className="ps-4 clickable-header"
                    onClick={() => toggleSort('nom')}
                    title="Trier par nom de fournisseur"
                  >
                    Fournisseur {renderSortIndicator('nom')}
                  </th>
                  <th
                    className="clickable-header"
                    onClick={() => toggleSort('categorie')}
                    title="Trier par catégorie"
                  >
                    Catégorie {renderSortIndicator('categorie')}
                  </th>
                  <th
                    className="clickable-header"
                    onClick={() => toggleSort('desc')}
                    title="Trier par description"
                  >
                    Description {renderSortIndicator('desc')}
                  </th>
                  <th
                    className="clickable-header"
                    onClick={() => toggleSort('produit')}
                    title="Trier par produit"
                  >
                    Produits & Spécialités {renderSortIndicator('produit')}
                  </th>
                  <th className="text-end pe-4" style={{ minWidth: '130px' }}>
                    Action
                  </th>
                </tr>
              </thead>
              <tbody>
                {filteredSuppliers.map((supplier) => {
                  const isFav = favorites.has(supplier.docId);
                  const badgeClass = getSupplierBadgeClass(supplier.categorie);

                  return (
                    <tr key={supplier.docId} className="table-row-hover">
                      {/* Fournisseur + Favori */}
                      <td className="ps-4">
                        <div className="d-flex align-items-center">
                          <button
                            type="button"
                            className={`btn-fav me-2 ${isFav ? 'active' : ''}`}
                            onClick={() => toggleFavorite(supplier.docId)}
                            title={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                            aria-label={isFav ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                          >
                            <i className={`bi ${isFav ? 'bi-star-fill' : 'bi-star'}`} />
                          </button>
                          <span className="fw-bold text-dark">{supplier.nom}</span>
                        </div>
                      </td>

                      {/* Catégorie (cliquable pour filtrer) */}
                      <td>
                        <span
                          className={`badge badge-soft ${badgeClass}`}
                          onClick={() => setSelectedCategory(supplier.categorie)}
                          title={`Filtrer uniquement sur « ${supplier.categorie} »`}
                          role="button"
                        >
                          {supplier.categorie}
                        </span>
                      </td>

                      {/* Description */}
                      <td className="text-muted small">
                        {supplier.desc || '—'}
                      </td>

                      {/* Produits */}
                      <td>
                        <span className="small">{supplier.produit || '—'}</span>
                      </td>

                      {/* Actions */}
                      <td className="text-end pe-4">
                        <div className="d-inline-flex align-items-center gap-1">
                          {/* Boutons d'édition admin */}
                          {isAdmin && (
                            <>
                              {onEditSupplier && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-light text-primary"
                                  onClick={() => onEditSupplier(supplier)}
                                  title="Modifier le fournisseur"
                                >
                                  <i className="bi bi-pencil-fill" />
                                </button>
                              )}
                              {onDeleteSupplier && (
                                <button
                                  type="button"
                                  className="btn btn-sm btn-light text-danger"
                                  onClick={() => onDeleteSupplier(supplier.docId)}
                                  title="Supprimer le fournisseur"
                                >
                                  <i className="bi bi-trash-fill" />
                                </button>
                              )}
                            </>
                          )}

                          {/* Lien Visiter */}
                          {supplier.lien ? (
                            <a
                              href={supplier.lien}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="btn btn-visit btn-sm"
                              title={`Visiter le site de ${supplier.nom}`}
                            >
                              <span>Visiter</span>
                              <i className="bi bi-box-arrow-up-right small" />
                            </a>
                          ) : (
                            <span className="text-muted small">—</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default SupplierDirectory;
