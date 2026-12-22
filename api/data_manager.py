"""
data_manager.py — Persistance JSON pour les devis, la configuration et les clients.
"""
import json
import os
from datetime import datetime
from pathlib import Path

# ─── Chemins ─────────────────────────────────────────────────────────────────
BASE_DIR   = Path(__file__).parent
DATA_DIR   = BASE_DIR / "data"
DEVIS_DIR  = DATA_DIR / "devis"
CONFIG_FILE = DATA_DIR / "config.json"
CLIENTS_FILE = DATA_DIR / "clients.json" 

# Création des dossiers si absents
DEVIS_DIR.mkdir(parents=True, exist_ok=True)


# ─── Config entreprise ────────────────────────────────────────────────────────
CONFIG_DEFAUT = {
    "nom_entreprise":    "VOTRE ENTREPRISE",
    "adresse_entreprise":"",
    "tel_entreprise":    "",
    "email_entreprise":  "",
    "tva_taux":          20,
    "frais_port_ht":     40.0,
    "devis_validite_jours": 30,
    "mentions_legales":  "",
    "pied_de_page_custom": "", # <--- NOUVEAU : Pied de page personnalisable
}

def charger_config() -> dict:
    if CONFIG_FILE.exists():
        with open(CONFIG_FILE, "r", encoding="utf-8") as f:
            data = json.load(f)
        return {**CONFIG_DEFAUT, **data}
    return CONFIG_DEFAUT.copy()

def sauvegarder_config(config: dict) -> None:
    with open(CONFIG_FILE, "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=2)


# ─── Clients ────────────────────────────────────────────────────────
def lister_clients() -> list[dict]:
    if CLIENTS_FILE.exists():
        with open(CLIENTS_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    return []

def sauvegarder_client(client_data: dict) -> None:
    clients = lister_clients()
    if "id" not in client_data or not client_data["id"]:
        client_data["id"] = datetime.now().strftime("%Y%m%d%H%M%S")
        clients.append(client_data)
    else:
        for i, c in enumerate(clients):
            if c["id"] == client_data["id"]:
                clients[i] = client_data
                break
    with open(CLIENTS_FILE, "w", encoding="utf-8") as f:
        json.dump(clients, f, ensure_ascii=False, indent=2)

def supprimer_client(client_id: str) -> bool:
    clients = lister_clients()
    filtered = [c for c in clients if c.get("id") != client_id]
    if len(filtered) < len(clients):
        with open(CLIENTS_FILE, "w", encoding="utf-8") as f:
            json.dump(filtered, f, ensure_ascii=False, indent=2)
        return True
    return False


# ─── Devis ────────────────────────────────────────────────────────────────────
def _chemin_devis(numero: str) -> Path:
    safe = numero.replace("/", "-").replace("\\", "-").strip()
    return DEVIS_DIR / f"devis_{safe}.json"

def sauvegarder_devis(numero: str, client_nom: str, client_adresse: str,
                       client_email: str, articles: list, statut: str = "Brouillon",
                       tva_taux: float = 20.0, frais_port: float = 40.0) -> Path:
    payload = {
        "numero":          numero,
        "statut":          statut,
        "date_creation":   datetime.now().strftime("%Y-%m-%d %H:%M"),
        "client_nom":      client_nom,
        "client_adresse":  client_adresse,
        "client_email":    client_email,
        "articles":        articles,
        "tva_taux":        tva_taux,
        "frais_port":      frais_port,
    }
    path = _chemin_devis(numero)
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    return path

def charger_devis(numero: str) -> dict | None:
    path = _chemin_devis(numero)
    if path.exists():
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    return None

def supprimer_devis(numero: str) -> bool:
    path = _chemin_devis(numero)
    if path.exists():
        os.remove(path)
        return True
    return False

def mettre_a_jour_statut(numero: str, nouveau_statut: str) -> bool:
    devis = charger_devis(numero)
    if devis:
        devis["statut"] = nouveau_statut
        path = _chemin_devis(numero)
        with open(path, "w", encoding="utf-8") as f:
            json.dump(devis, f, ensure_ascii=False, indent=2)
        return True
    return False

def lister_devis() -> list[dict]:
    devis_list = []
    for fichier in sorted(DEVIS_DIR.glob("devis_*.json"), key=os.path.getmtime, reverse=True):
        try:
            with open(fichier, "r", encoding="utf-8") as f:
                d = json.load(f)
            devis_list.append(d)
        except (json.JSONDecodeError, KeyError):
            continue
    return devis_list

def prochain_numero_devis() -> str:
    annee = datetime.now().year
    existants = lister_devis()
    nums_annee = []
    for d in existants:
        try:
            a, n = d["numero"].split("-")
            if int(a) == annee:
                nums_annee.append(int(n))
        except (ValueError, AttributeError):
            continue
    suivant = max(nums_annee, default=0) + 1
    return f"{annee}-{suivant:03d}"