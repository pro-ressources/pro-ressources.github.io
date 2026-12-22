"""
Routes pour la configuration entreprise et le logo par utilisateur.
Chaque utilisateur dispose de ses propres paramètres et de son logo distincts.
"""

import json
import base64
from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.devis import CompanyConfig
from app.schemas.devis import CompanyConfigSchema

router = APIRouter(prefix="/api/config", tags=["Configuration Devis"])

LEGACY_CONFIG_FILE = Path(__file__).resolve().parents[4] / "api" / "data" / "config.json"
LEGACY_LOGO_FILE = Path(__file__).resolve().parents[4] / "api" / "data" / "logo.png"


def _is_admin(email: str) -> bool:
    if not email:
        return False
    return email == "3d.build.007@gmail.com" or email in settings.ADMIN_EMAILS


def _get_or_create_config(user_id: str, email: str, db: Session) -> CompanyConfig:
    is_admin = _is_admin(email)

    # 1. Chercher la config existante pour cet utilisateur
    cfg = db.query(CompanyConfig).filter(CompanyConfig.user_id == user_id).first()
    if cfg:
        # Si c'est l'admin et que sa config n'a pas encore le nom ou le logo de son entreprise créée
        if is_admin and (cfg.nom_entreprise == "VOTRE ENTREPRISE" or not cfg.nom_entreprise) and LEGACY_CONFIG_FILE.exists():
            try:
                with open(LEGACY_CONFIG_FILE, "r", encoding="utf-8") as f:
                    leg = json.load(f)
                cfg.nom_entreprise = leg.get("nom_entreprise") or cfg.nom_entreprise
                cfg.adresse_entreprise = leg.get("adresse_entreprise") or cfg.adresse_entreprise
                cfg.tel_entreprise = leg.get("tel_entreprise") or cfg.tel_entreprise
                cfg.email_entreprise = leg.get("email_entreprise") or cfg.email_entreprise
                cfg.tva_taux = float(leg.get("tva_taux", 20.0))
                cfg.frais_port_ht = float(leg.get("frais_port_ht", 40.0))
                cfg.devis_validite_jours = int(leg.get("devis_validite_jours", 30))
                cfg.pied_de_page_custom = leg.get("pied_de_page_custom") or ""
                cfg.mentions_legales = leg.get("mentions_legales") or ""
            except Exception:
                pass
        if is_admin and not cfg.logo_base64 and LEGACY_LOGO_FILE.exists():
            try:
                with open(LEGACY_LOGO_FILE, "rb") as f:
                    cfg.logo_base64 = base64.b64encode(f.read()).decode("utf-8")
            except Exception:
                pass
        db.commit()
        db.refresh(cfg)
        return cfg

    # 2. Si c'est l'admin et qu'une config 'default_user' existe, l'associer
    if is_admin:
        default_cfg = db.query(CompanyConfig).filter(CompanyConfig.user_id == "default_user").first()
        if default_cfg:
            default_cfg.user_id = user_id
            if not default_cfg.logo_base64 and LEGACY_LOGO_FILE.exists():
                try:
                    with open(LEGACY_LOGO_FILE, "rb") as f:
                        default_cfg.logo_base64 = base64.b64encode(f.read()).decode("utf-8")
                except Exception:
                    pass
            db.commit()
            db.refresh(default_cfg)
            return default_cfg

    # 3. Créer une nouvelle configuration
    initial_data = {}
    if is_admin and LEGACY_CONFIG_FILE.exists():
        try:
            with open(LEGACY_CONFIG_FILE, "r", encoding="utf-8") as f:
                initial_data = json.load(f)
        except Exception:
            pass

    logo_b64 = None
    if is_admin and LEGACY_LOGO_FILE.exists():
        try:
            with open(LEGACY_LOGO_FILE, "rb") as f:
                logo_b64 = base64.b64encode(f.read()).decode("utf-8")
        except Exception:
            pass

    cfg = CompanyConfig(
        user_id=user_id,
        nom_entreprise=initial_data.get("nom_entreprise") or "VOTRE ENTREPRISE",
        adresse_entreprise=initial_data.get("adresse_entreprise") or "",
        tel_entreprise=initial_data.get("tel_entreprise") or "",
        email_entreprise=email or initial_data.get("email_entreprise") or "",
        tva_taux=float(initial_data.get("tva_taux", 20.0)),
        frais_port_ht=float(initial_data.get("frais_port_ht", 40.0)),
        devis_validite_jours=int(initial_data.get("devis_validite_jours", 30)),
        iban="",
        bic="",
        conditions_reglement_defaut="Virement bancaire",
        acompte_defaut_pourcent=30.0,
        pied_de_page_custom=initial_data.get("pied_de_page_custom") or "",
        mentions_legales=initial_data.get("mentions_legales") or "",
        logo_base64=logo_b64,
    )
    db.add(cfg)
    db.commit()
    db.refresh(cfg)
    return cfg


@router.get("", response_model=CompanyConfigSchema)
def get_config(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    cfg = _get_or_create_config(current_user["uid"], current_user.get("email", ""), db)
    return cfg


@router.post("")
def update_config(
    payload: CompanyConfigSchema,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    cfg = _get_or_create_config(current_user["uid"], current_user.get("email", ""), db)
    cfg.nom_entreprise = payload.nom_entreprise
    cfg.adresse_entreprise = payload.adresse_entreprise
    cfg.tel_entreprise = payload.tel_entreprise
    cfg.email_entreprise = payload.email_entreprise
    cfg.tva_taux = payload.tva_taux
    cfg.frais_port_ht = payload.frais_port_ht
    cfg.devis_validite_jours = payload.devis_validite_jours
    cfg.iban = payload.iban or ""
    cfg.bic = payload.bic or ""
    cfg.conditions_reglement_defaut = payload.conditions_reglement_defaut or "Virement bancaire"
    cfg.acompte_defaut_pourcent = payload.acompte_defaut_pourcent if payload.acompte_defaut_pourcent is not None else 30.0
    cfg.pied_de_page_custom = payload.pied_de_page_custom
    cfg.mentions_legales = payload.mentions_legales

    db.commit()
    db.refresh(cfg)
    return {"success": True}


@router.get("/logo")
def get_logo(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    cfg = _get_or_create_config(current_user["uid"], current_user.get("email", ""), db)
    if not cfg.logo_base64:
        raise HTTPException(status_code=404, detail="Aucun logo configuré")

    try:
        raw_b64 = cfg.logo_base64
        if "," in raw_b64:
            raw_b64 = raw_b64.split(",", 1)[1]
        img_bytes = base64.b64decode(raw_b64)
        return Response(content=img_bytes, media_type="image/png")
    except Exception:
        raise HTTPException(status_code=500, detail="Erreur décodage logo")


@router.post("/logo")
async def upload_logo(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    content = await file.read()
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=400, detail="Fichier trop volumineux (max 5Mo)")

    b64 = base64.b64encode(content).decode("utf-8")
    cfg = _get_or_create_config(current_user["uid"], current_user.get("email", ""), db)
    cfg.logo_base64 = f"data:{file.content_type or 'image/png'};base64,{b64}"
    db.commit()

    return {"success": True}


@router.delete("/logo")
def delete_logo(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    cfg = _get_or_create_config(current_user["uid"], current_user.get("email", ""), db)
    cfg.logo_base64 = None
    db.commit()
    return {"success": True}
