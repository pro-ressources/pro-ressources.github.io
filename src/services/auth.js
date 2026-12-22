import { signInWithPopup, signOut } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";
import { auth, provider } from "../config/firebase.js";

export async function loginWithGoogle() {
    try {
        await signInWithPopup(auth, provider);
    } catch(e) {
        // Fenêtre remplacée par un second clic : ce n'est pas une panne.
        if (e.code === 'auth/cancelled-popup-request') return;
        // La fenêtre peut aussi se fermer seule quand les cookies tiers sont bloqués : le dire.
        if (e.code === 'auth/popup-closed-by-user') {
            window.Swal.fire("Connexion interrompue", "La fenêtre Google s'est fermée avant la fin. En navigation privée, autorisez les cookies tiers, puis réessayez.", "info");
            return;
        }
        const message = e.code === 'auth/popup-blocked'
            ? "Votre navigateur a bloqué la fenêtre Google. Autorisez les fenêtres pop-up pour ce site, puis réessayez."
            : e.message;
        window.Swal.fire("Erreur", message, "error");
    }
}

export async function logout() {
    await signOut(auth);
    location.reload();
}
