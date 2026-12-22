import { signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, provider } from "../config/firebase.js";

export async function loginWithGoogle() {
    try {
        await signInWithPopup(auth, provider);
    } catch(e) {
        window.Swal.fire("Erreur", e.message, "error");
    }
}

export async function logout() {
    await signOut(auth);
    location.reload();
}
