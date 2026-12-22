/**
 * pureCalculators.js — Logique métier pure des 6 calculatrices.
 *
 * Toutes ces fonctions sont 100% découplées du DOM :
 * - Aucune dépendance sur `document.getElementById`
 * - Entrées typées / numériques vérifiées
 * - Résultats prévisibles et testables unitairement
 */

// ── 1. Poids Panneau ────────────────────────────────────────────────────────
export function calculatePanelWeight(lengthMm, widthMm, thicknessMm, densityKgM3) {
    if (!Number.isFinite(lengthMm) || !Number.isFinite(widthMm) || !Number.isFinite(thicknessMm) || !Number.isFinite(densityKgM3)) {
        return 0;
    }
    if (lengthMm <= 0 || widthMm <= 0 || thicknessMm <= 0 || densityKgM3 <= 0) {
        return 0;
    }
    const volumeM3 = (lengthMm / 1000) * (widthMm / 1000) * (thicknessMm / 1000);
    return Math.round(volumeM3 * densityKgM3 * 100) / 100;
}

// ── 2. Surface Peinture ──────────────────────────────────────────────────────
export function calculatePaintSurface(lengthM, heightM, deductionsM2 = 0) {
    const L = Number.isFinite(lengthM) && lengthM > 0 ? lengthM : 0;
    const H = Number.isFinite(heightM) && heightM > 0 ? heightM : 0;
    const deduct = Number.isFinite(deductionsM2) && deductionsM2 > 0 ? deductionsM2 : 0;
    const surface = (L * H) - deduct;
    return surface > 0 ? Math.round(surface * 100) / 100 : 0;
}

// ── 3. Convertisseur Pouces / Millimètres ────────────────────────────────────
export function convertInchToMm(inches) {
    if (!Number.isFinite(inches) || isNaN(inches)) return "";
    return (inches * 25.4).toFixed(2);
}

export function convertMmToInch(mm) {
    if (!Number.isFinite(mm) || isNaN(mm)) return "";
    return (mm / 25.4).toFixed(3);
}

// ── 4. Escalier Expert (Blondel + Limons + Trémie) ───────────────────────────
export function calculateStairExpert({ heightMm, widthMm = 0, runMm = 0, type = 'droit', wellLengthMm = 0, slabThicknessMm = 0 }) {
    if (!heightMm || heightMm <= 0) {
        return null;
    }

    let nbHauteurs = Math.round(heightMm / 175);
    if (nbHauteurs < 2) nbHauteurs = 2;

    let rec = runMm;
    if (rec && rec > 0) {
        let blondelValide = false;
        let tentative = 0;
        while (!blondelValide && tentative < 10) {
            let h_test = heightMm / nbHauteurs;
            let g_test = rec / (nbHauteurs - 1);
            let pas = (2 * h_test) + g_test;
            if (pas > 640) nbHauteurs++;
            else if (pas < 580 && nbHauteurs > 2) nbHauteurs--;
            else blondelValide = true;
            tentative++;
        }
    }

    const h = heightMm / nbHauteurs;
    let g;
    if (rec && rec > 0) {
        g = rec / (nbHauteurs - 1);
    } else {
        g = 630 - (2 * h);
        rec = g * (nbHauteurs - 1);
    }

    const pasFoulee = (2 * h) + g;
    let status = "success";
    let message = "Confort optimal";

    if (pasFoulee < 570) { status = "danger"; message = "⛔ Trop court (Piétine)"; }
    else if (pasFoulee < 600) { status = "warning"; message = "⚠️ Un peu court"; }
    else if (pasFoulee > 650) { status = "warning"; message = "⚠️ Pas trop long"; }
    else if (pasFoulee > 670) { status = "danger"; message = "⛔ Trop long (Saut)"; }
    else { status = "success"; message = "✅ Blondel OK (" + (pasFoulee / 10).toFixed(1) + " cm)"; }

    const angleRad = Math.atan(h / g);
    const angleDeg = angleRad * (180 / Math.PI);
    let solFoulee = rec, solInt = solFoulee, solExt = solFoulee;

    if (type === 'L' && widthMm > 0) {
        const delta = widthMm * 0.785;
        solExt = solFoulee + delta;
        solInt = solFoulee - delta;
        if (solInt < 0) solInt = h * nbHauteurs;
    }

    const margeCoupe = 300;
    const limonFoulee = Math.sqrt(Math.pow(heightMm, 2) + Math.pow(solFoulee, 2));
    const limonInt = Math.sqrt(Math.pow(heightMm, 2) + Math.pow(solInt, 2));
    const limonExt = Math.sqrt(Math.pow(heightMm, 2) + Math.pow(solExt, 2));

    // Calcul échappée de tête
    let echappee = null;
    let echappeeMsg = "";
    let echappeeOk = true;
    if (wellLengthMm > 0 && slabThicknessMm > 0) {
        const distanceAuBord = solFoulee - wellLengthMm;
        if (distanceAuBord < 0) {
            echappee = "∞";
            echappeeMsg = "Trémie large";
        } else {
            const nbMarchesBord = Math.ceil(distanceAuBord / g);
            const val = heightMm - (nbMarchesBord * h) - slabThicknessMm;
            echappee = (val / 1000).toFixed(2) + " m";
            if (val < 1900) {
                echappeeMsg = "⛔ Tête !";
                echappeeOk = false;
                if (status !== "danger") status = "warning";
            } else {
                echappeeMsg = "✅ OK";
            }
        }
    }

    return {
        nbHauteurs,
        nbMarches: nbHauteurs - 1,
        h,
        g,
        reculement: rec,
        pasFoulee,
        status,
        message,
        angleDeg,
        limonIntM: widthMm > 0 ? (limonInt + margeCoupe) / 1000 : null,
        limonExtM: widthMm > 0 ? (limonExt + margeCoupe) / 1000 : (limonFoulee + margeCoupe) / 1000,
        echappee,
        echappeeMsg,
        echappeeOk
    };
}

// ── 5. Faux Plafond (Calepinage + Matériaux) ─────────────────────────────────
export function calculateCeilingGrid({ lengthMm, widthMm, tileType = "600-600" }) {
    if (!lengthMm || !widthMm || lengthMm <= 0 || widthMm <= 0) {
        return null;
    }

    const dL = tileType === "1200-600" ? 1200 : 600;
    const dl = 600;

    function optimiserAxe(dimSalle, dimDalle) {
        const nbTheorique = dimSalle / dimDalle;
        const nbDallesRangee = Math.ceil(nbTheorique);
        const resteJoint = dimSalle % dimDalle;
        const riveJoint = (resteJoint === 0) ? dimDalle : (resteJoint / 2);
        let riveMilieu = riveJoint + (dimDalle / 2);
        if (riveMilieu > dimDalle) riveMilieu -= dimDalle;

        let choix;
        if (riveJoint === dimDalle) choix = { pose: "Joint (Plein)", rive: dimDalle };
        else if (riveMilieu > riveJoint) choix = { pose: "Centré (Milieu)", rive: riveMilieu };
        else choix = { pose: "Joint (Axe)", rive: riveJoint };

        return { pose: choix.pose, rive: choix.rive, nb: nbDallesRangee };
    }

    const resL = optimiserAxe(lengthMm, dL);
    const resl = optimiserAxe(widthMm, dl);

    const surfaceM2 = (lengthMm * widthMm) / 1000000;
    const perimetreM = (lengthMm + widthMm) * 2 / 1000;

    const nbDalles = resL.nb * resl.nb;
    const nbCornieres = Math.ceil(perimetreM / 3);
    const grandeDim = Math.max(lengthMm, widthMm);
    const petiteDim = Math.min(lengthMm, widthMm);
    const nbRangeesPorteurs = Math.ceil((petiteDim / 1000) / 1.2);
    const longPorteursTotale = nbRangeesPorteurs * (grandeDim / 1000);
    const nbPorteurs = Math.ceil(longPorteursTotale / 3.6);
    const nbEnt1200 = Math.ceil((surfaceM2 * 1.7) / 1.2);
    const nbEnt600 = tileType === "600-600" ? Math.ceil((surfaceM2 * 0.85) / 0.6) : 0;

    return {
        surfaceM2,
        perimetreM,
        resL,
        resl,
        nbDalles,
        nbCornieres,
        nbPorteurs,
        nbEnt1200,
        nbEnt600
    };
}

// ── 6. Carrelage Sol (Grille, Colle & Plinthes) ──────────────────────────────
export function calculateFloorTiling({ roomLengthMm, roomWidthMm, tileLengthCm, tileWidthCm }) {
    if (!roomLengthMm || !roomWidthMm || !tileLengthCm || !tileWidthCm || roomLengthMm <= 0 || roomWidthMm <= 0 || tileLengthCm <= 0 || tileWidthCm <= 0) {
        return null;
    }

    const tileL_mm = tileLengthCm * 10;
    const tilel_mm = tileWidthCm * 10;
    const surfaceReelleM2 = (roomLengthMm * roomWidthMm) / 1000000;

    const nbL = Math.ceil(roomLengthMm / tileL_mm);
    const nbl = Math.ceil(roomWidthMm / tilel_mm);
    const totalCarreauxNet = nbL * nbl;
    const nbCarreauxFinal = Math.ceil(totalCarreauxNet * 1.05);

    const grandCote = Math.max(tileLengthCm, tileWidthCm);
    let conso = 4.5;
    let typeEnc = "Simple (4.5kg)";
    if (grandCote >= 40) {
        conso = 8;
        typeEnc = "Double (8kg)";
    }
    const qtyColleKg = Math.ceil(surfaceReelleM2 * conso * 1.10);

    const perimetreM = (roomLengthMm + roomWidthMm) * 2 / 1000;
    const longPlintheM = grandCote / 100;
    const nbPlinthesNet = Math.ceil(perimetreM / longPlintheM);
    const nbPlinthesFinal = Math.ceil(nbPlinthesNet * 1.05);

    return {
        surfaceReelleM2,
        nbL,
        nbl,
        totalCarreauxNet,
        nbCarreauxFinal,
        qtyColleKg,
        typeEnc,
        perimetreM,
        nbPlinthesFinal
    };
}
