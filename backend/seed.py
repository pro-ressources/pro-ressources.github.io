"""
Seed script — Peuple la base de données avec les matériaux initiaux.

Usage :
    cd backend
    python seed.py

Ces matériaux correspondent aux données qui étaient précédemment hardcodées
dans le HTML du site (index.html, ligne 180).
"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from app.core.database import SessionLocal
from app.models.material import Material

INITIAL_MATERIALS = [
    {
        "nom": "MDF Standard",
        "categorie": "Bois",
        "densite": 750.0,
        "reference": "MDF-STD",
        "epaisseurs_mm": "3,6,10,12,16,19,22,25",
    },
    {
        "nom": "Aggloméré",
        "categorie": "Bois",
        "densite": 650.0,
        "reference": "AGGLO",
        "epaisseurs_mm": "10,16,19,22,25,30",
    },
    {
        "nom": "Contreplaqué",
        "categorie": "Bois",
        "densite": 600.0,
        "reference": "CP",
        "epaisseurs_mm": "3,5,8,10,12,15,18,22",
    },
    {
        "nom": "Bois Massif (Moyenne)",
        "categorie": "Bois",
        "densite": 700.0,
        "reference": "BOIS-MASS",
        "epaisseurs_mm": "18,22,27,34,40,50",
    },
    {
        "nom": "Verre",
        "categorie": "Verre",
        "densite": 2500.0,
        "reference": "VERRE",
        "epaisseurs_mm": "4,6,8,10,12",
    },
    {
        "nom": "Acier",
        "categorie": "Métal",
        "densite": 7850.0,
        "reference": "ACIER",
        "epaisseurs_mm": "1,1.5,2,3,4,5",
    },
    {
        "nom": "Aluminium",
        "categorie": "Métal",
        "densite": 2700.0,
        "reference": "ALU",
        "epaisseurs_mm": "1,1.5,2,3,4,5",
    },
    {
        "nom": "Inox",
        "categorie": "Métal",
        "densite": 7930.0,
        "reference": "INOX",
        "epaisseurs_mm": "0.5,1,1.5,2,3",
    },
]


def seed() -> None:
    db = SessionLocal()
    try:
        existing = db.query(Material).count()
        if existing > 0:
            print(f"La table contient déjà {existing} matériau(x). Seed ignoré.")
            return

        for data in INITIAL_MATERIALS:
            db.add(Material(**data))

        db.commit()
        print(f"[OK] {len(INITIAL_MATERIALS)} materiaux inseres avec succes.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
