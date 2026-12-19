// ===== Mes notes politiques : affichage et actions =====
"use strict";

// Les données : des tuiles (thèmes) et des sujets (sous-tuiles), rangés par identifiant.
const donnees = { tuiles: {}, sujets: {} };
const FAMILLES = ["Économie", "Environnement", "Société", "International", "Institutions"];
const EMOJIS = ["💶", "🏭", "🌱", "⚡", "🏥", "🎓", "🏠", "🚆", "⚖️", "🛡️", "🌍", "🇫🇷", "🇪🇺", "🏛️", "👥", "🌾", "💧", "💼", "📊", "🗳️"];
const el = id => document.getElementById(id);
const nouvelId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

// ---------- enregistrement ----------
// En ligne, synchro.js remplace « stockage ». Sinon : mode essai, tout reste sur l'appareil.
const CLE_ESSAI = "politique:essai";
function sauverEssai() {
  try { localStorage.setItem(CLE_ESSAI, JSON.stringify(donnees)); }
  catch (e) { alert("Impossible d'enregistrer sur cet appareil."); }
}
let stockage = {
  ecrire(type, id, champs) { donnees[type][id] = Object.assign({}, donnees[type][id], champs); sauverEssai(); },
  effacer(type, id) { delete donnees[type][id]; sauverEssai(); }
};
function enregistrer(type, id, champs) { if (observe) return; stockage.ecrire(type, id, champs); afficher(); }

// ---------- mode observateur ----------
// Quand on regarde les notes de quelqu'un, on affiche SES données, sans aucune modification possible.
let observe = null;   // { prenom, donnees: { tuiles, sujets } }
const vue = () => observe ? observe.donnees : donnees;

function changerObservation(nouveau) {
  enregistrerResume();
  fermerFenetre();
  oublierAnnulation();
  observe = nouveau;
  sujetOuvert = null;
  el("recherche").value = "";
  document.body.classList.toggle("observation", !!nouveau);
  el("bandeau-observation").hidden = !nouveau;
  el("texte-observation").textContent = nouveau ? "👀 Notes de " + nouveau.prenom + " (lecture seule)" : "";
  el("titre-accueil").textContent = nouveau ? "🗳️ Notes de " + nouveau.prenom : "🗳️ Mes notes politiques";
  editeurResume.lectureSeule(!!nouveau);
  editeurResume.zone.dataset.placeholder = nouveau ? "Pas de résumé." : "Ta synthèse sur ce sujet…";
  history.replaceState(null, "", location.pathname + location.search);
  route = "";
  afficher();
  window.scrollTo(0, 0);
}

// ---------- petits outils d'affichage ----------
function creer(balise, classe, texte) {
  const e = document.createElement(balise);
  if (classe) e.className = classe;
  if (texte !== undefined) e.textContent = texte;
  return e;
}
function bouton(texte, action, classe) {
  const b = creer("button", classe, texte);
  b.type = "button";
  b.onclick = action;
  return b;
}
const parOrdre = (a, b) => (a[1].ordre || 0) - (b[1].ordre || 0);

// ---------- fenêtres ----------
let voile = null;
function fermerFenetre() { if (voile) { voile.remove(); voile = null; } }
function ouvrirFenetre(titre) {
  fermerFenetre();
  voile = creer("div", "voile");
  const f = creer("div", "fenetre");
  f.appendChild(creer("h3", "", titre));
  voile.appendChild(f);
  let depuisLeFond = false;   // évite de fermer au relâchement d'un appui long
  voile.onpointerdown = e => { depuisLeFond = e.target === voile; };
  voile.onclick = e => { if (e.target === voile && depuisLeFond) fermerFenetre(); };
  document.body.appendChild(voile);
  return f;
}

// champs : [{ cle, libelle, valeur, long, emoji, suggestions }]
function formulaire(titre, champs, valider) {
  const f = ouvrirFenetre(titre);
  const saisies = {};
  for (const c of champs) {
    f.appendChild(creer("label", "", c.libelle));
    if (c.riche) {
      const ed = creerEditeur({ valeur: c.valeur, hauteurMin: 110 });
      f.appendChild(ed.racine);
      saisies[c.cle] = { get value() { return ed.lire(); } };
      continue;
    }
    const i = creer(c.long ? "textarea" : "input");
    i.value = c.valeur || "";
    saisies[c.cle] = i;
    f.appendChild(i);
    if (c.emoji) {
      const g = creer("div", "emojis");
      for (const x of EMOJIS) g.appendChild(bouton(x, () => { i.value = x; }));
      f.appendChild(g);
    }
    if (c.suggestions) {
      const l = creer("datalist");
      l.id = "liste-" + c.cle;
      for (const s of c.suggestions) { const o = creer("option"); o.value = s; l.appendChild(o); }
      i.setAttribute("list", l.id);
      f.appendChild(l);
    }
  }
  const z = creer("div", "boutons");
  z.appendChild(bouton("Annuler", fermerFenetre, "secondaire"));
  z.appendChild(bouton("Enregistrer", () => {
    const v = {};
    for (const k in saisies) v[k] = saisies[k].value.trim();
    if (valider(v) !== false) fermerFenetre();
  }));
  f.appendChild(z);
}

function confirmer(texte, libelle, action) {
  const f = ouvrirFenetre("Confirmation");
  f.appendChild(creer("p", "", texte));
  const z = creer("div", "boutons");
  z.appendChild(bouton("Annuler", fermerFenetre, "secondaire"));
  z.appendChild(bouton(libelle, () => { fermerFenetre(); action(); }, "danger"));
  f.appendChild(z);
}

// ---------- suppression avec annulation ----------
let dernierSupprime = null;
function proposerAnnulation(texte, retablir) {
  dernierSupprime = retablir;
  el("annulation-texte").textContent = texte;
  el("annulation").hidden = false;
}
function oublierAnnulation() { dernierSupprime = null; el("annulation").hidden = true; }

// ---------- appui long ----------
function appuiLong(element, court, long) {
  let minuteur = null, declenche = false, x = 0, y = 0;
  const stop = () => { clearTimeout(minuteur); minuteur = null; };
  const lancer = () => { stop(); if (!declenche) { declenche = true; long(); } };
  element.addEventListener("pointerdown", e => {
    declenche = false; x = e.clientX; y = e.clientY; stop();
    if (e.button === 0) minuteur = setTimeout(lancer, 550);
  });
  element.addEventListener("pointermove", e => { if (Math.hypot(e.clientX - x, e.clientY - y) > 12) stop(); });
  for (const t of ["pointerup", "pointercancel", "pointerleave"]) element.addEventListener(t, stop);
  element.addEventListener("contextmenu", e => { e.preventDefault(); lancer(); });
  element.addEventListener("click", () => { if (!declenche) court(); declenche = false; });
}

function tuileBouton(emoji, titre) {
  const b = creer("button", "tuile");
  b.type = "button";
  b.appendChild(creer("span", "emoji", emoji || "📌"));
  b.appendChild(creer("span", "", titre));
  return b;
}

function menuTuile(titre, modifier, supprimer) {
  const f = ouvrirFenetre(titre);
  const z = creer("div", "boutons");
  z.appendChild(bouton("✏️ Modifier", modifier));
  z.appendChild(bouton("🗑️ Supprimer", supprimer, "danger"));
  z.appendChild(bouton("Fermer", fermerFenetre, "secondaire"));
  f.appendChild(z);
}

// ---------- tuiles (thèmes) ----------
function editerTuile(id) {
  const t = donnees.tuiles[id] || {};
  const familles = [...new Set([...Object.values(donnees.tuiles).map(x => x.famille).filter(Boolean), ...FAMILLES])];
  formulaire(id ? "Modifier la tuile" : "Nouvelle tuile", [
    { cle: "emoji", libelle: "Emoji (clavier ou liste)", valeur: t.emoji, emoji: true },
    { cle: "titre", libelle: "Titre", valeur: t.titre },
    { cle: "famille", libelle: "Grande famille (choisir ou écrire)", valeur: t.famille, suggestions: familles }
  ], v => {
    if (!v.titre) { alert("Il faut un titre."); return false; }
    enregistrer("tuiles", id || nouvelId(), Object.assign(v, id ? {} : { ordre: Date.now() }));
  });
}

function supprimerTuile(id) {
  const t = donnees.tuiles[id];
  const enfants = Object.entries(donnees.sujets).filter(([, s]) => s.tuile === id);
  confirmer("Supprimer « " + t.titre + " »" + (enfants.length ? " et ses " + enfants.length + " sous-tuile(s), avec leurs notes" : "") + " ?", "Supprimer", () => {
    const copieT = Object.assign({}, t);
    for (const [sid] of enfants) stockage.effacer("sujets", sid);
    stockage.effacer("tuiles", id);
    proposerAnnulation("Tuile supprimée", () => {
      stockage.ecrire("tuiles", id, copieT);
      for (const [sid, s] of enfants) stockage.ecrire("sujets", sid, s);
    });
    afficher();
  });
}

// ---------- recherche dans les titres ----------
const simplifier = t => (t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

function afficherRecherche() {
  const mots = simplifier(el("recherche").value).split(/\s+/).filter(Boolean);
  const zone = el("resultats");
  zone.textContent = "";
  zone.hidden = !mots.length;
  el("familles").hidden = !!mots.length;
  if (!mots.length) return;
  const correspond = x => mots.every(m => simplifier(x.titre).includes(m));
  const ajouter = (x, detail, chemin) => {
    const b = bouton((x.emoji || "📌") + " " + x.titre, () => aller(chemin), "resultat");
    b.appendChild(creer("small", "", detail));
    zone.appendChild(b);
  };
  const { tuiles, sujets } = vue();
  for (const [id, t] of Object.entries(tuiles).sort(parOrdre))
    if (correspond(t)) ajouter(t, "Tuile — " + (t.famille || "Sans famille"), "#/t/" + id);
  for (const [id, s] of Object.entries(sujets).sort(parOrdre))
    if (tuiles[s.tuile] && correspond(s)) ajouter(s, "Sous-tuile de « " + tuiles[s.tuile].titre + " »", "#/s/" + id + "/resume");
  if (!zone.childElementCount) zone.appendChild(creer("p", "info", "Aucun titre trouvé."));
}

const TEINTES = [215, 130, 35, 340, 270, 180, 55, 10];

function afficherAccueil() {
  const zone = el("familles");
  zone.textContent = "";
  const groupes = new Map();
  for (const [id, t] of Object.entries(vue().tuiles).sort(parOrdre)) {
    const f = t.famille || "Sans famille";
    if (!groupes.has(f)) groupes.set(f, []);
    groupes.get(f).push([id, t]);
  }
  const noms = [...groupes.keys()].sort((a, b) => (a === "Sans famille") - (b === "Sans famille") || a.localeCompare(b, "fr"));
  noms.forEach((nom, i) => {
    const bulle = creer("section", "bulle");
    const teinte = TEINTES[i % TEINTES.length];
    bulle.style.background = "hsl(" + teinte + " 75% 93%)";
    bulle.style.borderColor = "hsl(" + teinte + " 55% 70%)";
    bulle.appendChild(creer("h2", "", nom));
    const g = creer("div", "tuiles");
    for (const [id, t] of groupes.get(nom)) {
      const b = tuileBouton(t.emoji, t.titre);
      if (observe) b.onclick = () => aller("#/t/" + id);
      else appuiLong(b, () => aller("#/t/" + id), () => menuTuile(t.titre, () => editerTuile(id), () => supprimerTuile(id)));
      g.appendChild(b);
    }
    bulle.appendChild(g);
    zone.appendChild(bulle);
  });
  if (!noms.length) zone.appendChild(creer("p", "info", observe ? "Aucune tuile pour l'instant." : "Aucune tuile pour l'instant : crée ton premier thème."));
  if (!observe) {
    const plus = creer("div", "ajout-tuile");
    plus.appendChild(bouton("➕ Ajouter une tuile", () => editerTuile(null)));
    zone.appendChild(plus);
  }
  afficherRecherche();
}

// ---------- sous-tuiles (sujets) ----------
function editerSujet(id, tuile) {
  const s = donnees.sujets[id] || {};
  formulaire(id ? "Modifier la sous-tuile" : "Nouvelle sous-tuile", [
    { cle: "emoji", libelle: "Emoji (clavier ou liste)", valeur: s.emoji, emoji: true },
    { cle: "titre", libelle: "Titre", valeur: s.titre }
  ], v => {
    if (!v.titre) { alert("Il faut un titre."); return false; }
    enregistrer("sujets", id || nouvelId(), Object.assign(v, id ? {} : { tuile: tuile, resume: "", questions: [], sources: [], ordre: Date.now() }));
  });
}

function supprimerSujet(id) {
  const s = donnees.sujets[id];
  confirmer("Supprimer « " + s.titre + " » et toutes ses notes ?", "Supprimer", () => {
    const copieS = Object.assign({}, s);
    stockage.effacer("sujets", id);
    proposerAnnulation("Sous-tuile supprimée", () => stockage.ecrire("sujets", id, copieS));
    afficher();
  });
}

function afficherTuile(id) {
  const t = vue().tuiles[id];
  el("titre-tuile").textContent = (t.emoji || "📌") + " " + t.titre;
  const g = el("sous-tuiles");
  g.textContent = "";
  for (const [sid, s] of Object.entries(vue().sujets).filter(([, s]) => s.tuile === id).sort(parOrdre)) {
    const b = tuileBouton(s.emoji, s.titre);
    if (observe) b.onclick = () => aller("#/s/" + sid + "/resume");
    else appuiLong(b, () => aller("#/s/" + sid + "/resume"), () => menuTuile(s.titre, () => editerSujet(sid, id), () => supprimerSujet(sid)));
    g.appendChild(b);
  }
  const plus = tuileBouton("➕", "Ajouter une sous-tuile");
  plus.classList.add("ajout");
  plus.onclick = () => editerSujet(null, id);
  if (!observe) g.appendChild(plus);
}

// ---------- les trois volets ----------
let sujetOuvert = null;
let brouillon = null;      // résumé tapé mais pas encore enregistré
let minuteurResume = null;

function enregistrerResume() {
  clearTimeout(minuteurResume);
  if (!brouillon) return;
  const { id, texte } = brouillon;
  brouillon = null;
  if (!donnees.sujets[id]) return;   // le brouillon concerne toujours mes propres notes
  stockage.ecrire("sujets", id, { resume: texte });
  el("etat-resume").textContent = "Enregistré ✔";
}

// questions et sources fonctionnent de la même façon : une liste d'éléments dans le sujet
const REMARQUE = {
  nom: "remarque",
  champs: x => [{ cle: "q", libelle: "Remarque", valeur: x.q, riche: true }],
  obligatoire: v => v.q
};
const modele = (type, element) => element && element.genre === "remarque" ? REMARQUE : LISTES[type];

const LISTES = {
  questions: {
    nom: "question",
    champs: q => [
      { cle: "q", libelle: "Question", valeur: q.q, riche: true },
      { cle: "r", libelle: "Réponse ou éléments de réponse (facultatif)", valeur: q.r, riche: true }
    ],
    obligatoire: v => v.q
  },
  sources: {
    nom: "source",
    champs: s => [
      { cle: "titre", libelle: "Titre", valeur: s.titre },
      { cle: "lien", libelle: "Lien (facultatif)", valeur: s.lien },
      { cle: "note", libelle: "Ce qu'il faut en retenir (facultatif)", valeur: s.note, riche: true }
    ],
    obligatoire: v => v.titre || v.lien
  }
};

function modifierListe(sid, type, transformer) {
  const s = donnees.sujets[sid];
  if (!s) return;
  enregistrer("sujets", sid, { [type]: transformer((s[type] || []).slice()) });
}

function editerElement(sid, type, element, genre) {
  if (element) genre = element.genre;
  const L = modele(type, { genre });
  formulaire((element ? "Modifier la " : "Nouvelle ") + L.nom, L.champs(element || {}), v => {
    if (genre) v.genre = genre;
    if (!L.obligatoire(v)) { alert("Il manque le texte."); return false; }
    modifierListe(sid, type, liste => {
      if (!element) return [...liste, Object.assign({ id: nouvelId() }, v)];
      return liste.map(x => x.id === element.id ? Object.assign({ id: x.id }, v) : x);
    });
  });
}

// seuls les liens web deviennent cliquables
function adresseWeb(lien) {
  if (!lien) return null;
  const a = /^[a-z][a-z0-9+.-]*:/i.test(lien) ? lien : "https://" + lien;
  return /^https?:\/\//i.test(a) ? a : null;
}

// ---------- réordonner en faisant glisser ----------
let enGlisse = false;
function rendreDeplacable(carte, poignee, zone, fin) {
  poignee.addEventListener("pointerdown", e => {
    if (observe || enGlisse || e.button !== 0) return;
    e.preventDefault();
    enGlisse = true;
    carte.classList.add("glisse");
    let y = e.clientY;
    // on déplace les VOISINES autour de la carte tenue : elle ne quitte jamais la page
    const placer = () => {
      let p;
      while ((p = carte.previousElementSibling) && y < p.getBoundingClientRect().top + p.offsetHeight / 2) zone.insertBefore(p, carte.nextSibling);
      let n;
      while ((n = carte.nextElementSibling) && y > n.getBoundingClientRect().top + n.offsetHeight / 2) zone.insertBefore(n, carte);
    };
    // défile tout seul près du haut ou du bas de l'écran
    const defile = setInterval(() => {
      const pas = y < 70 ? -12 : y > window.innerHeight - 70 ? 12 : 0;
      if (pas) { window.scrollBy(0, pas); placer(); }
    }, 30);
    const bouger = ev => { if (ev.pointerId === e.pointerId) { y = ev.clientY; placer(); } };
    const lacher = ev => {
      if (ev.pointerId !== undefined && ev.pointerId !== e.pointerId) return;
      clearInterval(defile);
      window.removeEventListener("pointermove", bouger);
      for (const t of ["pointerup", "pointercancel", "hashchange"]) window.removeEventListener(t, lacher);
      carte.classList.remove("glisse");
      enGlisse = false;
      fin([...zone.querySelectorAll(".carte")].map(c => c.dataset.id));
    };
    window.addEventListener("pointermove", bouger);
    for (const t of ["pointerup", "pointercancel", "hashchange"]) window.addEventListener(t, lacher);
  });
}

function afficherListe(sid, type) {
  if (enGlisse && type === "questions") return;   // ne pas redessiner pendant qu'on fait glisser
  const zone = el("liste-" + type);
  zone.textContent = "";
  const liste = vue().sujets[sid][type] || [];
  for (const x of liste) {
    const remarque = x.genre === "remarque";
    const c = creer("div", remarque ? "carte remarque" : "carte");
    c.dataset.id = x.id;
    if (type === "questions" && !observe && liste.length > 1) {
      const poignee = creer("span", "poignee", "≡");
      poignee.title = "Faire glisser pour réordonner";
      c.appendChild(poignee);
      rendreDeplacable(c, poignee, zone, ordre => {
        if (!donnees.sujets[sid]) return;
        // un élément arrivé entre-temps (autre appareil) reste à la fin
        const rang = y => { const i = ordre.indexOf(y.id); return i < 0 ? ordre.length : i; };
        modifierListe(sid, type, l => l.sort((p, q) => rang(p) - rang(q)));
      });
    }
    if (remarque) c.appendChild(creer("div", "genre", "💬 Remarque"));
    const titreDiv = creer("div", "titre");
    if (type === "questions") afficherRiche(titreDiv, x.q); else titreDiv.textContent = x.titre || x.lien;
    c.appendChild(titreDiv);
    if (type === "sources" && x.lien) {
      const url = adresseWeb(x.lien);
      const a = creer(url ? "a" : "span", "", x.lien);
      if (url) { a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; }
      c.appendChild(a);
    }
    const texte = type === "questions" ? x.r : x.note;
    if (texte) { const d = creer("div", "texte"); afficherRiche(d, texte); c.appendChild(d); }
    const z = creer("div", "actions");
    z.appendChild(bouton("Modifier", () => editerElement(sid, type, x)));
    z.appendChild(bouton("Supprimer", () => confirmer("Supprimer cette " + modele(type, x).nom + " ?", "Supprimer",
      () => modifierListe(sid, type, l => l.filter(y => y.id !== x.id))), "secondaire"));
    c.appendChild(z);
    zone.appendChild(c);
  }
  if (!liste.length) zone.appendChild(creer("p", "info", "Rien pour l'instant."));
}

function afficherSujet(id, onglet) {
  const s = vue().sujets[id];
  el("titre-sujet").textContent = (s.emoji || "📌") + " " + s.titre;
  const zone = editeurResume.zone;
  if (sujetOuvert !== id) { sujetOuvert = id; editeurResume.ecrire(s.resume || ""); el("etat-resume").textContent = ""; }
  else if (!brouillon && document.activeElement !== zone) editeurResume.ecrire(s.resume || "");
  for (const b of document.querySelectorAll(".onglets button")) b.classList.toggle("actif", b.dataset.onglet === onglet);
  for (const v of ["resume", "questions", "sources"]) el("volet-" + v).hidden = v !== onglet;
  afficherListe(id, "questions");
  afficherListe(id, "sources");
}

// ---------- navigation (le bouton « retour » du téléphone fonctionne) ----------
let route = location.hash;
function aller(h) { location.hash = h; }

function afficher() {
  const [, type, id, onglet] = route.split("/");
  let page = "accueil";
  if (type === "t" && vue().tuiles[id]) page = "tuile";
  if (type === "s" && vue().sujets[id]) page = "sujet";
  for (const p of ["accueil", "tuile", "sujet"]) el("page-" + p).hidden = p !== page;
  if (page !== "sujet") sujetOuvert = null;
  if (page === "accueil") afficherAccueil();
  else if (page === "tuile") afficherTuile(id);
  else afficherSujet(id, onglet || "resume");
}

window.addEventListener("hashchange", () => {
  enregistrerResume();
  fermerFenetre();
  route = location.hash;
  afficher();
  window.scrollTo(0, 0);
});

// ---------- export / import ----------
function exporter() {
  enregistrerResume();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(donnees, null, 2)], { type: "application/json" }));
  a.download = "notes-politiques-" + new Date().toISOString().slice(0, 10) + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function importer(fichier) {
  const lecteur = new FileReader();
  lecteur.onload = () => {
    let d;
    try { d = JSON.parse(lecteur.result); } catch (e) { d = null; }
    const objet = o => o && typeof o === "object" && !Array.isArray(o);
    if (!d || !objet(d.tuiles) || !objet(d.sujets)) { alert("Ce fichier n'est pas une sauvegarde de l'appli."); return; }
    confirmer("Importer cette sauvegarde ? Les tuiles identiques seront remplacées, les autres conservées.", "Importer", () => {
      for (const type of ["tuiles", "sujets"])
        for (const [id, o] of Object.entries(d[type]))
          if (/^[a-z0-9]+$/i.test(id) && objet(o) && typeof o.titre === "string") stockage.ecrire(type, id, o);
      afficher();
    });
  };
  lecteur.readAsText(fichier);
}

// ---------- branchements ----------
const editeurResume = creerEditeur({ id: "texte-resume", placeholder: "Ta synthèse sur ce sujet…" });
el("resume-riche").appendChild(editeurResume.racine);
el("retour-accueil").onclick = () => aller("");
el("retour-tuile").onclick = () => { const s = vue().sujets[sujetOuvert]; aller(s ? "#/t/" + s.tuile : ""); };
for (const b of document.querySelectorAll(".onglets button")) {
  // changer d'onglet ne s'ajoute pas à l'historique
  b.onclick = () => { location.replace("#/s/" + sujetOuvert + "/" + b.dataset.onglet); };
}
el("texte-resume").addEventListener("input", e => {
  if (observe) return;
  brouillon = { id: sujetOuvert, texte: editeurResume.lire() };
  el("etat-resume").textContent = "…";
  clearTimeout(minuteurResume);
  minuteurResume = setTimeout(enregistrerResume, 700);
});
el("texte-resume").addEventListener("blur", enregistrerResume);
window.addEventListener("pagehide", enregistrerResume);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") enregistrerResume(); });
el("ajout-question").onclick = () => editerElement(sujetOuvert, "questions", null);
el("ajout-remarque").onclick = () => editerElement(sujetOuvert, "questions", null, "remarque");
el("recherche").addEventListener("input", afficherRecherche);
el("btn-quitter-observation").onclick = () => changerObservation(null);
// remplacé par synchro.js en ligne
el("btn-autres").onclick = () => alert("Disponible une fois l'appli en ligne et connectée.");
el("ajout-source").onclick = () => editerElement(sujetOuvert, "sources", null);
el("btn-annuler").onclick = () => { if (dernierSupprime) dernierSupprime(); oublierAnnulation(); afficher(); };
el("btn-fermer-annulation").onclick = oublierAnnulation;
el("btn-exporter").onclick = exporter;
el("btn-importer").onclick = () => el("fichier").click();
el("fichier").onchange = e => { if (e.target.files[0]) importer(e.target.files[0]); e.target.value = ""; };

if (!window.FIREBASE_CONFIG) {
  try { Object.assign(donnees, JSON.parse(localStorage.getItem(CLE_ESSAI) || "{}")); } catch (e) {}
  el("statut").textContent = "🧪 Mode essai : notes enregistrées sur cet appareil seulement";
}
afficher();

if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
