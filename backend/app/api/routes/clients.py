"""
Routes pour la gestion des clients du module Devis par utilisateur.
Chaque utilisateur gère exclusivement son propre annuaire client.
"""

import json
import uuid
from pathlib import Path
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.devis import Client
from app.schemas.devis import ClientResponse, ClientCreate

router = APIRouter(prefix="/api/clients", tags=["Clients Devis"])

LEGACY_CLIENTS_FILE = Path(__file__).resolve().parents[4] / "api" / "data" / "clients.json"


def _is_admin(email: str) -> bool:
    if not email:
        return False
    return email == "3d.build.007@gmail.com" or email in settings.ADMIN_EMAILS


def _ensure_clients_migrated(user_id: str, email: str, db: Session):
    is_admin = _is_admin(email)
    if not is_admin:
        return
    count = db.query(Client).filter(Client.user_id == user_id).count()
    if count == 0:
        # Si des clients 'default_user' existent, les transférer à l'admin
        default_clients = db.query(Client).filter(Client.user_id == "default_user").all()
        if default_clients:
            for dc in default_clients:
                dc.user_id = user_id
            db.commit()
            return

        # Sinon importer depuis le fichier legacy
        if LEGACY_CLIENTS_FILE.exists():
            try:
                with open(LEGACY_CLIENTS_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    for item in data:
                        c = Client(
                            id=str(item.get("id") or f"cli_{uuid.uuid4().hex[:12]}"),
                            user_id=user_id,
                            nom=item.get("nom", "Sans nom"),
                            email=item.get("email"),
                            adresse=item.get("adresse"),
                            telephone=item.get("telephone"),
                            tva_taux=float(item["tva_taux"]) if item.get("tva_taux") is not None else None,
                            frais_port=float(item["frais_port"]) if item.get("frais_port") is not None else None,
                        )
                        db.add(c)
                    db.commit()
            except Exception:
                db.rollback()


@router.get("", response_model=list[ClientResponse])
def get_clients(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    email = current_user.get("email", "")
    _ensure_clients_migrated(user_id, email, db)
    return db.query(Client).filter(Client.user_id == user_id).order_by(Client.nom.asc()).all()


@router.post("")
def save_client(
    payload: ClientCreate,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    client_id = payload.id

    if not client_id:
        client_id = f"cli_{uuid.uuid4().hex[:12]}"
        client = Client(
            id=client_id,
            user_id=user_id,
            nom=payload.nom,
            email=payload.email,
            adresse=payload.adresse,
            telephone=payload.telephone,
            tva_taux=payload.tva_taux,
            frais_port=payload.frais_port,
        )
        db.add(client)
    else:
        client = db.query(Client).filter(Client.id == client_id, Client.user_id == user_id).first()
        if not client:
            client = Client(id=client_id, user_id=user_id)
            db.add(client)
        client.nom = payload.nom
        client.email = payload.email
        client.adresse = payload.adresse
        client.telephone = payload.telephone
        client.tva_taux = payload.tva_taux
        client.frais_port = payload.frais_port

    db.commit()
    db.refresh(client)
    return {"success": True, "id": client.id}


@router.delete("/{client_id}")
def delete_client(
    client_id: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    client = db.query(Client).filter(Client.id == client_id, Client.user_id == user_id).first()
    if not client:
        raise HTTPException(status_code=404, detail="Client introuvable")

    db.delete(client)
    db.commit()
    return {"success": True}
