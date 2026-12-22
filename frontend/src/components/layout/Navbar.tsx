import { Link, useLocation } from 'react-router-dom';

export default function Navbar() {
  const location = useLocation();

  const navItems = [
    { path: '/annuaire', label: 'Annuaire', icon: 'bi-building' },
    { path: '/outils/poids-panneau', label: 'Outils', icon: 'bi-tools' },
  ];

  return (
    <nav className="navbar navbar-expand-lg sticky-top" style={{ backgroundColor: '#0f172a' }}>
      <div className="container">
        <Link className="navbar-brand text-white fw-bold d-flex align-items-center" to="/">
          <i className="bi bi-buildings-fill me-2 text-warning" />
          ProRessources
        </Link>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#mainNav"
          aria-controls="mainNav"
          aria-expanded="false"
          aria-label="Menu"
        >
          <span className="navbar-toggler-icon" style={{ filter: 'invert(1)' }} />
        </button>

        <div className="collapse navbar-collapse" id="mainNav">
          <ul className="navbar-nav me-auto ms-3">
            {navItems.map((item) => (
              <li className="nav-item" key={item.path}>
                <Link
                  className={`nav-link ${
                    location.pathname.startsWith(item.path) ? 'active text-white' : 'text-secondary'
                  }`}
                  to={item.path}
                >
                  <i className={`bi ${item.icon} me-1`} />
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </nav>
  );
}
