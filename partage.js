// ===== Volet latéral et QR code de partage =====
"use strict";
(function () {
  const lien = window.ADRESSE_APPLI || location.origin + location.pathname.replace(/index\.html$/, "");

  function volet(ouvert) {
    el("volet").hidden = !ouvert;
    el("fond-volet").hidden = !ouvert;
  }
  el("btn-menu").onclick = () => volet(true);
  el("fond-volet").onclick = () => volet(false);
  el("fermer-volet").onclick = () => volet(false);
  // toute action choisie referme le volet
  el("volet").addEventListener("click", e => { if (e.target.closest("button")) volet(false); });
  window.addEventListener("hashchange", () => volet(false));

  function dessinerQR(canvas) {
    const m = window.matriceQR(lien), n = m.length, marge = 4, px = 12;
    canvas.width = canvas.height = (n + 2 * marge) * px;
    const c = canvas.getContext("2d");
    c.fillStyle = "#fff";
    c.fillRect(0, 0, canvas.width, canvas.height);
    c.fillStyle = "#000";
    m.forEach((ligne, y) => ligne.forEach((noir, x) => { if (noir) c.fillRect((x + marge) * px, (y + marge) * px, px, px); }));
  }

  function telecharger(canvas) {
    const a = document.createElement("a");
    a.href = canvas.toDataURL("image/png");
    a.download = "qr-notes-politiques.png";
    a.click();
  }

  // sur téléphone : menu de partage avec l'image ; sinon : téléchargement
  function envoyer(canvas) {
    canvas.toBlob(blob => {
      const fichier = new File([blob], "qr-notes-politiques.png", { type: "image/png" });
      if (navigator.canShare && navigator.canShare({ files: [fichier] }))
        navigator.share({ files: [fichier], title: "Mes notes politiques", text: lien }).catch(() => {});
      else telecharger(canvas);
    });
  }

  el("btn-qr").onclick = () => {
    const f = ouvrirFenetre("Inviter quelqu'un");
    f.appendChild(creer("p", "", "À scanner avec l'appareil photo du téléphone. La personne crée ensuite son compte, et son accès doit être validé."));
    const canvas = creer("canvas");
    canvas.id = "qr";
    canvas.setAttribute("aria-label", "QR code vers l'application");
    f.appendChild(canvas);
    dessinerQR(canvas);
    f.appendChild(creer("p", "info", lien));
    f.appendChild(creer("p", "info", "Installer : sur iPhone (Safari), Partager puis « Sur l'écran d'accueil » ; sur Android (Chrome), menu ⋮ puis « Installer l'application » ou « Ajouter à l'écran d'accueil »."));
    const z = creer("div", "boutons");
    z.appendChild(bouton("📤 Envoyer l'image", () => envoyer(canvas)));
    z.appendChild(bouton("⬇️ Télécharger", () => telecharger(canvas)));
    const copier = bouton("📋 Copier le lien", async () => {
      try { await navigator.clipboard.writeText(lien); copier.textContent = "Lien copié ✔"; }
      catch (e) { prompt("Copie ce lien :", lien); }
    });
    z.appendChild(copier);
    z.appendChild(bouton("Fermer", fermerFenetre, "secondaire"));
    f.appendChild(z);
  };
})();
