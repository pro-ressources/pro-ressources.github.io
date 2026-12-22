"""
Connexion à la base de données PostgreSQL via SQLAlchemy.
"""

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

connect_args = {"check_same_thread": False} if settings.DATABASE_URL.startswith("sqlite") else {}

engine = create_engine(
    settings.DATABASE_URL,
    pool_pre_ping=True,
    echo=False,
    connect_args=connect_args,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Classe de base pour tous les modèles SQLAlchemy."""


def get_db():
    """Dépendance FastAPI : fournit une session DB et la ferme après usage."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def upgrade_schema(eng):
    """Vérifie et ajoute les colonnes manquantes dans les tables existantes."""
    from sqlalchemy import text
    with eng.connect() as conn:
        is_sqlite = eng.url.drivername.startswith("sqlite")

        def get_existing_cols(table_name: str) -> list[str]:
            if is_sqlite:
                try:
                    res = conn.execute(text(f"PRAGMA table_info({table_name})"))
                    return [row[1] for row in res.fetchall()]
                except Exception:
                    return []
            else:
                try:
                    res = conn.execute(
                        text("SELECT column_name FROM information_schema.columns WHERE table_name = :t"),
                        {"t": table_name}
                    )
                    return [row[0] for row in res.fetchall()]
                except Exception:
                    return []

        # company_config
        cols_config = get_existing_cols("company_config")
        if cols_config:
            new_cols = [
                ("user_id", "VARCHAR(128) DEFAULT 'default_user'"),
                ("iban", "VARCHAR(100) DEFAULT ''"),
                ("bic", "VARCHAR(50) DEFAULT ''"),
                ("conditions_reglement_defaut", "VARCHAR(255) DEFAULT 'Virement bancaire'"),
                ("acompte_defaut_pourcent", "FLOAT DEFAULT 30.0"),
            ]
            for col_name, col_def in new_cols:
                if col_name not in cols_config:
                    conn.execute(text(f"ALTER TABLE company_config ADD COLUMN {col_name} {col_def}"))

        # clients
        cols_clients = get_existing_cols("clients")
        if cols_clients:
            if "user_id" not in cols_clients:
                conn.execute(text("ALTER TABLE clients ADD COLUMN user_id VARCHAR(128) DEFAULT 'default_user'"))

        # quotes
        cols_quotes = get_existing_cols("quotes")
        if cols_quotes:
            new_cols = [
                ("user_id", "VARCHAR(128) DEFAULT 'default_user'"),
                ("remise_globale_taux", "FLOAT DEFAULT 0.0"),
                ("remise_globale_montant", "FLOAT DEFAULT 0.0"),
                ("acompte_pourcent", "FLOAT DEFAULT 0.0"),
                ("acompte_montant", "FLOAT DEFAULT 0.0"),
                ("reste_a_payer", "FLOAT DEFAULT 0.0"),
                ("conditions_reglement", "VARCHAR(255) DEFAULT 'Comptant à réception'"),
                ("delai_validite_jours", "INTEGER DEFAULT 30"),
                ("date_echeance", "VARCHAR(50) DEFAULT ''"),
            ]
            for col_name, col_def in new_cols:
                if col_name not in cols_quotes:
                    conn.execute(text(f"ALTER TABLE quotes ADD COLUMN {col_name} {col_def}"))

        # quote_items
        cols_items = get_existing_cols("quote_items")
        if cols_items:
            new_cols = [
                ("unite", "VARCHAR(20) DEFAULT 'u'"),
                ("remise_pourcent", "FLOAT DEFAULT 0.0"),
                ("total_ht", "FLOAT DEFAULT 0.0"),
            ]
            for col_name, col_def in new_cols:
                if col_name not in cols_items:
                    conn.execute(text(f"ALTER TABLE quote_items ADD COLUMN {col_name} {col_def}"))

        # Ensure quotes index is unique per (user_id, numero), not globally on numero
        try:
            conn.execute(text("DROP INDEX IF EXISTS ix_quotes_numero"))
            conn.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_quotes_user_numero ON quotes (user_id, numero)"))
        except Exception:
            pass

        conn.commit()


