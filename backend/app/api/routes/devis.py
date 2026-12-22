"""
Routes pour les devis : sauvegarde, génération PDF, historique et calculs par utilisateur.
Chaque utilisateur accède exclusivement à ses propres devis et utilise ses paramètres d'entreprise.
"""

import os
import json
from pathlib import Path
from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.devis import Quote, QuoteItem, CompanyConfig
from app.schemas.devis import QuoteSaveRequest
from app.services.pdf_generator import generer_pdf, calculer_totaux
from app.api.routes.config import _get_or_create_config

router = APIRouter(tags=["Devis"])

LEGACY_DEVIS_DIR = Path(__file__).resolve().parents[4] / "api" / "data" / "devis"


def _is_admin(email: str) -> bool:
    if not email:
        return False
    return email == "3d.build.007@gmail.com" or email in settings.ADMIN_EMAILS


def _prochain_numero(user_id: str, db: Session) -> str:
    annee = datetime.now().year
    quotes = db.query(Quote).filter(Quote.user_id == user_id).all()
    nums_annee = []
    for q in quotes:
        try:
            parts = q.numero.split("-")
            if len(parts) == 2 and int(parts[0]) == annee:
                nums_annee.append(int(parts[1]))
            elif len(parts) == 3 and parts[0] == "DEV" and int(parts[1]) == annee:
                nums_annee.append(int(parts[2]))
        except (ValueError, IndexError):
            continue

    suivant = max(nums_annee, default=0) + 1
    return f"{annee}-{suivant:03d}"


def _ensure_quotes_migrated(user_id: str, email: str, db: Session):
    is_admin = _is_admin(email)
    if not is_admin:
        return
    count = db.query(Quote).filter(Quote.user_id == user_id).count()
    if count == 0:
        # Transférer les devis existants 'default_user' si l'utilisateur n'en a aucun
        default_quotes = db.query(Quote).filter(Quote.user_id == "default_user").all()
        if default_quotes:
            for dq in default_quotes:
                dq.user_id = user_id
            db.commit()
            return

        if LEGACY_DEVIS_DIR.exists():
            for fichier in sorted(LEGACY_DEVIS_DIR.glob("devis_*.json")):
                try:
                    with open(fichier, "r", encoding="utf-8") as f:
                        d = json.load(f)
                    numero = d.get("numero") or fichier.stem.replace("devis_", "")
                    tva_taux = float(d.get("tva_taux", 20.0))
                    frais_port = float(d.get("frais_port", 40.0))
                    articles_raw = d.get("articles", [])
                    totaux = calculer_totaux(articles_raw, tva_taux, frais_port)

                    quote = Quote(
                        user_id=user_id,
                        numero=str(numero),
                        date=d.get("date_creation") or datetime.now().strftime("%Y-%m-%d"),
                        client_nom=d.get("client_nom") or "Client",
                        client_adresse=d.get("client_adresse") or "",
                        client_email=d.get("client_email") or "",
                        statut=d.get("statut") or "Brouillon",
                        tva_taux=tva_taux,
                        frais_port_ht=frais_port,
                        total_ht_marchandise=totaux["total_ht_marchandise"],
                        total_ht=totaux["total_ht"],
                        total_tva=totaux["total_tva"],
                        total_ttc=totaux["total_ttc"],
                    )
                    db.add(quote)
                    db.flush()

                    for a in articles_raw:
                        item = QuoteItem(
                            quote_id=quote.id,
                            ref=str(a.get("ref") or ""),
                            nom=str(a.get("nom") or "Article"),
                            unite="u",
                            prix=float(a.get("prix", 0.0)),
                            quantite=float(a.get("quantite", 1.0)),
                            remise_pourcent=0.0,
                            total_ht=float(a.get("prix", 0.0)) * float(a.get("quantite", 1.0)),
                        )
                        db.add(item)
                    db.commit()
                except Exception:
                    db.rollback()


def _save_or_update_quote(payload: QuoteSaveRequest, user_id: str, db: Session) -> Quote:
    numero = payload.numero.strip() if payload.numero else ""
    if not numero or numero == "AUTO":
        numero = _prochain_numero(user_id, db)

    tva_taux = float(payload.tva_taux if payload.tva_taux is not None else 20.0)
    frais_port = float(payload.frais_port if payload.frais_port is not None else 40.0)
    remise_globale_taux = float(payload.remise_globale_taux if payload.remise_globale_taux is not None else 0.0)
    acompte_pourcent = float(payload.acompte_pourcent if payload.acompte_pourcent is not None else 0.0)
    acompte_montant = float(payload.acompte_montant if payload.acompte_montant is not None else 0.0)
    delai_validite = int(payload.delai_validite_jours if payload.delai_validite_jours is not None else 30)
    conditions = payload.conditions_reglement or "Comptant à réception"

    articles_dicts = [a.model_dump() for a in payload.articles]
    totaux = calculer_totaux(
        articles=articles_dicts,
        tva_taux=tva_taux,
        frais_port_ht=frais_port,
        remise_globale_taux=remise_globale_taux,
        acompte_pourcent=acompte_pourcent,
        acompte_montant=acompte_montant,
    )

    quote = db.query(Quote).filter(Quote.user_id == user_id, Quote.numero == numero).first()
    if not quote:
        quote = Quote(
            user_id=user_id,
            numero=numero,
            date=datetime.now().strftime("%Y-%m-%d %H:%M"),
            client_nom=payload.client_nom,
            client_adresse=payload.client_adresse or "",
            client_email=payload.client_email or "",
            statut=payload.statut or "Brouillon",
            tva_taux=tva_taux,
            frais_port_ht=frais_port,
            remise_globale_taux=remise_globale_taux,
            remise_globale_montant=totaux["remise_globale_montant"],
            acompte_pourcent=totaux["acompte_pourcent"],
            acompte_montant=totaux["acompte_montant"],
            reste_a_payer=totaux["reste_a_payer"],
            conditions_reglement=conditions,
            delai_validite_jours=delai_validite,
            total_ht_marchandise=totaux["total_ht_marchandise"],
            total_ht=totaux["total_ht"],
            total_tva=totaux["total_tva"],
            total_ttc=totaux["total_ttc"],
        )
        db.add(quote)
        db.flush()
    else:
        quote.client_nom = payload.client_nom
        quote.client_adresse = payload.client_adresse or ""
        quote.client_email = payload.client_email or ""
        quote.statut = payload.statut or "Brouillon"
        quote.tva_taux = tva_taux
        quote.frais_port_ht = frais_port
        quote.remise_globale_taux = remise_globale_taux
        quote.remise_globale_montant = totaux["remise_globale_montant"]
        quote.acompte_pourcent = totaux["acompte_pourcent"]
        quote.acompte_montant = totaux["acompte_montant"]
        quote.reste_a_payer = totaux["reste_a_payer"]
        quote.conditions_reglement = conditions
        quote.delai_validite_jours = delai_validite
        quote.total_ht_marchandise = totaux["total_ht_marchandise"]
        quote.total_ht = totaux["total_ht"]
        quote.total_tva = totaux["total_tva"]
        quote.total_ttc = totaux["total_ttc"]

        # Supprimer les anciens articles pour les remplacer
        db.query(QuoteItem).filter(QuoteItem.quote_id == quote.id).delete()

    for item_calc in totaux["articles"]:
        item = QuoteItem(
            quote_id=quote.id,
            ref=item_calc.get("ref") or "",
            nom=item_calc.get("nom") or "Article",
            unite=item_calc.get("unite") or "u",
            prix=float(item_calc.get("prix", 0.0)),
            quantite=float(item_calc.get("quantite", 1.0)),
            remise_pourcent=float(item_calc.get("remise_pourcent", 0.0)),
            total_ht=float(item_calc.get("total_ht", 0.0)),
        )
        db.add(item)

    db.commit()
    db.refresh(quote)
    return quote


@router.post("/api/devis/save")
def save_devis_route(
    payload: QuoteSaveRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    quote = _save_or_update_quote(payload, current_user["uid"], db)
    return {"success": True, "numero": quote.numero}


@router.post("/api/devis")
def generate_devis_route(
    payload: QuoteSaveRequest,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    email = current_user.get("email", "")
    quote = _save_or_update_quote(payload, user_id, db)

    # Récupérer la config spécifique de l'utilisateur
    cfg_row = _get_or_create_config(user_id, email, db)
    cfg_dict = {
        "nom_entreprise": cfg_row.nom_entreprise,
        "adresse_entreprise": cfg_row.adresse_entreprise,
        "tel_entreprise": cfg_row.tel_entreprise,
        "email_entreprise": cfg_row.email_entreprise,
        "iban": cfg_row.iban or "",
        "bic": cfg_row.bic or "",
        "conditions_reglement_defaut": cfg_row.conditions_reglement_defaut,
        "acompte_defaut_pourcent": cfg_row.acompte_defaut_pourcent,
        "devis_validite_jours": cfg_row.devis_validite_jours,
        "pied_de_page_custom": cfg_row.pied_de_page_custom,
        "mentions_legales": cfg_row.mentions_legales,
        "logo_base64": cfg_row.logo_base64,
    }

    articles_list = [
        {
            "ref": a.ref or "",
            "nom": a.nom,
            "unite": a.unite or "u",
            "prix": a.prix,
            "quantite": a.quantite,
            "remise_pourcent": a.remise_pourcent or 0.0,
            "total_ht": a.total_ht or 0.0,
        }
        for a in quote.articles
    ]

    pdf_bytes = generer_pdf(
        client=quote.client_nom,
        adresse=quote.client_adresse or "",
        email_client=quote.client_email or "",
        articles=articles_list,
        numero_devis=quote.numero,
        config=cfg_dict,
        tva_override=quote.tva_taux,
        port_override=quote.frais_port_ht,
        remise_globale_taux=quote.remise_globale_taux,
        acompte_pourcent=quote.acompte_pourcent,
        acompte_montant=quote.acompte_montant,
        conditions_reglement=quote.conditions_reglement,
        delai_validite_jours=quote.delai_validite_jours,
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="Devis_{quote.numero}.pdf"',
            # Permet au site de reprendre le numéro attribué (évite les doublons)
            "X-Devis-Numero": quote.numero,
        },
    )


@router.get("/api/history")
def get_history_route(
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    email = current_user.get("email", "")
    _ensure_quotes_migrated(user_id, email, db)
    quotes = db.query(Quote).filter(Quote.user_id == user_id).order_by(Quote.id.desc()).all()

    result = []
    for q in quotes:
        result.append({
            "numero": q.numero,
            "statut": q.statut,
            "date_creation": q.date,
            "client_nom": q.client_nom,
            "client_adresse": q.client_adresse or "",
            "client_email": q.client_email or "",
            "tva_taux": q.tva_taux,
            "frais_port": q.frais_port_ht,
            "remise_globale_taux": getattr(q, "remise_globale_taux", 0.0) or 0.0,
            "remise_globale_montant": getattr(q, "remise_globale_montant", 0.0) or 0.0,
            "acompte_pourcent": getattr(q, "acompte_pourcent", 0.0) or 0.0,
            "acompte_montant": getattr(q, "acompte_montant", 0.0) or 0.0,
            "reste_a_payer": getattr(q, "reste_a_payer", 0.0) or 0.0,
            "conditions_reglement": getattr(q, "conditions_reglement", "") or "Comptant à réception",
            "delai_validite_jours": getattr(q, "delai_validite_jours", 30) or 30,
            "total_ht_marchandise": q.total_ht_marchandise,
            "total_ht": q.total_ht,
            "total_tva": q.total_tva,
            "total_ttc": q.total_ttc,
            "articles": [
                {
                    "ref": a.ref or "",
                    "nom": a.nom,
                    "unite": getattr(a, "unite", "u") or "u",
                    "prix": a.prix,
                    "quantite": a.quantite,
                    "remise_pourcent": getattr(a, "remise_pourcent", 0.0) or 0.0,
                    "total_ht": getattr(a, "total_ht", 0.0) or (a.prix * a.quantite),
                }
                for a in q.articles
            ],
        })

    return result


@router.delete("/api/history/{numero}")
def delete_history_route(
    numero: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    quote = db.query(Quote).filter(Quote.user_id == user_id, Quote.numero == numero).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Devis introuvable")

    db.delete(quote)
    db.commit()
    return {"success": True}


@router.get("/api/history/{numero}/pdf")
def get_history_pdf_route(
    numero: str,
    db: Session = Depends(get_db),
    current_user: dict = Depends(get_current_user),
):
    user_id = current_user["uid"]
    email = current_user.get("email", "")
    quote = db.query(Quote).filter(Quote.user_id == user_id, Quote.numero == numero).first()
    if not quote:
        raise HTTPException(status_code=404, detail="Devis introuvable")

    cfg_row = _get_or_create_config(user_id, email, db)
    cfg_dict = {
        "nom_entreprise": cfg_row.nom_entreprise,
        "adresse_entreprise": cfg_row.adresse_entreprise,
        "tel_entreprise": cfg_row.tel_entreprise,
        "email_entreprise": cfg_row.email_entreprise,
        "iban": cfg_row.iban or "",
        "bic": cfg_row.bic or "",
        "conditions_reglement_defaut": cfg_row.conditions_reglement_defaut,
        "acompte_defaut_pourcent": cfg_row.acompte_defaut_pourcent,
        "devis_validite_jours": cfg_row.devis_validite_jours,
        "pied_de_page_custom": cfg_row.pied_de_page_custom,
        "mentions_legales": cfg_row.mentions_legales,
        "logo_base64": cfg_row.logo_base64,
    }

    articles_list = [
        {
            "ref": a.ref or "",
            "nom": a.nom,
            "unite": getattr(a, "unite", "u") or "u",
            "prix": a.prix,
            "quantite": a.quantite,
            "remise_pourcent": getattr(a, "remise_pourcent", 0.0) or 0.0,
            "total_ht": getattr(a, "total_ht", 0.0) or (a.prix * a.quantite),
        }
        for a in quote.articles
    ]

    pdf_bytes = generer_pdf(
        client=quote.client_nom,
        adresse=quote.client_adresse or "",
        email_client=quote.client_email or "",
        articles=articles_list,
        numero_devis=quote.numero,
        config=cfg_dict,
        tva_override=quote.tva_taux,
        port_override=quote.frais_port_ht,
        remise_globale_taux=getattr(quote, "remise_globale_taux", 0.0) or 0.0,
        acompte_pourcent=getattr(quote, "acompte_pourcent", 0.0) or 0.0,
        acompte_montant=getattr(quote, "acompte_montant", 0.0) or 0.0,
        conditions_reglement=getattr(quote, "conditions_reglement", "") or "Comptant à réception",
        delai_validite_jours=getattr(quote, "delai_validite_jours", 30) or 30,
    )

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'inline; filename="Devis_{quote.numero}.pdf"'},
    )
