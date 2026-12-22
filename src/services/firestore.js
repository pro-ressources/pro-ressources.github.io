import { db } from '../config/firebase.js';
import { collection, getDocs, addDoc, doc, updateDoc, deleteDoc, query, where, setDoc } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";

export async function fetchFournisseurs() {
    const s = await getDocs(collection(db, "fournisseurs"));
    let data = [];
    s.forEach(d => data.push({ ...d.data(), docId: d.id }));
    return data;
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
    await deleteDoc(doc(db, col, id));
}

export async function saveFournisseurDoc(uid, data) {
    if (uid) {
        await updateDoc(doc(db, "fournisseurs", uid), data);
    } else {
        await addDoc(collection(db, "fournisseurs"), data);
    }
}

export async function saveBiblioDoc(uid, data) {
    if (uid) {
        await updateDoc(doc(db, "bibliotheque", uid), data);
    } else {
        await addDoc(collection(db, "bibliotheque"), data);
    }
}

export async function proposerFournisseurDoc(data) {
    return await addDoc(collection(db, "fournisseurs"), {
        ...data,
        status: "pending",
        dateProposition: new Date().toISOString()
    });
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
        return await deleteDoc(doc(db, "fournisseurs", docId));
    }
}

export async function supprimerFournisseurDefinitif(docId) {
    return await deleteDoc(doc(db, "fournisseurs", docId));
}


