/**
 * calculators.js — Pont entre le DOM et les moteurs de calcul purs.
 *
 * Utilise pureCalculators.js pour toute la logique métier.
 * Conserve 100% de la compatibilité visuelle avec index.html.
 */

import {
    calculatePanelWeight,
    calculatePaintSurface,
    convertInchToMm,
    convertMmToInch,
    calculateStairExpert,
    calculateCeilingGrid,
    calculateFloorTiling
} from './pureCalculators.js';

// ── Chargement dynamique optionnel des matériaux depuis l'API ────────────────
export async function initMaterialsFromAPI(apiUrl = 'http://127.0.0.1:8000/api/materials') {
    const selectElem = document.getElementById('calc-mat');
    if (!selectElem) return;

    try {
        const response = await fetch(apiUrl, { signal: AbortSignal.timeout(1500) });
        if (!response.ok) return;
        const materials = await response.json();
        if (Array.isArray(materials) && materials.length > 0) {
            selectElem.innerHTML = '';
            materials.forEach(m => {
                const opt = document.createElement('option');
                opt.value = m.densite;
                opt.textContent = `${m.nom} (${m.densite})${m.fabricant ? ` — ${m.fabricant}` : ''}`;
                selectElem.appendChild(opt);
            });
            calcPoids();
        }
    } catch {
        // En cas d'absence de serveur API, on conserve silencieusement la liste locale HTML.
    }
}

// ── 1. Poids Panneau ────────────────────────────────────────────────────────
export function calcPoids() {
    const inputL = document.getElementById('calc-L');
    const inputl = document.getElementById('calc-l');
    const inputEp = document.getElementById('calc-ep');
    const selectMat = document.getElementById('calc-mat');
    const resPoids = document.getElementById('res-poids');

    if (!resPoids) return;

    const L = parseFloat(inputL?.value) || 0;
    const l = parseFloat(inputl?.value) || 0;
    const ep = parseFloat(inputEp?.value) || 0;
    const densite = parseFloat(selectMat?.value) || 750;

    const result = calculatePanelWeight(L, l, ep, densite);
    resPoids.textContent = result.toFixed(2);
}

// ── 2. Surface Peinture ──────────────────────────────────────────────────────
export function calcSurf() {
    const inputL = document.getElementById('surf-L');
    const inputH = document.getElementById('surf-H');
    const inputDeduct = document.getElementById('surf-deduct');
    const resSurf = document.getElementById('res-surf');

    if (!resSurf) return;

    const L = parseFloat(inputL?.value) || 0;
    const H = parseFloat(inputH?.value) || 0;
    const deduct = parseFloat(inputDeduct?.value) || 0;

    const result = calculatePaintSurface(L, H, deduct);
    resSurf.textContent = result.toFixed(2);
}

// ── 3. Convertisseur Pouces / Millimètres ────────────────────────────────────
export function convInchToMm() {
    const inputInch = document.getElementById('conv-inch');
    const inputMm = document.getElementById('conv-mm');
    if (!inputInch || !inputMm) return;

    const val = parseFloat(inputInch.value);
    inputMm.value = convertInchToMm(val);
}

export function convMmToInch() {
    const inputInch = document.getElementById('conv-inch');
    const inputMm = document.getElementById('conv-mm');
    if (!inputInch || !inputMm) return;

    const val = parseFloat(inputMm.value);
    inputInch.value = convertMmToInch(val);
}

// ── 4. Escalier Expert ──────────────────────────────────────────────────────
export function updateEscLabel() {
    const typeElem = document.getElementById('esc-type');
    const label = document.getElementById('label-rec');
    if (!label) return;
    label.textContent = typeElem?.value === 'L' ? "Ligne de foulée (mm)" : "Reculement (mm)";
}

export function calcEscalier() {
    const ht = parseFloat(document.getElementById('esc-ht')?.value);
    const largeur = parseFloat(document.getElementById('esc-largeur')?.value) || 0;
    const rec = parseFloat(document.getElementById('esc-rec')?.value) || 0;
    const type = document.getElementById('esc-type')?.value || 'droit';
    const longTremie = parseFloat(document.getElementById('esc-tremie')?.value) || 0;
    const epDalle = parseFloat(document.getElementById('esc-dalle')?.value) || 0;

    const titre = document.getElementById('esc-res-titre');
    const txt = document.getElementById('esc-res-txt');
    const box = document.querySelector('#esc-ht')?.closest('.card-custom')?.querySelector('.result-box');
    const detailsBox = document.getElementById('esc-details');
    const echappeeBox = document.getElementById('esc-echappee-box');

    if (!titre || !txt || !box) return;

    if (!ht || ht <= 0) {
        titre.textContent = "...";
        txt.textContent = "Entrez la hauteur.";
        box.style.borderLeft = "none";
        if (echappeeBox) echappeeBox.style.display = "none";
        if (detailsBox) detailsBox.style.display = "none";
        return;
    }

    const data = calculateStairExpert({
        heightMm: ht,
        widthMm: largeur,
        runMm: rec,
        type,
        wellLengthMm: longTremie,
        slabThicknessMm: epDalle
    });

    if (!data) return;

    const colors = { "success": "#198754", "warning": "#ffc107", "danger": "#dc3545" };
    box.style.borderLeft = `5px solid ${colors[data.status] || '#198754'}`;
    titre.style.color = colors[data.status] || '#198754';
    titre.innerHTML = `${data.nbHauteurs} hauteurs <small class="text-muted">(${data.nbMarches} marches)</small>`;

    txt.innerHTML = `h: ${data.h.toFixed(1)}mm | g: <strong>${data.g.toFixed(1)} mm</strong><br><small class="text-muted">Reculement : ${data.reculement.toFixed(0)} mm</small><br><span style="color:${colors[data.status]}">${data.message}</span>`;

    if (detailsBox) {
        detailsBox.style.display = "block";
        const angleElem = document.getElementById('res-angle');
        if (angleElem) {
            angleElem.textContent = data.angleDeg.toFixed(1) + "°";
            angleElem.className = (data.angleDeg > 45 || data.angleDeg < 25)
                ? "text-danger fw-bold"
                : (data.angleDeg > 38 ? "text-warning fw-bold" : "text-success fw-bold");
        }

        const limonIntElem = document.getElementById('res-limon-int');
        const limonExtElem = document.getElementById('res-limon-ext');

        if (limonIntElem) {
            limonIntElem.textContent = data.limonIntM !== null ? `${data.limonIntM.toFixed(2)} m` : "Manque largeur";
        }
        if (limonExtElem) {
            limonExtElem.textContent = `${data.limonExtM.toFixed(2)} m`;
        }
    }

    if (echappeeBox) {
        if (data.echappee !== null) {
            echappeeBox.style.display = "block";
            const eVal = document.getElementById('res-echappee-val');
            const eMsg = document.getElementById('res-echappee-msg');
            if (eVal) eVal.textContent = data.echappee;
            if (eMsg) {
                eMsg.textContent = data.echappeeMsg;
                eMsg.className = data.echappeeOk ? "text-success" : "text-danger fw-bold";
            }
        } else {
            echappeeBox.style.display = "none";
        }
    }
}

// ── 5. Faux Plafond ──────────────────────────────────────────────────────────
export function calcPlafond() {
    const L = parseFloat(document.getElementById('plaf-L')?.value);
    const l = parseFloat(document.getElementById('plaf-l')?.value);
    const type = document.getElementById('plaf-type')?.value || '600-600';

    const titre = document.getElementById('plaf-res-titre');
    const boxCalepinage = document.getElementById('plaf-calepinage');
    const boxMatos = document.getElementById('plaf-matos');
    const box = document.querySelector('#plaf-L')?.closest('.card-custom')?.querySelector('.result-box');

    if (!titre || !box) return;

    if (!L || !l || L <= 0 || l <= 0) {
        titre.textContent = "...";
        titre.className = "fw-bold mb-1 text-center";
        box.style.borderLeft = "none";
        if (boxCalepinage) boxCalepinage.style.display = "none";
        if (boxMatos) boxMatos.style.display = "none";
        return;
    }

    const data = calculateCeilingGrid({ lengthMm: L, widthMm: l, tileType: type });
    if (!data) return;

    titre.textContent = data.surfaceM2.toFixed(2) + " m²";
    titre.className = "fw-bold mb-1 text-center text-primary";
    box.style.borderLeft = "5px solid #0d6efd";

    if (boxCalepinage) {
        boxCalepinage.style.display = "block";
        const poseLElem = document.getElementById('res-pose-L');
        const riveLElem = document.getElementById('res-rive-L');
        const poselElem = document.getElementById('res-pose-l');
        const rivelElem = document.getElementById('res-rive-l');

        if (poseLElem) poseLElem.textContent = `${data.resL.pose} (${data.resL.nb} rangs)`;
        if (riveLElem) riveLElem.textContent = `Rives : ${data.resL.rive.toFixed(0)} mm`;
        if (poselElem) poselElem.textContent = `${data.resl.pose} (${data.resl.nb} rangs)`;
        if (rivelElem) rivelElem.textContent = `Rives : ${data.resl.rive.toFixed(0)} mm`;
    }

    if (boxMatos) {
        boxMatos.style.display = "flex";
        const dallesElem = document.getElementById('qty-dalles');
        const porteursElem = document.getElementById('qty-porteurs');
        const cornieresElem = document.getElementById('qty-cornieres');
        const ent1200Elem = document.getElementById('qty-ent-1200');
        const ent600Elem = document.getElementById('qty-ent-600');

        if (dallesElem) dallesElem.textContent = data.nbDalles;
        if (porteursElem) porteursElem.textContent = data.nbPorteurs;
        if (cornieresElem) cornieresElem.textContent = data.nbCornieres;
        if (ent1200Elem) ent1200Elem.textContent = data.nbEnt1200;
        if (ent600Elem) ent600Elem.textContent = data.nbEnt600;
    }
}

// ── 6. Carrelage Sol ────────────────────────────────────────────────────────
export function calcCarrelage() {
    const L = parseFloat(document.getElementById('carr-L')?.value);
    const l = parseFloat(document.getElementById('carr-l')?.value);
    const tL = parseFloat(document.getElementById('tile-L')?.value);
    const tl = parseFloat(document.getElementById('tile-l')?.value);

    const titre = document.getElementById('carr-res-titre');
    const details = document.getElementById('carr-details');
    const box = document.querySelector('#carr-L')?.closest('.card-custom')?.querySelector('.result-box');

    if (!titre || !box) return;

    if (!L || !l || !tL || !tl) {
        titre.textContent = "Complétez les dimensions";
        titre.className = "fw-bold mb-1 text-center text-muted";
        box.style.borderLeft = "none";
        if (details) details.style.display = "none";
        return;
    }

    const data = calculateFloorTiling({ roomLengthMm: L, roomWidthMm: l, tileLengthCm: tL, tileWidthCm: tl });
    if (!data) return;

    titre.innerHTML = `<i class="bi bi-rulers me-2"></i>Surface : ${data.surfaceReelleM2.toFixed(2)} m²`;
    titre.className = "fw-bold mb-2 text-center text-info";
    box.style.borderLeft = "5px solid #0dcaf0";

    if (details) {
        details.style.display = "flex";
        const nbCarreauxElem = document.getElementById('res-nb-carreaux');
        const grilleInfoElem = document.getElementById('res-grille-info');
        const colleElem = document.getElementById('res-colle');
        const encollageElem = document.getElementById('info-encollage');
        const plinthesMlElem = document.getElementById('res-plinthes-ml');
        const plinthesNbElem = document.getElementById('res-plinthes-nb');

        if (nbCarreauxElem) nbCarreauxElem.textContent = data.nbCarreauxFinal;
        if (grilleInfoElem) grilleInfoElem.innerHTML = `Pose : <strong>${data.nbL} x ${data.nbl}</strong> = ${data.totalCarreauxNet} carreaux nets`;
        if (colleElem) colleElem.textContent = data.qtyColleKg;
        if (encollageElem) encollageElem.textContent = data.typeEnc + " +10%";
        if (plinthesMlElem) plinthesMlElem.textContent = data.perimetreM.toFixed(2) + " m";
        if (plinthesNbElem) plinthesNbElem.textContent = data.nbPlinthesFinal;
    }
}
