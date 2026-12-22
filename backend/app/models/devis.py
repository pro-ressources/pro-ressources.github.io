"""
Modèles SQLAlchemy pour la gestion des Devis, Clients et Configuration Entreprise.
"""

from datetime import datetime
from sqlalchemy import Column, Integer, String, Float, Text, DateTime, ForeignKey
from sqlalchemy.orm import relationship, Mapped, mapped_column
from sqlalchemy.sql import func

from app.core.database import Base


class CompanyConfig(Base):
    __tablename__ = "company_config"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(128), index=True, default="default_user")
    nom_entreprise: Mapped[str] = mapped_column(String(255), default="VOTRE ENTREPRISE")
    adresse_entreprise: Mapped[str] = mapped_column(Text, default="")
    tel_entreprise: Mapped[str] = mapped_column(String(50), default="")
    email_entreprise: Mapped[str] = mapped_column(String(255), default="")
    tva_taux: Mapped[float] = mapped_column(Float, default=20.0)
    frais_port_ht: Mapped[float] = mapped_column(Float, default=40.0)
    devis_validite_jours: Mapped[int] = mapped_column(Integer, default=30)
    iban: Mapped[str | None] = mapped_column(String(100), nullable=True, default="")
    bic: Mapped[str | None] = mapped_column(String(50), nullable=True, default="")
    conditions_reglement_defaut: Mapped[str | None] = mapped_column(String(255), nullable=True, default="Virement bancaire")
    acompte_defaut_pourcent: Mapped[float] = mapped_column(Float, default=30.0)
    pied_de_page_custom: Mapped[str | None] = mapped_column(Text, nullable=True, default="")
    mentions_legales: Mapped[str | None] = mapped_column(Text, nullable=True, default="")
    logo_base64: Mapped[str | None] = mapped_column(Text, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )


class Client(Base):
    __tablename__ = "clients"

    id: Mapped[str] = mapped_column(String(100), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(128), index=True, default="default_user")
    nom: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    adresse: Mapped[str | None] = mapped_column(Text, nullable=True)
    telephone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    tva_taux: Mapped[float | None] = mapped_column(Float, nullable=True)
    frais_port: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


class Quote(Base):
    __tablename__ = "quotes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[str] = mapped_column(String(128), index=True, default="default_user")
    numero: Mapped[str] = mapped_column(String(100), index=True, nullable=False)
    date: Mapped[str] = mapped_column(String(50), nullable=False)
    client_nom: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    client_adresse: Mapped[str | None] = mapped_column(Text, nullable=True)
    client_email: Mapped[str | None] = mapped_column(String(255), nullable=True)
    statut: Mapped[str] = mapped_column(String(50), default="Brouillon", index=True)
    tva_taux: Mapped[float] = mapped_column(Float, default=20.0)
    frais_port_ht: Mapped[float] = mapped_column(Float, default=40.0)
    remise_globale_taux: Mapped[float] = mapped_column(Float, default=0.0)
    remise_globale_montant: Mapped[float] = mapped_column(Float, default=0.0)
    acompte_pourcent: Mapped[float] = mapped_column(Float, default=0.0)
    acompte_montant: Mapped[float] = mapped_column(Float, default=0.0)
    reste_a_payer: Mapped[float] = mapped_column(Float, default=0.0)
    conditions_reglement: Mapped[str | None] = mapped_column(String(255), nullable=True, default="Comptant à réception")
    delai_validite_jours: Mapped[int] = mapped_column(Integer, default=30)
    date_echeance: Mapped[str | None] = mapped_column(String(50), nullable=True, default="")
    total_ht_marchandise: Mapped[float] = mapped_column(Float, default=0.0)
    total_ht: Mapped[float] = mapped_column(Float, default=0.0)
    total_tva: Mapped[float] = mapped_column(Float, default=0.0)
    total_ttc: Mapped[float] = mapped_column(Float, default=0.0)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )

    articles = relationship("QuoteItem", back_populates="quote", cascade="all, delete-orphan", lazy="joined")


class QuoteItem(Base):
    __tablename__ = "quote_items"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    quote_id: Mapped[int] = mapped_column(Integer, ForeignKey("quotes.id", ondelete="CASCADE"), nullable=False)
    ref: Mapped[str | None] = mapped_column(String(100), nullable=True)
    nom: Mapped[str] = mapped_column(String(255), nullable=False)
    unite: Mapped[str] = mapped_column(String(20), default="u")
    prix: Mapped[float] = mapped_column(Float, default=0.0)
    quantite: Mapped[float] = mapped_column(Float, default=1.0)
    remise_pourcent: Mapped[float] = mapped_column(Float, default=0.0)
    total_ht: Mapped[float] = mapped_column(Float, default=0.0)

    quote = relationship("Quote", back_populates="articles")
