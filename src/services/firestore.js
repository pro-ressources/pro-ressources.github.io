import { db } from '../config/firebase.js';
import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where, setDoc, getDoc, writeBatch, deleteField } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

// Les e-mails des contributeurs sont rangés à part : la collection "fournisseurs" est publique.
const CONTACTS = "propositions_contacts";
// Document témoin : présent une fois que les anciennes fiches ont reçu un statut.
const MARQUEUR = ["meta", "annuaire"];

function versListe(snapshot) {
    let data = [];
    snapshot.forEach(d => data.push({ ...d.data(), docId: d.id }));
    return data;
}

export async function annuairePrepare() {
    try {
        return (await getDoc(doc(db, ...MARQUEUR))).exists();
    } catch {
        return false; // règles pas encore à jour
    }
}

/** Fiches publiées uniquement (visiteurs et utilisateurs). */
export async function fetchFournisseurs() {
    const col = collection(db, "fournisseurs");
    // Tant que les anciennes fiches (sans statut) ne sont pas préparées, une requête
    // filtrée les ferait disparaître : on lit tout et on filtre ici.
    const source = (await annuairePrepare()) ? query(col, where("status", "==", "approved")) : col;
    return versListe(await getDocs(source))
        .filter(f => !f.status || f.status === "approved")
        .map(({ proposePar, ...fiche }) => fiche);
}

/** Administrateur : toutes les fiches, avec l'e-mail du contributeur. */
export async function fetchFournisseursAdmin() {
    const fiches = versListe(await getDocs(collection(db, "fournisseurs")));
    const emails = new Map();
    try {
        (await getDocs(collection(db, CONTACTS))).forEach(d => emails.set(d.id, d.data().email));
    } catch (e) {
        console.warn("E-mails des contributeurs illisibles (règles Firestore ?)", e);
    }
    return fiches.map(f => ({ ...f, proposePar: emails.get(f.docId) || f.proposePar }));
}

export async function fetchMesPropositions(uid) {
    return versListe(await getDocs(query(collection(db, "fournisseurs"), where("proposeParUid", "==", uid))));
}

/**
 * Administrateur, à lancer une fois : donne le statut « approved » aux anciennes fiches
 * et déplace les e-mails hors de la collection publique.
 */
export async function preparerAnnuaire() {
    const fiches = versListe(await getDocs(collection(db, "fournisseurs")));
    for (let i = 0; i < fiches.length; i += 200) {
        const lot = writeBatch(db);
        fiches.slice(i, i + 200).forEach(f => {
            const maj = {};
            if (!f.status) maj.status = "approved";
            if (f.proposePar) {
                lot.set(doc(db, CONTACTS, f.docId), { email: f.proposePar, uid: f.proposeParUid || "" });
                maj.proposePar = deleteField();
            }
            if (Object.keys(maj).length) lot.update(doc(db, "fournisseurs", f.docId), maj);
        });
        await lot.commit();
    }
    await setDoc(doc(db, ...MARQUEUR), { prepareLe: new Date().toISOString() });
}

export async function fetchBibliotheque() {
    const s = await getDocs(collection(db, "bibliotheque"));
    let data = [];
    s.forEach(d => data.push({ ...d.data(), docId: d.id }));
    return data;
}

export async function fetchFavorites(uid) {
    const q = query(collection(db, "favoris"), where("uid", "==", uid));
    const qs = await getDocs(q);
    let favs = new Set();
    qs.forEach((d) => favs.add(d.data().itemId));
    return favs;
}

export async function toggleFavoriteDoc(uid, itemId, type, isFavorite) {
    const favId = uid + "_" + itemId;
    if (isFavorite) {
        await deleteDoc(doc(db, "favoris", favId));
    } else {
        await setDoc(doc(db, "favoris", favId), { uid: uid, itemId: itemId, type: type });
    }
}

export async function deleteItem(col, id) {
    if (col === "fournisseurs") return supprimerFournisseurDefinitif(id);
    await deleteDoc(doc(db, col, id));
}

export async function saveFournisseurDoc(uid, data) {
    if (uid) {
        await updateDoc(doc(db, "fournisseurs", uid), { ...data, status: "approved" });
    } else {
        await addDoc(collection(db, "fournisseurs"), { ...data, status: "approved" });
    }
}

export async function saveBiblioDoc(uid, data) {
    if (uid) {
        await updateDoc(doc(db, "bibliotheque", uid), data);
    } else {
        await addDoc(collection(db, "bibliotheque"), data);
    }
}

export async function proposerFournisseurDoc(data, email) {
    const fiche = doc(collection(db, "fournisseurs"));
    const lot = writeBatch(db);
    lot.set(fiche, {
        ...data,
        status: "pending",
        dateProposition: new Date().toISOString()
    });
    lot.set(doc(db, CONTACTS, fiche.id), { email: email || "", uid: data.proposeParUid });
    await lot.commit();
}

export async function modifierPropositionDoc(docId, data) {
    return await updateDoc(doc(db, "fournisseurs", docId), {
        ...data,
        dateModification: new Date().toISOString()
    });
}

export async function approuverFournisseurDoc(docId, updatedData = null) {
    const payload = {
        ...(updatedData || {}),
        status: "approved",
        approvedAt: new Date().toISOString()
    };
    return await updateDoc(doc(db, "fournisseurs", docId), payload);
}

export async function refuserFournisseurDoc(docId, soft = true) {
    if (soft) {
        return await updateDoc(doc(db, "fournisseurs", docId), {
            status: "rejected",
            dateRefus: new Date().toISOString()
        });
    } else {
        return await supprimerFournisseurDefinitif(docId);
    }
}

export async function supprimerFournisseurDefinitif(docId) {
    await deleteDoc(doc(db, "fournisseurs", docId));
    try {
        await deleteDoc(doc(db, CONTACTS, docId));
    } catch (e) {
        console.warn("Contact non supprimé :", e);
    }
}
