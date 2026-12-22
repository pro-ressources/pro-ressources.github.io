"""
Routes API pour les matériaux.

- GET  /api/materials       — Liste publique, filtrable par catégorie et par nom.
- POST /api/materials       — Création (admin requis, Bearer Token + rôle admin).
"""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import require_admin
from app.models.material import Material
from app.schemas.material import MaterialCreate, MaterialResponse

router = APIRouter(prefix="/api/materials", tags=["Matériaux"])


@router.get("", response_model=list[MaterialResponse])
def list_materials(
    categorie: str | None = Query(None, description="Filtrer par catégorie"),
    q: str | None = Query(None, description="Recherche par nom"),
    db: Session = Depends(get_db),
):
    """Liste des matériaux actifs. Endpoint public."""
    query = db.query(Material).filter(Material.actif.is_(True))

    if categorie:
        query = query.filter(Material.categorie == categorie)
    if q:
        query = query.filter(Material.nom.ilike(f"%{q}%"))

    return query.order_by(Material.categorie, Material.nom).all()


@router.post("", response_model=MaterialResponse, status_code=201)
def create_material(
    payload: MaterialCreate,
    db: Session = Depends(get_db),
    _admin: dict = Depends(require_admin),
):
    """Crée un nouveau matériau. Nécessite le rôle admin."""
    material = Material(**payload.model_dump())
    db.add(material)
    db.commit()
    db.refresh(material)
    return material
