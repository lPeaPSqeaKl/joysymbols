// Une prise JoyMix : les WAV, TAKE.txt, et ce que chaque piste joue à chaque instant.
// Les fichiers sont lus par morceaux, jamais en entier en mémoire. Aucun réseau, aucune IA : seulement du calcul.
const BANDES = 12, PAS = 100; // 12 bandes de notes, 100 mesures par seconde

class Wav {
  static async ouvrir(f) {
    const w = new Wav(); w.f = f; const d = new DataView(await f.slice(0, 65536).arrayBuffer()), mot = i => String.fromCharCode(d.getUint8(i), d.getUint8(i + 1), d.getUint8(i + 2), d.getUint8(i + 3));
    if (d.byteLength < 44 || !/RIFF|RF64/.test(mot(0)) || mot(8) !== 'WAVE') throw new Error('wav');
    for (let i = 12; ;) {
      let e = d; if (i + 40 > d.byteLength) { const x = await f.slice(i, i + 64).arrayBuffer(); if (x.byteLength < 8) throw new Error('wav'); e = new DataView(x); }
      const o = e === d ? i : 0, nom = String.fromCharCode(...[0, 1, 2, 3].map(k => e.getUint8(o + k))), n = e.getUint32(o + 4, true);
      if (nom === 'fmt ') { let g = e.getUint16(o + 8, true); w.voies = e.getUint16(o + 10, true); w.hz = e.getUint32(o + 12, true); w.bloc = e.getUint16(o + 20, true); w.bits = e.getUint16(o + 22, true); if (g === 0xFFFE) g = e.getUint16(o + 32, true); w.flottant = g === 3; if (g !== 1 && g !== 3) throw new Error('wav'); }
      if (nom === 'data') { w.debut = i + 8; w.long = Math.floor(Math.min(n || Infinity, f.size - i - 8) / w.bloc); break; }
      i += 8 + n + n % 2; if (i >= f.size) throw new Error('wav');
    }
    w.duree = w.long / w.hz; return w;
  }
  /** Échantillons a à b, voies entrelacées. En dehors du fichier : silence. */
  async lire(a, b) {
    const s = new Float32Array((b - a) * this.voies), x = Math.max(0, Math.min(a, this.long)), y = Math.max(x, Math.min(b, this.long)); if (y <= x) return s;
    const d = await this.f.slice(this.debut + x * this.bloc, this.debut + y * this.bloc).arrayBuffer(), n = (y - x) * this.voies, o = (x - a) * this.voies;
    if (this.bits === 32 && this.flottant) s.set(new Float32Array(d, 0, n), o);
    else if (this.bits === 16) { const q = new Int16Array(d); for (let i = 0; i < n; i++) s[o + i] = q[i] / 32768; }
    else if (this.bits === 24) { const q = new Uint8Array(d); for (let i = 0; i < n; i++) s[o + i] = (q[3 * i] << 8 | q[3 * i + 1] << 16 | q[3 * i + 2] << 24) / 2147483648; }
    else if (this.bits === 32) { const q = new Int32Array(d); for (let i = 0; i < n; i++) s[o + i] = q[i] / 2147483648; }
    else throw new Error('wav'); return s;
  }
}

const FFT = 2048, COS = Float32Array.from({ length: FFT / 2 }, (_, i) => Math.cos(2 * Math.PI * i / FFT)), SIN = Float32Array.from({ length: FFT / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / FFT)), HANN = Float32Array.from({ length: FFT }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / FFT));
function fourier(re, im, cos = COS, sin = SIN) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let l = 2; l <= n; l <<= 1) { const m = l >> 1, p = n / l; for (let i = 0; i < n; i += l) for (let k = 0, q = 0; k < m; k++, q += p) { const a = i + k, b = a + m, x = re[b] * cos[q] - im[b] * sin[q], y = re[b] * sin[q] + im[b] * cos[q]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
const souffler = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); });

/** Force de chaque bande tous les centièmes de seconde. lire(a, b) donne du mono. */
async function bandes(lire, long, hz, progres) {
  const n = Math.ceil(long / hz * PAS) + 1, s = new Float32Array(n * BANDES), pas = hz / PAS, bord = Array.from({ length: BANDES + 1 }, (_, i) => 45 * (10000 / 45) ** (i / BANDES));
  const plage = bord.slice(0, -1).map((a, i) => { const x = Math.ceil(a * FFT / hz), y = Math.max(x + 1, Math.ceil(Math.max(bord[i + 1], a + 22) * FFT / hz)); return [x, Math.min(y, FFT / 2)]; }), re = new Float32Array(FFT), im = new Float32Array(FFT); let t = performance.now();
  for (let k = 0; k < n; k += 256) {
    const m = Math.min(256, n - k), a = Math.round(k * pas) - FFT / 2, d = await lire(a, Math.round((k + m) * pas) + FFT);
    for (let i = 0; i < m; i += 2) { // deux instants par transformée
      const p = Math.round((k + i) * pas) - FFT / 2 - a, q = Math.round((k + i + 1) * pas) - FFT / 2 - a; for (let j = 0; j < FFT; j++) { re[j] = d[p + j] * HANN[j]; im[j] = d[q + j] * HANN[j]; }
      fourier(re, im);
      for (let b = 0; b < BANDES; b++) { let x = 0, y = 0; const [u, v] = plage[b]; for (let j = u; j < v; j++) { const l = FFT - j, r1 = re[j] + re[l], i1 = im[j] - im[l], r2 = im[j] + im[l], i2 = re[l] - re[j]; x += r1 * r1 + i1 * i1; y += r2 * r2 + i2 * i2; } s[(k + i) * BANDES + b] = Math.sqrt(x / (v - u)) / 2; if (i + 1 < m) s[(k + i + 1) * BANDES + b] = Math.sqrt(y / (v - u)) / 2; }
    }
    if (performance.now() - t > 40) { progres?.(k / n); await souffler(); t = performance.now(); }
  }
  return s;
}
const centile = (v, p) => { const s = Float32Array.from(v).sort(); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] || 0; };
const lisser = (s, sigma) => { const r = Math.ceil(sigma * 4), g = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma))), t = g.reduce((a, b) => a + b); return s.map((_, i) => { let v = 0; for (let j = -r; j <= r; j++) v += g[j + r] * s[Math.max(0, Math.min(s.length - 1, i + j))]; return v / t; }); };

/** Même écoute que tracks.py : force de 0 à 1 environ, nette sur les attaques. */
function ecouter(s) {
  const n = s.length / BANDES, haut = []; for (let b = 0; b < BANDES; b++) haut.push(centile(Float32Array.from({ length: n }, (_, i) => s[i * BANDES + b]), .97)); const max = Math.max(...haut, 1e-9), o = new Float32Array(s.length);
  for (let b = 0; b < BANDES; b++) {
    const v = new Float32Array(n); for (let i = 0; i < n; i++) v[i] = Math.min(1.2, s[i * BANDES + b] / Math.max(haut[b], .12 * max)) ** .8;
    const saut = lisser(v.map((x, i) => Math.max(0, x - v[Math.max(0, i - 1)])), 1.2); for (let i = 0; i < n; i++) o[i * BANDES + b] = .75 * v[i] ** 1.4 + .9 * saut[i];
  }
  const g = [-2, -1, 0, 1, 2].map(k => Math.exp(-k * k / .98)), t = g.reduce((a, b) => a + b), l = new Float32Array(BANDES);
  for (let i = 0; i < n; i++) { let m = 0, x = 0; for (let b = 0; b < BANDES; b++) { let v = 0; for (let k = -2; k <= 2; k++) v += g[k + 2] * o[i * BANDES + Math.max(0, Math.min(BANDES - 1, b + k))]; l[b] = v / t; m += o[i * BANDES + b] / BANDES; x = Math.max(x, o[i * BANDES + b]); } for (let b = 0; b < BANDES; b++) o[i * BANDES + b] = .6 * l[b] + .4 * m + .12 * x; }
  const moyenne = new Float32Array(n), niveau = new Float32Array(n); for (let i = 0; i < n; i++) { let m = 0; for (let b = 0; b < BANDES; b++) m += o[i * BANDES + b]; moyenne[i] = m / BANDES; const v = Math.max(0, Math.min(1, moyenne[i] * 1.6 - .1)); niveau[i] = i ? Math.max(v, niveau[i - 1] * .955) : v; } // attaque nette, retombée douce
  const j = moyenne.map((x, i) => i < 3 ? 0 : Math.max(0, x - moyenne[i - 3])), sommet = centile(j, .992) + 1e-6, attaques = [];
  for (let i = 12; i < n - 12; i++) if (j[i] > .38 * sommet) { let ok = true; for (let k = -12; k <= 12 && ok; k++) if (j[i + k] > j[i]) ok = false; if (ok) attaques.push([i / PAS, Math.min(1, j[i] / sommet)]); }
  return { force: o, moyenne, niveau, attaques, n };
}

class Prise {
  /** fichiers : les WAV d'un dossier JoyMix, avec ou sans TAKE.txt. */
  static async ouvrir(fichiers, progres) {
    const p = new Prise(), note = fichiers.find(f => /^TAKE.*\.txt$/i.test(f.name)); let w = fichiers.filter(f => /\.wav$/i.test(f.name) && !/\((with|without) /i.test(f.name)).sort((a, b) => a.name.localeCompare(b.name, 'en', { numeric: true }));
    const partie = f => f.name.match(/ - part ?(\d+)/i)?.[1]; const parties = [...new Set(w.map(partie).filter(Boolean))]; p.parties = parties.length; if (parties.length > 1) w = w.filter(f => (partie(f) ?? parties[0]) === parties[0]);
    if (!w.length) throw new Error('rien'); const mix = w.find(f => /^00 MIX/i.test(f.name)); p.pistes = (w.length > 1 && mix ? w.filter(f => f !== mix) : w).slice(0, 8); p.trop = w.length - (mix ? 1 : 0) > 8;
    const texte = note ? await note.text() : ''; p.tempo = +(texte.match(/Tempo in FL:\s*([\d.]+)/)?.[1] ?? 0) || 0; p.nom = texte.replace(/^\uFEFF/, '').split(/\r?\n/)[0].trim() || (mix ?? w[0]).name.replace(/\.wav$/i, ''); p.noms = p.pistes.map(f => f.name.replace(/\.wav$/i, '').replace(/ - part.*$/i, '').replace(/^\d+ /, ''));
    p.wavs = await Promise.all(p.pistes.map(f => Wav.ouvrir(f))); p.mixes = mix ? [await Wav.ouvrir(mix)] : p.wavs; p.fichierMix = mix ?? (w.length === 1 ? w[0] : null); p.duree = Math.max(...p.mixes.map(x => x.duree)); p.hz = p.mixes[0].hz;
    p.sons = []; for (let i = 0; i < p.wavs.length; i++) p.sons.push(ecouter(await bandes(mono(p.wavs[i]), p.wavs[i].long, p.wavs[i].hz, q => progres?.((i + q) / (p.wavs.length + 1)))));
    p.brut = await bandes((a, b) => p.lireMono(a, b), Math.round(p.duree * p.hz), p.hz, q => progres?.((p.wavs.length + q) / (p.wavs.length + 1))); return p;
  }
  /** Le son du mix, stéréo entrelacé. Sans fichier MIX : la somme des pistes. */
  async lire(a, b) {
    const n = b - a, s = new Float32Array(n * 2);
    for (const w of this.mixes) { const d = await w.lire(a, b), v = w.voies; for (let i = 0; i < n; i++) { s[2 * i] += d[i * v]; s[2 * i + 1] += d[i * v + (v > 1 ? 1 : 0)]; } }
    if (this.mixes.length > 1) for (let i = 0; i < s.length; i++) s[i] = Math.max(-1, Math.min(1, s[i])); return s;
  }
  async lireMono(a, b) { const s = await this.lire(a, b), m = new Float32Array(b - a); for (let i = 0; i < m.length; i++) m[i] = (s[2 * i] + s[2 * i + 1]) / 2; return m; }
  /** Force moyenne ou niveau adouci d'une piste à un instant. */
  a(k, quoi, t) { const s = this.sons[k], x = t * PAS, i = Math.floor(x); if (i < 0 || i >= s.n - 1) return 0; return s[quoi][i] + (s[quoi][i + 1] - s[quoi][i]) * (x - i); }
}
const mono = w => async (a, b) => { const d = await w.lire(a, b); if (w.voies === 1) return d; const m = new Float32Array(b - a); for (let i = 0; i < m.length; i++) m[i] = (d[i * w.voies] + d[i * w.voies + 1]) / 2; return m; };

/** Où commence la vidéo dans la prise, en comparant les attaques des deux sons. Rend les lieux possibles, le meilleur d'abord : temps de la prise = temps de la vidéo + lieu. */
async function caler(video, lireVideo, hzVideo, prise) {
  const attaques = s => { const n = s.length / BANDES, o = []; for (let b = 1; b < BANDES; b++) { const h = centile(Float32Array.from({ length: n }, (_, i) => s[i * BANDES + b]), .95) + 1e-9, v = new Float32Array(n); let m = 0; for (let i = 1; i < n; i++) { v[i] = Math.max(0, Math.log1p(20 * s[i * BANDES + b] / h) - Math.log1p(20 * s[(i - 1) * BANDES + b] / h)); m += v[i] / n; } let e = 0; for (let i = 0; i < n; i++) { v[i] -= m; e += v[i] * v[i]; } e = Math.sqrt(e) + 1e-9; o.push(v.map(x => x / e)); } return o; };
  const A = attaques(prise.brut), B = attaques(video), n = A[0].length, m = B[0].length; let t = 1; while (t < n + m) t *= 2; const cos = Float64Array.from({ length: t / 2 }, (_, i) => Math.cos(2 * Math.PI * i / t)), sin = Float64Array.from({ length: t / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / t)), R = new Float64Array(t), I = new Float64Array(t);
  for (let b = 0; b < A.length; b++) { const ar = new Float64Array(t), ai = new Float64Array(t), br = new Float64Array(t), bi = new Float64Array(t); ar.set(A[b]); br.set(B[b]); fourier(ar, ai, cos, sin); fourier(br, bi, cos, sin); for (let i = 0; i < t; i++) { R[i] += ar[i] * br[i] + ai[i] * bi[i]; I[i] -= ai[i] * br[i] - ar[i] * bi[i]; } await souffler(); } // conjugué : la transformée directe sert d'inverse
  fourier(R, I, cos, sin); const lu = i => R[(i + t) % t], lieux = [];
  for (let i = -m + 100; i < n - 100; i++) { const commun = Math.min(n, i + m) - Math.max(0, i), v = lu(i); if (commun >= Math.min(m, n) * .4 && v > lu(i - 1) && v >= lu(i + 1)) lieux.push([i, v]); }
  lieux.sort((a, b) => b[1] - a[1]); const choix = []; for (const [i, v] of lieux) { if (choix.length === 12 || v < lieux[0][1] * .5) break; if (choix.every(c => Math.abs(c.i - i) > 15)) choix.push({ i, v }); }
  // Une musique en boucle se ressemble à plusieurs endroits : on départage en comparant toute la matière du son, bande par bande.
  const log = s => { const n = s.length / BANDES; return Array.from({ length: BANDES }, (_, b) => { const h = centile(Float32Array.from({ length: n }, (_, i) => s[i * BANDES + b]), .95) + 1e-9; return Float32Array.from({ length: n }, (_, i) => Math.log1p(10 * s[i * BANDES + b] / h)); }); }, P = log(prise.brut), V = log(video);
  for (const c of choix) { const a = Math.max(0, c.i), z = Math.min(n, c.i + m), k = z - a; let total = 0; for (let b = 1; b < BANDES; b++) { let x = 0, y = 0, xx = 0, yy = 0, xy = 0; for (let i = a; i < z; i++) { const p = P[b][i], q = V[b][i - c.i]; x += p; y += q; xx += p * p; yy += q * q; xy += p * q; } total += (xy - x * y / k) / (Math.sqrt((xx - x * x / k) * (yy - y * y / k)) + 1e-9); } c.note = total / (BANDES - 1); }
  choix.sort((a, b) => b.note - a.note); let bons = choix.filter(c => c.note > choix[0].note - .15).slice(0, 6);
  // Dernier départage, sur l'onde elle-même (à 8 kHz environ) : les mêmes notes rejouées ne donnent jamais tout à fait la même onde. Donne aussi le calage à la milliseconde.
  const N = 32768, demi = N / 2, co = Float64Array.from({ length: demi }, (_, i) => Math.cos(2 * Math.PI * i / N)), si = Float64Array.from({ length: demi }, (_, i) => -Math.sin(2 * Math.PI * i / N)), hz = 8000;
  const reduire = async (lire, deHz, t) => { const q = deHz / hz, a = Math.round(t * deHz), d = await lire(a, a + Math.ceil(demi * q) + 1), o = new Float64Array(N); for (let i = 0; i < demi; i++) { const x = Math.floor(i * q), y = Math.max(x + 1, Math.floor((i + 1) * q)); let v = 0; for (let j = x; j < y; j++) v += d[j]; o[i] = v / (y - x); } return o; };
  for (const c of bons) {
    const t0 = c.i / PAS, de = Math.max(0, -t0), a = Math.min(m / PAS, prise.duree - t0), places = [.1, .35, .6, .85].map(f => de + (a - de - demi / hz) * f).filter(x => x >= 0); c.onde = 0; c.fin = t0; let mieux = 0;
    for (const x of new Set(places)) {
      const A = await reduire((u, v) => prise.lireMono(u, v), prise.hz, t0 + x), B = await reduire(lireVideo, hzVideo, x), ai = new Float64Array(N), bi = new Float64Array(N); fourier(A, ai, co, si); fourier(B, bi, co, si); let haut = 0;
      for (let i = 0; i < N; i++) { const r = A[i] * B[i] + ai[i] * bi[i], j = ai[i] * B[i] - A[i] * bi[i]; A[i] = r; ai[i] = -j; haut = Math.max(haut, Math.hypot(r, j)); } for (let i = 0; i < N; i++) { const h = Math.hypot(A[i], ai[i]) + 1e-6 * haut; A[i] /= h; ai[i] /= h; }
      fourier(A, ai, co, si); let v = 0, k = 0; for (let i = -240; i <= 240; i++) { const q = A[(i + N) % N] / N; if (q > v) { v = q; k = i; } } c.onde += v / places.length; if (v > mieux) { mieux = v; c.fin = t0 + k / hz; } await souffler();
    }
  }
  bons.sort((a, b) => b.onde - a.onde); const net = bons[0]?.onde > .06 && bons[0].onde > 1.15 * (bons[1]?.onde ?? 0); if (bons[0]?.onde < .06) bons.sort((a, b) => b.note - a.note);
  return { lieux: bons.map(c => c.onde > .06 ? c.fin : c.i / PAS), note: choix[0]?.note ?? 0, sur: net };
}
