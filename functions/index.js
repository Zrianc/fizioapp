// Cloud Function: brisanje računa za prijavu (Firebase Authentication).
// Iz preglednika se tuđi račun ne može obrisati, pa to radi ova funkcija na serveru,
// nakon što provjeri da pozivatelj na to ima pravo.
const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore } = require("firebase-admin/firestore");

initializeApp();

exports.obrisiKorisnika = onCall({ region: "europe-west1" }, async (request) => {
  const pozivatelj = request.auth?.uid;
  if (!pozivatelj) {
    throw new HttpsError("unauthenticated", "Niste prijavljeni.");
  }

  const { uid, uloga } = request.data || {};
  if (typeof uid !== "string" || !uid || !["fizioterapeut", "pacijent"].includes(uloga)) {
    throw new HttpsError("invalid-argument", "Neispravan zahtjev.");
  }

  const db = getFirestore();

  // Superadmina se nikad ne briše na ovaj način.
  if ((await db.doc(`superadmini/${uid}`).get()).exists) {
    throw new HttpsError("permission-denied", "Superadmina nije moguće obrisati.");
  }

  // Tko smije brisati: superadmin sve, fizioterapeut samo svoje pacijente.
  let dozvoljeno = (await db.doc(`superadmini/${pozivatelj}`).get()).exists;
  if (!dozvoljeno && uloga === "pacijent") {
    const pacijent = await db.doc(`pacijenti/${uid}`).get();
    dozvoljeno = pacijent.exists && pacijent.get("fizioterapeutId") === pozivatelj;
  }
  if (!dozvoljeno) {
    throw new HttpsError("permission-denied", "Nemate dozvolu za brisanje ovog korisnika.");
  }

  try {
    await getAuth().deleteUser(uid);
  } catch (e) {
    // Ako račun već ne postoji, nema se što brisati.
    if (e.code !== "auth/user-not-found") {
      throw new HttpsError("internal", "Brisanje računa nije uspjelo: " + e.message);
    }
  }
  return { ok: true };
});
