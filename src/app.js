import { auth, ADMIN_EMAIL } from './config/firebase.js';
import { loginWithGoogle, logout } from './services/auth.js';
import { fetchFournisseurs, fetchBibliotheque, fetchFavorites, toggleFavoriteDoc, deleteItem, saveFournisseurDoc, saveBiblioDoc, proposerFournisseurDoc, fetchFournisseursAdmin, fetchMesPropositions, annuairePrepare, preparerAnnuaire, approuverFournisseurDoc, refuserFournisseurDoc, modifierPropositionDoc, supprimerFournisseurDefinitif } from './services/firestore.js';
import { calcPoids, calcSurf, convInchToMm, convMmToInch, updateEscLabel, calcEscalier, calcPlafond, calcCarrelage, initMaterials } from './utils/calculators.js';
import { API_URL, BACKEND_AVAILABLE } from './config/env.js';
import { getSuppliers, invalidateSuppliersCache } from './services/directoryService.js';
import { filterAndSortSuppliers, getSupplierBadgeClass, escapeHtml, safeUrl, extractUniqueCategories } from './utils/directoryLogic.js';
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.7.1/firebase-auth.js";

// Expose calculators to window for inline HTML handlers
window.calcPoids = calcPoids;
window.calcSurf = calcSurf;
window.convInchToMm = convInchToMm;
window.convMmToInch = convMmToInch;
window.updateEscLabel = updateEscLabel;
window.calcEscalier = calcEscalier;
window.calcPlafond = calcPlafond;
window.calcCarrelage = calcCarrelage;

// Expose Auth
window.loginWithGoogle = loginWithGoogle;
window.logout = logout;

// Texte saisi ou enregistré : à passer par ici avant de l'insérer dans du HTML.
const txt = valeur => escapeHtml(String(valeur ?? ''));
// Idem pour une adresse placée dans href : les liens « javascript: » sont neutralisés.
const lienSur = url => txt(safeUrl(url));

// Global State
let currentUser = null;
let mesPropositions = [];
let fournisseursData = [];
let pendingPropositions = [];
let biblioData = [];
let triState = { col: 'nom', sens: 1 };
let userFavorites = new Set();
let filterFavoritesOnly = false;

// UI & Data Functions
window.trier = function(col) { 
    if(triState.col === col) triState.sens *= -1; 
    else { triState.col = col; triState.sens = 1; } 
    fa(); 
}

window.toggleFilterFavorites = function() {
    filterFavoritesOnly = !filterFavoritesOnly;
    const btn = document.getElementById('btnToggleFavorites');
    const icon = document.getElementById('iconFilterFavorites');
    if (btn && icon) {
        if (filterFavoritesOnly) {
            btn.classList.replace('btn-outline-warning', 'btn-warning');
            btn.classList.add('fw-bold');
            icon.classList.replace('bi-star', 'bi-star-fill');
        } else {
            btn.classList.replace('btn-warning', 'btn-outline-warning');
            btn.classList.remove('fw-bold');
            icon.classList.replace('bi-star-fill', 'bi-star');
        }
    }
    fa();
};

window.clearSearchInput = function() {
    const searchInput = document.getElementById('searchInput');
    const btnClear = document.getElementById('btnClearSearch');
    if (searchInput) {
        searchInput.value = '';
        searchInput.focus();
    }
    if (btnClear) {
        btnClear.style.display = 'none';
    }
    fa();
};

window.filterByCategory = function(cat) {
    const typeFilter = document.getElementById('typeFilter');
    if (typeFilter) {
        typeFilter.value = cat;
        fa();
    }
};

window.resetDirectoryFilters = function() {
    const searchInput = document.getElementById('searchInput');
    const typeFilter = document.getElementById('typeFilter');
    const btnClear = document.getElementById('btnClearSearch');

    if (searchInput) searchInput.value = '';
    if (btnClear) btnClear.style.display = 'none';
    if (typeFilter) typeFilter.value = '';

    if (filterFavoritesOnly) {
        window.toggleFilterFavorites();
    } else {
        fa();
    }
};

window.open3DViewer = function(url) {
    const viewer = document.getElementById('viewer3d');
    viewer.src = url;
    const modal = new window.bootstrap.Modal(document.getElementById('modal3D'));
    modal.show();
}

async function loadFavorites() {
    if (!currentUser) return;
    userFavorites = await fetchFavorites(currentUser.uid);
    fa(); fb();
}

window.toggleFavorite = async function(type, id) {
    if (!currentUser) { window.Swal.fire("Oups", "Connectez-vous !", "warning"); return; }
    
    const isFavorite = userFavorites.has(id);
    
    try {
        await toggleFavoriteDoc(currentUser.uid, id, type, isFavorite);
        if (isFavorite) {
            userFavorites.delete(id);
            document.getElementById(`fav-btn-${id}`)?.classList.replace('bi-star-fill', 'bi-star');
            document.getElementById(`fav-btn-${id}`)?.classList.remove('text-warning');
            if(document.getElementById('section-favoris').style.display === 'block') renderFavoritesPage();
        } else {
            userFavorites.add(id);
            document.getElementById(`fav-btn-${id}`)?.classList.replace('bi-star', 'bi-star-fill');
            document.getElementById(`fav-btn-${id}`)?.classList.add('text-warning');
        }
    } catch(e) {
        console.error("Erreur toggle favori:", e);
    }
}

function toggleAds(show) { 
    const d = show ? 'block' : 'none'; 
    if(document.getElementById('ad-left')) document.getElementById('ad-left').style.display = d; 
    if(document.getElementById('ad-right')) document.getElementById('ad-right').style.display = d; 
}

function updateUIState(isLoggedIn, user) {
    if (isLoggedIn) { 
        document.getElementById('logged-out-view').style.display = 'none'; 
        document.getElementById('logged-in-view').style.display = 'block'; 
        document.getElementById('user-name').innerText = user.displayName.split(' ')[0]; 
        document.getElementById('user-photo').src = user.photoURL; 
        // Bibliothèque 3D pas encore opérationnelle : réservée à l'administrateur.
        if (user.email === ADMIN_EMAIL) loadBibliotheque(); 
    } else { 
        document.getElementById('logged-out-view').style.display = 'block'; 
        document.getElementById('logged-in-view').style.display = 'none'; 
    }
    document.getElementById('auth-wall').style.display = isLoggedIn ? 'none' : 'block'; 
    document.getElementById('biblio-content').style.display = isLoggedIn ? 'block' : 'none';
    const devisAuthWall = document.getElementById('devis-auth-wall');
    const devisMainContent = document.getElementById('devis-main-content');
    if (devisAuthWall) devisAuthWall.style.display = isLoggedIn ? 'none' : 'block';
    if (devisMainContent) devisMainContent.style.display = isLoggedIn ? 'block' : 'none';
}

// Sans backend (site en ligne), le module Devis est entièrement masqué.
if (!BACKEND_AVAILABLE) {
    document.getElementById('btn-devis')?.closest('li')?.remove();
    document.getElementById('section-devis')?.setAttribute('hidden', '');
}

window.changerOnglet = function(onglet) {
    // Un onglet Devis mémorisé en local ne doit pas donner une page vide en ligne.
    if (onglet === 'devis' && !BACKEND_AVAILABLE) onglet = 'annuaire';
    if (onglet === 'biblio' && currentUser?.email !== ADMIN_EMAIL) onglet = 'annuaire';

    ['annuaire', 'outils', 'devis', 'biblio', 'admin', 'favoris'].forEach(id => { 
        const sec = document.getElementById('section-'+id);
        const btn = document.getElementById('btn-'+id);
        if(sec) sec.style.display = 'none'; 
        if(btn) btn.classList.remove('active'); 
    });
    const tSec = document.getElementById('section-'+onglet);
    const tBtn = document.getElementById('btn-'+onglet);
    if(tSec) tSec.style.display = 'block'; 
    if(tBtn) tBtn.classList.add('active');
    
    localStorage.setItem('activeOnglet', onglet);

    if(onglet === 'favoris') renderFavoritesPage();
    if(onglet === 'devis' && typeof showDevisTab === 'function') {
        const savedDevisTab = localStorage.getItem('activeDevisTab') || 'nouveau';
        showDevisTab(savedDevisTab);
    }
}

function renderFavoritesPage() {
    const tbody = document.getElementById('favBody'); 
    if(!tbody) return;
    tbody.innerHTML = ""; 
    let count = 0;
    
    fournisseursData.forEach(item => { 
        if (userFavorites.has(item.docId)) { 
            count++; 
            tbody.innerHTML += `<tr><td class="fw-bold">${txt(item.nom)}</td><td><span class="badge badge-soft badge-blue">Fournisseur</span></td><td class="text-muted small">${txt(item.desc)}</td><td class="text-end"><a href="${lienSur(item.lien)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-dark">Voir</a> <button data-id="${txt(item.docId)}" onclick="toggleFavorite('fournisseurs', this.dataset.id)" class="btn btn-sm text-danger"><i class="bi bi-x-lg"></i></button></td></tr>`; 
        } 
    });
    
    biblioData.forEach(item => { 
        if (userFavorites.has(item.docId)) { 
            count++; 
            tbody.innerHTML += `<tr><td class="fw-bold">${txt(item.nom)}</td><td><span class="badge badge-soft badge-warning text-dark">3D</span></td><td class="text-muted small">${txt(item.logiciel)}</td><td class="text-end"><a href="${lienSur(item.lien)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-dark">DL</a> <button data-id="${txt(item.docId)}" onclick="toggleFavorite('biblio', this.dataset.id)" class="btn btn-sm text-danger"><i class="bi bi-x-lg"></i></button></td></tr>`; 
        } 
    });
    
    if (count === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center p-5 text-muted"><i class="bi bi-star display-4 d-block mb-3"></i>Aucun favori.</td></tr>`;
    }
}

window.supprimerItem = async function(col, id) { 
    window.Swal.fire({title:'Sûr ?', icon:'warning', showCancelButton:true, confirmButtonColor:'#d33'}).then(async (r) => { 
        if (r.isConfirmed) { 
            await deleteItem(col, id); 
            if (col === "fournisseurs") {
                invalidateSuppliersCache();
                loadFournisseurs(true);
            } else {
                loadBibliotheque(true);
            }
            window.Swal.fire('Supprimé', '', 'success'); 
        } 
    });
}

export function populateCategoryDropdowns() {
    const typeFilter = document.getElementById('typeFilter');
    const admCatSelect = document.getElementById('adm-f-cat');

    const defaultCats = ['Bois', 'Carrelage', 'Électricité', 'Isolation', 'Métal', 'Quincaillerie'];
    const fromData = extractUniqueCategories(fournisseursData);
    const allCats = Array.from(new Set([...defaultCats, ...fromData])).sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));

    // 1. Peupler le filtre public (#typeFilter)
    if (typeFilter) {
        const currentVal = typeFilter.value;
        typeFilter.innerHTML = '<option value="">Toutes catégories</option>' +
            allCats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        if (currentVal && allCats.includes(currentVal)) {
            typeFilter.value = currentVal;
        }
    }

    // 2. Peupler le sélecteur du formulaire Admin (#adm-f-cat)
    if (admCatSelect) {
        const currentAdmVal = admCatSelect.value;
        admCatSelect.innerHTML = allCats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('') +
            '<option value="__NEW__">+ Nouvelle catégorie...</option>';
        if (currentAdmVal && (allCats.includes(currentAdmVal) || currentAdmVal === '__NEW__')) {
            admCatSelect.value = currentAdmVal;
        }
    }

    // 3. Peupler le sélecteur de la modale de proposition (#prop-f-cat)
    const propCatSelect = document.getElementById('prop-f-cat');
    if (propCatSelect) {
        const currentPropVal = propCatSelect.value;
        propCatSelect.innerHTML = '<option value="">— Choisir une catégorie —</option>' +
            allCats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        if (currentPropVal && allCats.includes(currentPropVal)) {
            propCatSelect.value = currentPropVal;
        }
    }

    // 4. Peupler le sélecteur de la modale d'édition Admin (#edit-prop-cat)
    const editPropCatSelect = document.getElementById('edit-prop-cat');
    if (editPropCatSelect) {
        const currentEditVal = editPropCatSelect.value;
        editPropCatSelect.innerHTML = allCats.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
        if (currentEditVal && allCats.includes(currentEditVal)) {
            editPropCatSelect.value = currentEditVal;
        }
    }
}

window.onAdminCategoryChange = function() {
    const select = document.getElementById('adm-f-cat');
    const inputNew = document.getElementById('adm-f-cat-new');
    if (!select || !inputNew) return;

    if (select.value === '__NEW__') {
        inputNew.style.display = 'block';
        inputNew.required = true;
        inputNew.focus();
    } else {
        inputNew.style.display = 'none';
        inputNew.required = false;
        inputNew.value = '';
    }
};

window.editerFournisseur = function(id) { 
    const i = fournisseursData.find(x => x.docId === id); 
    if (!i) return;
    document.getElementById('adm-f-uid').value = i.docId; 
    document.getElementById('adm-f-nom').value = i.nom || ''; 

    const catSelect = document.getElementById('adm-f-cat');
    const catNew = document.getElementById('adm-f-cat-new');
    if (catSelect) {
        const options = Array.from(catSelect.options).map(o => o.value);
        if (i.categorie && !options.includes(i.categorie)) {
            const newOpt = document.createElement('option');
            newOpt.value = i.categorie;
            newOpt.textContent = i.categorie;
            catSelect.insertBefore(newOpt, catSelect.lastElementChild);
        }
        catSelect.value = i.categorie || '';
        if (catNew) {
            catNew.style.display = 'none';
            catNew.value = '';
            catNew.required = false;
        }
    }

    document.getElementById('adm-f-desc').value = i.desc || ''; 
    document.getElementById('adm-f-prod').value = i.produit || ''; 
    document.getElementById('adm-f-lien').value = i.lien || ''; 
    document.getElementById('btn-save-f').innerText = "Modifier"; 
    document.getElementById('btn-save-f').classList.replace('btn-dark', 'btn-warning'); 
    changerOnglet('admin'); 
};

window.editerBiblio = function(id) { 
    const i = biblioData.find(x => x.docId === id); 
    if (!i) return;
    document.getElementById('adm-b-uid').value = i.docId; 
    document.getElementById('adm-b-nom').value = i.nom || ''; 
    document.getElementById('adm-b-log').value = i.logiciel || ''; 
    document.getElementById('adm-b-type').value = i.type || ''; 
    document.getElementById('adm-b-cat').value = i.categorie || ''; 
    document.getElementById('adm-b-desc').value = i.desc || ''; 
    document.getElementById('adm-b-lien').value = i.lien || ''; 
    document.getElementById('adm-b-visu').value = i.lien3d || ""; 
    document.getElementById('adm-b-prix').value = i.prix || 0; 
    document.getElementById('btn-save-b').innerText = "Modifier"; 
    document.getElementById('btn-save-b').classList.replace('btn-dark', 'btn-warning'); 
    changerOnglet('admin'); 
};

window.resetAdminForms = function() { 
    document.getElementById('formFournisseur').reset(); 
    document.getElementById('adm-f-uid').value = ""; 
    const catNew = document.getElementById('adm-f-cat-new');
    if (catNew) {
        catNew.style.display = 'none';
        catNew.value = '';
        catNew.required = false;
    }
    document.getElementById('btn-save-f').innerText = "Ajouter"; 
    document.getElementById('btn-save-f').classList.replace('btn-warning', 'btn-dark'); 
    document.getElementById('formBiblio').reset(); 
    document.getElementById('adm-b-uid').value = ""; 
    document.getElementById('btn-save-b').innerText = "Ajouter"; 
    document.getElementById('btn-save-b').classList.replace('btn-warning', 'btn-dark'); 
};

window.sauvegarderFournisseur = async function(e) { 
    e.preventDefault(); 
    const uid = document.getElementById('adm-f-uid').value; 
    const catSelect = document.getElementById('adm-f-cat');
    const catNew = document.getElementById('adm-f-cat-new');

    let categorie = catSelect ? catSelect.value : '';
    if (categorie === '__NEW__') {
        categorie = (catNew?.value || '').trim();
        if (!categorie) {
            window.Swal.fire("Attention", "Veuillez saisir le nom de la nouvelle catégorie.", "warning");
            return;
        }
    }

    const d = { 
        nom: document.getElementById('adm-f-nom').value.trim(), 
        categorie: categorie, 
        desc: document.getElementById('adm-f-desc').value.trim(), 
        produit: document.getElementById('adm-f-prod').value.trim(), 
        lien: document.getElementById('adm-f-lien').value.trim() 
    }; 

    try { 
        await saveFournisseurDoc(uid, d);
        invalidateSuppliersCache();
        resetAdminForms(); 
        await loadFournisseurs(true); 
        changerOnglet('annuaire'); 
        window.Swal.fire("Succès", "Fournisseur enregistré avec succès !", "success"); 
    } catch(err){
        window.Swal.fire("Erreur", err.message, "error");
    } 
};

window.sauvegarderFichier = async function(e) { 
    e.preventDefault(); 
    const uid = document.getElementById('adm-b-uid').value; 
    const d = { 
        nom: document.getElementById('adm-b-nom').value, 
        logiciel: document.getElementById('adm-b-log').value, 
        type: document.getElementById('adm-b-type').value, 
        categorie: document.getElementById('adm-b-cat').value, 
        desc: document.getElementById('adm-b-desc').value, 
        lien: document.getElementById('adm-b-lien').value, 
        lien3d: document.getElementById('adm-b-visu').value, 
        prix: Number(document.getElementById('adm-b-prix').value) 
    }; 
    try { 
        await saveBiblioDoc(uid, d);
        resetAdminForms(); 
        loadBibliotheque(true); 
        changerOnglet('biblio'); 
        window.Swal.fire("Succès", "", "success"); 
    } catch(err){
        window.Swal.fire("Erreur",err.message,"error");
    } 
}

async function loadFournisseurs(force=false) { 
    try {
        const publiques = await getSuppliers(force); 
        // Isolation : la vue publique n'affiche QUE les fournisseurs approuvés ou historiques (sans statut)
        fournisseursData = publiques.filter(s => s && (!s.status || s.status === 'approved'));

        const loader = document.getElementById('loader-annuaire');
        if(loader) loader.style.display='none'; 
        const wrap = document.getElementById('table-annuaire-wrap');
        if(wrap) wrap.style.display='table'; 
        populateCategoryDropdowns();
        fa(); 
    } catch(e) {
        console.error("Erreur chargement fournisseurs:", e);
    }
    await chargerDonneesPrivees();
}

// Propositions : toutes pour l'administrateur, les siennes pour un utilisateur.
// Elles ne passent jamais par le cache du navigateur.
async function chargerDonneesPrivees() {
    pendingPropositions = [];
    mesPropositions = [];
    if (!currentUser) return;
    try {
        if (currentUser.email === ADMIN_EMAIL) {
            const toutes = await fetchFournisseursAdmin();
            pendingPropositions = toutes.filter(s => s.status === 'pending');
            mesPropositions = toutes.filter(s => s.proposeParUid === currentUser.uid);
            afficherPreparation(!(await annuairePrepare()) || toutes.some(s => !s.status));
        } else {
            mesPropositions = await fetchMesPropositions(currentUser.uid);
        }
    } catch(e) {
        console.error("Erreur chargement propositions:", e);
    }
    renderPendingProposals(pendingPropositions);
    renderUserPropositions();
}

// Bandeau administrateur, tant que les anciennes fiches n'ont pas de statut.
function afficherPreparation(aFaire) {
    document.getElementById('bandeau-preparation')?.remove();
    const section = document.getElementById('section-admin');
    if (!aFaire || !section) return;
    const bandeau = document.createElement('div');
    bandeau.id = 'bandeau-preparation';
    bandeau.className = 'alert alert-warning d-flex justify-content-between align-items-center gap-3';
    bandeau.innerHTML = '<span>Sécurité : les anciennes fiches doivent être préparées (statut « publié », e-mails mis à part). Une sauvegarde est téléchargée avant.</span>' +
        '<button type="button" class="btn btn-sm btn-dark flex-shrink-0" onclick="lancerPreparationAnnuaire()">Préparer les fiches</button>';
    section.prepend(bandeau);
}

window.lancerPreparationAnnuaire = async function() {
    if (!confirm("Sauvegarder puis préparer toutes les fiches fournisseurs ?")) return;
    try {
        const sauvegarde = JSON.stringify(await fetchFournisseursAdmin(), null, 2);
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([sauvegarde], { type: 'application/json' }));
        a.download = `fournisseurs-sauvegarde-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        await preparerAnnuaire();
        invalidateSuppliersCache();
        await loadFournisseurs(true);
        window.Swal.fire("Terminé", "Les fiches sont prêtes.", "success");
    } catch (e) {
        window.Swal.fire({ title: "Erreur", text: e.message, icon: "error" });
    }
};

function renderPendingProposals(pendingList) {
    const tbody = document.getElementById('tbodyPropositionsEnAttente');
    const badge = document.getElementById('badge-propositions-count');
    const list = pendingList || pendingPropositions;

    if (badge) {
        badge.innerText = list.length;
    }

    if (!tbody) return;

    if (list.length === 0) {
        tbody.innerHTML = `<tr>
            <td colspan="7" class="text-center py-4 text-muted">
                <i class="bi bi-check2-circle text-success fs-3 d-block mb-1"></i>
                Aucune proposition en attente de validation.
            </td>
        </tr>`;
        return;
    }

    const rows = list.map(item => {
        const safeDocId = escapeHtml(item.docId);
        const safeNom = escapeHtml(item.nom || 'Sans nom');
        const safeCat = escapeHtml(item.categorie || 'Non classé');
        const safeProd = escapeHtml(item.produit || '-');
        const safeDesc = escapeHtml(item.desc || '-');
        const safeLien = lienSur(item.lien);
        const badgeClass = getSupplierBadgeClass(item.categorie);
        const proposePar = escapeHtml(item.proposePar || 'Utilisateur inconnu');
        const dateStr = item.dateProposition ? new Date(item.dateProposition).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';

        return `<tr>
            <td class="ps-3 fw-bold text-dark">${safeNom}</td>
            <td><span class="badge badge-soft ${badgeClass}">${safeCat}</span></td>
            <td><small>${safeProd}</small></td>
            <td class="text-muted small">${safeDesc}</td>
            <td><a href="${safeLien}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-secondary py-0 px-2" title="Visiter le site"><i class="bi bi-box-arrow-up-right"></i></a></td>
            <td><small class="d-block text-dark fw-semibold">${proposePar}</small><small class="text-muted">${dateStr}</small></td>
            <td class="text-end pe-3">
                <div class="d-inline-flex gap-1">
                    <button type="button" class="btn btn-sm btn-outline-primary px-2 py-1" data-id="${safeDocId}" onclick="ouvrirModalEditerProposition(this.dataset.id)" title="Modifier avant validation">
                        <i class="bi bi-pencil-fill me-1"></i>Modifier
                    </button>
                    <button type="button" class="btn btn-sm btn-success fw-bold px-2 py-1" data-id="${safeDocId}" onclick="validerProposition(this.dataset.id)" title="Valider et publier dans l'annuaire">
                        <i class="bi bi-check-lg me-1"></i>Valider
                    </button>
                    <button type="button" class="btn btn-sm btn-outline-danger px-2 py-1" data-id="${safeDocId}" onclick="refuserProposition(this.dataset.id)" title="Refuser cette proposition">
                        <i class="bi bi-x-lg me-1"></i>Refuser
                    </button>
                </div>
            </td>
        </tr>`;
    });

    tbody.innerHTML = rows.join('');
}

window.ouvrirModalProposerFournisseur = function() {
    if (!currentUser) {
        window.Swal.fire({
            title: 'Connexion requise',
            text: 'Connectez-vous avec votre compte Google pour proposer un nouveau fournisseur.',
            icon: 'info',
            showCancelButton: true,
            confirmButtonText: '<i class="bi bi-google me-2"></i>Se connecter',
            cancelButtonText: 'Annuler',
            confirmButtonColor: '#0f172a'
        }).then((result) => {
            if (result.isConfirmed) {
                loginWithGoogle();
            }
        });
        return;
    }

    populateCategoryDropdowns();
    const modalEl = document.getElementById('modalProposerFournisseur');
    if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
};

window.envoyerPropositionFournisseur = async function(e) {
    e.preventDefault();
    if (!currentUser) {
        window.Swal.fire("Attention", "Vous devez être connecté pour proposer un fournisseur.", "warning");
        return;
    }

    const nom = document.getElementById('prop-f-nom').value.trim();
    const cat = document.getElementById('prop-f-cat').value.trim();
    const prod = document.getElementById('prop-f-prod').value.trim();
    const lien = document.getElementById('prop-f-lien').value.trim();
    const desc = document.getElementById('prop-f-desc').value.trim();

    if (!nom || !cat || !prod || !lien) {
        window.Swal.fire("Champs requis", "Veuillez remplir tous les champs obligatoires (*).", "warning");
        return;
    }

    const submitBtn = document.getElementById('btn-submit-proposition');
    if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerText = "Envoi en cours...";
    }

    try {
        await proposerFournisseurDoc({
            nom,
            categorie: cat,
            produit: prod,
            lien,
            desc,
            proposeParUid: currentUser.uid
        }, currentUser.email);

        invalidateSuppliersCache();

        document.getElementById('formProposerFournisseur').reset();

        const modalEl = document.getElementById('modalProposerFournisseur');
        if (modalEl && window.bootstrap) {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
        }

        await loadFournisseurs(true);

        window.Swal.fire({
            title: "Merci pour votre contribution !",
            text: "Votre proposition a été transmise avec succès. Elle sera examinée par un administrateur avant publication.",
            icon: "success",
            confirmButtonColor: "#0f172a"
        });
    } catch (err) {
        console.error("Erreur envoi proposition:", err);
        window.Swal.fire("Erreur", err.message || "Une erreur est survenue lors de l'envoi.", "error");
    } finally {
        if (submitBtn) {
            submitBtn.disabled = false;
            submitBtn.innerText = "Envoyer la proposition";
        }
    }
};

window.ouvrirModalEditerProposition = function(docId) {
    const item = pendingPropositions.find(p => p.docId === docId);
    if (!item) return;

    populateCategoryDropdowns();

    document.getElementById('edit-prop-id').value = item.docId;
    document.getElementById('edit-prop-nom').value = item.nom || '';
    document.getElementById('edit-prop-cat').value = item.categorie || '';
    document.getElementById('edit-prop-prod').value = item.produit || '';
    document.getElementById('edit-prop-lien').value = item.lien || '';
    document.getElementById('edit-prop-desc').value = item.desc || '';

    const metaEl = document.getElementById('edit-prop-meta');
    if (metaEl) {
        const proposePar = escapeHtml(item.proposePar || 'Inconnu');
        const dateStr = item.dateProposition ? new Date(item.dateProposition).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '-';
        metaEl.innerHTML = `<i class="bi bi-person me-1"></i>Proposé par : <b>${proposePar}</b> le ${dateStr}`;
    }

    const modalEl = document.getElementById('modalEditerProposition');
    if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
};

window.sauvegarderModifProposition = async function(e, approve = false) {
    if (e && e.preventDefault) e.preventDefault();

    const docId = document.getElementById('edit-prop-id').value;
    const nom = document.getElementById('edit-prop-nom').value.trim();
    const cat = document.getElementById('edit-prop-cat').value.trim();
    const prod = document.getElementById('edit-prop-prod').value.trim();
    const lien = document.getElementById('edit-prop-lien').value.trim();
    const desc = document.getElementById('edit-prop-desc').value.trim();

    if (!nom || !cat || !prod || !lien) {
        window.Swal.fire("Champs requis", "Veuillez remplir tous les champs obligatoires (*).", "warning");
        return;
    }

    const updatedData = {
        nom,
        categorie: cat,
        produit: prod,
        lien,
        desc
    };

    try {
        if (approve) {
            await approuverFournisseurDoc(docId, updatedData);
            window.Swal.fire({ title: "Validé et publié !", text: `Le fournisseur « ${nom} » a été mis à jour et publié dans l'annuaire.`, icon: "success" });
        } else {
            await modifierPropositionDoc(docId, updatedData);
            window.Swal.fire({ title: "Enregistré !", text: `Les modifications ont été enregistrées pour « ${nom} ».`, icon: "success" });
        }

        const modalEl = document.getElementById('modalEditerProposition');
        if (modalEl && window.bootstrap) {
            const modal = bootstrap.Modal.getInstance(modalEl);
            if (modal) modal.hide();
        }

        invalidateSuppliersCache();
        await loadFournisseurs(true);
    } catch (err) {
        console.error("Erreur modification proposition:", err);
        window.Swal.fire("Erreur", err.message || "Une erreur est survenue.", "error");
    }
};

window.ouvrirModalMesPropositions = function() {
    if (!currentUser) {
        window.Swal.fire({
            title: 'Connexion requise',
            text: 'Connectez-vous avec votre compte Google pour consulter vos propositions.',
            icon: 'info',
            showCancelButton: true,
            confirmButtonText: '<i class="bi bi-google me-2"></i>Se connecter',
            cancelButtonText: 'Annuler',
            confirmButtonColor: '#0f172a'
        }).then((result) => {
            if (result.isConfirmed) {
                loginWithGoogle();
            }
        });
        return;
    }

    renderUserPropositions();
    const modalEl = document.getElementById('modalMesPropositions');
    if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getOrCreateInstance(modalEl);
        modal.show();
    }
};

function renderUserPropositions() {
    const tbody = document.getElementById('tbodyMesPropositions');
    const badge = document.getElementById('badge-user-prop-count');
    if (!currentUser) return;

    const userList = [...mesPropositions];

    if (badge) {
        badge.innerText = userList.length;
    }

    if (!tbody) return;

    if (userList.length === 0) {
        tbody.innerHTML = `<tr>
            <td colspan="6" class="text-center py-5 text-muted">
                <i class="bi bi-inbox display-6 d-block mb-2 text-secondary opacity-50"></i>
                Vous n'avez pas encore proposé de fournisseur.<br>
                <button type="button" class="btn btn-sm btn-primary mt-3" onclick="bootstrap.Modal.getInstance(document.getElementById('modalMesPropositions'))?.hide(); ouvrirModalProposerFournisseur();">
                    <i class="bi bi-plus-circle me-1"></i>Proposer un premier fournisseur
                </button>
            </td>
        </tr>`;
        return;
    }

    userList.sort((a, b) => new Date(b.dateProposition || 0) - new Date(a.dateProposition || 0));

    const rows = userList.map(item => {
        const safeNom = escapeHtml(item.nom || 'Sans nom');
        const safeCat = escapeHtml(item.categorie || 'Non classé');
        const safeProd = escapeHtml(item.produit || '-');
        const badgeClass = getSupplierBadgeClass(item.categorie);
        const dateStr = item.dateProposition ? new Date(item.dateProposition).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '-';

        let statusBadge = '';
        let actionBtn = '';

        if (item.status === 'approved') {
            statusBadge = `<span class="badge bg-success"><i class="bi bi-check-circle-fill me-1"></i>Validé</span>`;
            actionBtn = `<button class="btn btn-sm btn-outline-dark py-0 px-2" data-nom="${txt(item.nom)}" onclick="voirDansAnnuaire(this.dataset.nom)"><i class="bi bi-arrow-right me-1"></i>Voir</button>`;
        } else if (item.status === 'rejected') {
            statusBadge = `<span class="badge bg-danger"><i class="bi bi-x-circle-fill me-1"></i>Refusé</span>`;
            actionBtn = `<span class="text-muted small">—</span>`;
        } else {
            statusBadge = `<span class="badge bg-warning text-dark"><i class="bi bi-hourglass-split me-1"></i>En attente</span>`;
            actionBtn = `<span class="text-muted small">En examen</span>`;
        }

        return `<tr>
            <td class="ps-3 fw-bold text-dark">${safeNom}</td>
            <td><span class="badge badge-soft ${badgeClass}">${safeCat}</span></td>
            <td><small class="text-truncate d-inline-block" style="max-width: 180px;">${safeProd}</small></td>
            <td><small class="text-muted">${dateStr}</small></td>
            <td>${statusBadge}</td>
            <td class="text-end pe-3">${actionBtn}</td>
        </tr>`;
    });

    tbody.innerHTML = rows.join('');
}

window.voirDansAnnuaire = function(nom) {
    const modalEl = document.getElementById('modalMesPropositions');
    if (modalEl && window.bootstrap) {
        const modal = bootstrap.Modal.getInstance(modalEl);
        if (modal) modal.hide();
    }

    changerOnglet('annuaire');
    const sInput = document.getElementById('searchInput');
    if (sInput) {
        sInput.value = nom;
        fa();
        sInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
};

window.validerProposition = async function(docId) {
    const item = pendingPropositions.find(p => p.docId === docId);
    const nom = item ? item.nom : 'ce fournisseur';

    const confirm = await window.Swal.fire({
        title: 'Valider ce fournisseur ?',
        text: `« ${nom} » sera immédiatement visible dans l'annuaire public.`,
        icon: 'question',
        showCancelButton: true,
        confirmButtonColor: '#198754',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Oui, valider et publier',
        cancelButtonText: 'Annuler'
    });

    if (confirm.isConfirmed) {
        try {
            await approuverFournisseurDoc(docId);
            invalidateSuppliersCache();
            await loadFournisseurs(true);
            window.Swal.fire({ title: 'Validé !', text: `Le fournisseur « ${nom} » a été publié avec succès.`, icon: 'success' });
        } catch (err) {
            console.error("Erreur validation proposition:", err);
            window.Swal.fire('Erreur', err.message, 'error');
        }
    }
};

window.refuserProposition = async function(docId) {
    const item = pendingPropositions.find(p => p.docId === docId);
    const nom = item ? item.nom : 'cette proposition';

    const confirm = await window.Swal.fire({
        title: 'Refuser cette proposition ?',
        text: `La proposition pour « ${nom} » sera marquée comme refusée dans le suivi utilisateur.`,
        icon: 'warning',
        showCancelButton: true,
        confirmButtonColor: '#dc3545',
        cancelButtonColor: '#6c757d',
        confirmButtonText: 'Oui, refuser',
        cancelButtonText: 'Annuler'
    });

    if (confirm.isConfirmed) {
        try {
            await refuserFournisseurDoc(docId, true);
            invalidateSuppliersCache();
            await loadFournisseurs(true);
            window.Swal.fire('Refusée', `La proposition a été marquée comme refusée.`, 'success');
        } catch (err) {
            console.error("Erreur refus proposition:", err);
            window.Swal.fire('Erreur', err.message, 'error');
        }
    }
};

function renderFournisseurs(data) { 
    const b = document.getElementById("tableBody"); 
    if(!b) return;
    
    if(document.getElementById("stat-f-total")) document.getElementById("stat-f-total").innerText=fournisseursData.length; 
    if(document.getElementById("stat-f-cat")) document.getElementById("stat-f-cat").innerText=[...new Set(fournisseursData.map(i=>i.categorie))].filter(Boolean).length; 
    
    const isAdmin = currentUser && currentUser.email === ADMIN_EMAIL; 
    
    if(!data || data.length===0) {
        b.innerHTML = `<tr><td colspan='5' class='text-center p-5 text-muted'>
            <i class="bi bi-search display-6 d-block mb-2 text-secondary opacity-50"></i>
            <span class="fw-semibold">Aucun fournisseur ne correspond à vos critères.</span><br>
            <button class="btn btn-sm btn-outline-primary mt-3" onclick="resetDirectoryFilters()">
                <i class="bi bi-arrow-counterclockwise me-1"></i>Réinitialiser les filtres
            </button>
        </td></tr>`; 
        return;
    }
    
    const rows = data.map(i => { 
        const badge = getSupplierBadgeClass(i.categorie); 
        const safeDocId = escapeHtml(i.docId);
        const safeNom = escapeHtml(i.nom);
        const safeCat = escapeHtml(i.categorie);
        const safeDesc = escapeHtml(i.desc);
        const safeProd = escapeHtml(i.produit);
        const safeLien = lienSur(i.lien);
        
        const btns = isAdmin ? `<button class="btn btn-sm btn-edit" data-id="${safeDocId}" onclick="editerFournisseur(this.dataset.id)"><i class="bi bi-pencil-fill"></i></button><button class="btn btn-sm btn-delete" data-id="${safeDocId}" onclick="supprimerItem('fournisseurs', this.dataset.id)"><i class="bi bi-trash-fill"></i></button>` : ''; 
        const starClass = userFavorites.has(i.docId) ? "bi-star-fill text-warning" : "bi-star"; 
        const starBtn = currentUser ? `<i class="bi ${starClass} btn-fav" id="fav-btn-${safeDocId}" data-id="${safeDocId}" onclick="toggleFavorite('fournisseurs', this.dataset.id)"></i>` : ''; 
        
        return `<tr class="table-row-hover">
            <td class="ps-4"><div class="d-flex align-items-center">${starBtn}<span class="fw-bold text-dark">${safeNom}</span></div></td>
            <td><span class="badge badge-soft ${badge}" role="button" data-cat="${safeCat}" onclick="filterByCategory(this.dataset.cat)" title="Filtrer uniquement sur « ${safeCat} »" style="cursor:pointer;">${safeCat}</span></td>
            <td class="text-muted small">${safeDesc}</td>
            <td>${safeProd}</td>
            <td class="text-end pe-4 admin-actions">${btns}<a href="${safeLien}" target="_blank" rel="noopener" class="btn btn-visit btn-sm">Visiter</a></td>
        </tr>`; 
    });

    b.innerHTML = rows.join(''); 
}

async function loadBibliotheque(force=false) { 
    if(!force && biblioData.length>0) return; 
    try {
        biblioData = await fetchBibliotheque();
        const loader = document.getElementById('loader-biblio');
        if(loader) loader.style.display='none'; 
        const wrap = document.getElementById('table-biblio-wrap');
        if(wrap) wrap.style.display='table'; 
        renderBibliotheque(biblioData); 
    } catch(e) {
        console.error("Erreur chargement bibliothèque:", e);
    }
}

function renderBibliotheque(data) { 
    const b = document.getElementById("biblioBody"); 
    if(!b) return;
    b.innerHTML=""; 
    if(document.getElementById("stat-b-total")) document.getElementById("stat-b-total").innerText=data.length; 
    const isAdmin = currentUser && currentUser.email === ADMIN_EMAIL; 
    
    if(data.length===0) {
        b.innerHTML="<tr><td colspan='6' class='text-center p-4 text-muted'>Aucun fichier.</td></tr>"; 
        return;
    }
    
    data.forEach(i => { 
        let log='background:#eee; color:#333;'; 
        if(i.logiciel==='SolidWorks') log='background:#FFFBEB; color:#B45309; border:1px solid #FEF3C7;'; 
        if(i.logiciel==='SketchUp') log='background:#EFF6FF; color:#1D4ED8; border:1px solid #DBEAFE;'; 
        
        const id = txt(i.docId);
        let btns = isAdmin ? `<button class="btn btn-sm btn-edit" data-id="${id}" onclick="editerBiblio(this.dataset.id)"><i class="bi bi-pencil-fill"></i></button><button class="btn btn-sm btn-delete" data-id="${id}" onclick="supprimerItem('bibliotheque', this.dataset.id)"><i class="bi bi-trash-fill"></i></button>` : ''; 
        let dl = i.prix===0 ? `<a href="${lienSur(i.lien)}" target="_blank" rel="noopener" class="btn btn-sm btn-warning text-white fw-bold"><i class="bi bi-download"></i></a>` : `<button class="btn btn-sm btn-dark fw-bold">${txt(i.prix)} €</button>`; 
        let starClass = userFavorites.has(i.docId) ? "bi-star-fill text-warning" : "bi-star"; 
        let starBtn = currentUser ? `<i class="bi ${starClass} btn-fav" id="fav-btn-${id}" data-id="${id}" onclick="toggleFavorite('biblio', this.dataset.id)"></i>` : ''; 
        let visuBtn = safeUrl(i.lien3d) !== '#' ? `<button data-url="${lienSur(i.lien3d)}" onclick="open3DViewer(this.dataset.url)" class="btn btn-sm btn-info text-white me-2"><i class="bi bi-box"></i></button>` : '';
        
        b.innerHTML+=`<tr class="table-row-hover"><td class="ps-4"><div class="d-flex align-items-center">${starBtn}<span class="fw-bold text-dark">${txt(i.nom)}</span></div></td><td><span class="badge" style="${log}">${txt(i.logiciel)}</span></td><td class="text-muted small">${txt(i.desc)}</td><td>${txt(i.categorie)}</td><td class="text-end pe-4 admin-actions">${btns}${visuBtn}${dl}</td></tr>`; 
    }); 
}

const fa = () => { 
    const sInput = document.getElementById("searchInput");
    const tInput = document.getElementById("typeFilter");
    const btnClear = document.getElementById("btnClearSearch");

    if (sInput && btnClear) {
        btnClear.style.display = sInput.value.trim().length > 0 ? 'block' : 'none';
    }

    if(!sInput || !tInput) return;
    
    const filtered = filterAndSortSuppliers(fournisseursData, {
        search: sInput.value,
        category: tInput.value,
        sortCol: triState.col,
        sortOrder: triState.sens,
        favoritesOnly: filterFavoritesOnly,
        favoriteIds: userFavorites
    });
    
    renderFournisseurs(filtered); 
};

const fb = () => { 
    const sInput = document.getElementById("searchBiblio");
    const lInput = document.getElementById("filterLogiciel");
    if(!sInput || !lInput) return;
    
    const s = sInput.value.toLowerCase();
    const l = lInput.value; 
    renderBibliotheque(biblioData.filter(i=>(i.nom||"").toLowerCase().includes(s) && (l===""||i.logiciel===l))); 
};

// Observers and Event Listeners
onAuthStateChanged(auth, async (user) => {
    if (user) {
        currentUser = user; 
        updateUIState(true, user); 
        await loadFavorites();
        
        const isAdmin = user.email === ADMIN_EMAIL; 
        const isLamache = user.email.endsWith("@lamache.org");
        
        const navAdmin = document.getElementById('nav-admin');
        const navBiblio = document.getElementById('nav-biblio-li');
        
        if (isAdmin) { 
            if(navAdmin) navAdmin.style.display = 'block'; 
            if(navBiblio) navBiblio.style.display = 'block'; 
            toggleAds(false); 
        } else if (isLamache) { 
            if(navAdmin) navAdmin.style.display = 'none'; 
            if(navBiblio) navBiblio.style.display = 'none'; 
            toggleAds(false); 
        } else { 
            if(navAdmin) navAdmin.style.display = 'none'; 
            if(navBiblio) navBiblio.style.display = 'none'; 
            toggleAds(true); 
        }
        
        const navFav = document.getElementById('nav-favoris-li');
        if(navFav) navFav.style.display = 'block';
        
        chargerDonneesPrivees();
        if(fournisseursData.length > 0) renderFournisseurs(fournisseursData);

        // Actualiser l'espace Devis pour l'utilisateur connecté
        const currentOnglet = localStorage.getItem('activeOnglet');
        if (currentOnglet === 'devis' && typeof showDevisTab === 'function') {
            const currentDevisTab = localStorage.getItem('activeDevisTab') || 'nouveau';
            showDevisTab(currentDevisTab);
        }
    } else {
        currentUser = null; 
        updateUIState(false, null); 
        
        if(document.getElementById('nav-admin')) document.getElementById('nav-admin').style.display = 'none'; 
        if(document.getElementById('nav-biblio-li')) document.getElementById('nav-biblio-li').style.display = 'none'; 
        if(document.getElementById('nav-favoris-li')) document.getElementById('nav-favoris-li').style.display = 'none'; 
        const badgeUserProp = document.getElementById('badge-user-prop-count');
        if (badgeUserProp) badgeUserProp.innerText = '0';
        
        userFavorites.clear(); 
        pendingPropositions = [];
        mesPropositions = [];
        toggleAds(true);
        if(fournisseursData.length > 0) renderFournisseurs(fournisseursData);
    }
});

document.addEventListener("DOMContentLoaded", () => {
    const searchInput = document.getElementById("searchInput");
    const typeFilter = document.getElementById("typeFilter");
    if(searchInput) {
        searchInput.addEventListener("input", fa);
        searchInput.addEventListener("keyup", fa);
    } 
    if(typeFilter) typeFilter.addEventListener("change", fa);
    
    const searchBiblio = document.getElementById("searchBiblio");
    const filterLogiciel = document.getElementById("filterLogiciel");
    if(searchBiblio) searchBiblio.addEventListener("keyup", fb); 
    if(filterLogiciel) filterLogiciel.addEventListener("change", fb);
    
    loadFournisseurs();
    initMaterials();
    
    // Initialiser une ligne vide pour les devis
    if(typeof ajouterLigneDevis === 'function') ajouterLigneDevis();
    
    // Restaurer l'onglet actif après rechargement
    const savedOnglet = localStorage.getItem('activeOnglet');
    if (savedOnglet && document.getElementById('section-' + savedOnglet)) {
        changerOnglet(savedOnglet);
    } else {
        changerOnglet('annuaire');
    }
});

// === LOGIQUE DEVIS (V2) ===
let devisClients = [];

// Lit un nombre saisi. Contrairement à `|| defaut`, un 0 saisi reste 0.
function lireNombre(valeur, defaut) {
    const n = parseFloat(valeur);
    return Number.isNaN(n) ? defaut : n;
}

// Protège un devis existant : si le N° affiché appartient à un autre client,
// demander quoi faire. Renvoie le N° à envoyer ('' = nouveau numéro), ou null si annulé.
async function confirmerNumeroDevis(numero, clientNom) {
    if (!numero || numero === 'AUTO') return '';

    const res = await fetch(`${API_URL}/history`, { headers: await getDevisAuthHeaders() });
    if (!res.ok) throw new Error("Impossible de vérifier le numéro du devis.");
    const existant = (await res.json()).find(d => d.numero === numero);
    if (!existant || (existant.client_nom || '').trim() === clientNom) return numero;

    const choix = await window.Swal.fire({
        titleText: `Le devis N° ${numero} existe déjà`,
        text: `Il est au nom de « ${existant.client_nom} ». Que faire pour « ${clientNom} » ?`,
        icon: 'warning',
        showDenyButton: true,
        showCancelButton: true,
        confirmButtonText: 'Créer un nouveau devis',
        denyButtonText: 'Remplacer l\'ancien',
        cancelButtonText: 'Annuler'
    });
    if (choix.isConfirmed) {
        document.getElementById('devis-numero').value = '';
        return '';
    }
    return choix.isDenied ? numero : null;
}

// Repart d'un formulaire vide, sans numéro.
window.nouveauDevis = function() {
    if (!confirm("Vider le formulaire pour commencer un nouveau devis ?")) return;
    ['devis-numero', 'devis-client-select', 'devis-client-nom', 'devis-client-adresse',
     'devis-client-email', 'devis-tva', 'devis-port', 'devis-acompte-pct'].forEach(id => {
        document.getElementById(id).value = '';
    });
    document.getElementById('devis-remise-globale').value = 0;
    document.getElementById('devis-validite-jours').value = 30;
    document.getElementById('devis-reglement').selectedIndex = 0;
    document.getElementById('devis-statut-finalise').checked = false;
    document.getElementById('devis-articles-body').innerHTML = '';
    ajouterLigneDevis();
    initNouveauDevis(); // recharge la TVA, le port et l'acompte par défaut
};

async function getDevisAuthHeaders(includeJson = true) {
    const headers = {};
    if (includeJson) {
        headers['Content-Type'] = 'application/json';
    }
    if (currentUser) {
        headers['X-User-Id'] = currentUser.uid;
        headers['X-User-Email'] = currentUser.email || '';
        try {
            const token = await currentUser.getIdToken();
            if (token) headers['Authorization'] = `Bearer ${token}`;
        } catch(e) {
            console.warn("Could not retrieve ID token:", e);
        }
    }
    return headers;
}

window.showDevisTab = function(tabName, linkElement) {
    // Hide all tabs
    ['nouveau', 'clients', 'historique', 'config'].forEach(t => {
        const el = document.getElementById(`devis-tab-${t}`);
        if(el) el.style.display = 'none';
    });
    // Show selected
    const tEl = document.getElementById(`devis-tab-${tabName}`);
    if(tEl) tEl.style.display = 'block';
    
    // Update active link
    document.querySelectorAll('#devis-sidebar-nav .nav-link').forEach(el => el.classList.remove('active', 'text-white'));
    document.querySelectorAll('#devis-sidebar-nav .nav-link').forEach(el => el.classList.add('text-white-50'));
    if(linkElement) {
        linkElement.classList.add('active', 'text-white');
        linkElement.classList.remove('text-white-50');
    } else {
        // Fallback for direct calls
        const defaultLink = document.querySelector(`#devis-sidebar-nav a[onclick*="${tabName}"]`);
        if(defaultLink) {
            defaultLink.classList.add('active', 'text-white');
            defaultLink.classList.remove('text-white-50');
        }
    }
    
    localStorage.setItem('activeDevisTab', tabName);
    
    // Load data based on tab
    if(tabName === 'nouveau') initNouveauDevis();
    if(tabName === 'clients') fetchClientsDevis();
    if(tabName === 'historique') fetchHistoriqueDevis();
    if(tabName === 'config') fetchConfigDevis();
};

window.initNouveauDevis = async function() {
    try {
        const headers = await getDevisAuthHeaders();
        const [configRes, clientsRes] = await Promise.all([
            fetch(`${API_URL}/config`, { headers }),
            fetch(`${API_URL}/clients`, { headers })
        ]);
        if (!configRes.ok || !clientsRes.ok) return;
        const config = await configRes.json();
        devisClients = await clientsRes.json();
        
        // Populate clients dropdown
        const select = document.getElementById('devis-client-select');
        select.innerHTML = '<option value="">— Saisie manuelle —</option>';
        devisClients.forEach(c => {
            select.innerHTML += `<option value="${txt(c.id)}">${txt(c.nom)}</option>`;
        });
        
        // Set default values if empty
        if(!document.getElementById('devis-tva').value) document.getElementById('devis-tva').value = config.tva_taux ?? 20;
        if(!document.getElementById('devis-port').value) document.getElementById('devis-port').value = config.frais_port_ht ?? 40;
        if(!document.getElementById('devis-acompte-pct').value) document.getElementById('devis-acompte-pct').value = config.acompte_defaut_pourcent ?? 30;
        
        if(document.getElementById('devis-articles-body').children.length === 0) {
            ajouterLigneDevis();
        }
        calculerSousTotalDevis();
    } catch(e) {
        console.error("Erreur initNouveauDevis:", e);
    }
};

window.chargerClientDevis = function() {
    const clientId = document.getElementById('devis-client-select').value;
    if(!clientId) {
        // Clear
        document.getElementById('devis-client-nom').value = '';
        document.getElementById('devis-client-adresse').value = '';
        document.getElementById('devis-client-email').value = '';
        return;
    }
    const client = devisClients.find(c => c.id === clientId);
    if(client) {
        document.getElementById('devis-client-nom').value = client.nom || '';
        document.getElementById('devis-client-adresse').value = client.adresse || '';
        document.getElementById('devis-client-email').value = client.email || '';
        if(client.tva_taux != null) document.getElementById('devis-tva').value = client.tva_taux;
        if(client.frais_port != null) document.getElementById('devis-port').value = client.frais_port;
        calculerSousTotalDevis();
    }
};

window.ajouterLigneDevis = function(data = {}) {
    const tbody = document.getElementById('devis-articles-body');
    if(!tbody) return;
    const tr = document.createElement('tr');
    const unite = data.unite || 'u';
    const uniteOptions = ['u', 'm²', 'ml', 'm³', 'h', 'forfait', 'kg'].map(u => 
        `<option value="${u}" ${u === unite ? 'selected' : ''}>${u}</option>`
    ).join('');

    tr.innerHTML = `
        <td><input type="text" class="form-control form-control-sm border-0 bg-light" name="ref" value="${txt(data.ref)}" placeholder="Réf." oninput="renderPreview()"></td>
        <td><input type="text" class="form-control form-control-sm border-0 bg-light" name="nom" value="${txt(data.nom)}" placeholder="Description" required oninput="renderPreview()"></td>
        <td>
            <select class="form-select form-select-sm border-0 bg-light px-1 text-center" name="unite" onchange="renderPreview()">
                ${uniteOptions}
            </select>
        </td>
        <td><input type="number" step="0.01" class="form-control form-control-sm border-0 bg-light text-end" name="prix" value="${data.prix !== undefined ? data.prix : ''}" placeholder="0.00" oninput="calculerSousTotalDevis()" required></td>
        <td><input type="number" step="any" class="form-control form-control-sm border-0 bg-light text-center" name="quantite" value="${data.quantite !== undefined ? data.quantite : '1'}" min="0.01" oninput="calculerSousTotalDevis()" required></td>
        <td><input type="number" step="0.5" min="0" max="100" class="form-control form-control-sm border-0 bg-light text-center" name="remise_pourcent" value="${data.remise_pourcent || '0'}" placeholder="0" oninput="calculerSousTotalDevis()"></td>
        <td class="text-end">
            <button type="button" class="btn btn-sm text-secondary p-1" onclick="moveRowUp(this)" title="Monter"><i class="bi bi-arrow-up"></i></button>
            <button type="button" class="btn btn-sm text-secondary p-1" onclick="moveRowDown(this)" title="Descendre"><i class="bi bi-arrow-down"></i></button>
            <button type="button" class="btn btn-sm text-danger p-1" onclick="this.closest('tr').remove(); calculerSousTotalDevis()"><i class="bi bi-trash"></i></button>
        </td>
    `;
    tbody.appendChild(tr);
    calculerSousTotalDevis();
};

window.moveRowUp = function(btn) {
    const row = btn.closest('tr');
    if (row.previousElementSibling) {
        row.parentNode.insertBefore(row, row.previousElementSibling);
        renderPreview();
    }
};

window.moveRowDown = function(btn) {
    const row = btn.closest('tr');
    if (row.nextElementSibling) {
        row.parentNode.insertBefore(row.nextElementSibling, row);
        renderPreview();
    }
};

window.calculerSousTotalDevis = function() {
    const tbody = document.getElementById('devis-articles-body');
    if(!tbody) return;

    let marchandiseBrutHT = 0;
    let remisesLignes = 0;
    let marchandiseNetHT = 0;

    tbody.querySelectorAll('tr').forEach(tr => {
        const prix = parseFloat(tr.querySelector('input[name="prix"]')?.value) || 0;
        const qte = parseFloat(tr.querySelector('input[name="quantite"]')?.value) || 0;
        const remPct = parseFloat(tr.querySelector('input[name="remise_pourcent"]')?.value) || 0;

        const brut = prix * qte;
        const rem = brut * (remPct / 100);
        const net = Math.max(0, brut - rem);

        marchandiseBrutHT += brut;
        remisesLignes += rem;
        marchandiseNetHT += net;
    });

    const remiseGlobaleTaux = parseFloat(document.getElementById('devis-remise-globale')?.value) || 0;
    const remiseGlobaleMontant = marchandiseNetHT * (remiseGlobaleTaux / 100);
    const totalMarchandiseHT = Math.max(0, marchandiseNetHT - remiseGlobaleMontant);
    const totalRemises = remisesLignes + remiseGlobaleMontant;

    const tvaTaux = parseFloat(document.getElementById('devis-tva')?.value) || 0;
    const port = parseFloat(document.getElementById('devis-port')?.value) || 0;
    
    const totalGeneralHT = totalMarchandiseHT + port;
    const tva = totalGeneralHT * (tvaTaux / 100);
    const ttc = totalGeneralHT + tva;

    const acomptePct = parseFloat(document.getElementById('devis-acompte-pct')?.value) || 0;
    const acompteMontant = acomptePct > 0 ? Math.round(ttc * (acomptePct / 100) * 100) / 100 : 0;
    const resteAPayer = Math.max(0, Math.round((ttc - acompteMontant) * 100) / 100);

    const brutRow = document.getElementById('devis-brut-row');
    const remisesRow = document.getElementById('devis-remises-row');
    if (brutRow && remisesRow) {
        if (totalRemises > 0) {
            brutRow.style.removeProperty('display');
            remisesRow.style.removeProperty('display');
            const brutDisplay = document.getElementById('devis-brut-display');
            const remDisplay = document.getElementById('devis-remises-display');
            if (brutDisplay) brutDisplay.innerText = marchandiseBrutHT.toFixed(2) + " €";
            if (remDisplay) remDisplay.innerText = "-" + totalRemises.toFixed(2) + " €";
        } else {
            brutRow.style.setProperty('display', 'none', 'important');
            remisesRow.style.setProperty('display', 'none', 'important');
        }
    }

    if (document.getElementById('devis-ht-display')) document.getElementById('devis-ht-display').innerText = totalMarchandiseHT.toFixed(2) + " €";
    if (document.getElementById('devis-port-display')) document.getElementById('devis-port-display').innerText = port.toFixed(2) + " €";
    if (document.getElementById('devis-total-ht-display')) document.getElementById('devis-total-ht-display').innerText = totalGeneralHT.toFixed(2) + " €";
    if (document.getElementById('devis-tva-display')) document.getElementById('devis-tva-display').innerText = tva.toFixed(2) + " €";
    if (document.getElementById('devis-ttc-display')) document.getElementById('devis-ttc-display').innerText = ttc.toFixed(2) + " €";

    const acompteRow = document.getElementById('devis-acompte-row');
    const soldeRow = document.getElementById('devis-solde-row');
    if (acompteRow && soldeRow) {
        if (acompteMontant > 0) {
            acompteRow.style.removeProperty('display');
            soldeRow.style.removeProperty('display');
            const acompteDisplay = document.getElementById('devis-acompte-display');
            const soldeDisplay = document.getElementById('devis-solde-display');
            if (acompteDisplay) acompteDisplay.innerText = `${acompteMontant.toFixed(2)} € (${acomptePct}%)`;
            if (soldeDisplay) soldeDisplay.innerText = resteAPayer.toFixed(2) + " €";
        } else {
            acompteRow.style.setProperty('display', 'none', 'important');
            soldeRow.style.setProperty('display', 'none', 'important');
        }
    }
    
    renderPreview();
};

window.renderPreview = function() {
    const container = document.getElementById('live-preview-container');
    if(!container) return;

    // --- Données du formulaire ---
    const clientNom     = document.getElementById('devis-client-nom')?.value    || 'Nom du Client';
    const clientAdresse = document.getElementById('devis-client-adresse')?.value || 'Adresse du Client';
    const clientEmail   = document.getElementById('devis-client-email')?.value  || '';
    const num           = document.getElementById('devis-numero')?.value         || 'AUTO';
    const tvaTaux       = parseFloat(document.getElementById('devis-tva')?.value) || 0;
    const port          = parseFloat(document.getElementById('devis-port')?.value) || 0;
    const remiseGlobTaux= parseFloat(document.getElementById('devis-remise-globale')?.value) || 0;
    const acomptePct    = parseFloat(document.getElementById('devis-acompte-pct')?.value) || 0;
    const reglement     = document.getElementById('devis-reglement')?.value || 'Comptant à réception';
    const validite      = parseInt(document.getElementById('devis-validite-jours')?.value) || 30;

    // --- Données entreprise ---
    const entNom     = (document.getElementById('cfg-nom')?.value)     || 'VOTRE ENTREPRISE';
    const entAdresse = (document.getElementById('cfg-adresse')?.value) || 'Adresse Entreprise';
    const entTel     = (document.getElementById('cfg-tel')?.value)     || '';
    const entEmail   = (document.getElementById('cfg-email')?.value)   || '';
    const entIban    = (document.getElementById('cfg-iban')?.value)    || '';
    const entBic     = (document.getElementById('cfg-bic')?.value)     || '';

    // --- Logo ---
    const logoImg    = document.getElementById('logo-preview-img');
    const hasLogo    = logoImg && logoImg.style.display !== 'none' && logoImg.src && !logoImg.src.endsWith('/');
    const logoHtml   = hasLogo
        ? `<img src="${logoImg.src}" alt="Logo" style="max-width:50mm; max-height:20mm; object-fit:contain; display:block; margin-bottom:4mm;">`
        : `<div style="width:50mm; height:20mm; border:1px dashed #aaa; background:#f5f5f5; display:flex; align-items:center; justify-content:center; color:#999; font-size:10px; margin-bottom:4mm;">LOGO</div>`;

    // --- Articles ---
    let articlesHtml = '';
    const tbody = document.getElementById('devis-articles-body');
    let totalBrutHT = 0;
    let totalRemisesLignes = 0;
    let totalNetArticlesHT = 0;

    if (tbody) {
        tbody.querySelectorAll('tr').forEach(tr => {
            const ref   = tr.querySelector('input[name="ref"]')?.value || '';
            const desc  = tr.querySelector('input[name="nom"]')?.value || '';
            const unite = tr.querySelector('select[name="unite"]')?.value || 'u';
            const pu    = parseFloat(tr.querySelector('input[name="prix"]')?.value) || 0;
            const qte   = parseFloat(tr.querySelector('input[name="quantite"]')?.value) || 0;
            const rem   = parseFloat(tr.querySelector('input[name="remise_pourcent"]')?.value) || 0;

            const brut = pu * qte;
            const remMontant = brut * (rem / 100);
            const netLigne = Math.max(0, brut - remMontant);

            totalBrutHT += brut;
            totalRemisesLignes += remMontant;
            totalNetArticlesHT += netLigne;

            const remStr = rem > 0 ? `<span style="color:#dc2626;">-${rem}%</span>` : '-';

            if (desc || pu > 0) {
                articlesHtml += `
                    <tr>
                        <td style="padding:1.5mm 0; font-size:8.5pt;">${txt(ref)}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt;">${txt(desc)}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt; text-align:right;">${qte}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt; text-align:center;">${txt(unite)}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt; text-align:right;">${pu.toFixed(2)}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt; text-align:right;">${remStr}</td>
                        <td style="padding:1.5mm 0; font-size:8.5pt; text-align:right; font-weight:bold;">${netLigne.toFixed(2)}</td>
                    </tr>`;
            }
        });
    }

    // --- Calculs fiscaux & commerciaux ---
    const remiseGlobaleMontant = totalNetArticlesHT * (remiseGlobTaux / 100);
    const totalMarchandisesHT = Math.max(0, totalNetArticlesHT - remiseGlobaleMontant);
    const totalRemises = totalRemisesLignes + remiseGlobaleMontant;

    const totalGeneralHT = totalMarchandisesHT + port;
    const tva = totalGeneralHT * (tvaTaux / 100);
    const ttc = totalGeneralHT + tva;

    const acompteMontant = acomptePct > 0 ? Math.round(ttc * (acomptePct / 100) * 100) / 100 : 0;
    const resteAPayer = Math.max(0, Math.round((ttc - acompteMontant) * 100) / 100);

    const fmt = v => v.toFixed(2).replace('.', ',') + '\u00a0€';
    const dateEmission = new Date().toLocaleDateString('fr-FR');
    const dateValidite = new Date(Date.now() + validite * 86400000).toLocaleDateString('fr-FR');

    let remisesBlockHtml = '';
    if (totalRemises > 0) {
        remisesBlockHtml = `
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#64748b;">
                <span>Total Brut HT</span><span>${fmt(totalBrutHT)}</span>
            </div>
            ${totalRemisesLignes > 0 ? `
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#dc2626;">
                <span>Remises articles</span><span>-${fmt(totalRemisesLignes)}</span>
            </div>` : ''}
            ${remiseGlobaleMontant > 0 ? `
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#dc2626;">
                <span>Remise globale (${remiseGlobTaux}%)</span><span>-${fmt(remiseGlobaleMontant)}</span>
            </div>` : ''}
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; font-weight:bold;">
                <span>Marchandises Net HT</span><span>${fmt(totalMarchandisesHT)}</span>
            </div>
        `;
    } else {
        remisesBlockHtml = `
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0;">
                <span>Marchandises HT</span><span>${fmt(totalMarchandisesHT)}</span>
            </div>
        `;
    }

    let acompteBlockHtml = '';
    if (acompteMontant > 0) {
        acompteBlockHtml = `
            <div style="border-top:0.5px solid #cbd5e1; margin:2mm 0 1mm 0;"></div>
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#b45309; font-weight:bold;">
                <span>Acompte demandé (${acomptePct}%)</span><span>${fmt(acompteMontant)}</span>
            </div>
            <div style="display:flex; justify-content:space-between; padding:0.8mm 0; font-weight:bold; color:#0f172a;">
                <span>SOLDE RESTANT DÛ</span><span>${fmt(resteAPayer)}</span>
            </div>
        `;
    }

    container.innerHTML = `
        <div style="
            width: 210mm;
            min-height: 297mm;
            padding: 18mm;
            box-sizing: border-box;
            font-family: Helvetica, Arial, sans-serif;
            font-size: 9.5pt;
            color: #0f172a;
            background: #fff;
            position: relative;
            transform-origin: top left;
            box-shadow: 0 2px 12px rgba(0,0,0,0.15);
        " id="a4-preview-inner">

            <!-- EN-TÊTE : Logo GAUCHE | DEVIS + N° + Date + Entreprise DROITE -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8mm;">
                <!-- Colonne gauche : Logo -->
                <div style="flex:1;">
                    ${logoHtml}
                </div>
                <!-- Colonne droite : DEVIS, N°, Date, puis Entreprise -->
                <div style="text-align:right; flex-shrink:0; margin-left:10mm;">
                    <div style="font-size:22pt; font-weight:bold; color:#0f172a; line-height:1;">DEVIS</div>
                    <div style="font-size:10.5pt; font-weight:bold; margin-top:2mm; color:#1e293b;">N° ${txt(num)}</div>
                    <div style="font-size:9pt; color:#64748b; margin-top:1mm;">Date : ${dateEmission}</div>
                    <div style="font-size:9pt; color:#64748b; margin-bottom:4mm;">Validité : ${dateValidite} (${validite}j)</div>
                    <div style="font-size:11pt; font-weight:bold;">${txt(entNom)}</div>
                    <div style="font-size:9pt; white-space:pre-wrap; color:#334155;">${txt(entAdresse)}</div>
                    ${entTel   ? `<div style="font-size:9pt; color:#334155;">Tél : ${txt(entTel)}</div>`   : ''}
                    ${entEmail ? `<div style="font-size:9pt; color:#334155;">E-mail : ${txt(entEmail)}</div>` : ''}
                </div>
            </div>

            <!-- CADRE CLIENT : GAUCHE -->
            <div style="margin-bottom:8mm; width:85mm; background:#f8fafc; border:1px solid #cbd5e1; border-radius:4px; padding:3mm 4mm;">
                <div style="font-size:7.5pt; font-weight:bold; color:#64748b; text-transform:uppercase; margin-bottom:1mm;">Destinataire / Client</div>
                <div style="font-size:10.5pt; font-weight:bold; color:#0f172a;">${txt(clientNom)}</div>
                <div style="font-size:9pt; white-space:pre-wrap; color:#334155; margin-top:1mm;">${txt(clientAdresse)}</div>
                ${clientEmail ? `<div style="font-size:8.5pt; color:#475569; margin-top:1mm;">E-mail : ${txt(clientEmail)}</div>` : ''}
            </div>

            <!-- TABLEAU DES ARTICLES -->
            <table style="width:100%; border-collapse:collapse; margin-bottom:4mm;">
                <thead>
                    <tr style="background:#f8fafc; border-top:1px solid #cbd5e1; border-bottom:1px solid #0f172a;">
                        <th style="padding:2mm 1mm; text-align:left;   font-size:8.5pt; font-weight:bold;">RÉF.</th>
                        <th style="padding:2mm 1mm; text-align:left;   font-size:8.5pt; font-weight:bold;">DÉSIGNATION</th>
                        <th style="padding:2mm 1mm; text-align:right;  font-size:8.5pt; font-weight:bold;">QTÉ</th>
                        <th style="padding:2mm 1mm; text-align:center; font-size:8.5pt; font-weight:bold;">UNITÉ</th>
                        <th style="padding:2mm 1mm; text-align:right;  font-size:8.5pt; font-weight:bold;">P.U. HT</th>
                        <th style="padding:2mm 1mm; text-align:right;  font-size:8.5pt; font-weight:bold;">REMISE</th>
                        <th style="padding:2mm 1mm; text-align:right;  font-size:8.5pt; font-weight:bold;">TOTAL HT</th>
                    </tr>
                </thead>
                <tbody>
                    ${articlesHtml || '<tr><td colspan="7" style="text-align:center; padding:6mm 0; color:#94a3b8; font-size:9pt;">Aucun article saisi</td></tr>'}
                </tbody>
            </table>
            <div style="border-bottom:1px solid #cbd5e1; margin-bottom:6mm;"></div>

            <!-- BAS DU DEVIS : CONDITIONS & BANQUE (GAUCHE) | TOTAUX (DROITE) -->
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8mm;">
                <!-- Gauche : Modalités & Coordonnées -->
                <div style="width:85mm; font-size:8.5pt; color:#334155;">
                    <div style="font-weight:bold; color:#0f172a; margin-bottom:1.5mm;">Modalités de règlement & Validité :</div>
                    <div style="margin-bottom:1mm;">• Règlement : <b>${txt(reglement)}</b></div>
                    <div style="margin-bottom:1mm;">• Validité : ${validite} jours (jusqu'au ${dateValidite})</div>
                    ${entIban ? `<div style="margin-bottom:1mm;">• IBAN : <b>${txt(entIban)}</b></div>` : ''}
                    ${entBic  ? `<div style="margin-bottom:1mm;">• BIC : <b>${txt(entBic)}</b></div>` : ''}

                    <!-- Cadre signature -->
                    <div style="margin-top:4mm; border:1px solid #cbd5e1; border-radius:4px; background:#f8fafc; padding:3mm;">
                        <div style="font-size:8pt; font-weight:bold; color:#0f172a;">BON POUR ACCORD (Mention manuscrite 'Bon pour accord')</div>
                        <div style="font-size:7.5pt; color:#64748b; margin-top:2mm;">Date : ____ / ____ / ________</div>
                        <div style="font-size:7.5pt; color:#64748b; margin-top:4mm;">Signature & Cachet du client :</div>
                    </div>
                </div>

                <!-- Droite : Totaux -->
                <div style="width:80mm; border:1px solid #cbd5e1; border-radius:4px; padding:3mm 4mm; font-size:9pt; background:#ffffff;">
                    ${remisesBlockHtml}
                    <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#64748b;">
                        <span>Frais de port HT</span><span>${fmt(port)}</span>
                    </div>
                    <div style="display:flex; justify-content:space-between; padding:0.8mm 0; font-weight:bold;">
                        <span>Total Général HT</span><span>${fmt(totalGeneralHT)}</span>
                    </div>
                    <div style="display:flex; justify-content:space-between; padding:0.8mm 0; color:#64748b;">
                        <span>TVA (${tvaTaux}%)</span><span>${fmt(tva)}</span>
                    </div>
                    <div style="border-top:1.5px solid #0f172a; margin:2mm 0 1mm 0;"></div>
                    <div style="display:flex; justify-content:space-between; font-weight:bold; font-size:10.5pt; color:#0f172a;">
                        <span>TOTAL TTC</span><span>${fmt(ttc)}</span>
                    </div>
                    ${acompteBlockHtml}
                </div>
            </div>
        </div>
    `;

    _scalePreview();
};

window._scalePreview = function() {
    const inner = document.getElementById('a4-preview-inner');
    const outer = document.getElementById('live-preview-container');
    if (!inner || !outer) return;
    const scale = outer.clientWidth / (210 * 3.7795);  // 3.7795 px/mm
    inner.style.transform = `scale(${scale})`;
    outer.style.height = Math.round(297 * 3.7795 * scale) + 'px';
};

window.getFormData = function() {
    const nom = document.getElementById('devis-client-nom')?.value.trim() || '';
    const adresse = document.getElementById('devis-client-adresse')?.value.trim() || '';
    const email = document.getElementById('devis-client-email')?.value.trim() || '';
    const tva = lireNombre(document.getElementById('devis-tva')?.value, 20);
    const port = parseFloat(document.getElementById('devis-port')?.value) || 0;
    const numero = document.getElementById('devis-numero')?.value.trim() || '';
    const remiseGlobale = parseFloat(document.getElementById('devis-remise-globale')?.value) || 0;
    const acomptePct = parseFloat(document.getElementById('devis-acompte-pct')?.value) || 0;
    const reglement = document.getElementById('devis-reglement')?.value || 'Comptant à réception';
    const validiteJours = parseInt(document.getElementById('devis-validite-jours')?.value) || 30;
    
    const articles = [];
    document.getElementById('devis-articles-body')?.querySelectorAll('tr').forEach(tr => {
        const a_nom = tr.querySelector('input[name="nom"]')?.value.trim();
        if (a_nom) {
            articles.push({
                ref: tr.querySelector('input[name="ref"]')?.value.trim() || '',
                nom: a_nom,
                unite: tr.querySelector('select[name="unite"]')?.value || 'u',
                prix: parseFloat(tr.querySelector('input[name="prix"]')?.value) || 0,
                quantite: parseFloat(tr.querySelector('input[name="quantite"]')?.value) || 1,
                remise_pourcent: parseFloat(tr.querySelector('input[name="remise_pourcent"]')?.value) || 0,
            });
        }
    });
    
    return {
        nom,
        adresse,
        email,
        tva,
        port,
        numero,
        remise_globale_taux: remiseGlobale,
        acompte_pourcent: acomptePct,
        conditions_reglement: reglement,
        delai_validite_jours: validiteJours,
        articles
    };
};

window.sauvegarderBrouillon = async function() {
    const btn = document.getElementById('btn-save-brouillon');
    const data = getFormData();
    
    if (!data.nom || !data.adresse) {
        window.Swal.fire("Attention", "Le nom et l'adresse sont obligatoires.", "warning");
        return;
    }
    
    btn.disabled = true;
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span> Sauvegarde...';
    
    const statut = document.getElementById('devis-statut-finalise').checked ? 'Finalisé' : 'Brouillon';
    
    try {
        const numero = await confirmerNumeroDevis(data.numero, data.nom);
        if (numero === null) return; // annulé : le bouton est rétabli par finally
        const headers = await getDevisAuthHeaders();
        const response = await fetch(`${API_URL}/devis/save`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                client_nom: data.nom,
                client_adresse: data.adresse,
                client_email: data.email,
                tva_taux: data.tva,
                frais_port: data.port,
                remise_globale_taux: data.remise_globale_taux,
                acompte_pourcent: data.acompte_pourcent,
                conditions_reglement: data.conditions_reglement,
                delai_validite_jours: data.delai_validite_jours,
                numero: numero,
                articles: data.articles,
                statut: statut
            })
        });

        if (!response.ok) throw new Error("Erreur serveur lors de la sauvegarde.");
        
        const resJson = await response.json();
        document.getElementById('devis-numero').value = resJson.numero;
        
        window.Swal.fire("Succès", "Sauvegardé avec succès !", "success");
    } catch (error) {
        window.Swal.fire("Erreur", error.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
};

window.genererDevis = async function() {
    const btn = document.getElementById('btn-generer-devis');
    const data = getFormData();

    if (!data.nom || !data.adresse) {
        window.Swal.fire("Attention", "Le nom et l'adresse sont obligatoires.", "warning");
        return;
    }

    if (data.articles.length === 0) {
        window.Swal.fire("Attention", "Ajoutez au moins un article.", "warning");
        return;
    }

    btn.disabled = true;
    const oldHtml = btn.innerHTML;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span> Génération...';

    const statut = document.getElementById('devis-statut-finalise').checked ? 'Finalisé' : 'Brouillon';

    try {
        const numero = await confirmerNumeroDevis(data.numero, data.nom);
        if (numero === null) return; // annulé : le bouton est rétabli par finally
        const headers = await getDevisAuthHeaders();
        const response = await fetch(`${API_URL}/devis`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify({
                client_nom: data.nom,
                client_adresse: data.adresse,
                client_email: data.email,
                tva_taux: data.tva,
                frais_port: data.port,
                remise_globale_taux: data.remise_globale_taux,
                acompte_pourcent: data.acompte_pourcent,
                conditions_reglement: data.conditions_reglement,
                delai_validite_jours: data.delai_validite_jours,
                numero: numero,
                articles: data.articles,
                statut: statut
            })
        });

        if (!response.ok) throw new Error("Erreur serveur lors de la génération.");

        const blob = await response.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.style.display = 'none';
        a.href = url;
        
        let filename = 'devis.pdf';
        const disp = response.headers.get('content-disposition');
        if (disp && disp.indexOf('attachment') !== -1) {
            const matches = /filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/.exec(disp);
            if (matches && matches[1]) filename = matches[1].replace(/['"]/g, '');
        }
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        
        window.Swal.fire("Succès", "PDF généré !", "success");
        // Update numero in case it was AUTO and now generated
        const numeroResponse = response.headers.get('x-devis-numero');
        if(numeroResponse) {
            document.getElementById('devis-numero').value = numeroResponse;
        }
    } catch (error) {
        window.Swal.fire("Erreur", error.message, "error");
    } finally {
        btn.disabled = false;
        btn.innerHTML = oldHtml;
    }
};

// --- Clients ---
window.fetchClientsDevis = async function() {
    const tbody = document.getElementById('tbody-clients');
    tbody.innerHTML = '<tr><td colspan="4" class="text-center">Chargement...</td></tr>';
    try {
        const headers = await getDevisAuthHeaders();
        const res = await fetch(`${API_URL}/clients`, { headers });
        if (!res.ok) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Veuillez vous connecter pour voir vos clients.</td></tr>';
            return;
        }
        const clients = await res.json();
        devisClients = clients;
        tbody.innerHTML = '';
        if(clients.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">Aucun client</td></tr>';
            return;
        }
        clients.forEach(c => {
            tbody.innerHTML += `<tr>
                <td class="fw-bold">${txt(c.nom)}</td>
                <td class="small">${txt(c.adresse)}</td>
                <td>${txt(c.email || '-')}</td>
                <td class="text-end">
                    <button class="btn btn-sm text-primary" data-id="${txt(c.id)}" onclick="editClientDevis(this.dataset.id)"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-sm text-danger" data-id="${txt(c.id)}" onclick="supprimerClientDevis(this.dataset.id)"><i class="bi bi-trash"></i></button>
                </td>
            </tr>`;
        });
    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="4" class="text-danger text-center">Erreur de chargement</td></tr>';
    }
};

window.showFormClient = function() {
    document.getElementById('form-client').reset();
    document.getElementById('c-id').value = '';
    document.getElementById('form-client-title').innerText = 'Ajouter un Client';
    document.getElementById('form-client-container').style.display = 'block';
};

window.editClientDevis = function(id) {
    const client = devisClients.find(c => c.id === id);
    if(!client) return;
    document.getElementById('c-id').value = client.id || '';
    document.getElementById('c-nom').value = client.nom || '';
    document.getElementById('c-email').value = client.email || '';
    document.getElementById('c-adresse').value = client.adresse || '';
    document.getElementById('c-tva').value = client.tva_taux ?? '';
    document.getElementById('c-port').value = client.frais_port ?? '';
    document.getElementById('form-client-title').innerText = 'Modifier le Client';
    document.getElementById('form-client-container').style.display = 'block';
};

window.sauvegarderClientDevis = async function(e) {
    e.preventDefault();
    const data = {
        id: document.getElementById('c-id').value || undefined,
        nom: document.getElementById('c-nom').value,
        email: document.getElementById('c-email').value,
        adresse: document.getElementById('c-adresse').value,
        tva_taux: lireNombre(document.getElementById('c-tva').value, undefined),
        frais_port: lireNombre(document.getElementById('c-port').value, undefined),
    };
    try {
        const headers = await getDevisAuthHeaders();
        await fetch(`${API_URL}/clients`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(data)
        });
        document.getElementById('form-client-container').style.display = 'none';
        fetchClientsDevis();
        window.Swal.fire("Succès", "Client enregistré", "success");
    } catch(err) {
        window.Swal.fire("Erreur", "Sauvegarde impossible", "error");
    }
};

window.supprimerClientDevis = async function(id) {
    if(!confirm("Supprimer ce client ?")) return;
    try {
        const headers = await getDevisAuthHeaders();
        await fetch(`${API_URL}/clients/${id}`, { method: 'DELETE', headers });
        fetchClientsDevis();
    } catch(err) {
        window.Swal.fire("Erreur", "Suppression impossible", "error");
    }
};

// --- Historique ---
let devisHistoryList = [];

window.fetchHistoriqueDevis = async function() {
    const tbody = document.getElementById('tbody-historique');
    tbody.innerHTML = '<tr><td colspan="6" class="text-center">Chargement...</td></tr>';
    try {
        const headers = await getDevisAuthHeaders();
        const res = await fetch(`${API_URL}/history`, { headers });
        if (!res.ok) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Veuillez vous connecter pour voir votre historique.</td></tr>';
            return;
        }
        devisHistoryList = await res.json();
        
        // Update stats
        document.getElementById('stat-count-devis').innerText = devisHistoryList.length;
        
        let caTotal = 0;
        let lastDate = '-';
        
        devisHistoryList.sort((a, b) => {
            const dateCmp = (b.date_creation || '').localeCompare(a.date_creation || '');
            if (dateCmp !== 0) return dateCmp;
            return (b.numero || '').localeCompare(a.numero || '', undefined, { numeric: true });
        });
        
        if (devisHistoryList.length > 0 && devisHistoryList[0].date_creation) {
            lastDate = devisHistoryList[0].date_creation.split(' ')[0];
        }
        
        devisHistoryList.forEach(d => {
            let ht = 0;
            if(d.articles && Array.isArray(d.articles)) {
                d.articles.forEach(a => { ht += (Number(a.prix) * Number(a.quantite)); });
            }
            const port = d.frais_port !== undefined ? Number(d.frais_port) : 40;
            const tvaTaux = d.tva_taux !== undefined ? Number(d.tva_taux) : 20;
            const totalHT = ht + port;
            const tva = totalHT * (tvaTaux / 100);
            const ttc = d.total_ttc !== undefined ? Number(d.total_ttc) : (totalHT + tva);
            d._ttc = ttc;
            if (d.statut === 'Finalisé') {
                caTotal += ttc;
            }
        });
        
        document.getElementById('stat-ca-devis').innerText = caTotal.toFixed(2) + " €";
        document.getElementById('stat-last-devis').innerText = lastDate;
        
        filtrerHistorique();
    } catch(e) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-danger text-center">Erreur de chargement</td></tr>';
    }
};

window.filtrerHistorique = function() {
    const search = (document.getElementById('hist-search').value || '').toLowerCase();
    const status = document.getElementById('hist-status').value;
    const tbody = document.getElementById('tbody-historique');
    
    let filtered = devisHistoryList.filter(d => {
        const matchSearch = (d.client_nom || '').toLowerCase().includes(search);
        const matchStatus = (status === 'ALL') || (d.statut === status);
        return matchSearch && matchStatus;
    });
    
    tbody.innerHTML = '';
    if(filtered.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">Aucun devis trouvé</td></tr>';
        return;
    }
    
    filtered.forEach(d => {
        const badgeColor = d.statut === 'Brouillon' ? 'bg-secondary' : 'bg-success';
        tbody.innerHTML += `<tr>
            <td class="fw-bold">#${txt(d.numero)}</td>
            <td>${txt(d.date_creation || '-')}</td>
            <td>${txt(d.client_nom)}</td>
            <td class="fw-bold">${(d._ttc||0).toFixed(2)} €</td>
            <td><span class="badge ${badgeColor}">${txt(d.statut || 'Brouillon')}</span></td>
            <td class="text-end">
                <button class="btn btn-sm btn-light text-primary p-1" data-numero="${txt(d.numero)}" onclick="editDevisAction(this.dataset.numero)" title="Éditer"><i class="bi bi-pencil"></i></button>
                <button class="btn btn-sm btn-light text-dark p-1 ms-1" data-numero="${txt(d.numero)}" onclick="voirJSONDevis(this.dataset.numero)" title="Voir JSON"><i class="bi bi-code-slash"></i></button>
                <button class="btn btn-sm btn-light text-success p-1 ms-1" data-numero="${txt(d.numero)}" onclick="telechargerAncienDevis(this.dataset.numero)" title="Générer PDF" ${d.statut === 'Brouillon' ? 'disabled' : ''}><i class="bi bi-file-earmark-pdf"></i></button>
                <button class="btn btn-sm btn-light text-danger p-1 ms-1" data-numero="${txt(d.numero)}" onclick="supprimerAncienDevis(this.dataset.numero)" title="Supprimer"><i class="bi bi-trash"></i></button>
            </td>
        </tr>`;
    });
};

window.editDevisAction = function(numero) {
    const d = devisHistoryList.find(x => x.numero === numero);
    if(!d) return;
    
    // Switch to tab
    showDevisTab('nouveau', document.querySelector(`#devis-sidebar-nav a[onclick*="nouveau"]`));
    
    // Fill data
    document.getElementById('devis-numero').value = d.numero;
    document.getElementById('devis-client-nom').value = d.client_nom || '';
    document.getElementById('devis-client-adresse').value = d.client_adresse || '';
    document.getElementById('devis-client-email').value = d.client_email || '';
    document.getElementById('devis-tva').value = d.tva_taux !== undefined ? d.tva_taux : 20;
    document.getElementById('devis-port').value = d.frais_port !== undefined ? d.frais_port : 40;
    
    if (document.getElementById('devis-remise-globale')) {
        document.getElementById('devis-remise-globale').value = d.remise_globale_taux || 0;
    }
    if (document.getElementById('devis-acompte-pct')) {
        document.getElementById('devis-acompte-pct').value = d.acompte_pourcent || 0;
    }
    if (document.getElementById('devis-reglement')) {
        document.getElementById('devis-reglement').value = d.conditions_reglement || 'Comptant à réception';
    }
    if (document.getElementById('devis-validite-jours')) {
        document.getElementById('devis-validite-jours').value = d.delai_validite_jours || 30;
    }
    
    document.getElementById('devis-statut-finalise').checked = (d.statut === 'Finalisé');
    
    // Fill articles
    const tbody = document.getElementById('devis-articles-body');
    tbody.innerHTML = '';
    if (d.articles && d.articles.length > 0) {
        d.articles.forEach(a => {
            ajouterLigneDevis(a);
        });
    } else {
        ajouterLigneDevis();
    }
    
    calculerSousTotalDevis();
};

window.voirJSONDevis = function(numero) {
    const d = devisHistoryList.find(x => x.numero === numero);
    if(!d) return;
    window.Swal.fire({
        titleText: `Données du devis #${numero}`,
        html: `<pre style="text-align:left; background:#f4f4f4; padding:10px; border-radius:5px; font-size:12px; overflow-x:auto;">${txt(JSON.stringify(d, null, 2))}</pre>`,
        width: '800px',
        confirmButtonText: 'Fermer',
        confirmButtonColor: '#343a40'
    });
};

window.telechargerAncienDevis = async function(numero) {
    try {
        const headers = await getDevisAuthHeaders();
        const res = await fetch(`${API_URL}/history/${numero}/pdf`, { headers });
        if (!res.ok) throw new Error("Erreur de téléchargement");
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `Devis_${numero}.pdf`;
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        a.remove();
    } catch(e) {
        if (currentUser) {
            window.open(`${API_URL}/history/${numero}/pdf?user_id=${encodeURIComponent(currentUser.uid)}&email=${encodeURIComponent(currentUser.email || '')}`, '_blank');
        } else {
            alert("Erreur lors du téléchargement du devis");
        }
    }
};

window.supprimerAncienDevis = async function(numero) {
    if(!confirm("Supprimer ce devis de l'historique ?")) return;
    try {
        const headers = await getDevisAuthHeaders();
        await fetch(`${API_URL}/history/${numero}`, { method: 'DELETE', headers });
        fetchHistoriqueDevis();
    } catch(e) {
        alert("Erreur");
    }
};

// --- Config ---
window.fetchConfigDevis = async function() {
    try {
        const headers = await getDevisAuthHeaders();
        const res = await fetch(`${API_URL}/config`, { headers });
        if (!res.ok) return;
        const cfg = await res.json();
        if (document.getElementById('cfg-nom')) document.getElementById('cfg-nom').value = cfg.nom_entreprise || cfg.entreprise_nom || '';
        if (document.getElementById('cfg-adresse')) document.getElementById('cfg-adresse').value = cfg.adresse_entreprise || cfg.entreprise_adresse || '';
        if (document.getElementById('cfg-tel')) document.getElementById('cfg-tel').value = cfg.tel_entreprise || '';
        if (document.getElementById('cfg-email')) document.getElementById('cfg-email').value = cfg.email_entreprise || '';
        if (document.getElementById('cfg-tva')) document.getElementById('cfg-tva').value = cfg.tva_taux !== undefined ? cfg.tva_taux : 20;
        if (document.getElementById('cfg-port')) document.getElementById('cfg-port').value = cfg.frais_port_ht !== undefined ? cfg.frais_port_ht : 40;
        if (document.getElementById('cfg-val')) document.getElementById('cfg-val').value = cfg.devis_validite_jours || 30;
        if (document.getElementById('cfg-acompte')) document.getElementById('cfg-acompte').value = cfg.acompte_defaut_pourcent !== undefined ? cfg.acompte_defaut_pourcent : 30;
        if (document.getElementById('cfg-reglement')) document.getElementById('cfg-reglement').value = cfg.conditions_reglement_defaut || 'Virement bancaire';
        if (document.getElementById('cfg-iban')) document.getElementById('cfg-iban').value = cfg.iban || '';
        if (document.getElementById('cfg-bic')) document.getElementById('cfg-bic').value = cfg.bic || '';
        if (document.getElementById('cfg-pied')) document.getElementById('cfg-pied').value = cfg.pied_de_page_custom || '';
        if (document.getElementById('cfg-mentions')) document.getElementById('cfg-mentions').value = cfg.mentions_legales || '';

        // Initialiser les valeurs du devis en cours si vides
        const devisAcompte = document.getElementById('devis-acompte-pct');
        if (devisAcompte && !devisAcompte.value) {
            devisAcompte.value = cfg.acompte_defaut_pourcent !== undefined ? cfg.acompte_defaut_pourcent : 30;
        }
        const devisReglement = document.getElementById('devis-reglement');
        if (devisReglement && cfg.conditions_reglement_defaut) {
            devisReglement.value = cfg.conditions_reglement_defaut;
        }
        const devisValidite = document.getElementById('devis-validite-jours');
        if (devisValidite && cfg.devis_validite_jours) {
            devisValidite.value = cfg.devis_validite_jours;
        }
    } catch(e) {
        console.error("Erreur config", e);
    }
    
    // Charger le logo existant
    try {
        const headers = await getDevisAuthHeaders();
        const logoRes = await fetch(`${API_URL}/config/logo`, { headers });
        if (logoRes.ok) {
            const blob = await logoRes.blob();
            const url = URL.createObjectURL(blob);
            _afficherLogo(url);
        }
    } catch(e) {
        // Pas de logo : on laisse l'état par défaut
    }
};

window.sauvegarderConfigDevis = async function(e) {
    e.preventDefault();
    const data = {
        nom_entreprise: document.getElementById('cfg-nom')?.value || '',
        adresse_entreprise: document.getElementById('cfg-adresse')?.value || '',
        tel_entreprise: document.getElementById('cfg-tel')?.value || '',
        email_entreprise: document.getElementById('cfg-email')?.value || '',
        tva_taux: lireNombre(document.getElementById('cfg-tva')?.value, 20),
        frais_port_ht: lireNombre(document.getElementById('cfg-port')?.value, 40),
        devis_validite_jours: parseInt(document.getElementById('cfg-val')?.value) || 30,
        acompte_defaut_pourcent: lireNombre(document.getElementById('cfg-acompte')?.value, 30),
        conditions_reglement_defaut: document.getElementById('cfg-reglement')?.value || 'Virement bancaire',
        iban: document.getElementById('cfg-iban')?.value || '',
        bic: document.getElementById('cfg-bic')?.value || '',
        pied_de_page_custom: document.getElementById('cfg-pied')?.value || '',
        mentions_legales: document.getElementById('cfg-mentions')?.value || ''
    };
    try {
        const headers = await getDevisAuthHeaders();
        await fetch(`${API_URL}/config`, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(data)
        });
        window.Swal.fire("Succès", "Configuration enregistrée", "success");
        renderPreview();
    } catch(err) {
        window.Swal.fire("Erreur", "Sauvegarde impossible", "error");
    }
};

// --- Helpers Logo ---
function _afficherLogo(src) {
    const img = document.getElementById('logo-preview-img');
    const txt = document.getElementById('logo-preview-text');
    if (!img || !txt) return;
    img.src = src;
    img.style.display = 'block';
    txt.style.display = 'none';
}

window.uploadLogoDevis = async function(input) {
    const file = input.files[0];
    if (!file) return;
    
    // Envoi au serveur
    const formData = new FormData();
    formData.append('file', file); // nom attendu par l'API
    try {
        const headers = await getDevisAuthHeaders(false);
        const res = await fetch(`${API_URL}/config/logo`, { method: 'POST', headers, body: formData });
        if (!res.ok) throw new Error();
        _afficherLogo(URL.createObjectURL(file));
        window.Swal.fire({ icon: 'success', title: 'Logo enregistré', toast: true, position: 'top-end', showConfirmButton: false, timer: 2000 });
        renderPreview(); // Mettre à jour l'aperçu avec le nouveau logo
    } catch(e) {
        window.Swal.fire("Erreur", "Impossible d'enregistrer le logo.", "error");
    }
};

// Rescale l'aperçu au resize de la fenêtre
window.addEventListener('resize', () => { if (typeof _scalePreview === 'function') _scalePreview(); });
