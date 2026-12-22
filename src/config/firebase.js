import { initializeApp } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

const firebaseConfig = { 
    apiKey: "AIzaSyC70c8hVhGU7uFJad-Su2CMrm-TCxlbsoM", 
    authDomain: "proressources-3dab4.firebaseapp.com", 
    projectId: "proressources-3dab4", 
    storageBucket: "proressources-3dab4.firebasestorage.app", 
    messagingSenderId: "940538561110", 
    appId: "1:940538561110:web:f8ca7e1cbc8e73b02c31f7" 
};

export const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
export const provider = new GoogleAuthProvider();
export const ADMIN_EMAIL = "3d.build.007@gmail.com";
