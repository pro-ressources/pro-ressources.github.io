"""
pdf_generator.py — Service de génération de devis PDF professionnels via ReportLab.
Conforme aux normes comptables françaises (TVA assise sur l'ensemble HT = marchandises nettes + port).
Support des unités de mesure, remises lignes/globales, acomptes, conditions de règlement et coordonnées bancaires.
"""

import io
import base64
from datetime import datetime, timedelta
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader


def format_prix(val: float) -> str:
    """Formate un montant en format français : 1 234,56 €."""
    return f"{val:,.2f} €".replace(",", " ").replace(".", ",")


def calculer_totaux(
    articles: list[dict],
    tva_taux: float = 20.0,
    frais_port_ht: float = 40.0,
    remise_globale_taux: float = 0.0,
    acompte_pourcent: float = 0.0,
    acompte_montant: float = 0.0,
) -> dict:
    """
    Calcule les totaux rigoureusement conformes aux normes comptables :
    1. Pour chaque article : brut = prix * qte, remise = brut * (remise_pct / 100), net = brut - remise
    2. Total brut marchandises = somme(brut)
    3. Total remises lignes = somme(remise)
    4. Remise globale = (Total brut - remises lignes) * (remise_globale_taux / 100)
    5. Marchandises Net HT = Total brut - remises lignes - remise globale
    6. Total HT = Marchandises Net HT + Frais de port HT
    7. TVA = Total HT * (Taux / 100)
    8. Total TTC = Total HT + TVA
    9. Acompte = calculé en % du TTC ou montant fixe
    10. Solde restant dû = Total TTC - Acompte
    """
    total_brut_marchandise = 0.0
    total_remises_lignes = 0.0
    total_marchandise_apres_lignes = 0.0

    articles_calcules = []
    for a in articles:
        try:
            prix = float(a.get("prix", 0.0) or 0.0)
        except (ValueError, TypeError):
            prix = 0.0
        try:
            qte = float(a.get("quantite", 1.0) or 1.0)
        except (ValueError, TypeError):
            qte = 1.0
        try:
            remise_pct = float(a.get("remise_pourcent", 0.0) or 0.0)
        except (ValueError, TypeError):
            remise_pct = 0.0

        unite = str(a.get("unite") or "u").strip()
        brut = prix * qte
        remise_ligne = brut * (remise_pct / 100.0)
        total_ligne_ht = max(0.0, brut - remise_ligne)

        total_brut_marchandise += brut
        total_remises_lignes += remise_ligne
        total_marchandise_apres_lignes += total_ligne_ht

        articles_calcules.append({
            "ref": str(a.get("ref") or ""),
            "nom": str(a.get("nom") or "Article"),
            "unite": unite,
            "prix": prix,
            "quantite": qte,
            "remise_pourcent": remise_pct,
            "brut_ht": round(brut, 2),
            "remise_montant": round(remise_ligne, 2),
            "total_ht": round(total_ligne_ht, 2),
        })

    try:
        remise_glob_taux = float(remise_globale_taux or 0.0)
    except (ValueError, TypeError):
        remise_glob_taux = 0.0

    remise_globale_montant = total_marchandise_apres_lignes * (remise_glob_taux / 100.0)
    total_ht_marchandise = max(0.0, total_marchandise_apres_lignes - remise_globale_montant)
    total_remises = total_remises_lignes + remise_globale_montant

    try:
        port_ht = float(frais_port_ht or 0.0)
    except (ValueError, TypeError):
        port_ht = 0.0

    total_ht = total_ht_marchandise + port_ht

    try:
        taux = float(tva_taux or 0.0)
    except (ValueError, TypeError):
        taux = 20.0

    total_tva = total_ht * (taux / 100.0)
    total_ttc = total_ht + total_tva

    try:
        acompte_pct = float(acompte_pourcent or 0.0)
    except (ValueError, TypeError):
        acompte_pct = 0.0

    try:
        acompte_montant_val = float(acompte_montant or 0.0)
    except (ValueError, TypeError):
        acompte_montant_val = 0.0

    if acompte_montant_val > 0:
        acompte_calcule = min(total_ttc, acompte_montant_val)
    elif acompte_pct > 0:
        acompte_calcule = round(total_ttc * (acompte_pct / 100.0), 2)
    else:
        acompte_calcule = 0.0

    reste_a_payer = max(0.0, round(total_ttc - acompte_calcule, 2))

    return {
        "articles": articles_calcules,
        "total_brut_marchandise": round(total_brut_marchandise, 2),
        "total_remises_lignes": round(total_remises_lignes, 2),
        "remise_globale_taux": remise_glob_taux,
        "remise_globale_montant": round(remise_globale_montant, 2),
        "total_remises": round(total_remises, 2),
        "total_ht_marchandise": round(total_ht_marchandise, 2),
        "frais_port_ht": round(port_ht, 2),
        "total_ht": round(total_ht, 2),
        "taux_tva": taux,
        "total_tva": round(total_tva, 2),
        "total_ttc": round(total_ttc, 2),
        "acompte_pourcent": acompte_pct,
        "acompte_montant": round(acompte_calcule, 2),
        "reste_a_payer": round(reste_a_payer, 2),
    }


def generer_pdf(
    client: str,
    adresse: str,
    email_client: str,
    articles: list[dict],
    numero_devis: str = "1",
    config: dict | None = None,
    tva_override: float | None = None,
    port_override: float | None = None,
    remise_globale_taux: float | None = None,
    acompte_pourcent: float | None = None,
    acompte_montant: float | None = None,
    conditions_reglement: str | None = None,
    delai_validite_jours: int | None = None,
) -> bytes:
    """
    Génère le devis PDF professionnel au format A4 avec ReportLab.
    """
    cfg = config or {}

    NOM = cfg.get("nom_entreprise") or "VOTRE ENTREPRISE"
    ADRESSE = cfg.get("adresse_entreprise") or ""
    TEL = cfg.get("tel_entreprise") or ""
    EMAIL = cfg.get("email_entreprise") or ""
    IBAN = cfg.get("iban") or ""
    BIC = cfg.get("bic") or ""
    VALIDITE = int(delai_validite_jours if delai_validite_jours is not None else cfg.get("devis_validite_jours") or 30)
    CONDITIONS = conditions_reglement or cfg.get("conditions_reglement_defaut") or "Comptant à réception"
    MENTIONS = cfg.get("mentions_legales") or ""
    PIED_CUSTOM = cfg.get("pied_de_page_custom") or ""
    LOGO_B64 = cfg.get("logo_base64")

    tva_taux = float(tva_override if tva_override is not None else cfg.get("tva_taux", 20.0))
    frais_port = float(port_override if port_override is not None else cfg.get("frais_port_ht", 40.0))
    remise_glob = float(remise_globale_taux if remise_globale_taux is not None else 0.0)
    acompte_pct = float(acompte_pourcent if acompte_pourcent is not None else (cfg.get("acompte_defaut_pourcent") or 0.0))
    acompte_val = float(acompte_montant if acompte_montant is not None else 0.0)

    totaux = calculer_totaux(
        articles,
        tva_taux=tva_taux,
        frais_port_ht=frais_port,
        remise_globale_taux=remise_glob,
        acompte_pourcent=acompte_pct,
        acompte_montant=acompte_val,
    )

    date_emission = datetime.now()
    date_emission_str = date_emission.strftime("%d/%m/%Y")
    date_validite = (date_emission + timedelta(days=VALIDITE)).strftime("%d/%m/%Y")

    buffer = io.BytesIO()
    c = canvas.Canvas(buffer, pagesize=A4)
    largeur, hauteur = A4

    marge_gauche = 18 * mm
    marge_droite = largeur - 18 * mm

    # Positions horizontales pour les colonnes du tableau
    col_x = {
        "Ref": 18 * mm,
        "Description": 38 * mm,
        "Qté": 108 * mm,
        "Unite": 120 * mm,
        "PU": 142 * mm,
        "Remise": 160 * mm,
        "Total HT": 192 * mm,
    }

    # Préparation du logo
    logo_reader = None
    if LOGO_B64:
        try:
            raw_b64 = LOGO_B64
            if "," in raw_b64:
                raw_b64 = raw_b64.split(",", 1)[1]
            img_bytes = base64.b64decode(raw_b64)
            logo_reader = ImageReader(io.BytesIO(img_bytes))
        except Exception:
            logo_reader = None

    def dessiner_pied_de_page():
        c.setFont("Helvetica", 8)
        c.setFillColor(colors.HexColor("#475569"))
        pied = PIED_CUSTOM.strip() if PIED_CUSTOM else f"{NOM} — {ADRESSE} — Tél : {TEL}"
        c.drawCentredString(largeur / 2, 14 * mm, pied)
        if MENTIONS:
            c.drawCentredString(largeur / 2, 9 * mm, MENTIONS)

    def dessiner_en_tete_tableau(y_pos):
        c.setStrokeColor(colors.HexColor("#cbd5e1"))
        c.setFillColor(colors.HexColor("#0f172a"))
        c.line(marge_gauche, y_pos + 8, marge_droite, y_pos + 8)

        # Fond en-tête
        c.setFillColor(colors.HexColor("#f8fafc"))
        c.rect(marge_gauche, y_pos - 6, marge_droite - marge_gauche, 14, fill=1, stroke=0)

        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica-Bold", 8.5)
        c.drawString(col_x["Ref"], y_pos - 2, "RÉF.")
        c.drawString(col_x["Description"], y_pos - 2, "DÉSIGNATION")
        c.drawRightString(col_x["Qté"], y_pos - 2, "QTÉ")
        c.drawCentredString(col_x["Unite"], y_pos - 2, "UNITÉ")
        c.drawRightString(col_x["PU"], y_pos - 2, "P.U. HT")
        c.drawRightString(col_x["Remise"], y_pos - 2, "REMISE")
        c.drawRightString(col_x["Total HT"], y_pos - 2, "TOTAL HT")

        c.setStrokeColor(colors.HexColor("#0f172a"))
        c.setLineWidth(1)
        c.line(marge_gauche, y_pos - 6, marge_droite, y_pos - 6)
        c.setLineWidth(0.5)
        c.setFont("Helvetica", 9)
        return y_pos - 18

    # --- EN-TÊTE DU DOCUMENT ---
    y_company = hauteur - 25 * mm

    if logo_reader:
        try:
            img_w, img_h = logo_reader.getSize()
            max_w, max_h = 50 * mm, 22 * mm
            ratio = img_w / img_h
            logo_w = min(max_w, max_h * ratio)
            logo_h = logo_w / ratio
            logo_y = y_company - logo_h + 8
            c.drawImage(logo_reader, marge_gauche, logo_y, width=logo_w, height=logo_h, preserveAspectRatio=True, mask="auto")
        except Exception:
            pass

    # Titre "DEVIS"
    c.setFont("Helvetica-Bold", 24)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.drawRightString(marge_droite, y_company, "DEVIS")

    c.setFont("Helvetica-Bold", 11)
    c.setFillColor(colors.HexColor("#1e293b"))
    c.drawRightString(marge_droite, y_company - 8 * mm, f"N° {numero_devis}")
    c.setFont("Helvetica", 9.5)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawRightString(marge_droite, y_company - 13 * mm, f"Date d'émission : {date_emission_str}")
    c.drawRightString(marge_droite, y_company - 18 * mm, f"Date de validité : {date_validite} ({VALIDITE} jours)")

    # Coordonnées Émetteur
    y_ent = y_company - 30 * mm
    c.setFont("Helvetica-Bold", 11)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.drawRightString(marge_droite, y_ent, NOM)
    c.setFont("Helvetica", 9)
    c.setFillColor(colors.HexColor("#334155"))
    offset_ent = 4.5 * mm
    if ADRESSE:
        for line in ADRESSE.split("\n"):
            c.drawRightString(marge_droite, y_ent - offset_ent, line.strip())
            offset_ent += 4 * mm
    if TEL:
        c.drawRightString(marge_droite, y_ent - offset_ent, f"Tél : {TEL}")
        offset_ent += 4 * mm
    if EMAIL:
        c.drawRightString(marge_droite, y_ent - offset_ent, f"E-mail : {EMAIL}")

    # Cadre Client
    y_client = hauteur - 75 * mm
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.roundRect(marge_gauche, y_client - 22 * mm, 80 * mm, 26 * mm, 3 * mm, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#64748b"))
    c.setFont("Helvetica-Bold", 8)
    c.drawString(marge_gauche + 4 * mm, y_client + 0.5 * mm, "DESTINATAIRE / CLIENT")

    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 11)
    c.drawString(marge_gauche + 4 * mm, y_client - 5 * mm, client or "Client")

    c.setFont("Helvetica", 9)
    c.setFillColor(colors.HexColor("#334155"))
    offset_client = 9.5 * mm
    if adresse:
        for line in adresse.split("\n")[:2]:
            c.drawString(marge_gauche + 4 * mm, y_client - offset_client, line.strip())
            offset_client += 4 * mm
    if email_client:
        c.drawString(marge_gauche + 4 * mm, y_client - offset_client, email_client)

    # --- TABLEAU D'ARTICLES ---
    y_table_header = hauteur - 108 * mm
    y_items = dessiner_en_tete_tableau(y_table_header)

    ligne_index = 0
    for a in totaux["articles"]:
        if y_items < 40 * mm:
            c.setStrokeColor(colors.HexColor("#cbd5e1"))
            c.line(marge_gauche, y_items + 6, marge_droite, y_items + 6)
            dessiner_pied_de_page()
            c.showPage()
            y_table_header = hauteur - 20 * mm
            y_items = dessiner_en_tete_tableau(y_table_header)

        # Fond alterné léger
        if ligne_index % 2 == 1:
            c.setFillColor(colors.HexColor("#f8fafc"))
            c.rect(marge_gauche, y_items - 3, marge_droite - marge_gauche, 12, fill=1, stroke=0)

        c.setFillColor(colors.HexColor("#0f172a"))
        c.setFont("Helvetica", 8.5)

        # Réf
        c.drawString(col_x["Ref"], y_items, a["ref"])

        # Nom tronqué si trop long
        nom_txt = a["nom"]
        if len(nom_txt) > 38:
            nom_txt = nom_txt[:36] + "..."
        c.drawString(col_x["Description"], y_items, nom_txt)

        # Qté
        qte_str = f"{a['quantite']:.2f}".rstrip("0").rstrip(".") if a['quantite'] % 1 != 0 else str(int(a['quantite']))
        c.drawRightString(col_x["Qté"], y_items, qte_str)

        # Unité
        c.drawCentredString(col_x["Unite"], y_items, a["unite"])

        # PU HT
        c.drawRightString(col_x["PU"], y_items, f"{a['prix']:.2f}")

        # Remise
        rem_str = f"-{a['remise_pourcent']:.0f}%" if a["remise_pourcent"] > 0 else "-"
        if a["remise_pourcent"] > 0:
            c.setFillColor(colors.HexColor("#dc2626"))
        c.drawRightString(col_x["Remise"], y_items, rem_str)
        c.setFillColor(colors.HexColor("#0f172a"))

        # Total Ligne HT
        c.drawRightString(col_x["Total HT"], y_items, f"{a['total_ht']:.2f}")

        y_items -= 12
        ligne_index += 1

    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.line(marge_gauche, y_items + 4, marge_droite, y_items + 4)
    y_items -= 6 * mm

    # --- TOTAUX & BLOC BAS DE PAGE ---
    if y_items < 95 * mm:
        dessiner_pied_de_page()
        c.showPage()
        y_items = hauteur - 25 * mm

    # Colonne droite : Récapitulatif financier
    rect_x_start = 112 * mm
    y_totals = 92 * mm

    def draw_total_line(label, value_str, is_bold=False, is_danger=False, is_highlight=False):
        nonlocal y_totals
        if is_highlight:
            c.setFillColor(colors.HexColor("#0f172a"))
            c.rect(rect_x_start, y_totals - 3.5, marge_droite - rect_x_start, 16, fill=1, stroke=0)
            c.setFillColor(colors.white)
            c.setFont("Helvetica-Bold", 10.5)
        elif is_bold:
            c.setFont("Helvetica-Bold", 9.5)
            c.setFillColor(colors.HexColor("#0f172a"))
        elif is_danger:
            c.setFont("Helvetica", 9)
            c.setFillColor(colors.HexColor("#dc2626"))
        else:
            c.setFont("Helvetica", 9)
            c.setFillColor(colors.HexColor("#475569"))

        c.drawString(rect_x_start + (3 * mm if is_highlight else 0), y_totals, label)
        c.drawRightString(marge_droite - (3 * mm if is_highlight else 0), y_totals, value_str)
        y_totals -= 5 * mm

    # Détail avec remises
    if totaux["total_remises"] > 0:
        draw_total_line("Total Brut Marchandises HT", format_prix(totaux["total_brut_marchandise"]))
        if totaux["total_remises_lignes"] > 0:
            draw_total_line("Remises sur articles", f"-{format_prix(totaux['total_remises_lignes'])}", is_danger=True)
        if totaux["remise_globale_montant"] > 0:
            draw_total_line(f"Remise globale ({totaux['remise_globale_taux']:.0f}%)", f"-{format_prix(totaux['remise_globale_montant'])}", is_danger=True)
        draw_total_line("Total Marchandises Net HT", format_prix(totaux["total_ht_marchandise"]), is_bold=True)
    else:
        draw_total_line("Marchandises HT", format_prix(totaux["total_ht_marchandise"]))

    draw_total_line("Frais de port HT", format_prix(totaux["frais_port_ht"]))
    draw_total_line("Total Général HT", format_prix(totaux["total_ht"]), is_bold=True)
    draw_total_line(f"TVA ({totaux['taux_tva']}%)", format_prix(totaux["total_tva"]))

    y_totals -= 1.5 * mm
    draw_total_line("TOTAL TTC", format_prix(totaux["total_ttc"]), is_highlight=True)

    # Acompte et reste à payer si présent
    if totaux["acompte_montant"] > 0:
        y_totals -= 2 * mm
        acompte_libelle = f"Acompte demandé ({totaux['acompte_pourcent']:.0f}%)" if totaux["acompte_pourcent"] > 0 else "Acompte demandé"
        draw_total_line(acompte_libelle, format_prix(totaux["acompte_montant"]))
        draw_total_line("SOLDE RESTANT DÛ", format_prix(totaux["reste_a_payer"]), is_bold=True)

    # Colonne gauche : Conditions de paiement, IBAN et Signature
    y_reglement = 92 * mm
    c.setFont("Helvetica-Bold", 9)
    c.setFillColor(colors.HexColor("#0f172a"))
    c.drawString(marge_gauche, y_reglement, "Modalités de règlement & Validité :")

    c.setFont("Helvetica", 8.5)
    c.setFillColor(colors.HexColor("#334155"))
    y_reglement -= 4.5 * mm
    c.drawString(marge_gauche, y_reglement, f"• Conditions de règlement : {CONDITIONS}")
    y_reglement -= 4 * mm
    c.drawString(marge_gauche, y_reglement, f"• Devis valable jusqu'au {date_validite} ({VALIDITE} jours)")

    if IBAN:
        y_reglement -= 4 * mm
        c.drawString(marge_gauche, y_reglement, f"• IBAN : {IBAN}")
    if BIC:
        y_reglement -= 4 * mm
        c.drawString(marge_gauche, y_reglement, f"• BIC : {BIC}")

    # Cadre de signature "Bon pour accord"
    y_sig = 48 * mm
    c.setStrokeColor(colors.HexColor("#cbd5e1"))
    c.setFillColor(colors.HexColor("#f8fafc"))
    c.roundRect(marge_gauche, y_sig - 20 * mm, 85 * mm, 24 * mm, 2 * mm, fill=1, stroke=1)

    c.setFillColor(colors.HexColor("#0f172a"))
    c.setFont("Helvetica-Bold", 8.5)
    c.drawString(marge_gauche + 3 * mm, y_sig + 0.5 * mm, "BON POUR ACCORD (Mention manuscrite 'Bon pour accord')")

    c.setFont("Helvetica", 8)
    c.setFillColor(colors.HexColor("#475569"))
    c.drawString(marge_gauche + 3 * mm, y_sig - 5 * mm, "Date : ____ / ____ / ________")
    c.drawString(marge_gauche + 3 * mm, y_sig - 10 * mm, "Signature & Cachet du client :")

    dessiner_pied_de_page()
    c.save()
    buffer.seek(0)
    return buffer.read()
