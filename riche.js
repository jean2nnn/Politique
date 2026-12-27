// ===== Texte enrichi : police, taille, gras, italique, souligné, couleur =====
// Le texte enrichi est stocké sous forme de HTML ASSAINI, précédé d'une marque.
// Les anciennes notes (texte brut) restent lisibles telles quelles.
"use strict";

const MARQUE = "<!--r-->";
const POLICES = ["Arial", "Verdana", "Trebuchet MS", "Georgia", "Times New Roman", "Courier New", "Comic Sans MS"];
const TAILLES = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40];
const COULEURS = ["#000000", "#7f7f7f", "#c00000", "#ff0000", "#ffc000", "#ffff00", "#92d050", "#00b050", "#00b0f0", "#0070c0", "#002060", "#7030a0"];
const COULEUR_DEFAUT = "#222222";

// ---------- assainissement : on reconstruit un DOM à partir d'une liste blanche ----------
const BALISES_OK = { b: "b", strong: "b", i: "i", em: "i", u: "u", s: "s", strike: "s", span: "span", font: "span", div: "div", p: "div", br: "br" };
const BALISES_IGNOREES = new Set(["script", "style", "head", "title", "iframe", "object", "embed", "template", "noscript", "svg", "math", "link", "meta"]);
const RE_COULEUR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s,.]+\)|(?!initial$|inherit$|unset$|revert$)[a-z]{3,20})$/i;

function styleSur(source, cible) {
  const st = source.style;
  if (!st) return;
  if (/^(bold|bolder|[6-9]00)$/.test(st.getPropertyValue("font-weight"))) cible.style.fontWeight = "bold";
  if (st.getPropertyValue("font-style") === "italic") cible.style.fontStyle = "italic";
  const deco = (st.getPropertyValue("text-decoration-line") || st.getPropertyValue("text-decoration")).toLowerCase();
  const lignes = ["underline", "line-through"].filter(l => deco.includes(l));
  if (lignes.length) cible.style.textDecoration = lignes.join(" ");
  const couleur = (st.getPropertyValue("color") || source.getAttribute("color") || "").trim();
  if (RE_COULEUR.test(couleur)) cible.style.color = couleur;
  const fond = st.getPropertyValue("background-color").trim();
  if (RE_COULEUR.test(fond)) cible.style.backgroundColor = fond;
  const famille = (st.getPropertyValue("font-family") || source.getAttribute("face") || "").toLowerCase();
  const police = POLICES.find(p => famille.includes(p.toLowerCase()));
  if (police) cible.style.fontFamily = '"' + police + '"';
  const taille = /^(\d{1,2})px$/.exec(st.getPropertyValue("font-size"));
  if (taille && +taille[1] >= 8 && +taille[1] <= 64) cible.style.fontSize = taille[0];
}

function assainirDans(source, dest, prof = 0) {
  for (const n of source.childNodes) {
    if (n.nodeType === 3) { dest.appendChild(document.createTextNode(n.nodeValue)); continue; }
    if (n.nodeType !== 1) continue;
    const t = n.tagName.toLowerCase();
    if (BALISES_IGNOREES.has(t)) continue;
    const nom = BALISES_OK[t];
    if (!nom || prof > 30) { assainirDans(n, dest, prof + 1); continue; }
    const e = document.createElement(nom);
    if (nom !== "br") { styleSur(n, e); assainirDans(n, e, prof + 1); }
    dest.appendChild(e);
  }
}

// texte enregistré -> morceau de page sûr (jamais d'innerHTML sur du contenu reçu)
function versFragment(stocke) {
  const f = document.createDocumentFragment();
  if (!stocke) return f;
  if (stocke.startsWith(MARQUE)) {
    const doc = new DOMParser().parseFromString(stocke.slice(MARQUE.length), "text/html");
    assainirDans(doc.body, f);
  } else {
    stocke.split("\n").forEach((ligne, i) => {
      if (i) f.appendChild(document.createElement("br"));
      f.appendChild(document.createTextNode(ligne));
    });
  }
  return f;
}

function afficherRiche(element, stocke) { element.replaceChildren(versFragment(stocke)); }

function serialiser(zone) {
  const c = document.createElement("div");
  assainirDans(zone, c);
  return c.textContent.trim() ? MARQUE + c.innerHTML : "";
}

// ---------- l'éditeur et sa barre d'outils ----------
function creerEditeur(opt = {}) {
  const racine = creer("div", "riche");
  const barre = creer("div", "barre-riche");
  const zone = creer("div", "editeur vide");
  zone.contentEditable = "true";
  zone.setAttribute("role", "textbox");
  zone.setAttribute("aria-multiline", "true");
  if (opt.id) zone.id = opt.id;
  if (opt.placeholder) zone.dataset.placeholder = opt.placeholder;
  if (opt.hauteurMin) zone.style.minHeight = opt.hauteurMin + "px";

  // les menus et boutons prennent le focus : on mémorise la sélection pour la rétablir
  let sel = null, tailleEnCours = null;
  const suivre = () => {
    if (!zone.isConnected) { document.removeEventListener("selectionchange", suivre); return; }
    const s = getSelection();
    if (s.rangeCount && zone.contains(s.anchorNode)) sel = s.getRangeAt(0).cloneRange();
  };
  document.addEventListener("selectionchange", suivre);

  const exec = (cmd, val) => {
    document.execCommand("styleWithCSS", false, cmd !== "fontSize");
    document.execCommand(cmd, false, val);
  };
  // la commande « taille » du navigateur ne connaît que 7 crans : on remplace par des pixels
  const convertirTailles = () => {
    if (!tailleEnCours) return;
    zone.querySelectorAll('font[size="7"], span[style*="xxx-large"]').forEach(n => {
      n.removeAttribute("size");
      n.style.fontSize = tailleEnCours + "px";
    });
  };
  const appliquer = action => {
    zone.focus({ preventScroll: true });
    if (sel) { const s = getSelection(); s.removeAllRanges(); s.addRange(sel); }
    action();
    const s = getSelection();
    if (s.rangeCount && zone.contains(s.anchorNode)) sel = s.getRangeAt(0).cloneRange();
    zone.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const bouton = (texte, titre, action, style) => {
    const b = creer("button", "", texte);
    b.type = "button";
    b.title = titre;
    b.setAttribute("aria-label", titre);
    Object.assign(b.style, style || {});
    for (const ev of ["mousedown", "pointerdown"]) b.addEventListener(ev, e => e.preventDefault());
    b.addEventListener("click", action);
    return b;
  };

  // listes déroulantes faites de boutons : un <select> natif ferait perdre la sélection sur téléphone
  const panneaux = [];
  const basculer = p => { for (const q of panneaux) q.hidden = q === p ? !q.hidden : true; };
  const menu = (libelle, valeurs, appliquerValeur) => {
    const liste = creer("div", "liste");
    liste.hidden = true;
    panneaux.push(liste);
    for (const v of valeurs) {
      const o = bouton(v.texte, v.texte, () => { liste.hidden = true; appliquerValeur(v.valeur); }, v.police ? { fontFamily: v.police } : null);
      liste.appendChild(o);
    }
    return { declencheur: bouton(libelle + " ▾", libelle, () => basculer(liste)), liste };
  };

  const mPolice = menu("Police", POLICES.map(p => ({ texte: p, valeur: p, police: p })), p => appliquer(() => exec("fontName", p)));
  const mTaille = menu("Taille", TAILLES.map(t => ({ texte: String(t), valeur: String(t) })), t => {
    const replie = !sel || sel.collapsed;
    appliquer(() => { exec("fontSize", "7"); tailleEnCours = +t; convertirTailles(); });
    if (!replie) tailleEnCours = null;   // sinon : valable pour le texte tapé ensuite
  });
  barre.appendChild(mPolice.declencheur);
  barre.appendChild(mTaille.declencheur);
  barre.appendChild(bouton("G", "Gras", () => appliquer(() => exec("bold")), { fontWeight: "bold" }));
  barre.appendChild(bouton("I", "Italique", () => appliquer(() => exec("italic")), { fontStyle: "italic" }));
  barre.appendChild(bouton("S", "Souligné", () => appliquer(() => exec("underline")), { textDecoration: "underline" }));

  const palette = creer("div", "palette");
  palette.hidden = true;
  let modePalette = null;
  panneaux.push(palette);
  const choisir = mode => {
    const ouvrir = palette.hidden || modePalette !== mode;
    modePalette = mode;
    for (const q of panneaux) q.hidden = q !== palette || !ouvrir;
  };
  barre.appendChild(bouton("A", "Couleur du texte", () => choisir("texte"), { color: "#c00000", fontWeight: "bold", borderBottom: "3px solid #c00000" }));
  barre.appendChild(bouton("🖍", "Surligner", () => choisir("fond")));
  const poser = couleur => {
    palette.hidden = true;
    appliquer(() => exec(modePalette === "fond" ? "hiliteColor" : "foreColor", couleur));
  };
  for (const c of COULEURS) {
    const s = bouton("", "Couleur " + c, () => poser(c), { background: c });
    palette.appendChild(s);
  }
  const auto = bouton("Aucune", "Couleur par défaut", () => poser(modePalette === "fond" ? "transparent" : COULEUR_DEFAUT));
  auto.className = "auto";
  palette.appendChild(auto);
  barre.appendChild(mPolice.liste);
  barre.appendChild(mTaille.liste);
  barre.appendChild(palette);

  const majVide = () => zone.classList.toggle("vide", !zone.textContent);
  zone.addEventListener("input", () => { convertirTailles(); majVide(); });
  zone.addEventListener("blur", () => { tailleEnCours = null; });
  // on ne colle que du texte : pas de mise en forme importée de Word ou d'une page web
  zone.addEventListener("paste", e => {
    e.preventDefault();
    const t = (e.clipboardData || window.clipboardData).getData("text/plain");
    document.execCommand("insertText", false, t);
  });
  zone.addEventListener("drop", e => e.preventDefault());

  racine.appendChild(barre);
  racine.appendChild(zone);

  const ecrire = stocke => { zone.replaceChildren(versFragment(stocke)); majVide(); };
  ecrire(opt.valeur || "");
  return {
    racine, zone, ecrire,
    lire: () => serialiser(zone),
    lectureSeule(oui) {
      zone.contentEditable = oui ? "false" : "true";
      barre.hidden = oui;
      for (const q of panneaux) q.hidden = true;
    }
  };
}
