// ===== Mode d'emploi : affiché à la première connexion, modifiable par l'administrateur =====
"use strict";

// Texte de départ. Une ligne vide sépare les paragraphes ; la 1re ligne de chacun est en gras.
const MODE_EMPLOI_DEFAUT = `🗳️ Mode d'emploi (promis, c'est plus court qu'un programme électoral)

🧱 Construis ton espace
Crée une tuile par thème (avec son emoji, c'est obligatoire pour le style… enfin presque), range-la dans une grande famille, puis ajoute tes sous-tuiles par sujet.

👆 Une erreur ?
Reste appuyé sur une tuile ou une sous-tuile pour la modifier ou la supprimer.

📝 Résumé
Ta synthèse sur le sujet. Elle s'enregistre toute seule.

❓ Questions et remarques
Note ce qui te chiffonne ou ce qui t'inspire. Les remarques s'affichent en jaune, et la poignée ≡ permet de tout réordonner.

📚 Sources et articles
Tu as trouvé un bon article ? Ajoute-le ici ! Ce sera plus simple pour tout le monde que de le chercher au fin fond d'une conversation de groupe. 🕵️

🔍 Tu ne retrouves plus un sujet ?
La barre de recherche de l'accueil est là pour ça.

👀 Les autres
Va voir les notes des autres membres, en lecture seule. Ils peuvent aussi lire les tiennes !

☰ Le menu
Invite quelqu'un avec le QR code, ou exporte tes notes pour les sauvegarder.`;

// En ligne, synchro.js remplace « emploi ». Ici : mode essai.
let emploi = {
  texte: () => MODE_EMPLOI_DEFAUT,
  admin: () => false,
  marquerLu() { try { localStorage.setItem("politique:guide-lu", "1"); } catch (e) {} },
  enregistrer: async () => {}
};

let fenetreEmploi = null;
function fermerModeEmploi() { if (fenetreEmploi) { fenetreEmploi.remove(); fenetreEmploi = null; } }

// Fenêtre à part : elle ne ferme pas les autres (demande du prénom, par exemple).
function cadreEmploi() {
  fermerModeEmploi();
  fenetreEmploi = creer("div", "voile");
  const f = creer("div", "fenetre");
  fenetreEmploi.appendChild(f);
  document.body.appendChild(fenetreEmploi);
  return f;
}

function montrerModeEmploi() {
  const f = cadreEmploi();
  emploi.texte().split(/\n\s*\n/).forEach((bloc, i) => {
    const [titre, ...reste] = bloc.trim().split("\n");
    f.appendChild(creer(i ? "h4" : "h3", "", titre));
    if (reste.length) f.appendChild(creer("p", "paragraphe", reste.join("\n")));
  });
  const z = creer("div", "boutons");
  if (emploi.admin()) z.appendChild(bouton("✏️ Modifier le texte", modifierModeEmploi, "secondaire"));
  z.appendChild(bouton("C'est compris, au boulot ! 💪", () => { emploi.marquerLu(); fermerModeEmploi(); }));
  f.appendChild(z);
}

function modifierModeEmploi() {
  const f = cadreEmploi();
  f.appendChild(creer("h3", "", "Modifier le mode d'emploi"));
  f.appendChild(creer("p", "info", "Laisse une ligne vide entre les paragraphes. La première ligne de chacun sera le titre."));
  const zone = creer("textarea");
  zone.id = "texte-emploi";
  zone.value = emploi.texte();
  f.appendChild(zone);
  const z = creer("div", "boutons");
  z.appendChild(bouton("Annuler", montrerModeEmploi, "secondaire"));
  z.appendChild(bouton("Enregistrer", async () => {
    const texte = zone.value.trim();
    if (!texte) { alert("Le texte est vide."); return; }
    try { await emploi.enregistrer(texte); montrerModeEmploi(); }
    catch (e) {
      alert(e.code === "permission-denied"
        ? "Refusé : publie d'abord les nouvelles règles dans Firebase."
        : "Le texte n'a pas pu être enregistré. Vérifie ta connexion.");
    }
  }));
  f.appendChild(z);
}

el("btn-emploi").onclick = montrerModeEmploi;
if (!window.FIREBASE_CONFIG) {
  let lu = false;
  try { lu = !!localStorage.getItem("politique:guide-lu"); } catch (e) {}
  if (!lu) montrerModeEmploi();
}
