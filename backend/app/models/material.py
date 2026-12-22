"""
Modèle SQLAlchemy pour les matériaux.

Chaque matériau possède un nom, une catégorie, une densité, et optionnellement
un fabricant, une référence, et la liste des épaisseurs disponibles.
"""

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.sql import func

from app.core.database import Base


class Material(Base):
    __tablename__ = "materials"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nom: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    fabricant: Mapped[str | None] = mapped_column(String(255), nullable=True)
    categorie: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    densite: Mapped[float] = mapped_column(Float, nullable=False)
    reference: Mapped[str | None] = mapped_column(String(255), nullable=True)
    epaisseurs_mm: Mapped[str | None] = mapped_column(
        Text, nullable=True, comment="Épaisseurs disponibles, séparées par virgule"
    )
    actif: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), onupdate=func.now()
    )
