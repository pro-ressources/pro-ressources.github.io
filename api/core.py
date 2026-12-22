"""
core.py — Logique métier : calculs et génération PDF.
Format multi-pages avec configurations dynamiques et pied de page personnalisable.
NOUVEAU : Support du logo base64 dans le PDF via ReportLab.
"""

from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from datetime import datetime, timedelta
import io
import os

from data_manager import charger_config, DATA_DIR


def calculer_totaux(articles: list[dict], config: dict | None = None) -> dict:
    """
    Calcule les totaux à partir d'une liste d'articles en utilisant la config client/globale.
    """
    if config is None:
        config = charger_config()
        
    tva_taux    = config.get("tva_taux", 20)
    frais_port  = config.get("frais_port_ht", 40.0)

    total_ht_marchandise = sum(a["prix"] * a["quantite"] for a in articles)
    total_tva = total_ht_marchandise * tva_taux / 100
    sous_total_ttc = total_ht_marchandise + total_tva
    total_ttc_port = sous_total_ttc + frais_port

    return {
        "total_ht_marchandise": total_ht_marchandise,
        "tva":                  total_tva,
        "sous_total_ttc":       sous_total_ttc,
        "frais_port_ht":        frais_port,
        "total_ttc_port":       total_ttc_port,
        "taux_tva":             tva_taux,
    }


def generer_pdf(client: str, adresse: str, email_client: str,
                articles: list[dict], numero_devis: str = "1",
                config: dict | None = None) -> bytes:
    """
    Génère le PDF du devis avec support multi-pages automatique.
    NOUVEAU : Intègre le logo depuis config["logo_base64"] si présent.
    """
    if config is None:
        config = charger_config()

    NOM        = config.get("nom_entreprise", "")
    ADRESSE    = config.get("adresse_entreprise", "")
    TEL        = config.get("tel_entreprise", "")
    EMAIL      = config.get("email_entreprise", "")
    VALIDITE   = config.get("devis_validite_jours", 30)
    MENTIONS   = config.get("mentions_legales", "")

    totaux = calculer_totaux(articles, config)
    date_emission  = datetime.now()
    date_emission_str = date_emission.strftime("%d/%m/%Y")
    date_validite  = (date_emission + timedelta(days=VALIDITE)).strftime("%d/%m/%Y")

    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    largeur, hauteur = A4

    marge_gauche = 20 * mm
    marge_droite = largeur - 20 * mm

    col_x = {
        "Ref": 20 * mm,
        "Description": 45 * mm,
        "PU": 125 * mm,
        "Qté": 145 * mm,
        "Total HT": 185 * mm,
    }

    # ════════════════════════════════════════════════════════════════════════════
    # NOUVEAU : Préparation du logo depuis le fichier api/data/logo.png
    # ════════════════════════════════════════════════════════════════════════════
    logo_path = DATA_DIR / "logo.png"
    logo_buffer = None
    if logo_path.exists():
        try:
            with open(logo_path, "rb") as f:
                logo_bytes = f.read()
                logo_buffer = io.BytesIO(logo_bytes)
        except Exception:
            logo_buffer = None

    # ─── Fonctions d'aide pour dessiner les éléments répétitifs ───
    def dessiner_pied_de_page():
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.black)
        
        pied_custom = config.get("pied_de_page_custom", "").strip()
        if pied_custom:
            pied = pied_custom
        else:
            pied = f"{NOM} — {ADRESSE} — Tél : {TEL}"
            
        c.drawCentredString(largeur / 2, 15 * mm, pied)
        
        if MENTIONS:
            c.drawCentredString(largeur / 2, 10 * mm, MENTIONS)

    def dessiner_en_tete_tableau(y_pos):
        c.setStrokeColor(colors.gray)
        c.setFillColor(colors.black)
        c.line(marge_gauche, y_pos + 10, marge_droite, y_pos + 10)
        
        c.setFont("Helvetica-Bold", 10)
        c.drawString(col_x["Ref"], y_pos, "Réf.")
        c.drawString(col_x["Description"], y_pos, "Description")
        c.drawRightString(col_x["PU"], y_pos, "PU (€)")
        c.drawRightString(col_x["Qté"], y_pos, "Qté")
        c.drawRightString(col_x["Total HT"], y_pos, "Total HT (€)")
        
        c.line(marge_gauche, y_pos - 5, marge_droite, y_pos - 5)
        c.setFont("Helvetica", 10)
        return y_pos - 15

    # ════════════════════════════════════════════════════════════════════════════
    # PAGE 1 : EN-TÊTE DU DOCUMENT
    # ════════════════════════════════════════════════════════════════════════════
    y_company = hauteur - 25 * mm

    # NOUVEAU : Dessin du logo en haut à gauche si disponible
    # On calcule la hauteur occupée par le logo pour adapter y_company en conséquence.
    logo_hauteur_reel = 0
    if logo_buffer:
        try:
            from reportlab.lib.utils import ImageReader
            logo_buffer.seek(0)
            img_reader  = ImageReader(logo_buffer)
            img_w, img_h = img_reader.getSize()

            # Dimensions max du logo dans le PDF : 50mm de large, 20mm de haut
            max_logo_w = 50 * mm
            max_logo_h = 20 * mm
            ratio       = img_w / img_h
            logo_w      = min(max_logo_w, max_logo_h * ratio)
            logo_h      = logo_w / ratio
            logo_h      = min(logo_h, max_logo_h)
            logo_w      = logo_h * ratio

            logo_y = y_company - logo_h + 6  # aligné en haut avec le texte "DEVIS"
            logo_buffer.seek(0)
            c.drawImage(ImageReader(logo_buffer),
                        marge_gauche, logo_y,
                        width=logo_w, height=logo_h,
                        preserveAspectRatio=True, mask="auto")
            logo_hauteur_reel = logo_h
        except Exception:
            logo_hauteur_reel = 0  # Echec silencieux : on continue sans logo

    # ─── EN-TÊTE : Logo GAUCHE | DEVIS + Infos Entreprise DROITE ───
    # Titre DEVIS (droite)
    c.setFont("Helvetica-Bold", 24)
    c.setFillColor(colors.darkslategray)
    c.drawRightString(marge_droite, y_company, "DEVIS")

    # N° et Date (droite, sous DEVIS)
    c.setFont("Helvetica-Bold", 11)
    c.setFillColor(colors.black)
    c.drawRightString(marge_droite, y_company - 10 * mm, f"Devis n°{numero_devis}")
    c.setFont("Helvetica", 10)
    c.drawRightString(marge_droite, y_company - 15 * mm, f"Date: {date_emission_str}")

    # Infos entreprise : DROITE, sous N° et Date
    y_ent = y_company - 40 * mm
    c.setFont("Helvetica-Bold", 12)
    c.drawRightString(marge_droite, y_ent, NOM)
    c.setFont("Helvetica", 10)
    offset_ent = 5 * mm
    c.drawRightString(marge_droite, y_ent - offset_ent, ADRESSE)
    offset_ent += 5 * mm
    if TEL:
        c.drawRightString(marge_droite, y_ent - offset_ent, f"Tél : {TEL}")
        offset_ent += 5 * mm
    if EMAIL:
        c.drawRightString(marge_droite, y_ent - offset_ent, f"E-mail : {EMAIL}")

    # Client : GAUCHE
    y_client = hauteur - 85 * mm
    c.setFont("Helvetica-Bold", 12)
    c.drawString(marge_gauche, y_client, "Client :")
    c.setFont("Helvetica", 10)
    c.drawString(marge_gauche, y_client - 5 * mm, client)
    c.drawString(marge_gauche, y_client - 10 * mm, adresse)
    if email_client:
        c.drawString(marge_gauche, y_client - 15 * mm, f"E-mail : {email_client}")

    # ════════════════════════════════════════════════════════════════════════════
    # BOUCLE DES ARTICLES (MULTI-PAGES)
    # ════════════════════════════════════════════════════════════════════════════
    y_table_header = hauteur - 100 * mm
    y_items = dessiner_en_tete_tableau(y_table_header)

    for a in articles:
        if y_items < 25 * mm:
            espace_respiration = 3 * mm 
            c.line(marge_gauche, y_items + 11 - espace_respiration, 
                   marge_droite, y_items + 11 - espace_respiration) 
            dessiner_pied_de_page()
            c.showPage() 
            y_table_header = hauteur - 20 * mm
            y_items = dessiner_en_tete_tableau(y_table_header)

        total_ligne = a["prix"] * a["quantite"]
        c.drawString(col_x["Ref"], y_items, str(a["ref"]))
        c.drawString(col_x["Description"], y_items, str(a["nom"]))
        c.drawRightString(col_x["PU"], y_items, f"{a['prix']:.2f}")
        c.drawRightString(col_x["Qté"], y_items, str(a["quantite"]))
        c.drawRightString(col_x["Total HT"], y_items, f"{total_ligne:.2f}")
        y_items -= 11

    distance_fixe = 0 * mm
    c.line(marge_gauche, y_items - distance_fixe, marge_droite, y_items - distance_fixe)
    y_items -= (distance_fixe + 5 * mm)

    # ════════════════════════════════════════════════════════════════════════════
    # TOTAUX ET SIGNATURES
    # ════════════════════════════════════════════════════════════════════════════
    if y_items < 95 * mm:
        dessiner_pied_de_page()
        c.showPage() 

    y_totals_start = 80 * mm
    y_totals = y_totals_start
    rect_x_start = 110 * mm
    rect_width = marge_droite - rect_x_start
    rect_height = 5 * 5.25 * mm

    c.setFillColor(colors.white)
    c.rect(rect_x_start - 2, y_totals_start - rect_height, rect_width + 5, rect_height + 12, fill=1)
    c.setFillColor(colors.black)

    def draw_total_line(label, value, is_bold=False):
        nonlocal y_totals
        c.setFont("Helvetica-Bold" if is_bold else "Helvetica", 11 if is_bold else 10)
        c.drawString(rect_x_start, y_totals, label)
        c.drawRightString(marge_droite, y_totals, f"{value:,.2f} €".replace(",", " ").replace(".", ","))
        y_totals -= 6 * mm

    draw_total_line("Sous-total Marchandises HT", totaux["total_ht_marchandise"])
    draw_total_line(f"TVA ({totaux['taux_tva']}%)", totaux["tva"])
    draw_total_line("Sous-total TTC", totaux["sous_total_ttc"])
    draw_total_line("Frais de port HT", totaux["frais_port_ht"])
    
    c.setStrokeColor(colors.black)
    c.line(rect_x_start, y_totals + 4 * mm, marge_droite, y_totals + 4 * mm)
    draw_total_line("TOTAL TTC (port inclus)", totaux["total_ttc_port"], is_bold=True)

    y_signature = 50 * mm
    c.setFont("Helvetica-Oblique", 10)
    c.drawString(marge_gauche, y_signature, f"Ce devis est valable jusqu'au {date_validite}.")

    y_signature -= 16 * mm
    c.setFont("Helvetica-Bold", 10)
    c.drawString(marge_gauche, y_signature, "Bon pour accord :")
    y_signature -= 10 * mm
    c.setFont("Helvetica", 9)
    sig_x = marge_gauche + 5 * mm
    c.drawString(sig_x, y_signature, "Signature :")
    c.line(sig_x + 25 * mm, y_signature, sig_x + 70 * mm, y_signature)
    c.drawString(sig_x + 90 * mm, y_signature, "Date :")
    c.line(sig_x + 105 * mm, y_signature, sig_x + 150 * mm, y_signature)

    dessiner_pied_de_page()
    c.save()
    buffer.seek(0)
    return buffer.read()
