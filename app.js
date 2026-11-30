// ===== FIZIOAPP - app.js (Multi-role) =====
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, createUserWithEmailAndPassword, updatePassword } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-functions.js";
import { getFirestore, collection, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, query, where } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAU-Uz2PLNVzwp701dWoaLHSujEuzIbTow",
  authDomain: "fizioterapeut-app.firebaseapp.com",
  projectId: "fizioterapeut-app",
  storageBucket: "fizioterapeut-app.firebasestorage.app",
  messagingSenderId: "224842686525",
  appId: "1:224842686525:web:0735eda9d92b9bd0238a54"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const obrisiKorisnikaFn = httpsCallable(getFunctions(app, 'europe-west1'), 'obrisiKorisnika');

// Briše račun za prijavu (Firebase Authentication) preko Cloud Functiona.
// Vraća true ako je obrisan, false ako funkcija nije dostupna (tada račun treba obrisati ručno u konzoli).
async function obrisiRacunZaPrijavu(uid, uloga) {
  try {
    await obrisiKorisnikaFn({ uid, uloga });
    return true;
  } catch (e) {
    console.error('Brisanje računa za prijavu nije uspjelo:', e);
    if (e.code === 'functions/permission-denied') throw { code: 'permission-denied', message: e.message };
    return false;
  }
}

// ===== EMAILJS (slanje emaila novim pacijentima) =====
// 1. Napravi besplatan račun na https://www.emailjs.com
// 2. Dodaj "Email Service" (npr. Gmail) -> dobiješ SERVICE_ID
// 3. Napravi "Email Template" s varijablama {{to_name}}, {{to_email}}, {{username}}, {{password}}, {{napomena}}, {{app_link}} -> dobiješ TEMPLATE_ID
// 4. U Account > General nađi svoj "Public Key"
// 5. Upiši sva tri ispod i promijeni APP_LINK na stvarni link tvoje aplikacije
const EMAILJS_PUBLIC_KEY = "Mwxma-MC76_ayUeB_";
const EMAILJS_SERVICE_ID = "service_g7brdom";
const EMAILJS_TEMPLATE_ID = "template_bed5j14";
const APP_LINK = "https://app.nemo.hr/";
// Verzija teksta privole; poveća se ako se tekst privole bitno promijeni
const PRIVOLA_VERZIJA = '2026-12-01';

if (window.emailjs) {
  emailjs.init({ publicKey: EMAILJS_PUBLIC_KEY });
}

// Vraća true ako je email poslan, false ako nije.
async function posaljiPristupnePodatke(ime, email, lozinka, napomena = '') {
  if (!window.emailjs || EMAILJS_PUBLIC_KEY.startsWith('YOUR_')) {
    console.warn('EmailJS nije konfiguriran - email nije poslan.');
    return false;
  }
  try {
    await emailjs.send(EMAILJS_SERVICE_ID, EMAILJS_TEMPLATE_ID, {
      to_email: email,
      to_name: ime,
      username: email,
      password: lozinka,
      napomena,
      app_link: APP_LINK
    });
    return true;
  } catch (e) {
    console.error('Slanje emaila nije uspjelo:', e);
    return false;
  }
}

// ===== EMAIL PROVJERA I GENERIRANJE LOZINKE =====
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i;
const CESTE_GRESKE_DOMENE = {
  'gmial.com': 'gmail.com', 'gmal.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gamil.com': 'gmail.com',
  'gmail.co': 'gmail.com', 'gmail.cm': 'gmail.com', 'gmail.hr': 'gmail.com', 'gmaill.com': 'gmail.com',
  'hotmial.com': 'hotmail.com', 'hotmal.com': 'hotmail.com', 'hotmail.co': 'hotmail.com',
  'yaho.com': 'yahoo.com', 'yahoo.co': 'yahoo.com', 'outlok.com': 'outlook.com', 'icloud.co': 'icloud.com'
};

// Vraća poruku o grešci ili null ako je email u redu.
function provjeriEmail(email) {
  if (!email) return 'Unesite email';
  if (!EMAIL_REGEX.test(email)) return 'Email adresa nije ispravna';
  const domena = email.split('@')[1].toLowerCase();
  if (CESTE_GRESKE_DOMENE[domena]) return `Jeste li mislili ${email.split('@')[0]}@${CESTE_GRESKE_DOMENE[domena]}?`;
  return null;
}

// Nasumična lozinka bez znakova koji se lako zamijene (0/O, 1/l/I).
function generirajLozinku(duljina = 10) {
  const slova = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const brojevi = '23456789';
  const sve = slova + brojevi;
  const rnd = new Uint32Array(duljina);
  crypto.getRandomValues(rnd);
  let lozinka = Array.from(rnd, n => sve[n % sve.length]);
  // osiguraj barem jedan broj
  if (!lozinka.some(c => brojevi.includes(c))) lozinka[rnd[0] % duljina] = brojevi[rnd[1] % brojevi.length];
  return lozinka.join('');
}

function prikaziPristupnePodatke(email, lozinka, poruka) {
  document.getElementById('pristupniPodaciPoruka').textContent = poruka;
  document.getElementById('pristupniEmail').textContent = email;
  document.getElementById('pristupnaLozinka').textContent = lozinka;
  openModal('modalPristupniPodaci');
}

document.getElementById('kopirajPristupneBtn')?.addEventListener('click', async () => {
  const email = document.getElementById('pristupniEmail').textContent;
  const lozinka = document.getElementById('pristupnaLozinka').textContent;
  try {
    await navigator.clipboard.writeText(`Email: ${email}\nLozinka: ${lozinka}\nPrijava: ${APP_LINK}`);
    showToast('Kopirano!', 'success');
  } catch (e) {
    showToast('Kopiranje nije uspjelo, označite tekst ručno', 'error');
  }
});

function porukaGreskeRegistracije(e) {
  if (e.code === 'auth/email-already-in-use') return 'Email je već u upotrebi';
  if (e.code === 'auth/invalid-email') return 'Email adresa nije ispravna';
  return 'Greška: ' + e.message;
}

// ===== STATE =====
let currentUser = null;
let currentUserRole = null; // 'superadmin' | 'fizioterapeut' | 'pacijent'
let currentUserData = null;
let allVjezbe = [];
let allPacijenti = [];
let allFizioterapeuti = [];
let allPlanovi = [];
let planVjezbeIds = [];
let editingPlanId = null;
let editingVjezbaId = null;
let editingFizioterapeutId = null;
let editingPacijentId = null;

// ===== AUTH =====
onAuthStateChanged(auth, async (user) => {
  if (user) {
    currentUser = user;
    await loadUserData(user.uid);
  } else {
    currentUser = null;
    currentUserRole = null;
    showLoginScreen();
  }
});

async function loadUserData(uid) {
  try {
    // Super-admin?
    const admin = await getDoc(doc(db, 'superadmini', uid));
    if (admin.exists()) {
      currentUserRole = 'superadmin';
      currentUserData = { ...admin.data(), id: uid };
      showApp('superadmin');
      return;
    }
    // Fizioterapeut?
    const fizio = await getDoc(doc(db, 'fizioterapeuti', uid));
    if (fizio.exists()) {
      currentUserRole = 'fizioterapeut';
      currentUserData = { ...fizio.data(), id: uid };
      if (currentUserData.morapromijenitiLozinku) {
        showPasswordChangeScreen();
      } else {
        showApp('fizioterapeut');
      }
      return;
    }
    // Pacijent?
    const pacijent = await getDoc(doc(db, 'pacijenti', uid));
    if (pacijent.exists()) {
      currentUserRole = 'pacijent';
      currentUserData = { ...pacijent.data(), id: uid };
      if (currentUserData.privolaPrihvacena) {
        showApp('pacijent');
      } else {
        showPrivolaScreen();
      }
      return;
    }
    await signOut(auth);
    showToast('Profil nije pronađen', 'error');
  } catch(e) {
    showToast('Greška: ' + e.message, 'error');
  }
}

// ===== LOGIN =====
document.getElementById('loginBtn').addEventListener('click', async () => {
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const err = document.getElementById('loginError');
  err.textContent = '';
  if (!email || !password) { err.textContent = 'Unesite email i lozinku'; return; }
  try {
    await signInWithEmailAndPassword(auth, email, password);
  } catch(e) {
    err.textContent = 'Pogrešan email ili lozinka';
  }
});
document.getElementById('loginPassword').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('loginBtn').click();
});
document.getElementById('logoutBtn').addEventListener('click', () => signOut(auth));

// ===== PROMJENA LOZINKE PRI PRVOJ PRIJAVI =====
function showPasswordChangeScreen() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appScreen').style.display = 'none';
  document.getElementById('passwordChangeScreen').style.display = 'flex';
  document.getElementById('novaLozinka').value = '';
  document.getElementById('novaLozinkaPotvrda').value = '';
  document.getElementById('novaLozinkaError').textContent = '';
}

document.getElementById('spremiNovuLozinkuBtn').addEventListener('click', async () => {
  const nova = document.getElementById('novaLozinka').value;
  const potvrda = document.getElementById('novaLozinkaPotvrda').value;
  const err = document.getElementById('novaLozinkaError');
  err.textContent = '';
  if (nova.length < 8) { err.textContent = 'Lozinka mora imati najmanje 8 znakova'; return; }
  if (nova !== potvrda) { err.textContent = 'Lozinke se ne podudaraju'; return; }
  try {
    await updatePassword(auth.currentUser, nova);
    await updateDoc(doc(db, 'fizioterapeuti', currentUser.uid), { morapromijenitiLozinku: false });
    currentUserData.morapromijenitiLozinku = false;
    document.getElementById('passwordChangeScreen').style.display = 'none';
    showApp('fizioterapeut');
    showToast('Lozinka promijenjena!', 'success');
  } catch (e) {
    if (e.code === 'auth/requires-recent-login') {
      err.textContent = 'Sesija je istekla. Prijavite se ponovno s privremenom lozinkom.';
      setTimeout(() => signOut(auth), 2500);
    } else if (e.code === 'auth/weak-password') {
      err.textContent = 'Lozinka je preslaba';
    } else {
      err.textContent = 'Greška: ' + e.message;
    }
  }
});
document.getElementById('novaLozinkaPotvrda').addEventListener('keydown', e => {
  if (e.key === 'Enter') document.getElementById('spremiNovuLozinkuBtn').click();
});
document.getElementById('odustaniPromjenaLozinkeBtn').addEventListener('click', () => signOut(auth));

// ===== PRIVOLA PRI PRVOJ PRIJAVI PACIJENTA =====
function showPrivolaScreen() {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('appScreen').style.display = 'none';
  document.getElementById('passwordChangeScreen').style.display = 'none';
  document.getElementById('privolaScreen').style.display = 'flex';
  document.querySelectorAll('.privola-cb').forEach(cb => cb.checked = false);
  document.getElementById('prihvatiPrivoluBtn').disabled = true;
  document.getElementById('privolaError').textContent = '';
}

document.querySelectorAll('.privola-cb').forEach(cb => cb.addEventListener('change', () => {
  const sve = [...document.querySelectorAll('.privola-cb')].every(x => x.checked);
  document.getElementById('prihvatiPrivoluBtn').disabled = !sve;
}));

document.getElementById('prihvatiPrivoluBtn').addEventListener('click', async () => {
  const err = document.getElementById('privolaError');
  err.textContent = '';
  try {
    const datum = new Date().toISOString();
    await updateDoc(doc(db, 'pacijenti', currentUser.uid), {
      privolaPrihvacena: true,
      privolaDatum: datum,
      privolaVerzija: PRIVOLA_VERZIJA
    });
    currentUserData.privolaPrihvacena = true;
    document.getElementById('privolaScreen').style.display = 'none';
    showApp('pacijent');
  } catch (e) {
    err.textContent = e.code === 'permission-denied'
      ? 'Spremanje nije uspjelo (dozvole). Obratite se svom fizioterapeutu.'
      : 'Greška: ' + e.message;
  }
});

document.getElementById('odbijPrivoluBtn').addEventListener('click', async () => {
  await signOut(auth);
  showToast('Bez privole aplikacija se ne može koristiti. Za pitanja se obratite svom fizioterapeutu.', 'error');
});

// ===== SCREENS =====
function showLoginScreen() {
  document.getElementById('privolaScreen').style.display = 'none';
  document.getElementById('loginScreen').style.display = 'flex';
  document.getElementById('appScreen').style.display = 'none';
  document.getElementById('passwordChangeScreen').style.display = 'none';
}

function showApp(role) {
  document.getElementById('loginScreen').style.display = 'none';
  document.getElementById('passwordChangeScreen').style.display = 'none';
  document.getElementById('privolaScreen').style.display = 'none';
  document.getElementById('appScreen').style.display = 'flex';
  document.getElementById('headerUserName').textContent = currentUserData?.ime || currentUser.email;

  const nav = document.getElementById('headerNav');

  if (role === 'superadmin') {
    nav.innerHTML = `
      <button class="nav-tab active" data-view="fizioterapeuti-admin">Fizioterapeuti</button>
      <button class="nav-tab" data-view="pacijenti-admin">Pacijenti</button>
      <button class="nav-tab" data-view="vjezbe">Vježbe</button>
    `;
    bindNav(nav);
    showView('fizioterapeuti-admin');
    loadFizioterapeuti();

  } else if (role === 'fizioterapeut') {
    nav.innerHTML = `
      <button class="nav-tab active" data-view="pacijenti">Pacijenti</button>
      <button class="nav-tab" data-view="vjezbe">Vježbe</button>
      <button class="nav-tab" data-view="planovi">Planovi</button>
    `;
    bindNav(nav);
    showView('pacijenti');
    loadPacijenti();

  } else {
    nav.innerHTML = `<button class="nav-tab active" data-view="moj-plan">Moje vježbe</button>`;
    bindNav(nav);
    showView('moj-plan');
    loadMojPlan();
  }
}

function bindNav(nav) {
  nav.querySelectorAll('.nav-tab').forEach(btn => {
    btn.addEventListener('click', () => {
      nav.querySelectorAll('.nav-tab').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      showView(btn.dataset.view);
    });
  });
}

// ===== VIEWS =====
function showView(name) {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  const view = document.getElementById('view-' + name);
  if (view) view.classList.add('active');
  if (name === 'fizioterapeuti-admin') loadFizioterapeuti();
  if (name === 'pacijenti-admin') loadSviPacijenti();
  if (name === 'pacijenti') loadPacijenti();
  if (name === 'vjezbe') loadVjezbe();
  if (name === 'planovi') loadPlanovi();
}

// ===== SUPER-ADMIN: FIZIOTERAPEUTI =====
async function loadFizioterapeuti() {
  const snap = await getDocs(collection(db, 'fizioterapeuti'));
  allFizioterapeuti = snap.docs.map(d => ({ ...d.data(), id: d.id }));
  renderFizioterapeuti();
}

function renderFizioterapeuti() {
  const container = document.getElementById('fizioterapeutiList');
  if (!container) return;
  if (allFizioterapeuti.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon"><svg viewBox="0 0 24 24"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg></div><p>Nema fizioterapeuta.</p></div>`;
    return;
  }
  container.innerHTML = allFizioterapeuti.map(f => `
    <div class="pacijent-card" onclick="openFizioterapeutDetalji('${f.id}')">
      <div class="pacijent-avatar">${f.ime?.charAt(0).toUpperCase() || '?'}</div>
      <div class="pacijent-name">${escHtml(f.ime)}</div>
      <div class="pacijent-email">${escHtml(f.email)}</div>
      ${f.specijalizacija ? `<div class="pacijent-napomena">${escHtml(f.specijalizacija)}</div>` : ''}
      <div class="pacijent-actions" onclick="event.stopPropagation()">
        <button class="btn btn-secondary btn-sm" onclick="openFizioterapeutDetalji('${f.id}')">Pregled</button>
        <button class="btn btn-secondary btn-sm" onclick="editFizioterapeut('${f.id}')">Uredi</button>
        <button class="btn btn-danger btn-sm" onclick="deleteFizioterapeut('${f.id}')">Obriši</button>
      </div>
    </div>
  `).join('');
}

document.getElementById('addFizioterapeutBtn')?.addEventListener('click', () => {
  editingFizioterapeutId = null;
  document.getElementById('modalFizioterapeut').querySelector('.modal-header h3').textContent = 'Novi fizioterapeut';
  document.getElementById('fizioterapeutIme').value = '';
  document.getElementById('fizioterapeutEmail').value = '';
  document.getElementById('fizioterapeutEmail').disabled = false;
  document.getElementById('fizioterapeutLozinkaInfo').style.display = '';
  document.getElementById('fizioterapeutSpecijalizacija').value = '';
  openModal('modalFizioterapeut');
});

window.editFizioterapeut = function(id) {
  const f = allFizioterapeuti.find(x => x.id === id);
  if (!f) return;
  editingFizioterapeutId = id;
  document.getElementById('modalFizioterapeut').querySelector('.modal-header h3').textContent = 'Uredi fizioterapeuta';
  document.getElementById('fizioterapeutIme').value = f.ime || '';
  document.getElementById('fizioterapeutEmail').value = f.email || '';
  document.getElementById('fizioterapeutEmail').disabled = true; // email se ne mijenja ovdje (vezan za Auth račun)
  document.getElementById('fizioterapeutLozinkaInfo').style.display = 'none'; // lozinka se ne mijenja ovdje
  document.getElementById('fizioterapeutSpecijalizacija').value = f.specijalizacija || '';
  openModal('modalFizioterapeut');
}

document.getElementById('saveFizioterapeutBtn')?.addEventListener('click', async () => {
  const ime = document.getElementById('fizioterapeutIme').value.trim();
  const email = document.getElementById('fizioterapeutEmail').value.trim();
  const specijalizacija = document.getElementById('fizioterapeutSpecijalizacija').value.trim();

  if (editingFizioterapeutId) {
    // ===== UREĐIVANJE POSTOJEĆEG =====
    if (!ime) { showToast('Unesite ime', 'error'); return; }
    try {
      await updateDoc(doc(db, 'fizioterapeuti', editingFizioterapeutId), { ime, specijalizacija });
      closeModal('modalFizioterapeut');
      await loadFizioterapeuti();
      showToast('Fizioterapeut ažuriran!', 'success');
    } catch(e) {
      showToast('Greška: ' + e.message, 'error');
    }
    return;
  }

  // ===== NOVI FIZIOTERAPEUT =====
  if (!ime) { showToast('Unesite ime', 'error'); return; }
  const emailGreska = provjeriEmail(email);
  if (emailGreska) { showToast(emailGreska, 'error'); return; }
  const lozinka = generirajLozinku();

  try {
    const secondaryApp = initializeApp(firebaseConfig, 'secondary-fizio-' + Date.now());
    const secondaryAuth = getAuth(secondaryApp);
    const userCred = await createUserWithEmailAndPassword(secondaryAuth, email, lozinka);
    const uid = userCred.user.uid;
    await signOut(secondaryAuth);

    await setDoc(doc(db, 'fizioterapeuti', uid), {
      ime, email, specijalizacija,
      morapromijenitiLozinku: true,
      dodanOd: currentUser.uid,
      kreiran: new Date().toISOString()
    });

    const poslano = await posaljiPristupnePodatke(ime, email, lozinka,
      'Ovo je privremena lozinka. Pri prvoj prijavi aplikacija će vas zamoliti da postavite vlastitu lozinku.');

    closeModal('modalFizioterapeut');
    await loadFizioterapeuti();
    prikaziPristupnePodatke(email, lozinka, poslano
      ? 'Fizioterapeut je dodan i podaci su mu poslani na email. Pri prvoj prijavi morat će postaviti novu lozinku.'
      : 'Fizioterapeut je dodan, ali email nije poslan. Pošaljite mu ove podatke. Pri prvoj prijavi morat će postaviti novu lozinku.');
  } catch(e) {
    showToast(porukaGreskeRegistracije(e), 'error');
  }
});

function showDeleteError(e) {
  console.error('Brisanje nije uspjelo:', e);
  if (e.code === 'permission-denied') {
    showToast('Nemate dozvolu za brisanje (Firestore pravila)', 'error');
  } else {
    showToast('Greška: ' + e.message, 'error');
  }
}

window.deleteFizioterapeut = async function(id) {
  if (!confirm('Obrisati fizioterapeuta? Njegovi pacijenti i vježbe ostat će u sustavu, ali će izgubiti dodijeljenog fizioterapeuta.')) return;
  try {
    const racunObrisan = await obrisiRacunZaPrijavu(id, 'fizioterapeut');
    await deleteDoc(doc(db, 'fizioterapeuti', id));
    closeModal('modalFizioterapeutDetalji');
    await loadFizioterapeuti();
    if (racunObrisan) showToast('Fizioterapeut obrisan', 'success');
    else showToast('Fizioterapeut obrisan iz aplikacije. Račun za prijavu obrišite ručno u Firebase konzoli.', 'error');
  } catch(e) { showDeleteError(e); }
}

// ===== SUPER-ADMIN: DETALJI FIZIOTERAPEUTA =====
window.openFizioterapeutDetalji = async function(id) {
  const f = allFizioterapeuti.find(x => x.id === id);
  if (!f) return;

  document.getElementById('fizioterapeutDetaljiNaslov').textContent = f.ime;
  document.getElementById('fizioterapeutDetaljiContent').innerHTML = '<p style="color:var(--grey-mid);">Učitavanje...</p>';
  openModal('modalFizioterapeutDetalji');

  try {
    const [pacSnap, vjezSnap] = await Promise.all([
      getDocs(query(collection(db, 'pacijenti'), where('fizioterapeutId', '==', id))),
      getDocs(query(collection(db, 'vjezbe'), where('fizioterapeutId', '==', id)))
    ]);
    const pacijenti = pacSnap.docs.map(d => ({ ...d.data(), id: d.id }));
    const vjezbeBroj = vjezSnap.size;

    document.getElementById('fizioterapeutDetaljiContent').innerHTML = `
      <div class="pacijent-detalji-info">
        <div class="detalji-row"><span class="detalji-label">Email:</span><span>${escHtml(f.email)}</span></div>
        ${f.specijalizacija ? `<div class="detalji-row"><span class="detalji-label">Specijalizacija:</span><span>${escHtml(f.specijalizacija)}</span></div>` : ''}
        <div class="detalji-row"><span class="detalji-label">Vježbi dodao:</span><span>${vjezbeBroj}</span></div>
        <div class="detalji-row"><span class="detalji-label">Pacijenata:</span><span>${pacijenti.length}</span></div>
      </div>
      <div class="planovi-pacijenta">
        <h4>Pacijenti (${pacijenti.length})</h4>
        ${pacijenti.length === 0
          ? '<p style="color:var(--grey-mid);font-size:.85rem;margin-bottom:12px;">Nema dodijeljenih pacijenata.</p>'
          : pacijenti.map(p => `
              <div class="plan-mini">
                <div>
                  <div class="plan-mini-name">${escHtml(p.ime)}</div>
                  <div class="plan-mini-count">${escHtml(p.email)}</div>
                </div>
              </div>`).join('')
        }
      </div>
      <div class="modal-actions">
        <button class="btn btn-secondary" onclick="closeModal('modalFizioterapeutDetalji'); editFizioterapeut('${f.id}')">Uredi</button>
        <button class="btn btn-danger" onclick="deleteFizioterapeut('${f.id}')">Obriši fizioterapeuta</button>
      </div>
    `;
  } catch(e) {
    document.getElementById('fizioterapeutDetaljiContent').innerHTML = `<p style="color:var(--danger);">Greška: ${e.message}</p>`;
  }
}

// ===== SUPER-ADMIN: SVI PACIJENTI =====
async function loadSviPacijenti() {
  const snap = await getDocs(collection(db, 'pacijenti'));
  allPacijenti = snap.docs.map(d => ({ ...d.data(), id: d.id }));
  if (allFizioterapeuti.length === 0) await loadFizioterapeuti();
  renderSviPacijenti();
}

function renderSviPacijenti() {
  const container = document.getElementById('sviPacijentiList');
  if (!container) return;
  if (allPacijenti.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon"><svg viewBox="0 0 24 24"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg></div><p>Nema pacijenata.</p></div>`;
    return;
  }
  container.innerHTML = allPacijenti.map(p => {
    const fizio = allFizioterapeuti.find(f => f.id === p.fizioterapeutId);
    return `
      <div class="pacijent-card" onclick="openPacijentDetalji('${p.id}')">
        <div class="pacijent-avatar">${p.ime?.charAt(0).toUpperCase() || '?'}</div>
        <div class="pacijent-name">${escHtml(p.ime)}</div>
        <div class="pacijent-email">${escHtml(p.email)}</div>
        <div class="fizioterapeut-badge">
          <span class="fizioterapeut-label">Fizioterapeut:</span>
          <span class="fizioterapeut-name">${fizio ? escHtml(fizio.ime) : 'Nije dodijeljen'}</span>
        </div>
        ${p.napomena ? `<div class="pacijent-napomena">${escHtml(p.napomena)}</div>` : ''}
        <div class="pacijent-actions" onclick="event.stopPropagation()">
          <button class="btn btn-secondary btn-sm" onclick="openPacijentDetalji('${p.id}')">Pregled</button>
          <button class="btn btn-secondary btn-sm" onclick="editPacijent('${p.id}')">Uredi</button>
          <button class="btn btn-danger btn-sm" onclick="deletePacijent('${p.id}')">Obriši</button>
        </div>
      </div>
    `;
  }).join('');
}

// ===== FIZIOTERAPEUT: PACIJENTI =====
async function loadPacijenti() {
  try {
    const snap = await getDocs(collection(db, 'pacijenti'));
    allPacijenti = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (allFizioterapeuti.length === 0) await loadFizioterapeuti();
    renderPacijenti(allPacijenti);
  } catch(e) { showToast('Greška pri učitavanju', 'error'); }
}

function renderPacijenti(lista) {
  const container = document.getElementById('pacijentiList');
  if (!container) return;
  if (lista.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon"><svg viewBox="0 0 24 24"><path d="M12 12c2.7 0 4.8-2.1 4.8-4.8S14.7 2.4 12 2.4 7.2 4.5 7.2 7.2 9.3 12 12 12zm0 2.4c-3.2 0-9.6 1.6-9.6 4.8v2.4h19.2v-2.4c0-3.2-6.4-4.8-9.6-4.8z"/></svg></div><p>Nema pacijenata.</p></div>`;
    return;
  }
  container.innerHTML = lista.map(p => {
    const fizio = allFizioterapeuti.find(f => f.id === p.fizioterapeutId);
    const isMoj = p.fizioterapeutId === currentUser.uid;
    return `
      <div class="pacijent-card ${isMoj ? 'moj-pacijent' : ''}" onclick="openPacijentDetalji('${p.id}')">
        <div class="pacijent-avatar">${p.ime?.charAt(0).toUpperCase() || '?'}</div>
        ${isMoj ? '<div class="moj-badge">Moj pacijent</div>' : ''}
        <div class="pacijent-name">${escHtml(p.ime)}</div>
        <div class="pacijent-email">${escHtml(p.email)}</div>
        <div class="fizioterapeut-badge">
          <span class="fizioterapeut-label">Fizioterapeut:</span>
          <span class="fizioterapeut-name">${fizio ? escHtml(fizio.ime) : 'Nije dodijeljen'}</span>
        </div>
        ${p.napomena ? `<div class="pacijent-napomena">${escHtml(p.napomena)}</div>` : ''}
        <div class="pacijent-actions" onclick="event.stopPropagation()">
          <button class="btn btn-secondary btn-sm" onclick="openPacijentDetalji('${p.id}')">Planovi</button>
          ${isMoj ? `<button class="btn btn-secondary btn-sm" onclick="editPacijent('${p.id}')">Uredi</button>` : ''}
          ${isMoj ? `<button class="btn btn-danger btn-sm" onclick="deletePacijent('${p.id}')">Obriši</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('pacijentSearch')?.addEventListener('input', e => {
  const q = e.target.value.toLowerCase();
  renderPacijenti(allPacijenti.filter(p =>
    p.ime?.toLowerCase().includes(q) || p.email?.toLowerCase().includes(q)
  ));
});

// Filter - moji / svi
document.getElementById('filterMoji')?.addEventListener('click', () => {
  setFilter('moji');
  renderPacijenti(allPacijenti.filter(p => p.fizioterapeutId === currentUser.uid));
});
document.getElementById('filterSvi')?.addEventListener('click', () => {
  setFilter('svi');
  renderPacijenti(allPacijenti);
});
function setFilter(active) {
  document.getElementById('filterMoji')?.classList.toggle('active', active === 'moji');
  document.getElementById('filterSvi')?.classList.toggle('active', active === 'svi');
}

document.getElementById('addPacijentBtn')?.addEventListener('click', () => {
  editingPacijentId = null;
  document.getElementById('modalPacijentTitle').textContent = 'Novi pacijent';
  document.getElementById('pacijentIme').value = '';
  document.getElementById('pacijentEmail').value = '';
  document.getElementById('pacijentEmail').disabled = false;
  document.getElementById('pacijentLozinkaInfo').style.display = '';
  document.getElementById('pacijentNapomena').value = '';
  document.getElementById('pacijentFizioterapeutGroup').style.display = 'none';
  openModal('modalPacijent');
});

window.editPacijent = async function(id) {
  const p = allPacijenti.find(x => x.id === id);
  if (!p) return;
  editingPacijentId = id;
  document.getElementById('modalPacijentTitle').textContent = 'Uredi pacijenta';
  document.getElementById('pacijentIme').value = p.ime || '';
  document.getElementById('pacijentEmail').value = p.email || '';
  document.getElementById('pacijentEmail').disabled = true; // email se ne mijenja ovdje (vezan za Auth račun)
  document.getElementById('pacijentLozinkaInfo').style.display = 'none'; // lozinka se ne mijenja ovdje
  document.getElementById('pacijentNapomena').value = p.napomena || '';

  const fizioGroup = document.getElementById('pacijentFizioterapeutGroup');
  if (currentUserRole === 'superadmin') {
    if (allFizioterapeuti.length === 0) await loadFizioterapeuti();
    const sel = document.getElementById('pacijentFizioterapeutSelect');
    sel.innerHTML = allFizioterapeuti.map(f =>
      `<option value="${f.id}" ${f.id === p.fizioterapeutId ? 'selected' : ''}>${escHtml(f.ime)}</option>`
    ).join('');
    fizioGroup.style.display = '';
  } else {
    fizioGroup.style.display = 'none';
  }
  openModal('modalPacijent');
}

document.getElementById('savePacijentBtn')?.addEventListener('click', async () => {
  const ime = document.getElementById('pacijentIme').value.trim();
  const napomena = document.getElementById('pacijentNapomena').value.trim();

  if (editingPacijentId) {
    // ===== UREĐIVANJE POSTOJEĆEG =====
    if (!ime) { showToast('Unesite ime', 'error'); return; }
    try {
      const updateData = { ime, napomena };
      if (currentUserRole === 'superadmin') {
        const noviFizioId = document.getElementById('pacijentFizioterapeutSelect').value;
        if (noviFizioId) updateData.fizioterapeutId = noviFizioId;
      }
      await updateDoc(doc(db, 'pacijenti', editingPacijentId), updateData);
      closeModal('modalPacijent');
      if (currentUserRole === 'superadmin') await loadSviPacijenti();
      else await loadPacijenti();
      showToast('Pacijent ažuriran!', 'success');
    } catch(e) {
      showToast('Greška: ' + e.message, 'error');
    }
    return;
  }

  // ===== NOVI PACIJENT =====
  const email = document.getElementById('pacijentEmail').value.trim();
  if (!ime) { showToast('Unesite ime', 'error'); return; }
  const emailGreska = provjeriEmail(email);
  if (emailGreska) { showToast(emailGreska, 'error'); return; }
  const lozinka = generirajLozinku();

  try {
    const secondaryApp = initializeApp(firebaseConfig, 'secondary-pac-' + Date.now());
    const secondaryAuth = getAuth(secondaryApp);
    const userCred = await createUserWithEmailAndPassword(secondaryAuth, email, lozinka);
    const uid = userCred.user.uid;
    await signOut(secondaryAuth);

    await setDoc(doc(db, 'pacijenti', uid), {
      ime, email, napomena,
      fizioterapeutId: currentUser.uid,
      kreiran: new Date().toISOString()
    });

    const poslano = await posaljiPristupnePodatke(ime, email, lozinka,
      'U aplikaciji ćete pronaći svoj plan vježbi s video uputama. Lozinku čuvajte na sigurnom.');

    closeModal('modalPacijent');
    await loadPacijenti();
    if (poslano) {
      showToast('Pacijent dodan! Pristupni podaci poslani na email.', 'success');
    } else {
      prikaziPristupnePodatke(email, lozinka,
        'Pacijent je dodan, ali email nije poslan. Pošaljite mu ove podatke za prijavu.');
    }
  } catch(e) {
    showToast(porukaGreskeRegistracije(e), 'error');
  }
});

window.deletePacijent = async function(id) {
  if (!confirm('Obrisati pacijenta? Ova radnja će trajno obrisati i sve njegove planove vježbanja te ocjene boli. Ne može se poništiti.')) return;
  try {
    // Račun za prijavu briše se prvi, dok zapis pacijenta još postoji (funkcija po njemu provjerava dozvolu)
    const racunObrisan = await obrisiRacunZaPrijavu(id, 'pacijent');

    // Zatim obriši sve povezane planove i ocjene boli (inače ostaju nedostupni "siročad" zapisi u bazi)
    const [planoviSnap, ocjeneSnap] = await Promise.all([
      getDocs(query(collection(db, 'planovi'), where('pacijentId', '==', id))),
      getDocs(query(collection(db, 'ocjene'), where('pacijentId', '==', id)))
    ]);
    await Promise.all([
      ...planoviSnap.docs.map(d => deleteDoc(doc(db, 'planovi', d.id))),
      ...ocjeneSnap.docs.map(d => deleteDoc(doc(db, 'ocjene', d.id)))
    ]);

    await deleteDoc(doc(db, 'pacijenti', id));
    closeModal('modalPacijentDetalji');
    if (currentUserRole === 'superadmin') await loadSviPacijenti();
    else await loadPacijenti();
    if (racunObrisan) showToast('Pacijent i svi povezani podaci obrisani', 'success');
    else showToast('Pacijent obrisan iz aplikacije. Račun za prijavu obrišite ručno u Firebase konzoli.', 'error');
  } catch(e) {
    showDeleteError(e);
  }
}

// ===== DETALJI PACIJENTA =====
window.openPacijentDetalji = async function(pacijentId) {
  const p = allPacijenti.find(x => x.id === pacijentId);
  if (!p) return;
  const fizio = allFizioterapeuti.find(f => f.id === p.fizioterapeutId);
  const isMoj = p.fizioterapeutId === currentUser.uid;

  document.getElementById('pacijentDetaljiNaslov').textContent = p.ime;
  document.getElementById('pacijentDetaljiContent').innerHTML = '<p style="color:var(--grey-mid);">Učitavanje...</p>';
  openModal('modalPacijentDetalji');

  try {
    const q = query(collection(db, 'planovi'), where('pacijentId', '==', pacijentId));
    const ocjeneQ = query(collection(db, 'ocjene'), where('pacijentId', '==', pacijentId));
    const [snap, ocjeneSnap] = await Promise.all([getDocs(q), getDocs(ocjeneQ)]);
    const planovi = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    const ocjene = ocjeneSnap.docs.map(d => ({ ...d.data(), id: d.id }))
      .sort((a, b) => (b.kreirano || '').localeCompare(a.kreirano || ''));

    document.getElementById('pacijentDetaljiContent').innerHTML = `
      <div class="pacijent-detalji-info">
        <div class="detalji-row"><span class="detalji-label">Email:</span><span>${escHtml(p.email)}</span></div>
        <div class="detalji-row"><span class="detalji-label">Privola:</span><span>${p.privolaPrihvacena
          ? 'prihvaćena ' + new Date(p.privolaDatum).toLocaleString('hr-HR', { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' })
          : '<span style="color:var(--danger);">još nije prihvaćena</span>'}</span></div>
        <div class="detalji-row"><span class="detalji-label">Fizioterapeut:</span><span style="color:var(--teal);font-weight:600;">${fizio ? escHtml(fizio.ime) : 'Nije dodijeljen'}</span></div>
        ${p.napomena ? `<div class="detalji-row"><span class="detalji-label">Napomena:</span><span>${escHtml(p.napomena)}</span></div>` : ''}
      </div>
      <div class="planovi-pacijenta">
        <h4>Planovi vježbanja (${planovi.length})</h4>
        ${planovi.length === 0
          ? '<p style="color:var(--grey-mid);font-size:.85rem;margin-bottom:12px;">Nema dodijeljenih planova.</p>'
          : planovi.map(plan => {
              const planFizio = allFizioterapeuti.find(f => f.id === plan.fizioterapeutId);
              return `
                <div class="plan-mini">
                  <div>
                    <div class="plan-mini-name">${escHtml(plan.naziv)}</div>
                    <div class="plan-mini-count">${plan.vjezbe?.length || 0} vježbi · ${planFizio ? escHtml(planFizio.ime) : ''}</div>
                  </div>
                  <div style="display:flex;gap:6px;">
                    <button class="btn btn-secondary btn-sm" onclick="closeModal('modalPacijentDetalji'); editPlan('${plan.id}')">Uredi</button>
                    <button class="btn btn-danger btn-sm" onclick="deletePlan('${plan.id}')">Obriši</button>
                  </div>
                </div>`;
            }).join('')
        }
        ${isMoj ? `<button class="btn btn-primary btn-sm" style="margin-top:10px;" onclick="closeModal('modalPacijentDetalji'); openNoviPlanZaPacijenta('${pacijentId}')">+ Dodaj plan</button>` : '<p style="font-size:.78rem;color:var(--grey-mid);margin-top:8px;">Samo odgovorni fizioterapeut može dodavati planove.</p>'}
      </div>
      <div class="planovi-pacijenta" style="margin-top:24px;">
        <h4>Ocjene boli i komentari pacijenta (${ocjene.length})</h4>
        ${ocjene.length === 0
          ? '<p style="color:var(--grey-mid);font-size:.85rem;">Pacijent još nije unio nijednu ocjenu boli.</p>'
          : ocjene.slice(0, 15).map(o => `
              <div class="vas-entry vas-entry-admin">
                <div class="vas-entry-top">
                  <span class="vas-entry-vas vas-badge-${o.vas >= 7 ? 'high' : o.vas >= 4 ? 'mid' : 'low'}">VAS ${o.vas}/10</span>
                  <span class="vas-entry-vjezba">${escHtml(o.vjezbaNaziv || '')}</span>
                  <span class="vas-entry-date">${formatDatumHr(o.datum)}</span>
                </div>
                ${o.komentar ? `<div class="vas-entry-komentar">${escHtml(o.komentar)}</div>` : ''}
              </div>`).join('')
        }
      </div>
      ${(isMoj || currentUserRole === 'superadmin') ? `
        <div class="modal-actions">
          <button class="btn btn-secondary" onclick="closeModal('modalPacijentDetalji'); editPacijent('${p.id}')">Uredi pacijenta</button>
          <button class="btn btn-danger" onclick="deletePacijent('${p.id}')">Obriši pacijenta</button>
        </div>` : ''}
    `;
  } catch(e) {
    document.getElementById('pacijentDetaljiContent').innerHTML = `<p style="color:var(--danger);">Greška: ${e.message}</p>`;
  }
}

window.openNoviPlanZaPacijenta = function(pacijentId) { openNoviPlan(pacijentId); }

// ===== VJEŽBE =====
async function loadVjezbe() {
  try {
    // Shared biblioteka — sve vježbe svih fizioterapeuta
    const snap = await getDocs(collection(db, 'vjezbe'));
    allVjezbe = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (allFizioterapeuti.length === 0) await loadFizioterapeuti();
    if (allKategorije.length === 0) await loadKategorije();
    renderVjezbe(allVjezbe);
  } catch(e) { showToast('Greška pri učitavanju vježbi', 'error'); }
}

let allKategorije = []; // [{id, naziv}]
let kategorijeLabels = {}; // {id: naziv} - popunjava se iz allKategorije

const DEFAULT_KATEGORIJE = [
  { id: 'ledja', naziv: 'Leđa' },
  { id: 'ramena', naziv: 'Ramena' },
  { id: 'noge', naziv: 'Noge' },
  { id: 'kuk', naziv: 'Kuk' },
  { id: 'koljeno', naziv: 'Koljeno' },
  { id: 'stopalo', naziv: 'Stopalo i gležanj' },
  { id: 'vrat', naziv: 'Vrat' },
  { id: 'core', naziv: 'Core / Trbuh' },
  { id: 'opce', naziv: 'Opće' }
];

function slugify(str) {
  return String(str).trim().toLowerCase()
    .replace(/[čć]/g, 'c').replace(/š/g, 's').replace(/ž/g, 'z').replace(/đ/g, 'dj')
    .replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || ('kat-' + Date.now());
}

async function loadKategorije() {
  try {
    const snap = await getDocs(collection(db, 'kategorije'));
    if (snap.empty) {
      // Prvi put - napuni zadanim kategorijama radi kompatibilnosti s postojećim vježbama
      for (const k of DEFAULT_KATEGORIJE) {
        await setDoc(doc(db, 'kategorije', k.id), { naziv: k.naziv, kreirano: new Date().toISOString() });
      }
      allKategorije = DEFAULT_KATEGORIJE.map(k => ({ ...k }));
    } else {
      allKategorije = snap.docs.map(d => ({ id: d.id, naziv: d.data().naziv }))
        .sort((a, b) => a.naziv.localeCompare(b.naziv, 'hr'));
    }
    kategorijeLabels = {};
    allKategorije.forEach(k => { kategorijeLabels[k.id] = k.naziv; });
  } catch(e) {
    console.error('Greška pri učitavanju kategorija:', e);
  }
}

function populateKategorijeSelect(selectedId) {
  const sel = document.getElementById('vjezbaKategorija');
  if (!sel) return;
  sel.innerHTML = allKategorije.map(k => `<option value="${escHtml(k.id)}">${escHtml(k.naziv)}</option>`).join('');
  if (selectedId) sel.value = selectedId;
}

document.getElementById('manageKategorijeBtn')?.addEventListener('click', () => {
  document.getElementById('novaKategorijaNaziv').value = '';
  renderKategorijeList();
  openModal('modalKategorije');
});

function renderKategorijeList() {
  const wrap = document.getElementById('kategorijeListWrap');
  if (!wrap) return;
  if (allKategorije.length === 0) {
    wrap.innerHTML = `<p style="color:var(--grey-mid);font-size:.85rem;">Nema kategorija.</p>`;
    return;
  }
  wrap.innerHTML = allKategorije.map(k => {
    const broj = allVjezbe.filter(v => v.kategorija === k.id).length;
    return `
      <div class="kategorija-item">
        <div>
          <div class="kategorija-item-name">${escHtml(k.naziv)}</div>
          <div class="kategorija-item-count">${broj} vježbi</div>
        </div>
        <button class="btn btn-danger btn-sm" onclick="deleteKategorija('${k.id}')">Obriši</button>
      </div>`;
  }).join('');
}

document.getElementById('dodajKategorijuBtn')?.addEventListener('click', async () => {
  const naziv = document.getElementById('novaKategorijaNaziv').value.trim();
  if (!naziv) { showToast('Unesite naziv kategorije', 'error'); return; }
  const id = slugify(naziv);
  if (allKategorije.some(k => k.id === id)) { showToast('Kategorija s tim nazivom već postoji', 'error'); return; }
  try {
    await setDoc(doc(db, 'kategorije', id), { naziv, kreirano: new Date().toISOString(), dodaoId: currentUser.uid });
    await loadKategorije();
    renderKategorijeList();
    populateKategorijeSelect();
    document.getElementById('novaKategorijaNaziv').value = '';
    showToast('Kategorija dodana!', 'success');
  } catch(e) { showToast('Greška: ' + e.message, 'error'); }
});

window.deleteKategorija = async function(id) {
  const broj = allVjezbe.filter(v => v.kategorija === id).length;
  const poruka = broj > 0
    ? `${broj} vježbi koristi ovu kategoriju. Obrisati je svejedno?`
    : 'Obrisati kategoriju?';
  if (!confirm(poruka)) return;
  try {
    await deleteDoc(doc(db, 'kategorije', id));
    await loadKategorije();
    renderKategorijeList();
    populateKategorijeSelect();
    renderVjezbe(allVjezbe);
    showToast('Kategorija obrisana');
  } catch(e) { showToast('Greška: ' + e.message, 'error'); }
}

function renderVjezbe(lista) {
  const container = document.getElementById('vjezbeList');
  if (!container) return;
  if (lista.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon"><svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg></div><p>Nema vježbi.</p></div>`;
    return;
  }
  container.innerHTML = lista.map(v => {
    const autor = allFizioterapeuti.find(f => f.id === v.fizioterapeutId);
    const jeMoja = v.fizioterapeutId === currentUser.uid || currentUserRole === 'superadmin';
    return `
      <div class="vjezba-card">
        <div class="vjezba-header">
          <div class="vjezba-name">${escHtml(v.naziv)}</div>
          <span class="vjezba-kategory">${kategorijeLabels[v.kategorija] || v.kategorija}</span>
        </div>
        ${autor ? `<div style="font-size:.72rem;color:var(--grey-mid);margin-bottom:6px;">Dodao: ${escHtml(autor.ime)}</div>` : ''}
        <div class="vjezba-opis">${escHtml(v.opis)}</div>
        <div class="vjezba-meta">
          <span class="meta-chip">${v.serije} serije</span>
          <span class="meta-chip">${v.ponavljanja} ponavljanja</span>
          ${v.trajanje > 0 ? `<span class="meta-chip">${v.trajanje}s</span>` : ''}
          ${v.video ? `<span class="meta-chip">Video</span>` : ''}
        </div>
        <div class="vjezba-actions">
          ${v.video ? `<button class="btn btn-secondary btn-sm" onclick="playVideo('${escJsAttr(v.video)}', '${escJsAttr(v.naziv)}')">Pogledaj video</button>` : ''}
          ${jeMoja ? `<button class="btn btn-secondary btn-sm" onclick="editVjezba('${v.id}')">Uredi</button>` : ''}
          ${jeMoja ? `<button class="btn btn-danger btn-sm" onclick="deleteVjezba('${v.id}')">Obriši</button>` : ''}
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('vjezbaSearch')?.addEventListener('input', e => {
  const q = e.target.value.toLowerCase();
  renderVjezbe(allVjezbe.filter(v => v.naziv?.toLowerCase().includes(q) || v.opis?.toLowerCase().includes(q)));
});

document.getElementById('addVjezbaBtn')?.addEventListener('click', async () => {
  if (allKategorije.length === 0) await loadKategorije();
  editingVjezbaId = null;
  document.getElementById('modalVjezbaTitle').textContent = 'Nova vježba';
  ['vjezbaName','vjezbaOpis','vjezbaVideo'].forEach(id => document.getElementById(id).value = '');
  populateKategorijeSelect('opce');
  openModal('modalVjezba');
});

window.editVjezba = async function(id) {
  const v = allVjezbe.find(x => x.id === id);
  if (!v) return;
  if (allKategorije.length === 0) await loadKategorije();
  editingVjezbaId = id;
  document.getElementById('modalVjezbaTitle').textContent = 'Uredi vježbu';
  document.getElementById('vjezbaName').value = v.naziv || '';
  document.getElementById('vjezbaOpis').value = v.opis || '';
  document.getElementById('vjezbaVideo').value = v.video || '';
  populateKategorijeSelect(v.kategorija || 'opce');
  openModal('modalVjezba');
}

document.getElementById('saveVjezbaBtn')?.addEventListener('click', async () => {
  const naziv = document.getElementById('vjezbaName').value.trim();
  const opis = document.getElementById('vjezbaOpis').value.trim();
  const video = document.getElementById('vjezbaVideo').value.trim();
  const kategorija = document.getElementById('vjezbaKategorija').value;
  if (!naziv) { showToast('Unesite naziv vježbe', 'error'); return; }
  const data = { naziv, opis, video, kategorija, fizioterapeutId: currentUser.uid };
  try {
    if (editingVjezbaId) {
      await updateDoc(doc(db, 'vjezbe', editingVjezbaId), data);
      showToast('Vježba ažurirana!', 'success');
    } else {
      await addDoc(collection(db, 'vjezbe'), data);
      showToast('Vježba dodana!', 'success');
    }
    closeModal('modalVjezba');
    await loadVjezbe();
  } catch(e) { showToast('Greška: ' + e.message, 'error'); }
});

window.deleteVjezba = async function(id) {
  if (!confirm('Obrisati vježbu?')) return;
  try {
    await deleteDoc(doc(db, 'vjezbe', id));
    await loadVjezbe();
    showToast('Vježba obrisana');
  } catch(e) { showDeleteError(e); }
}

// ===== PLANOVI =====
async function loadPlanovi() {
  try {
    // Fizioterapeut vidi sve planove u klinici
    const snap = await getDocs(collection(db, 'planovi'));
    allPlanovi = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (allPacijenti.length === 0) await loadPacijenti();
    renderPlanovi(allPlanovi);
  } catch(e) { showToast('Greška pri učitavanju planova', 'error'); }
}

function renderPlanovi(lista) {
  const container = document.getElementById('planoviList');
  if (!container) return;
  if (lista.length === 0) {
    container.innerHTML = `<div class="empty-state"><div class="icon"><svg viewBox="0 0 24 24"><path d="M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z"/></svg></div><p>Nema planova.</p></div>`;
    return;
  }
  container.innerHTML = lista.map(plan => {
    const p = allPacijenti.find(x => x.id === plan.pacijentId);
    const fizio = allFizioterapeuti.find(f => f.id === plan.fizioterapeutId);
    return `
      <div class="plan-card">
        <div class="plan-name">${escHtml(plan.naziv)}</div>
        <div class="plan-pacijent">Pacijent: ${p ? escHtml(p.ime) : 'Nepoznat'}</div>
        <div class="plan-pacijent" style="color:var(--teal);">Fizioterapeut: ${fizio ? escHtml(fizio.ime) : 'Nepoznat'}</div>
        <div class="plan-count">${plan.vjezbe?.length || 0} vježbi</div>
        <div class="plan-actions">
          <button class="btn btn-secondary btn-sm" onclick="editPlan('${plan.id}')">Uredi</button>
          <button class="btn btn-danger btn-sm" onclick="deletePlan('${plan.id}')">Obriši</button>
        </div>
      </div>
    `;
  }).join('');
}

document.getElementById('addPlanBtn')?.addEventListener('click', () => openNoviPlan(null));

window.editPlan = async function(planId) {
  const snap = await getDoc(doc(db, 'planovi', planId));
  if (!snap.exists()) return;
  openNoviPlan(snap.data().pacijentId, { ...snap.data(), id: planId });
}

function openNoviPlan(pacijentId = null, existingPlan = null) {
  editingPlanId = existingPlan ? existingPlan.id : null;
  planVjezbeIds = existingPlan ? [...(existingPlan.vjezbe || [])] : [];
  document.getElementById('modalPlanTitle').textContent = existingPlan ? 'Uredi plan' : 'Novi plan vježbanja';
  document.getElementById('planNaziv').value = existingPlan?.naziv || '';
  document.getElementById('planNapomena').value = existingPlan?.napomena || '';
  document.getElementById('planDatumPocetka').value = existingPlan?.datumPocetka || '';
  document.getElementById('planDatumZavrsetka').value = existingPlan?.datumZavrsetka || '';
  const odabraniDani = existingPlan?.daniTjedna || [];
  document.querySelectorAll('#frequencyPicker input').forEach(cb => {
    cb.checked = odabraniDani.includes(parseInt(cb.value));
  });

  // Samo moji pacijenti za novi plan, svi za edit
  const mojiPacijenti = allPacijenti.filter(p => p.fizioterapeutId === currentUser.uid);
  const sel = document.getElementById('planPacijent');
  sel.innerHTML = mojiPacijenti.map(p =>
    `<option value="${p.id}" ${p.id === (pacijentId || existingPlan?.pacijentId) ? 'selected' : ''}>${escHtml(p.ime)}</option>`
  ).join('');
  if (mojiPacijenti.length === 0) sel.innerHTML = '<option value="">Nemate pacijenata</option>';

  if (allVjezbe.length === 0) loadVjezbe().then(() => renderPlanVjezbe());
  else renderPlanVjezbe();
  openModal('modalPlan');
}

// Gradi jedan uredivi redak vježbe (koristi se i za postojeće vježbe u planu i za novododane)
function napraviPlanVjezbaRedak(vjezbaId = '', serije = 3, ponavljanja = 10, trajanje = 0) {
  const opts = allVjezbe.map(v =>
    `<option value="${v.id}" ${v.id === vjezbaId ? 'selected' : ''}>${escHtml(v.naziv)}</option>`
  ).join('');
  const row = document.createElement('div');
  row.className = 'plan-vjezba-add-row';
  row.innerHTML = `
    <select class="form-input plan-vjezba-sel"><option value="">-- odaberi vježbu --</option>${opts}</select>
    <div class="plan-vjezba-fields-grid">
      <div><label class="plan-vjezba-field-label">Serije</label>
        <input type="number" class="form-input plan-vjezba-serije" value="${serije ?? 3}" min="1" /></div>
      <div><label class="plan-vjezba-field-label">Ponavljanja</label>
        <input type="number" class="form-input plan-vjezba-ponavlja" value="${ponavljanja ?? 10}" min="1" /></div>
      <div><label class="plan-vjezba-field-label">Trajanje (sek)</label>
        <input type="number" class="form-input plan-vjezba-trajanje" value="${trajanje ?? 0}" min="0" /></div>
    </div>
    <button class="btn btn-danger btn-sm plan-vjezba-remove-btn" onclick="this.parentElement.remove()">Ukloni</button>
  `;
  return row;
}

function renderPlanVjezbe() {
  const container = document.getElementById('planVjezbeList');
  if (!container) return;
  container.innerHTML = '';
  if (planVjezbeIds.length === 0) {
    container.innerHTML = '<p class="plan-vjezbe-empty-msg" style="color:var(--grey-mid);font-size:.82rem;padding:8px 0;">Nema dodanih vježbi. Klikni "+ Dodaj vježbu".</p>';
    return;
  }
  planVjezbeIds.forEach(item => {
    // Podrška i za stari format (plain vjezba ID string) i za novi (objekt sa serije/ponavljanja/trajanje)
    const vjezbaId = (item && typeof item === 'object') ? item.vjezbaId : item;
    const serije = (item && typeof item === 'object') ? item.serije : 3;
    const ponavljanja = (item && typeof item === 'object') ? item.ponavljanja : 10;
    const trajanje = (item && typeof item === 'object') ? item.trajanje : 0;
    container.appendChild(napraviPlanVjezbaRedak(vjezbaId, serije, ponavljanja, trajanje));
  });
}

document.getElementById('dodajVjezbuPlanBtn')?.addEventListener('click', () => {
  if (allVjezbe.length === 0) { showToast('Nema vježbi u biblioteci', 'error'); return; }
  const container = document.getElementById('planVjezbeList');
  const emptyMsg = container.querySelector('.plan-vjezbe-empty-msg');
  if (emptyMsg) emptyMsg.remove();
  container.appendChild(napraviPlanVjezbaRedak());
});

document.getElementById('savePlanBtn')?.addEventListener('click', async () => {
  const naziv = document.getElementById('planNaziv').value.trim();
  const pacijentId = document.getElementById('planPacijent').value;
  const napomena = document.getElementById('planNapomena').value.trim();
  const datumPocetka = document.getElementById('planDatumPocetka').value;
  const datumZavrsetka = document.getElementById('planDatumZavrsetka').value;

  // Učestalost — koji dani u tjednu
  const daniTjedna = [];
  document.querySelectorAll('#frequencyPicker input:checked').forEach(cb => {
    daniTjedna.push(parseInt(cb.value));
  });

  if (!naziv) { showToast('Unesite naziv plana', 'error'); return; }
  if (!pacijentId) { showToast('Odaberite pacijenta', 'error'); return; }

  const rows = document.getElementById('planVjezbeList').querySelectorAll('.plan-vjezba-sel');
  if (rows.length === 0) { showToast('Dodajte barem jednu vježbu', 'error'); return; }

  const vjezbe = [];
  for (const sel of rows) {
    if (!sel.value) { showToast('Odaberite vježbu u svim redovima', 'error'); return; }
    const row = sel.parentElement;
    vjezbe.push({
      vjezbaId: sel.value,
      serije: parseInt(row.querySelector('.plan-vjezba-serije').value) || 3,
      ponavljanja: parseInt(row.querySelector('.plan-vjezba-ponavlja').value) || 10,
      trajanje: parseInt(row.querySelector('.plan-vjezba-trajanje').value) || 0
    });
  }

  try {
    const data = { naziv, pacijentId, napomena, vjezbe, daniTjedna, datumPocetka, datumZavrsetka, fizioterapeutId: currentUser.uid };
    if (editingPlanId) {
      await updateDoc(doc(db, 'planovi', editingPlanId), data);
      showToast('Plan ažuriran!', 'success');
    } else {
      await addDoc(collection(db, 'planovi'), { ...data, kreiran: new Date().toISOString() });
      showToast('Plan kreiran!', 'success');
    }
    closeModal('modalPlan');
    editingPlanId = null;
    await loadPlanovi();
  } catch(e) { showToast('Greška: ' + e.message, 'error'); }
});

window.deletePlan = async function(id) {
  if (!confirm('Obrisati plan?')) return;
  try {
    await deleteDoc(doc(db, 'planovi', id));
    closeModal('modalPacijentDetalji');
    await loadPlanovi();
    showToast('Plan obrisan');
  } catch(e) { showDeleteError(e); }
}

// ===== MOJ PLAN (pacijent) =====
async function loadMojPlan() {
  const container = document.getElementById('mojPlanContent');
  container.innerHTML = '<p style="color:var(--grey-mid);">Učitavanje...</p>';
  try {
    if (allKategorije.length === 0) await loadKategorije();
    const q = query(collection(db, 'planovi'), where('pacijentId', '==', currentUser.uid));
    const snap = await getDocs(q);
    const planovi = snap.docs.map(d => ({ ...d.data(), id: d.id }));
    if (planovi.length === 0) {
      container.innerHTML = `<div class="moj-plan-empty"><div class="icon"><svg viewBox="0 0 24 24"><path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/></svg></div><p>Vaš fizioterapeut još nije dodijelio plan vježbanja.</p></div>`;
      document.getElementById('kalendarWrap').innerHTML = '';
      return;
    }

    // Prikaži kalendar
    renderKalendar(planovi);
    const sveVjezbeIds = [...new Set(planovi.flatMap(p => (p.vjezbe || []).map(v => v.vjezbaId || v)))];
    const vjezbeMap = {};
    for (const vid of sveVjezbeIds) {
      if (!vid) continue;
      const vSnap = await getDoc(doc(db, 'vjezbe', vid));
      if (vSnap.exists()) vjezbeMap[vid] = { ...vSnap.data(), id: vid };
    }

    // Dohvati fizioterapeuta
    let fizioIme = '';
    if (planovi[0]?.fizioterapeutId) {
      const fSnap = await getDoc(doc(db, 'fizioterapeuti', planovi[0].fizioterapeutId));
      if (fSnap.exists()) fizioIme = fSnap.data().ime;
    }

    // Dohvati prethodne ocjene boli/komentare ovog pacijenta
    const ocjeneSnap = await getDocs(query(collection(db, 'ocjene'), where('pacijentId', '==', currentUser.uid)));
    const ocjeneMap = {};
    ocjeneSnap.docs.forEach(d => {
      const o = { ...d.data(), id: d.id };
      const key = `${o.planId}_${o.vjezbaId}`;
      if (!ocjeneMap[key]) ocjeneMap[key] = [];
      ocjeneMap[key].push(o);
    });
    Object.values(ocjeneMap).forEach(arr => arr.sort((a, b) => (b.kreirano || '').localeCompare(a.kreirano || '')));

    container.innerHTML = `
      ${fizioIme ? `<div class="fizioterapeut-info-box">Vaš fizioterapeut: <strong>${escHtml(fizioIme)}</strong></div>` : ''}
      ${planovi.map(plan => `
        <div class="plan-section">
          <div class="plan-section-title">${escHtml(plan.naziv)}</div>
          ${plan.napomena ? `<div class="plan-napomena-box">${escHtml(plan.napomena)}</div>` : ''}
          ${(plan.vjezbe || []).map((item, idx) => {
            const vid = item.vjezbaId || item;
            const v = vjezbeMap[vid];
            if (!v) return '';
            const serije = item.serije || '—';
            const ponavljanja = item.ponavljanja || '—';
            const trajanje = item.trajanje || 0;
            const safeKey = `${plan.id}_${vid}`.replace(/[^a-zA-Z0-9_-]/g, '_');
            const povijest = ocjeneMap[`${plan.id}_${vid}`] || [];
            const zadnjaVas = povijest.length ? povijest[0].vas : 0;
            const naslovEsc = escJsAttr(v.naziv);
            return `
              <div class="vjezba-pacijent-card">
                <div class="vjezba-pacijent-header">
                  <div class="vjezba-pacijent-name">${idx + 1}. ${escHtml(v.naziv)}</div>
                  <span class="vjezba-kategory">${kategorijeLabels[v.kategorija] || v.kategorija}</span>
                </div>
                ${v.opis ? `<div class="vjezba-pacijent-opis">${escHtml(v.opis)}</div>` : ''}
                <div class="vjezba-pacijent-meta">
                  <span class="meta-chip">${serije} serije</span>
                  <span class="meta-chip">${ponavljanja} ponavljanja</span>
                  ${trajanje > 0 ? `<span class="meta-chip">${trajanje}s</span>` : ''}
                  ${v.video ? `<button class="btn btn-primary btn-sm" onclick="playVideo('${escJsAttr(v.video)}', '${escJsAttr(v.naziv)}')">Pogledaj video</button>` : ''}
                </div>
                <div class="vas-section">
                  <div class="vas-label-row">
                    <label class="vas-label">Razina boli nakon vježbe (VAS ljestvica)</label>
                    <span class="vas-value" id="vasVal_${safeKey}">${zadnjaVas}</span>
                  </div>
                  <input type="range" min="0" max="10" step="1" value="${zadnjaVas}" class="vas-slider" id="vasSlider_${safeKey}"
                    oninput="document.getElementById('vasVal_${safeKey}').textContent = this.value" />
                  <div class="vas-scale-legend"><span>0 · Bez boli</span><span>10 · Najjača moguća bol</span></div>
                  <textarea class="form-input vas-komentar" id="vasKomentar_${safeKey}" rows="2" placeholder="Komentar (opcionalno) — kako se vježba osjećala, poteškoće..."></textarea>
                  <button class="btn btn-primary btn-sm vas-save-btn" onclick="spremiOcjenuBoli('${plan.id}','${vid}','${naslovEsc}','${safeKey}')">Spremi ocjenu</button>
                  ${povijest.length ? `
                    <div class="vas-history">
                      <div class="vas-history-title">Prethodni unosi</div>
                      ${povijest.slice(0, 3).map(o => `
                        <div class="vas-entry">
                          <div class="vas-entry-top">
                            <span class="vas-entry-vas vas-badge-${o.vas >= 7 ? 'high' : o.vas >= 4 ? 'mid' : 'low'}">VAS ${o.vas}/10</span>
                            <span class="vas-entry-date">${formatDatumHr(o.datum)}</span>
                          </div>
                          ${o.komentar ? `<div class="vas-entry-komentar">${escHtml(o.komentar)}</div>` : ''}
                        </div>`).join('')}
                    </div>` : ''}
                </div>
              </div>`;
          }).join('')}
        </div>`).join('')}`;
  } catch(e) {
    container.innerHTML = `<p style="color:var(--danger);">Greška: ${e.message}</p>`;
  }
}

// ===== OCJENA BOLI (VAS) =====
window.spremiOcjenuBoli = async function(planId, vjezbaId, vjezbaNaziv, safeKey) {
  const slider = document.getElementById('vasSlider_' + safeKey);
  const komentarEl = document.getElementById('vasKomentar_' + safeKey);
  if (!slider) return;
  const vas = parseInt(slider.value, 10);
  const komentar = komentarEl ? komentarEl.value.trim() : '';
  try {
    await addDoc(collection(db, 'ocjene'), {
      pacijentId: currentUser.uid,
      planId,
      vjezbaId,
      vjezbaNaziv,
      vas,
      komentar,
      datum: new Date().toISOString().slice(0, 10),
      kreirano: new Date().toISOString()
    });
    showToast('Ocjena boli spremljena!', 'success');
    await loadMojPlan();
  } catch(e) {
    showToast('Greška: ' + e.message, 'error');
  }
}

// ===== KALENDAR =====
let kalendarMjesec = new Date().getMonth();
let kalendarGodina = new Date().getFullYear();

function renderKalendar(planovi) {
  const wrap = document.getElementById('kalendarWrap');
  if (!wrap) return;

  // Skupi sve dane vježbanja iz svih planova
  const vjezbanjiDani = new Set();
  const danas = new Date();
  danas.setHours(0,0,0,0);

  planovi.forEach(plan => {
    if (!plan.daniTjedna || plan.daniTjedna.length === 0) return;
    const pocetak = plan.datumPocetka ? new Date(plan.datumPocetka) : null;
    const kraj = plan.datumZavrsetka ? new Date(plan.datumZavrsetka) : null;

    // Prođi kroz sve dane u prikazanom mjesecu
    const daysInMonth = new Date(kalendarGodina, kalendarMjesec + 1, 0).getDate();
    for (let d = 1; d <= daysInMonth; d++) {
      const datum = new Date(kalendarGodina, kalendarMjesec, d);
      const danTjedna = datum.getDay(); // 0=ned, 1=pon...

      if (plan.daniTjedna.includes(danTjedna)) {
        if (pocetak && datum < pocetak) continue;
        if (kraj && datum > kraj) continue;
        vjezbanjiDani.add(d);
      }
    }
  });

  const naziviMjeseci = ['Siječanj','Veljača','Ožujak','Travanj','Svibanj','Lipanj',
    'Srpanj','Kolovoz','Rujan','Listopada','Studeni','Prosinac'];
  const prvaDana = new Date(kalendarGodina, kalendarMjesec, 1).getDay();
  const pomaknuti = prvaDana === 0 ? 6 : prvaDana - 1; // Pon=0
  const daysInMonth = new Date(kalendarGodina, kalendarMjesec + 1, 0).getDate();

  let daniHtml = '';
  // Prazne ćelije na početku
  for (let i = 0; i < pomaknuti; i++) {
    daniHtml += `<div class="kalendar-day empty"></div>`;
  }
  // Dani
  for (let d = 1; d <= daysInMonth; d++) {
    const datum = new Date(kalendarGodina, kalendarMjesec, d);
    datum.setHours(0,0,0,0);
    const jeVjezba = vjezbanjiDani.has(d);
    const jeDanas = datum.getTime() === danas.getTime();
    const jeProsli = datum < danas;

    let cls = 'kalendar-day';
    if (jeVjezba) cls += ' vjezba-dan';
    else cls += ' slobodan-dan';
    if (jeDanas) cls += ' today';
    if (jeProsli && !jeDanas) cls += ' prosli';

    daniHtml += `<div class="${cls}" title="${jeVjezba ? 'Dan vježbanja' : 'Slobodan dan'}">${d}</div>`;
  }

  wrap.innerHTML = `
    <div class="kalendar-wrap">
      <div class="kalendar-header">
        <div class="kalendar-title">${naziviMjeseci[kalendarMjesec]} ${kalendarGodina}</div>
        <div class="kalendar-nav">
          <button class="btn btn-ghost btn-sm" id="kalPrev">&#8592;</button>
          <button class="btn btn-ghost btn-sm" id="kalNext">&#8594;</button>
        </div>
      </div>
      <div class="kalendar-grid">
        <div class="kalendar-day-header">Pon</div>
        <div class="kalendar-day-header">Uto</div>
        <div class="kalendar-day-header">Sri</div>
        <div class="kalendar-day-header">Čet</div>
        <div class="kalendar-day-header">Pet</div>
        <div class="kalendar-day-header">Sub</div>
        <div class="kalendar-day-header">Ned</div>
        ${daniHtml}
      </div>
      <div class="kalendar-legenda">
        <div class="legenda-item"><div class="legenda-boja" style="background:var(--teal);"></div> Dan vježbanja</div>
        <div class="legenda-item"><div class="legenda-boja" style="background:var(--grey-bg);border:1px solid var(--border);"></div> Slobodan dan</div>
        <div class="legenda-item"><div class="legenda-boja" style="border:2px solid var(--teal);"></div> Danas</div>
      </div>
    </div>
  `;

  document.getElementById('kalPrev')?.addEventListener('click', () => {
    kalendarMjesec--;
    if (kalendarMjesec < 0) { kalendarMjesec = 11; kalendarGodina--; }
    renderKalendar(planovi);
  });
  document.getElementById('kalNext')?.addEventListener('click', () => {
    kalendarMjesec++;
    if (kalendarMjesec > 11) { kalendarMjesec = 0; kalendarGodina++; }
    renderKalendar(planovi);
  });
}

// ===== VIDEO =====
window.playVideo = function(url, title) {
  document.getElementById('modalVideoTitle').textContent = title;
  document.getElementById('videoIframe').src = getEmbedUrl(url);
  const link = document.getElementById('videoVanjskiLink');
  if (link) link.href = url;
  openModal('modalVideo');
}
function getYoutubeId(url) {
  // watch?v=, watch?...&v=, youtu.be/, shorts/, embed/, live/ (i m.youtube.com)
  const m = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? m[1] : null;
}
function getEmbedUrl(url) {
  const yt = getYoutubeId(url);
  // youtube-nocookie: YouTube bez kolačića za praćenje, ne traži zaseban pristanak (consent.youtube.com) koji Firefox blokira
  if (yt) return `https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0&modestbranding=1&playsinline=1`;
  const vi = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vi) return `https://player.vimeo.com/video/${vi[1]}?autoplay=1&dnt=1`;
  return url;
}
document.getElementById('closeVideoBtn')?.addEventListener('click', () => {
  document.getElementById('videoIframe').src = '';
  closeModal('modalVideo');
});

// ===== MODAL =====
function openModal(id) { document.getElementById(id)?.classList.add('open'); }
window.closeModal = function(id) {
  document.getElementById(id)?.classList.remove('open');
  if (id === 'modalVideo') document.getElementById('videoIframe').src = '';
}
document.querySelectorAll('.modal-overlay').forEach(o => {
  o.addEventListener('click', e => {
    if (e.target === o) { o.classList.remove('open'); if (o.id === 'modalVideo') document.getElementById('videoIframe').src = ''; }
  });
});

// ===== HELPERS =====
function escHtml(str) {
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}
// Sigurno za ubacivanje u onclick="fn('...')" - HTML escape + escape apostrofa koji bi inače prerano zatvorio JS string
function escJsAttr(str) {
  return escHtml(str).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
function formatDatumHr(iso) {
  if (!iso) return '';
  const parts = String(iso).slice(0, 10).split('-');
  if (parts.length !== 3) return iso;
  const [y, m, d] = parts;
  return `${d}.${m}.${y}.`;
}
let toastTimer;
function showToast(msg, type = '') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast show ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.className = 'toast'; }, 3500);
}
