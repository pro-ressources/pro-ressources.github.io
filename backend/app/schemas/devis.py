"""
Schémas Pydantic pour la validation des Devis, Clients et Configuration.
"""

from pydantic import BaseModel, ConfigDict, Field
from datetime import datetime


class CompanyConfigSchema(BaseModel):
    nom_entreprise: str = "VOTRE ENTREPRISE"
    adresse_entreprise: str = ""
    tel_entreprise: str = ""
    email_entreprise: str = ""
    tva_taux: float = 20.0
    frais_port_ht: float = 40.0
    devis_validite_jours: int = 30
    iban: str | None = ""
    bic: str | None = ""
    conditions_reglement_defaut: str | None = "Virement bancaire"
    acompte_defaut_pourcent: float = 30.0
    pied_de_page_custom: str | None = ""
    mentions_legales: str | None = ""
    logo_base64: str | None = None

    model_config = ConfigDict(from_attributes=True)


class ClientBase(BaseModel):
    nom: str = Field(..., min_length=1)
    email: str | None = None
    adresse: str | None = None
    telephone: str | None = None
    tva_taux: float | None = None
    frais_port: float | None = None


class ClientCreate(ClientBase):
    id: str | None = None


class ClientResponse(ClientBase):
    id: str

    model_config = ConfigDict(from_attributes=True)


class ArticleItem(BaseModel):
    ref: str | None = ""
    nom: str
    unite: str | None = "u"
    prix: float = 0.0
    quantite: float = 1.0
    remise_pourcent: float = 0.0


class QuoteSaveRequest(BaseModel):
    client_nom: str
    client_adresse: str | None = ""
    client_email: str | None = ""
    tva_taux: float | str | None = 20.0
    frais_port: float | str | None = 40.0
    remise_globale_taux: float | str | None = 0.0
    acompte_pourcent: float | str | None = 0.0
    acompte_montant: float | str | None = 0.0
    conditions_reglement: str | None = "Comptant à réception"
    delai_validite_jours: int | str | None = 30
    numero: str | None = ""
    articles: list[ArticleItem] = []
    statut: str = "Brouillon"


class QuoteListItemResponse(BaseModel):
    numero: str
    date: str
    client: str
    total_ttc: float
    statut: str

