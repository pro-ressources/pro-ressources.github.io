"""
Schémas Pydantic pour la validation des matériaux (entrée et sortie).
"""

from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class MaterialBase(BaseModel):
    nom: str = Field(..., min_length=1, max_length=255, examples=["MDF Standard"])
    fabricant: str | None = Field(None, max_length=255, examples=["Egger"])
    categorie: str = Field(..., min_length=1, max_length=100, examples=["Bois"])
    densite: float = Field(
        ..., gt=0, le=25000, description="Densité en kg/m³", examples=[750.0]
    )
    reference: str | None = Field(None, max_length=255, examples=["MDF-19"])
    epaisseurs_mm: str | None = Field(
        None,
        description="Épaisseurs disponibles séparées par virgule",
        examples=["10,16,19,22"],
    )
    actif: bool = True


class MaterialCreate(MaterialBase):
    """Schéma de création d'un matériau (POST)."""


class MaterialResponse(MaterialBase):
    """Schéma de réponse (GET)."""

    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
