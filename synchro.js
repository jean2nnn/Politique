// ===== Comptes et sauvegarde en ligne (Firebase) =====
// Chaque compte a son propre espace : users/<identifiant>/tuiles et users/<identifiant>/sujets.
// Firestore garde une copie sur l'appareil : l'appli marche hors ligne et envoie au retour du réseau.
(function () {
  "use strict";
  if (!window.FIREBASE_CONFIG) return;   // mode essai

  const BASE_SDK = "https://www.gstatic.com/firebasejs/10.14.1/";
  const S = { Au: null, F: null, auth: null, db: null, user: null, ecoutes: [], admin: false, demandes: [], acces: [], membres: [], observation: [], profil: false, texteEmploi: "", emploiVu: false };

  const emailMin = () => S.user.email.toLowerCase();
  const statut = t => { el("statut").textContent = t; };
  const message = (t, bon) => { const m = el("message"); m.textContent = t || ""; m.style.color = bon ? "#1b5e20" : "#b71c1c"; };

  function ecran(mode) {
    el("ecran").hidden = !mode;
    for (const b of ["chargement", "connexion", "verif", "acces"]) el("bloc-" + b).hidden = b !== mode;
    if (S.user) for (const x of document.querySelectorAll(".mon-email")) x.textContent = S.user.email;
    message("");
  }

  function vider() {
    donnees.tuiles = {};
    donnees.sujets = {};
    oublierAnnulation();
    fermerFenetre();
    afficher();
  }

  function arreter() {
    quitterObservation();
    S.membres = [];
    S.profil = false;
    S.texteEmploi = "";
    S.emploiVu = false;
    fermerModeEmploi();
    for (const u of S.ecoutes) u();
    S.ecoutes = [];
    S.admin = false;
    el("btn-demandes").hidden = true;
    el("pastille").hidden = true;
    vider();
  }

  function erreurEcriture(e) { console.error(e); statut("⚠️ Une modification n'a pas pu être enregistrée en ligne"); }

  // remplace l'enregistrement local du mode essai
  stockage = {
    ecrire(type, id, champs) {
      if (!S.user) return;
      donnees[type][id] = Object.assign({}, donnees[type][id], champs);
      S.F.setDoc(S.F.doc(S.db, "users", S.user.uid, type, id), champs, { merge: true }).catch(erreurEcriture);
    },
    effacer(type, id) {
      if (!S.user) return;
      delete donnees[type][id];
      S.F.deleteDoc(S.F.doc(S.db, "users", S.user.uid, type, id)).catch(erreurEcriture);
    }
  };

  // ---------- mes notes ----------
  function demarrer() {
    for (const type of ["tuiles", "sujets"]) {
      S.ecoutes.push(S.F.onSnapshot(S.F.collection(S.db, "users", S.user.uid, type), { includeMetadataChanges: true }, snap => {
        const d = {};
        snap.forEach(x => { d[x.id] = x.data(); });
        donnees[type] = d;
        afficher();
        if (!snap.metadata.fromCache) { publierProfil(); accueillir(); }
        statut(snap.metadata.fromCache ? (navigator.onLine ? "⏳ Synchronisation…" : "📴 Hors ligne") :
          snap.metadata.hasPendingWrites ? "⏳ Envoi en cours…" : "✅ Synchronisé (" + S.user.email + ")");
      }, err => {
        console.error(err);
        if (err.code === "permission-denied") demanderValidation();
        else statut("⚠️ Erreur de synchronisation : " + err.code);
      }));
    }
    ecouterDemandes();
    ecouterMembres();
    ecouterEmploi();
  }

  // ---------- mode d'emploi : texte commun (seul le propriétaire l'écrit) ----------
  const docEmploi = () => S.F.doc(S.db, "config", "emploi");
  const docLu = () => S.F.doc(S.db, "users", S.user.uid, "reglages", "emploi");

  function ecouterEmploi() {
    S.ecoutes.push(S.F.onSnapshot(docEmploi(), snap => {
      S.texteEmploi = snap.exists() ? snap.data().texte : "";
    }, e => console.warn(e)));
  }

  // à la première connexion du compte (quel que soit l'appareil)
  async function accueillir() {
    if (S.emploiVu) return;
    S.emploiVu = true;
    try {
      if ((await S.F.getDoc(docLu())).exists()) return;
      const t = await S.F.getDoc(docEmploi()).catch(() => null);
      if (t && t.exists()) S.texteEmploi = t.data().texte;
      if (S.user) montrerModeEmploi();
    } catch (e) { console.warn(e); S.emploiVu = false; }
  }

  emploi = {
    texte: () => S.texteEmploi || MODE_EMPLOI_DEFAUT,
    admin: () => S.admin,
    marquerLu() { if (S.user) S.F.setDoc(docLu(), { lu: true }).catch(erreurEcriture); },
    async enregistrer(texte) {
      if (!navigator.onLine) throw new Error("hors ligne");
      await S.F.setDoc(docEmploi(), { texte: texte });
      S.texteEmploi = texte;
    }
  };

  // ---------- prénom visible par les autres ----------
  async function publierProfil() {
    if (S.profil) return;
    S.profil = true;
    const uid = S.user.uid;
    const email = emailMin();
    const publier = async prenom => {
      // « uids » (visible du seul propriétaire) permet de masquer les notes si l'accès est retiré
      await S.F.setDoc(S.F.doc(S.db, "uids", email), { uid: uid });
      await S.F.setDoc(S.F.doc(S.db, "membres", uid), { prenom: prenom.slice(0, 40) });
    };
    try {
      if ((await S.F.getDoc(S.F.doc(S.db, "membres", uid))).exists()) return;
      if (S.user.displayName) { await publier(S.user.displayName); return; }
      formulaire("Sous quel prénom veux-tu apparaître ? (les membres pourront lire tes notes)",
        [{ cle: "prenom", libelle: "Prénom affiché" }], v => {
          if (!v.prenom) { alert("Il faut un prénom."); return false; }
          publier(v.prenom).catch(erreurEcriture);
        });
    } catch (e) { console.warn(e); S.profil = false; }
  }

  // ---------- observer les autres (lecture seule) ----------
  function ecouterMembres() {
    S.ecoutes.push(S.F.onSnapshot(S.F.collection(S.db, "membres"), snap => {
      S.membres = snap.docs.map(d => Object.assign({}, d.data(), { uid: d.id }));
    }, e => console.warn(e)));
  }

  function quitterObservation() {
    for (const u of S.observation) u();
    S.observation = [];
    if (observe) changerObservation(null);
  }

  function observer(membre) {
    quitterObservation();
    const cible = { prenom: membre.prenom, donnees: { tuiles: {}, sujets: {} } };
    changerObservation(cible);
    for (const type of ["tuiles", "sujets"]) {
      S.observation.push(S.F.onSnapshot(S.F.collection(S.db, "users", membre.uid, type), snap => {
        const d = {};
        snap.forEach(x => { d[x.id] = x.data(); });
        cible.donnees[type] = d;
        if (observe === cible) afficher();
      }, err => {
        console.warn(err);
        quitterObservation();
        alert("Les notes de " + membre.prenom + " ne sont pas accessibles.");
      }));
    }
  }

  function ouvrirMembres() {
    if (!S.user) return;
    const f = ouvrirFenetre("Observer les notes de…");
    const z = creer("div", "liste-membres");
    const autres = S.membres.filter(m => m.uid !== S.user.uid).sort((a, b) => a.prenom.localeCompare(b.prenom, "fr"));
    for (const m of autres) z.appendChild(bouton("👤 " + m.prenom, () => observer(m)));
    if (!autres.length) z.appendChild(creer("p", "info", "Aucun autre membre pour l'instant."));
    z.appendChild(bouton("Fermer", fermerFenetre, "secondaire"));
    f.appendChild(z);
  }

  // ---------- demande d'accès ----------
  let attente = null;
  function demanderValidation() {
    if (attente) return;
    arreter();
    ecran("acces");
    // dès que l'accès est accordé, l'écran se ferme tout seul
    attente = S.F.onSnapshot(S.F.doc(S.db, "acces", emailMin()), snap => {
      if (!snap.exists()) return;
      arreterAttente();
      ecran(null);
      demarrer();
    }, e => console.warn(e));
  }
  function arreterAttente() { if (attente) attente(); attente = null; }

  async function envoyerDemande() {
    const nom = el("nom-demande").value.trim();
    if (!nom) { message("Indique ton prénom et ton nom."); return; }
    if (!navigator.onLine) { message("Pas de connexion Internet."); return; }
    const email = emailMin();
    message("Envoi…", true);
    try { await S.F.setDoc(S.F.doc(S.db, "demandes", email), { email: email, nom: nom, date: new Date().toISOString() }); }
    catch (e) { message("La demande n'a pas pu être envoyée (" + e.code + ")."); return; }
    message("Demande envoyée ✔ Cet écran se fermera dès qu'elle sera validée.", true);
    if (window.WEB3FORMS_CLE) {
      fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Accept": "application/json" },
        body: JSON.stringify({
          access_key: window.WEB3FORMS_CLE,
          subject: "Demande d'accès à l'appli de notes politiques",
          name: nom, email: email,
          message: nom + " (" + email + ") demande l'accès.\n\nOuvre l'appli pour répondre : " + window.ADRESSE_APPLI
        })
      }).catch(e => console.warn(e));
    }
  }

  // ---------- côté propriétaire : seul lui a le droit de lire les demandes ----------
  function ecouterDemandes() {
    const F = S.F;
    S.ecoutes.push(F.onSnapshot(F.collection(S.db, "demandes"), { includeMetadataChanges: true }, snap => {
      if (snap.metadata.fromCache && !S.admin) return;   // attendre la confirmation du serveur
      S.demandes = snap.docs.map(d => Object.assign({ id: d.id }, d.data()));
      const n = S.demandes.length;
      el("btn-demandes").textContent = "👥 Gestion des utilisateurs" + (n ? " (" + n + " en attente)" : "");
      el("pastille").textContent = n;       // demandes en attente, visibles sans ouvrir le volet
      el("pastille").hidden = !n;
      el("btn-demandes").hidden = false;
      if (!S.admin) {
        S.admin = true;
        S.ecoutes.push(F.onSnapshot(F.collection(S.db, "acces"), s => {
          S.acces = s.docs.map(d => Object.assign({ id: d.id }, d.data()));
        }, e => console.warn(e)));
      }
    }, () => {}));   // pas le propriétaire : rien à afficher
  }

  function ouvrirDemandes() {
    const f = ouvrirFenetre("Gestion des utilisateurs");
    const ligne = (p, boutons) => {
      const d = creer("div", "ligne-admin");
      d.appendChild(creer("div", "", (p.nom || "") + " — " + p.id));
      for (const b of boutons) d.appendChild(b);
      f.appendChild(d);
    };
    const faire = async action => {
      try { await action(); ouvrirDemandes(); } catch (e) { alert("Erreur : " + (e.code || "inconnue")); }
    };
    f.appendChild(creer("h2", "", "En attente"));
    if (!S.demandes.length) f.appendChild(creer("p", "info", "Aucune demande."));
    for (const d of S.demandes) {
      ligne(d, [
        bouton("Autoriser", () => faire(async () => {
          await S.F.setDoc(S.F.doc(S.db, "acces", d.id), { email: d.id, nom: d.nom || "" });
          await S.F.deleteDoc(S.F.doc(S.db, "demandes", d.id));
        })),
        bouton("Refuser", () => faire(() => S.F.deleteDoc(S.F.doc(S.db, "demandes", d.id))), "secondaire")
      ]);
    }
    f.appendChild(creer("h2", "", "Accès accordés"));
    if (!S.acces.length) f.appendChild(creer("p", "info", "Personne d'autre pour l'instant."));
    for (const a of S.acces) {
      ligne(a, [bouton("Retirer", () => {
        if (!confirm("Retirer l'accès de " + a.id + " ?")) return;
        faire(async () => {
          // on masque d'abord ses notes aux autres, puis on retire l'accès
          const u = await S.F.getDoc(S.F.doc(S.db, "uids", a.id));
          if (u.exists()) await S.F.deleteDoc(S.F.doc(S.db, "membres", u.data().uid));
          await S.F.deleteDoc(S.F.doc(S.db, "acces", a.id));
        });
      }, "danger")]);
    }
    const z = creer("div", "boutons");
    z.appendChild(bouton("Fermer", fermerFenetre, "secondaire"));
    f.appendChild(z);
  }

  // ---------- connexion ----------
  function texteErreur(e) {
    const textes = {
      "auth/invalid-credential": "E-mail ou mot de passe incorrect.",
      "auth/email-already-in-use": "Un compte existe déjà : touche « Se connecter ».",
      "auth/weak-password": "Mot de passe trop court (6 caractères minimum).",
      "auth/invalid-email": "Adresse e-mail non valide.",
      "auth/network-request-failed": "Pas de connexion Internet.",
      "auth/too-many-requests": "Trop d'essais : patiente quelques minutes."
    };
    return textes[e.code] || "Erreur : " + (e.code || e.message);
  }
  async function essayer(action, succes) {
    message("…", true);
    try { await action(); message(succes || "", true); }
    catch (e) { message(texteErreur(e)); }
  }
  const saisie = () => [el("email").value.trim().toLowerCase(), el("mdp").value];

  function utilisateurChange(user) {
    arreterAttente();
    arreter();
    S.user = user;
    el("btn-deconnexion").hidden = !user;
    if (!user) { statut(""); ecran("connexion"); }
    else if (!user.emailVerified) ecran("verif");
    else { ecran(null); statut("⏳ Chargement de tes notes…"); demarrer(); }
  }

  // À la déconnexion, on efface la copie de l'appareil (utile s'il est partagé)
  async function deconnecter() {
    enregistrerResume();
    const envoye = await Promise.race([
      S.F.waitForPendingWrites(S.db).then(() => true),
      new Promise(r => setTimeout(() => r(false), 4000))
    ]);
    if (!envoye) { alert("Des modifications ne sont pas encore envoyées : reconnecte-toi à Internet avant de te déconnecter."); return; }
    arreterAttente();
    quitterObservation();
    for (const u of S.ecoutes) u();
    S.ecoutes = [];
    await S.Au.signOut(S.auth);
    try { await S.F.terminate(S.db); await S.F.clearIndexedDbPersistence(S.db); } catch (e) { console.warn(e); }
    location.hash = "";
    location.reload();
  }

  async function init() {
    ecran("chargement");
    try {
      const [A, Au, F] = await Promise.all(["app", "auth", "firestore"].map(n => import(BASE_SDK + "firebase-" + n + ".js")));
      const app = A.initializeApp(window.FIREBASE_CONFIG);
      S.Au = Au; S.F = F;
      S.auth = Au.getAuth(app);
      S.auth.languageCode = "fr";
      try { S.db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); }
      catch (e) { S.db = F.getFirestore(app); }
      message("");
      Au.onAuthStateChanged(S.auth, utilisateurChange);
    } catch (e) {
      console.warn(e);
      message("Connexion impossible pour l'instant : vérifie ton réseau puis rouvre l'appli.");
      window.addEventListener("online", () => location.reload(), { once: true });
    }
  }

  el("connecter").onclick = () => { if (S.auth) essayer(() => S.Au.signInWithEmailAndPassword(S.auth, ...saisie())); };
  el("creer").onclick = () => {
    const prenom = el("prenom").value.trim();
    if (!prenom) { message("Indique le prénom sous lequel tu veux apparaître."); return; }
    if (S.auth) essayer(async () => {
      const c = await S.Au.createUserWithEmailAndPassword(S.auth, ...saisie());
      await S.Au.updateProfile(c.user, { displayName: prenom });
      await S.Au.sendEmailVerification(c.user);
    });
  };
  el("oublie").onclick = () => {
    if (S.auth) essayer(() => S.Au.sendPasswordResetEmail(S.auth, saisie()[0]), "Si un compte existe, un e-mail vient d'être envoyé.");
  };
  el("verifie").onclick = () => essayer(async () => {
    await S.user.reload();
    await S.user.getIdToken(true);
    if (!S.auth.currentUser.emailVerified) throw { code: "adresse pas encore vérifiée" };
    utilisateurChange(S.auth.currentUser);
  });
  el("renvoyer").onclick = () => essayer(() => S.Au.sendEmailVerification(S.user), "E-mail renvoyé.");
  el("demander").onclick = envoyerDemande;
  for (const b of document.querySelectorAll(".autre-compte")) b.onclick = () => S.Au.signOut(S.auth);
  el("btn-demandes").onclick = ouvrirDemandes;
  el("btn-deconnexion").onclick = deconnecter;
  el("btn-autres").onclick = ouvrirMembres;

  init();
})();
