import sys
import os
import io
from flask import Flask, request, jsonify, send_file
from flask_cors import CORS

sys.path.append(os.path.dirname(os.path.abspath(__file__)))
import data_manager
import core

app = Flask(__name__)
CORS(app)

# ─── Configuration ───
@app.route('/api/config', methods=['GET'])
def get_config():
    return jsonify(data_manager.charger_config())

@app.route('/api/config', methods=['POST'])
def update_config():
    data = request.json
    if not data:
        return jsonify({"error": "No data"}), 400
    data_manager.sauvegarder_config(data)
    return jsonify({"success": True})

# ─── Clients ───
@app.route('/api/clients', methods=['GET'])
def get_clients():
    return jsonify(data_manager.lister_clients())

@app.route('/api/clients', methods=['POST'])
def save_client():
    data = request.json
    if not data or "nom" not in data:
        return jsonify({"error": "Nom required"}), 400
    data_manager.sauvegarder_client(data)
    return jsonify({"success": True})

@app.route('/api/clients/<client_id>', methods=['DELETE'])
def delete_client(client_id):
    if data_manager.supprimer_client(client_id):
        return jsonify({"success": True})
    return jsonify({"error": "Not found"}), 404

# ─── Historique (Devis) ───
@app.route('/api/history', methods=['GET'])
def get_history():
    return jsonify(data_manager.lister_devis())

@app.route('/api/history/<numero>', methods=['DELETE'])
def delete_history(numero):
    if data_manager.supprimer_devis(numero):
        return jsonify({"success": True})
    return jsonify({"error": "Not found"}), 404

@app.route('/api/history/<numero>/pdf', methods=['GET'])
def get_history_pdf(numero):
    devis = data_manager.charger_devis(numero)
    if not devis:
        return jsonify({"error": "Devis introuvable"}), 404
        
    cfg = data_manager.charger_config()
    cfg["tva_taux"] = devis.get("tva_taux", cfg.get("tva_taux", 20.0))
    cfg["frais_port_ht"] = devis.get("frais_port", cfg.get("frais_port_ht", 40.0))
    
    pdf_bytes = core.generer_pdf(
        client=devis.get("client_nom", ""),
        adresse=devis.get("client_adresse", ""),
        email_client=devis.get("client_email", ""),
        articles=devis.get("articles", []),
        numero_devis=devis.get("numero", numero),
        config=cfg
    )
    return send_file(io.BytesIO(pdf_bytes), mimetype='application/pdf', as_attachment=True, download_name=f"devis_{numero}.pdf")

# ─── Générer un nouveau devis (PDF) ───
@app.route('/api/devis', methods=['POST'])
def creer_devis():
    data = request.json
    if not data:
        return jsonify({"error": "Aucune donnée fournie"}), 400

    client_nom = data.get("client_nom", "").strip()
    client_adresse = data.get("client_adresse", "").strip()
    client_email = data.get("client_email", "").strip()
    articles = data.get("articles", [])
    tva_taux = float(data.get("tva_taux", 20.0))
    frais_port = float(data.get("frais_port", 40.0))
    numero = data.get("numero", "").strip()
    statut = data.get("statut", "Finalisé") # Par défaut Finalisé ici

    if not client_nom or not articles:
        return jsonify({"error": "Nom du client et articles obligatoires"}), 400

    articles_formates = []
    for a in articles:
        try:
            articles_formates.append({
                "ref": str(a.get("ref", "")),
                "nom": str(a.get("nom", "")),
                "prix": float(a.get("prix", 0.0)),
                "quantite": int(a.get("quantite", 1))
            })
        except ValueError:
            return jsonify({"error": "Format d'article invalide"}), 400

    try:
        if not numero:
            numero = data_manager.prochain_numero_devis()

        # Configuration "à la volée" pour le devis
        cfg = data_manager.charger_config()
        cfg["tva_taux"] = tva_taux
        cfg["frais_port_ht"] = frais_port

        data_manager.sauvegarder_devis(
            numero=numero,
            client_nom=client_nom,
            client_adresse=client_adresse,
            client_email=client_email,
            articles=articles_formates,
            statut=statut,
            tva_taux=tva_taux,
            frais_port=frais_port
        )

        pdf_bytes = core.generer_pdf(
            client=client_nom,
            adresse=client_adresse,
            email_client=client_email,
            articles=articles_formates,
            numero_devis=numero,
            config=cfg
        )

        response = send_file(
            io.BytesIO(pdf_bytes),
            mimetype='application/pdf',
            as_attachment=True,
            download_name=f"devis_{numero}.pdf"
        )
        response.headers['x-devis-numero'] = numero
        response.headers['Access-Control-Expose-Headers'] = 'x-devis-numero'
        return response
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

# ─── Sauvegarder Brouillon (JSON uniquement) ───
@app.route('/api/devis/save', methods=['POST'])
def save_devis_brouillon():
    data = request.json
    if not data:
        return jsonify({"error": "Aucune donnée fournie"}), 400

    client_nom = data.get("client_nom", "").strip()
    client_adresse = data.get("client_adresse", "").strip()
    client_email = data.get("client_email", "").strip()
    articles = data.get("articles", [])
    tva_taux = float(data.get("tva_taux", 20.0))
    frais_port = float(data.get("frais_port", 40.0))
    numero = data.get("numero", "").strip()
    statut = data.get("statut", "Brouillon")

    articles_formates = []
    for a in articles:
        try:
            articles_formates.append({
                "ref": str(a.get("ref", "")),
                "nom": str(a.get("nom", "")),
                "prix": float(a.get("prix", 0.0)),
                "quantite": int(a.get("quantite", 1))
            })
        except ValueError:
            pass

    try:
        if not numero:
            numero = data_manager.prochain_numero_devis()

        data_manager.sauvegarder_devis(
            numero=numero,
            client_nom=client_nom,
            client_adresse=client_adresse,
            client_email=client_email,
            articles=articles_formates,
            statut=statut,
            tva_taux=tva_taux,
            frais_port=frais_port
        )
        return jsonify({"success": True, "numero": numero})
    except Exception as e:
        import traceback
        traceback.print_exc()
        return jsonify({"error": str(e)}), 500

@app.route('/api/config/logo', methods=['POST'])
def upload_logo():
    if 'logo' not in request.files:
        return jsonify({"error": "Aucun fichier fourni"}), 400
    file = request.files['logo']
    if file.filename == '':
        return jsonify({"error": "Aucun fichier sélectionné"}), 400
    if file:
        logo_path = data_manager.DATA_DIR / "logo.png"
        file.save(logo_path)
        return jsonify({"success": True, "message": "Logo enregistré"})

@app.route('/api/config/logo', methods=['GET'])
def get_logo():
    logo_path = data_manager.DATA_DIR / "logo.png"
    if logo_path.exists():
        return send_file(logo_path, mimetype='image/png')
    else:
        return jsonify({"error": "Logo non trouvé"}), 404

if __name__ == '__main__':
    data_manager.DEVIS_DIR.mkdir(parents=True, exist_ok=True)
    app.run(debug=True, port=5000)
