import os
import json
import sys
from pathlib import Path
from datetime import datetime

# Adjust paths
BASE_DIR = Path(__file__).parent
DATA_DIR = BASE_DIR / "data"
CLIENTS_FILE = DATA_DIR / "clients.json"

def import_clients(paths):
    if not CLIENTS_FILE.exists():
        clients = []
    else:
        with open(CLIENTS_FILE, 'r', encoding='utf-8') as f:
            clients = json.load(f)

    for path in paths:
        p = Path(path)
        if not p.exists():
            print(f"Fichier introuvable: {p}")
            continue

        if p.suffix == '.json':
            try:
                with open(p, 'r', encoding='utf-8') as f:
                    data = json.load(f)
                    if isinstance(data, list):
                        for c in data:
                            if 'id' not in c:
                                c['id'] = datetime.now().strftime("%Y%m%d%H%M%S%f")
                            clients.append(c)
                    elif isinstance(data, dict):
                        if 'id' not in data:
                            data['id'] = datetime.now().strftime("%Y%m%d%H%M%S%f")
                        clients.append(data)
                print(f"Importé: {p} (JSON)")
            except Exception as e:
                print(f"Erreur avec {p}: {e}")
                
        elif p.suffix == '.txt':
            try:
                with open(p, 'r', encoding='utf-8') as f:
                    lines = f.readlines()
                    # Example format: Nom, email, adresse
                    # Or just try to read as best effort
                    for i, line in enumerate(lines):
                        line = line.strip()
                        if line:
                            # Basic split by comma
                            parts = line.split(',')
                            nom = parts[0].strip() if len(parts) > 0 else "Client inconnu"
                            email = parts[1].strip() if len(parts) > 1 else ""
                            adresse = ",".join(parts[2:]).strip() if len(parts) > 2 else ""
                            clients.append({
                                "id": datetime.now().strftime("%Y%m%d%H%M%S%f") + str(i),
                                "nom": nom,
                                "email": email,
                                "adresse": adresse,
                                "tva_taux": 20,
                                "frais_port": 40
                            })
                print(f"Importé: {p} (TXT)")
            except Exception as e:
                # Retry with latin-1 if UTF-8 fails (common for legacy files)
                try:
                    with open(p, 'r', encoding='latin-1') as f:
                        lines = f.readlines()
                        for i, line in enumerate(lines):
                            line = line.strip()
                            if line:
                                parts = line.split(',')
                                nom = parts[0].strip() if len(parts) > 0 else "Client inconnu"
                                email = parts[1].strip() if len(parts) > 1 else ""
                                adresse = ",".join(parts[2:]).strip() if len(parts) > 2 else ""
                                clients.append({
                                    "id": datetime.now().strftime("%Y%m%d%H%M%S%f") + str(i),
                                    "nom": nom,
                                    "email": email,
                                    "adresse": adresse,
                                    "tva_taux": 20,
                                    "frais_port": 40
                                })
                    print(f"Importé avec encodage de secours (latin-1): {p}")
                except Exception as e2:
                    print(f"Impossible de lire {p}: {e2}")

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with open(CLIENTS_FILE, 'w', encoding='utf-8') as f:
        json.dump(clients, f, ensure_ascii=False, indent=2)
    print("Import terminé avec succès !")

if __name__ == '__main__':
    # Try importing from known locations if no arguments
    paths_to_check = [
        r"C:\Users\bapti\Documents\MesProjetsPython\V2_devis\data\clients.json",
        r"C:\Users\bapti\Documents\MesProjetsPython\clients.txt"
    ]
    if len(sys.argv) > 1:
        paths_to_check = sys.argv[1:]
    
    import_clients(paths_to_check)
