'use strict';
{
const $ = id => document.getElementById(id), video = $('video'), toile = $('image');
const LEVELS = [['doux', 'SOFT', 'Les symboles se lisent, mais ils appartiennent à la lumière.'], ['presque-rien', 'BARELY THERE', 'Des signes fins et rares, qu\'on découvre de près.'], ['grain-fin', 'FINE GRAIN', 'De tout petits symboles, comme une texture.']];
const TEINTES = { chaud: ['WARM', '#c9a469', 'Le bois, le beige, les lumières chaudes.'], jaune: ['YELLOW', '#e8c02c', 'Les jaunes francs.'], rouge: ['RED', '#d0402f', 'Les rouges francs.'], bleu: ['BLUE', '#3b7fd0', 'Les bleus francs.'] };
const TAILLES = ['6x11', '8x14', '10x18', '13x23', '16x29'], THEMES = ['#aee950', '#ffa140', '#5cccf2', '#c299ff'];
const FADERS = [['presence', 'PRESENCE', 100, 'La lumière des symboles par rapport à l\'image.', v => v + ' %'], ['quantite', 'AMOUNT', 100, 'La surface qui devient symbole.', v => v + ' %'], ['taille', 'SIZE', 4, 'La grandeur des symboles.', v => 'x' + (v + 1)], ['mouvement', 'MOTION', 100, 'À gauche les symboles sont figés, à droite ils changent souvent.', v => v ? v + ' %' : 'STILL']];
const DEPART = { niveau: 'doux', presence: 50, quantite: 50, taille: 2, mouvement: 50, teintes: { chaud: 1, jaune: 1, rouge: 1, bleu: 1 }, ajoutees: [] };

// ---------- les réglages, gardés sur l'appareil ----------
const lire = (k, d) => { try { return JSON.parse(localStorage.getItem('joysymbols.' + k)) ?? d; } catch { return d; } }, garder = (k, v) => { try { localStorage.setItem('joysymbols.' + k, JSON.stringify(v)); } catch { /* navigation privée */ } };
let R = { ...DEPART, ...lire('reglages', {}) }, passe = [], futur = [], theme = lire('theme', 0); if (!NIVEAUX[R.niveau]) R = { ...DEPART };
function protocole() {
  const P = structuredClone(NIVEAUX[R.niveau]), f = 2 ** ((R.presence - 50) / 25);
  P.couleur.encre = 1 + (P.couleur.encre - 1) * f; P.couleur.encre_plus *= f; P.seuil.bas = Math.max(.01, P.seuil.bas + (50 - R.quantite) / 50 * .16);
  P.temps.images_par_lettre = R.mouvement ? Math.max(1, Math.round(P.temps.images_par_lettre * 2 ** ((50 - R.mouvement) / 16))) : 0;
  P.teintes = [...P.teintes.filter(t => R.teintes[t.nom]), ...R.ajoutees.filter(t => t.oui)]; return P;
}
const planche = () => PLANCHES[TAILLES[R.taille]];
function changer(suite) { passe.push(JSON.stringify(R)); if (passe.length > 60) passe.shift(); futur = []; R = { ...R, ...suite }; appliquer(); }
function appliquer() { garder('reglages', R); moteur?.regler(protocole(), planche()); moteur?.pret.then(redessiner); montrer(); }
$('annuler').onclick = () => { if (passe.length) { futur.push(JSON.stringify(R)); R = JSON.parse(passe.pop()); appliquer(); } };
$('refaire').onclick = () => { if (futur.length) { passe.push(JSON.stringify(R)); R = JSON.parse(futur.pop()); appliquer(); } };

// ---------- les boutons ----------
const dire = t => { $('aide').textContent = t; }, bouton = (texte, aide, clic) => { const b = document.createElement('button'); b.append(texte); b.dataset.aide = aide; b.onclick = clic; return b; };
const pastille = c => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), d = document.createElementNS(s.namespaceURI, 'circle'); s.setAttribute('viewBox', '0 0 20 20'); for (const [k, v] of [['cx', 10], ['cy', 10], ['r', 9], ['fill', c]]) d.setAttribute(k, v); s.append(d); return s; };
document.addEventListener('pointerdown', e => { const b = e.target.closest?.('[data-aide]'); if (b) dire(b.dataset.aide); }); document.addEventListener('focusin', e => { if (e.target.dataset?.aide && e.target.matches(':focus-visible')) dire(e.target.dataset.aide); });
for (const [n, nom, aide] of LEVELS) { const b = bouton(nom, aide, () => changer({ niveau: n, taille: Math.max(0, TAILLES.indexOf(NIVEAUX[n].grille.cellule_largeur + 'x' + NIVEAUX[n].grille.cellule_hauteur)) })); b.className = 'choix'; b.dataset.n = n; $('niveaux').append(b); }
for (const [id, nom, max, aide, dit] of FADERS) {
  const l = document.createElement('label'), i = document.createElement('input'), o = document.createElement('output'); l.className = 'fader'; l.dataset.aide = aide; i.type = 'range'; i.max = max; i.id = id; let avant = null;
  i.oninput = () => { avant ??= JSON.stringify(R); R = { ...R, [id]: +i.value }; appliquer(); }; i.onchange = () => { if (avant) { passe.push(avant); futur = []; avant = null; montrer(); } }; i.montrer = () => { i.value = R[id]; i.style.setProperty('--n', R[id] / max * 100 + '%'); o.textContent = dit(R[id]); };
  l.append(nom, i, o); $('reglages').append(l);
}
THEMES.forEach((c, i) => { const b = bouton('', 'La couleur de l\'interface. Elle ne change pas la vidéo.', () => { theme = i; garder('theme', i); montrer(); }), p = document.createElement('i'); p.style.background = c; b.ariaLabel = ['Vert', 'Orange', 'Bleu', 'Violet'][i]; b.append(p); $('themes').append(b); });
let viser = false;
function montrer() {
  document.documentElement.dataset.theme = theme; [...$('themes').children].forEach((b, i) => b.ariaPressed = i === theme); for (const b of $('niveaux').children) b.ariaPressed = b.dataset.n === R.niveau; for (const [id] of FADERS) $(id).montrer();
  $('annuler').disabled = !passe.length; $('refaire').disabled = !futur.length;
  const b = Object.entries(TEINTES).map(([n, [nom, c, aide]]) => { const x = bouton(nom, aide, () => changer({ teintes: { ...R.teintes, [n]: R.teintes[n] ? 0 : 1 } })); x.prepend(pastille(c)); x.ariaPressed = !!R.teintes[n]; return x; });
  R.ajoutees.forEach((t, k) => { const x = bouton('MINE ' + (k + 1), 'Ta couleur. Touche pour l\'enlever ou la remettre.', () => changer({ ajoutees: R.ajoutees.map((u, j) => j === k ? { ...u, oui: !u.oui } : u) })); x.prepend(pastille(t.vue)); x.ariaPressed = !!t.oui; b.push(x); });
  for (const x of b) x.className = 'choix'; const a = bouton(viser ? 'TOUCH THE VIDEO' : 'ADD A COLOUR', 'Touche l\'endroit de la vidéo dont la couleur doit devenir symbole.', () => { viser = !viser; montrer(); }); a.id = 'ajouter'; a.ariaPressed = viser; $('couleurs').replaceChildren(...b, a); $('scene').classList.toggle('viser', viser);
}

// ---------- l'exemple dessiné, tant qu'aucune vidéo n'est ouverte ----------
const exemple = document.createElement('canvas'); exemple.width = 540; exemple.height = 960;
function dessinerExemple(t) {
  const c = exemple.getContext('2d'), g = (x0, y0, x1, y1, ...s) => { const d = c.createLinearGradient(x0, y0, x1, y1); s.forEach((k, i) => d.addColorStop(i / (s.length - 1), k)); return d; };
  c.globalAlpha = 1; c.fillStyle = g(0, 0, 0, 640, '#1d3e78', '#3f669c', '#8d94a4', '#e6b56a'); c.fillRect(0, 0, 540, 960);
  for (let i = 0; i < 7; i++) { c.globalAlpha = .13; c.fillStyle = i % 2 ? '#dfe4ee' : '#22304d'; for (let k = 0; k < 9; k++) { c.beginPath(); c.ellipse((i * 131 + k * 52 + t * (5 + i)) % 700 - 80, 110 + i * 52 + 14 * Math.sin(k * 2 + i), 74, 22 + 8 * Math.sin(k + i), 0, 0, 7); c.fill(); } }
  c.globalAlpha = 1; for (let i = 0; i < 6; i++) { const x = 270 + (i - 2.5) * 24 + 5 * Math.sin(t * .6 + i); c.globalAlpha = .34 + .1 * Math.sin(t + i * 2); c.fillStyle = g(0, 400, 0, 700, '#ffe28a', '#f0a02c'); c.beginPath(); c.moveTo(x - 7, 400); c.lineTo(x + 7, 400); c.lineTo(x + 24 + (i - 2.5) * 9, 700); c.lineTo(x - 24 + (i - 2.5) * 9, 700); c.fill(); }
  c.globalAlpha = 1; [['#54607a', 650, 26, 90], ['#384561', 690, 34, 140], ['#1b2430', 760, 40, 105]].forEach(([k, y, h, l], i) => { c.fillStyle = k; c.beginPath(); c.moveTo(0, 960); for (let x = 0; x <= 540; x += 10) c.lineTo(x, y - h * Math.sin(x / l + i * 2) - h * .4 * Math.sin(x / 37 + i)); c.lineTo(540, 960); c.fill(); });
}

// ---------- l'aperçu ----------
let moteur = null, fichier = null, compare = false, debut = 0, fin = Infinity, neuve = true;
try { moteur = new Moteur(toile); } catch { dire('Ce navigateur ne sait pas dessiner les symboles (WebGL2 manque). Essaie Safari ou Chrome à jour.'); }
const paire = x => Math.max(2, Math.round(x / 2) * 2);
function dimensions(w, h) { const k = Math.min(1080 / Math.min(w, h), 2400 / Math.max(w, h)); return [paire(w * k), paire(h * k)]; }
function tailler(w, h) { const [a, b] = dimensions(w, h); toile.style.setProperty('--k', a / b); moteur?.taille(a, b); }
function redessiner() { if (!moteur) return; moteur.zero(); if (fichier) { if (video.readyState >= 2) moteur.dessiner(video, video.currentTime, compare); } else moteur.dessiner(exemple, performance.now() / 1000, compare); }
const mmss = t => { t = Math.max(0, t || 0); return Math.floor(t / 60) + ':' + String(Math.floor(t % 60)).padStart(2, '0'); }, mms = t => mmss(t) + '.' + Math.floor(t % 1 * 10), jusqua = () => Math.min(fin, video.duration || 0);
let vu = -1;
function boucle() {
  requestAnimationFrame(boucle); if (!moteur || $('sortie').open || document.hidden) return;
  if (!fichier) { const t = performance.now() / 1000; if (t - vu < 1 / 31) return; vu = t; dessinerExemple(t); moteur.dessiner(exemple, t, compare); return; }
  if (!video.paused && !video.seeking && (video.currentTime >= jusqua() - .02 || video.currentTime < debut - .2)) video.currentTime = debut;
  if (video.readyState >= 2 && (neuve || video.currentTime !== vu)) { neuve = false; vu = video.currentTime; moteur.dessiner(video, vu, compare); $('temps').value = vu / video.duration * 1000; $('temps').style.setProperty('--n', vu / video.duration * 100 + '%'); $('heure').textContent = mmss(vu) + ' / ' + mmss(video.duration); }
}
function partie() { $('partie').textContent = debut > 0 || fin < Infinity ? `${mms(debut)} à ${mms(jusqua())}` : 'toute la vidéo'; }
video.onseeked = () => { neuve = true; moteur?.zero(); }; video.onplay = video.onpause = () => { $('jouer').ariaPressed = !video.paused; $('jouer').textContent = video.paused ? 'PLAY' : 'PAUSE'; };
video.onloadedmetadata = () => { if (!video.videoWidth) return video.onerror(); tailler(video.videoWidth, video.videoHeight); $('enregistrer').disabled = false; debut = 0; fin = Infinity; partie(); video.play().catch(() => {}); };
video.onerror = () => { if (!fichier) return; $('enregistrer').disabled = true; dire('Cet appareil ne sait pas lire cette vidéo. Essaie un fichier MP4 ou MOV.'); };
function ouvrir(f) { if (!f) return; if (video.src) URL.revokeObjectURL(video.src); fichier = f; $('nom').textContent = f.name; $('enregistrer').disabled = true; video.src = URL.createObjectURL(f); dire('La vidéo reste sur ton appareil. Choisis un niveau, puis SAVE VIDEO.'); }
$('ouvrir').onclick = () => $('fichier').click(); $('fichier').onchange = e => { ouvrir(e.target.files[0]); e.target.value = ''; };
document.addEventListener('dragover', e => e.preventDefault()); document.addEventListener('drop', e => { e.preventDefault(); ouvrir([...e.dataTransfer.files].find(f => f.type.startsWith('video/'))); });
$('jouer').onclick = () => { if (!fichier) return dire('C\'est un exemple dessiné. Ouvre ta vidéo avec OPEN VIDEO.'); video.paused ? video.play().catch(() => {}) : video.pause(); };
$('son').onclick = () => { video.muted = !video.muted; $('son').ariaPressed = !video.muted; };
$('temps').oninput = e => { if (fichier && video.duration) { video.pause(); video.currentTime = e.target.value / 1000 * video.duration; } };
$('debut').onclick = () => { if (fichier) { debut = Math.min(video.currentTime, video.duration - .2); if (fin <= debut + .1) fin = Infinity; partie(); } }; $('fin').onclick = () => { if (fichier && video.currentTime > debut + .1) { fin = video.currentTime; partie(); } }; $('tout').onclick = () => { debut = 0; fin = Infinity; partie(); };
const tenir = v => { compare = v; redessiner(); }; $('comparer').onpointerdown = e => { e.currentTarget.setPointerCapture(e.pointerId); tenir(true); }; $('comparer').onpointerup = $('comparer').onpointercancel = () => tenir(false); $('comparer').onkeydown = e => { if (e.key === ' ' && !e.repeat) tenir(true); }; $('comparer').onkeyup = () => tenir(false); $('comparer').oncontextmenu = e => e.preventDefault();

// Toucher la vidéo ajoute sa couleur.
toile.onclick = e => {
  if (!viser) return; const b = toile.getBoundingClientRect(), s = fichier ? video : exemple, w = fichier ? video.videoWidth : exemple.width, h = fichier ? video.videoHeight : exemple.height, n = Math.max(2, Math.round(Math.min(w, h) / 90));
  const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d'); c.drawImage(s, (e.clientX - b.left) / b.width * w - n / 2, (e.clientY - b.top) / b.height * h - n / 2, n, n, 0, 0, 8, 8);
  const d = c.getImageData(0, 0, 8, 8).data, m = [0, 1, 2].map(k => { let t = 0; for (let i = k; i < 256; i += 4) t += d[i]; return t / 64 / 255; }), mx = Math.max(...m), dl = mx - Math.min(...m), sat = dl / (mx + 1e-6);
  if (sat < .07 || mx < .06) return dire('Cet endroit est trop gris ou trop sombre pour être une couleur. Touche ailleurs.');
  if (R.ajoutees.length >= 4) return dire('Quatre couleurs à toi au maximum. Utilise UNDO pour en retirer une.');
  const t = Math.round(((mx === m[0] ? (m[1] - m[2]) / dl : mx === m[1] ? 2 + (m[2] - m[0]) / dl : 4 + (m[0] - m[1]) / dl) * 60 + 360) % 360); viser = false;
  changer({ ajoutees: [...R.ajoutees, { nom: 'ajoutee', oui: true, vue: `rgb(${m.map(x => Math.round(x * 255))})`, de: t - 14, a: t + 14, bord: 10, saturation: Math.max(.06, sat - .2), saturation_bord: .1, lumiere: Math.max(.06, mx - .28), lumiere_bord: .1 }] }); dire('Couleur ajoutée. UNDO pour revenir en arrière.');
};

// ---------- l'enregistrement : image par image, puis le son d'origine ----------
let conversion = null, rendu = null, lien = null;
async function enregistrer() {
  const M = Mediabunny; video.pause(); const boite = $('sortie'); boite.showModal(); $('titre').textContent = 'SAVING'; $('etat').textContent = 'Préparation...'; $('avance').style.width = 0; $('avance').parentElement.hidden = false; $('resultat').hidden = $('garder').hidden = $('partager').hidden = true; $('fermer').textContent = 'CANCEL'; rendu = null; let veille = null, annule = false;
  $('fermer').onclick = () => { annule = true; conversion?.cancel().catch(() => {}); boite.close(); };
  let travail = null;
  try {
    if (!('VideoEncoder' in window)) throw new Error('navigateur');
    try { veille = await navigator.wakeLock?.request('screen'); } catch { /* pas permis ici */ }
    const input = new M.Input({ source: new M.BlobSource(fichier), formats: M.ALL_FORMATS }), piste = await input.getPrimaryVideoTrack(); if (!piste || !await piste.canDecode()) throw new Error('lecture');
    const [w, h] = dimensions(video.videoWidth, video.videoHeight), debit = 12e6, codec = await M.getFirstEncodableVideoCodec(['avc', 'hevc'], { width: w, height: h, bitrate: debit }); if (!codec) throw new Error('navigateur');
    const but = document.createElement('canvas'); travail = new Moteur(but); travail.taille(w, h); travail.regler(protocole(), planche()); await travail.pret;
    const feuille = Object.assign(document.createElement('canvas'), { width: w, height: h }), encre = feuille.getContext('2d', { alpha: false }), t0 = debut, t1 = jusqua();
    const output = new M.Output({ format: new M.Mp4OutputFormat({ fastStart: 'in-memory' }), target: new M.BufferTarget() });
    conversion = await M.Conversion.init({ input, output, tracks: 'primary', trim: { start: t0, end: t1 }, video: { codec, bitrate: debit, forceTranscode: true, processedWidth: w, processedHeight: h, process: s => {
      if (travail.g.isContextLost()) throw new Error('memoire'); s.draw(encre, 0, 0, w, h); travail.dessiner(feuille, t0 + s.timestamp); return new M.VideoSample(but, { timestamp: s.timestamp, duration: s.duration });
    } } });
    const sansSon = conversion.discardedTracks.some(d => d.track.type === 'audio'); if (!conversion.isValid) throw new Error('navigateur'); if (annule) return;
    const depart = performance.now(); conversion.onProgress = p => { $('avance').style.width = p * 100 + '%'; const reste = (performance.now() - depart) / 1000 * (1 - p) / Math.max(p, .01); $('etat').textContent = `${Math.round(p * 100)} %` + (p > .05 ? `, encore ${reste < 60 ? Math.ceil(reste) + ' s' : Math.ceil(reste / 60) + ' min'}` : '') + '. Garde la page ouverte.'; };
    await conversion.execute(); if (annule) return;
    const nom = fichier.name.replace(/\.[^.]*$/, '') + ' - symbols.mp4'; rendu = new File([output.target.buffer], nom, { type: 'video/mp4' }); if (lien) URL.revokeObjectURL(lien); lien = URL.createObjectURL(rendu);
    $('titre').textContent = 'READY'; $('etat').textContent = `${(rendu.size / 1e6).toFixed(1)} Mo.` + (sansSon ? ' Attention : ce navigateur n\'a pas pu garder le son.' : ' Rien n\'a quitté ton appareil.'); $('avance').parentElement.hidden = true; $('resultat').src = lien; $('resultat').hidden = $('garder').hidden = false; $('fermer').textContent = 'CLOSE';
    $('partager').hidden = !navigator.canShare?.({ files: [rendu] });
  } catch (e) {
    if (annule) return; console.error(e); $('titre').textContent = 'NOT SAVED'; $('fermer').textContent = 'CLOSE'; $('avance').parentElement.hidden = true;
    $('etat').textContent = { navigateur: 'Ce navigateur ne sait pas créer la vidéo. Sur iPad il faut un système récent, sur Android ou PC, Chrome à jour.', lecture: 'Ce navigateur ne sait pas lire les images de ce fichier.', memoire: 'La puce graphique a manqué de mémoire. Ferme d\'autres pages, ou choisis une partie plus courte.' }[e.message] ?? 'L\'enregistrement s\'est arrêté. Essaie une partie plus courte. (' + e.message + ')';
  } finally { conversion = null; veille?.release?.(); travail?.g.getExtension('WEBGL_lose_context')?.loseContext(); neuve = true; }
}
$('enregistrer').onclick = enregistrer; $('sortie').oncancel = e => { e.preventDefault(); $('fermer').click(); }; $('sortie').onclose = () => $('resultat').pause();
$('garder').onclick = () => { const a = document.createElement('a'); a.href = lien; a.download = rendu.name; a.click(); }; $('partager').onclick = () => navigator.share({ files: [rendu] }).catch(() => {});

dessinerExemple(0); tailler(540, 960); appliquer(); boucle();
}
