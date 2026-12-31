// Le moteur : il remplace des couleurs choisies d'une image par des symboles, avec des règles fixes.
// Même algorithme que symboles.py. Tout se calcule sur la puce graphique de l'appareil.
//   const m = new Moteur(canvas); m.regler(protocole, planche); await m.pret; m.taille(1080, 1920);
//   m.dessiner(videoOuImage, secondes);

const TETE = `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform ivec2 grille, cellule, sortie; uniform int numero;
out vec4 o;
uint melange(uint x, uint y, uint k) {
  uint h = x * 374761393u + y * 668265263u + k * 2246822519u;
  h = (h ^ (h >> 13)) * 1274126177u; return (h ^ (h >> 16)) & 65535u;
}
float hasard(ivec2 c, int k) { return float(melange(uint(c.x), uint(c.y), uint(k))) / 65535.; }
float rampe(float x, float milieu, float large) { return clamp((x - milieu) / large + .5, 0., 1.); }
vec2 ranger(float x) { float v = floor(clamp(x, 0., 1.) * 65535. + .5); return vec2(floor(v / 256.), mod(v, 256.)) / 255.; }
float sortir(vec2 v) { return (floor(v.x * 255. + .5) * 256. + floor(v.y * 255. + .5)) / 65535.; }
`;

const PASSES = {
  // 1. La grille : couleur moyenne de 2 x 4 points par case.
  points: `uniform sampler2D source;
void main() { vec2 pas = vec2(cellule) / vec2(2., 4.), coin = floor(gl_FragCoord.xy) * pas; vec3 s = vec3(0.);
  for (int j = 0; j < 5; j++) for (int i = 0; i < 5; i++) s += texture(source, (coin + (vec2(i, j) + .5) / 5. * pas) / vec2(sortie)).rgb;
  o = vec4(s / 25., 1.); }`,
  // 2 et 3. Part de chaque case qui a une des couleurs choisies, lissée dans le temps.
  part: `uniform sampler2D points, avant; uniform float garde; uniform int combien; uniform vec4 ta[12], tb[12]; uniform float niveau[12];
vec2 choisir(vec3 a) { float mx = max(a.r, max(a.g, a.b)), mn = min(a.r, min(a.g, a.b)), d = mx - mn + 1e-6;
  float t = mx == a.r ? (a.g - a.b) / d : mx == a.g ? 2. + (a.b - a.r) / d : 4. + (a.r - a.g) / d; t *= 60.; float s = d / (mx + 1e-6), m = 0., q = 0., l = 0.;
  for (int i = 0; i < combien; i++) { float c = (ta[i].x + ta[i].y) * .5, h = mod(t - c + 540., 360.) - 180. + c;
    float x = rampe(h, ta[i].x, ta[i].z) * (1. - rampe(h, ta[i].y, ta[i].z)) * rampe(s, tb[i].x, tb[i].y) * rampe(mx, tb[i].z, tb[i].w); m = max(m, x); q += x; l += x * niveau[i]; }
  return vec2(m, m * l / max(q, 1e-6)); }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); vec2 z = vec2(0.);
  for (int j = 0; j < 4; j++) for (int i = 0; i < 2; i++) z += choisir(texelFetch(points, c * ivec2(2, 4) + ivec2(i, j), 0).rgb);
  float s = z.x / 8.; o = vec4(ranger(garde > 0. ? garde * sortir(texelFetch(avant, c, 0).rg) + (1. - garde) * s : s), z.y / max(z.x, 1e-6), 1.); }`,
  // 5a. La lumière de chaque point par rapport à ses voisins.
  lumiere: `uniform sampler2D points; uniform vec4 lettre; uniform int voisins;
float y(ivec2 p) { vec3 a = texelFetch(points, clamp(p, ivec2(0), grille * ivec2(2, 4) - 1), 0).rgb; return max(a.r, max(a.g, a.b)); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float s = 0.; int r = voisins / 2;
  for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) s += y(p + ivec2(i, j));
  o = vec4(pow(clamp(lettre.x + (y(p) - s / float(voisins * voisins)) * lettre.y, lettre.z, 1.), lettre.w)); }`,
  // 4 et 5b. Force de la case, et symbole dont la forme ressemble le plus à sa lumière.
  signe: `uniform sampler2D part, lumiere, formes; uniform vec3 seuil; uniform float libre; uniform int graine, duree; uniform bool musique;
void main() { ivec2 c = ivec2(gl_FragCoord.xy); uint bord = melange(uint(c.x), uint(c.y), uint(graine));
  float force = clamp((sortir(texelFetch(part, c, 0).rg) - seuil.x - seuil.y * float(bord) / 65535.) * seuil.z, 0., 1.);
  float vie = musique ? texelFetch(part, c, 0).b : 0.; if (musique) force *= .1 + .9 * vie;
  if (force <= 0.) { o = vec4(0.); return; }
  vec4 a, b; float haut = 0.; ivec2 p = c * ivec2(2, 4);
  for (int k = 0; k < 4; k++) { a[k] = texelFetch(lumiere, p + ivec2(k % 2, k / 2), 0).r; b[k] = texelFetch(lumiere, p + ivec2(k % 2, 2 + k / 2), 0).r; haut = max(haut, max(a[k], b[k])); }
  int tour = duree > 0 ? (numero + int(bord * 1000u / 65535u)) / duree : 0, bon = 1; float pres = 1e9;
  for (int i = 1; i < 95; i++) { vec4 x = a * 1.12 - texelFetch(formes, ivec2(i, 0), 0), z = b * 1.12 - texelFetch(formes, ivec2(i, 1), 0);
    float d = dot(x, x) + dot(z, z) + libre * hasard(c, graine + 10 + tour * 97 + i); if (d < pres) { pres = d; bon = i; } }
  o = vec4(float(bon) / 255., haut, force, vie); }`,
  // 6 et 7. La couleur, prise un peu à côté, et la pose sur la vraie image.
  pose: `uniform sampler2D source, points, signes, planche; uniform vec4 couleur; uniform vec3 fond; uniform int graine; uniform bool retourner;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); if (retourner) p.y = sortie.y - 1 - p.y;
  vec3 v = texture(source, (vec2(p) + .5) / vec2(sortie)).rgb; ivec2 c = p / cellule; vec4 s = texelFetch(signes, c, 0); o = vec4(v, 1.); if (s.b <= 0.) return;
  float encre = clamp(texelFetch(planche, ivec2(int(s.r * 255. + .5) * cellule.x + p.x % cellule.x, p.y % cellule.y), 0).r * clamp(.2 + s.g, 0., 1.) * 1.35, 0., 1.);
  ivec2 q = clamp(p + ivec2(round((vec2(hasard(c, graine + 1), hasard(c, graine + 2)) * 2. - 1.) * couleur.x)), ivec2(0), sortie - 1);
  vec3 r = texture(points, (vec2(q) + .5) / vec2(grille * cellule)).rgb; float m = dot(r, vec3(1. / 3.)); r = clamp(m + (r - m) * couleur.y, 0., 1.);
  vec3 neuf = mix(r, v, fond.y) * fond.x * (1. - encre) + clamp(r * couleur.z * (1. + .55 * s.a) + couleur.w * (1. + 2. * s.a), 0., 1.) * encre; o = vec4(mix(v, neuf, s.b * fond.z), 1.); }`,
  // ---- Les anneaux : une prise dessinée en symboles, un anneau par piste. ----
  // Lettre de chaque case, d'après la lumière du dessin.
  lettres: `uniform sampler2D monde, formes; const float BARRES[6] = float[6](41., 76., 92., 59., 61., 1.);
void main() { ivec2 c = ivec2(gl_FragCoord.xy), p = c * ivec2(2, 4); vec4 a, b; float haut = 0.;
  for (int k = 0; k < 4; k++) { a[k] = texelFetch(monde, p + ivec2(k % 2, k / 2), 0).a * 2.; b[k] = texelFetch(monde, p + ivec2(k % 2, 2 + k / 2), 0).a * 2.; haut = max(haut, max(a[k], b[k])); }
  if (haut < .035) { o = vec4(0.); return; }
  vec4 va = min(a * 1.15, 1.1), vb = min(b * 1.15, 1.1); int tour = (int(melange(uint(c.x), uint(c.y), 7u) % 896u) + numero) / 14 % 64, bon = 14; float pres = 1e9;
  for (int i = 1; i < 95; i++) { vec4 x = va - texelFetch(formes, ivec2(i, 0), 0), z = vb - texelFetch(formes, ivec2(i, 1), 0); float barre = 0.; for (int k = 0; k < 5; k++) if (float(i) == BARRES[k]) barre = .55;
    float d = dot(x, x) + dot(z, z) + .42 * (hasard(ivec2(tour, i), 99) + barre); if (d < pres) { pres = d; bon = i; } }
  float plein = dot(texelFetch(formes, ivec2(bon, 0), 0) + texelFetch(formes, ivec2(bon, 1), 0), vec4(.125)); o = vec4(float(bon) / 255., haut * .5, plein * .5, 1.); }`,
  encre: `uniform sampler2D monde, lettres;
void main() { ivec2 c = ivec2(gl_FragCoord.xy), p = c * ivec2(2, 4); vec4 s = vec4(0.); for (int j = 0; j < 4; j++) for (int i = 0; i < 2; i++) { vec4 m = texelFetch(monde, p + ivec2(i, j), 0); s += vec4(m.rgb, 1.) * (m.a + 1e-4); }
  vec4 l = texelFetch(lettres, c, 0); o = vec4(s.rgb / s.a, l.r > 0. ? clamp(.28 + 1.9 * l.g, 0., 1.) * l.b : 0.); }`,
  halo: `uniform sampler2D encre;
void main() { ivec2 c = ivec2(gl_FragCoord.xy); vec4 s = vec4(0.); for (int j = -3; j <= 3; j++) for (int i = -5; i <= 5; i++) { float g = exp(-float(i * i) / 6.2 - float(j * j) / 1.92); vec4 e = texelFetch(encre, clamp(c + ivec2(i, j), ivec2(0), grille - 1), 0); s += vec4(e.rgb * e.a, 1.) * g; } o = vec4(s.rgb / s.a, 1.); }`,
  // Le bord de la vidéo, en lettres qui s'éteignent dans le noir.
  bord: `uniform sampler2D points, formes; uniform float pouls[16]; uniform vec3 plan; uniform vec2 matiere;
float fin(ivec2 c) { return hasard(c, 51); }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); float h = ((float(c.y) + .5) * float(cellule.y) - plan.x) / (plan.y - plan.x); if (h < -.3) { o = vec4(0.); return; } if (h > 3.2) { o = vec4(0., 0., 1., 1.); return; }
  float doux = 0.; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) doux += fin(c + ivec2(i, j)) / 9.; doux = clamp((doux - .5) * 1.9 + .5, 0., 1.);
  float n = fin(c), m = .5 * n + .5 * doux, q = clamp((h + .4) / 1.4, 0., 1.) * 15., p = mix(pouls[int(q)], pouls[min(15, int(q) + 1)], fract(q)), vrai = clamp((h - .30 - (.62 + 1.1 * matiere.y) * m - .16 * p) * 3.2, 0., 1.);
  float v = clamp(h * 1.35 + .10 * p, 0., 1.), vie = v * v * (3. - 2. * v) * (.70 + .55 * p) * clamp((clamp(.06 + 1.5 * h + .38 * p, 0., 1.1) - (n + .06 * sin(float(numero) * .11 + 40. * n))) * 6., 0., 1.);
  ivec2 o0 = (c - ivec2(0, int(plan.z))) * ivec2(2, 4); vec4 a, b; float haut = 0.;
  for (int k = 0; k < 8; k++) { vec3 e = texelFetch(points, clamp(o0 + ivec2(k % 2, k / 2), ivec2(0), grille * ivec2(2, 4) - 1), 0).rgb; float l = clamp(.10 + .85 * dot(e, vec3(1. / 3.)), 0., .95) * vie; haut = max(haut, l); if (k < 4) a[k] = l; else b[k - 4] = l; }
  if (haut < .035) { o = vec4(0., 0., vrai, 1.); return; } int tour = (int(melange(uint(c.x), uint(c.y), 7u) % 896u) + numero) / 14 % 64, bon = 1; float pres = 1e9;
  for (int i = 1; i < 95; i++) { vec4 x = a * 1.15 - texelFetch(formes, ivec2(i, 0), 0), z = b * 1.15 - texelFetch(formes, ivec2(i, 1), 0); float d = dot(x, x) + dot(z, z) + .3 * hasard(ivec2(tour, i), 99); if (d < pres) { pres = d; bon = i; } }
  o = vec4(float(bon) / 255., haut, vrai, 1.); }`,
  ecrit: `uniform sampler2D texte; uniform ivec2 coin, etendue; void main() { ivec2 p = ivec2(int(gl_FragCoord.x), sortie.y - 1 - int(gl_FragCoord.y)) - coin; o = p.y < 0 || p.y >= etendue.y ? vec4(0.) : texelFetch(texte, p, 0); }`,
  scene: `uniform sampler2D lettres, encre, halo, planche, video, points, bord; uniform bool filme; uniform vec3 plan; uniform vec2 matiere; uniform float dessus;
float trait(float n, ivec2 p) { return texelFetch(planche, ivec2(int(n * 255. + .5) * cellule.x + p.x % cellule.x, p.y % cellule.y), 0).r; }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); p.y = sortie.y - 1 - p.y; ivec2 c = p / cellule; vec4 l = texelFetch(lettres, c, 0);
  vec3 a = trait(l.r, p) * (l.r > 0. ? clamp(.28 + 1.9 * l.g, 0., 1.) : 0.) * texelFetch(encre, c, 0).rgb + texture(halo, (vec2(p) + .5) / vec2(grille * cellule)).rgb * .55; const float noir = 5. / 255.;
  if (!filme) { o = vec4(a + noir, 1.); return; }
  vec4 b = texelFetch(bord, c, 0); ivec2 q = p - ivec2(0, int(plan.z) * cellule.y); float f = clamp((float(p.y) - plan.x) / (plan.y - plan.x) * 1.25, 0., 1.); f = f * f * (3. - 2. * f);
  float doux = clamp((float(p.y) - plan.x) / (plan.y - plan.x), 0., 1.); b.b = mix(doux * doux * (3. - 2. * doux), b.b, matiere.x); f *= matiere.x; // peu de symboles : un simple fondu
  vec3 v = q.y < 0 ? vec3(0.) : texelFetch(video, q, 0).rgb, k = texture(points, (vec2(q) + .5) / vec2(grille * cellule)).rgb + .047, r = v * b.b + (noir + f * k * trait(b.r, p) * (b.r > 0. ? clamp(.28 + .95 * b.g, 0., 1.) : 0.)) * (1. - b.b);
  // Les anneaux dans la vidéo : la lumière autour d'eux s'assombrit un peu, puis leurs lettres se posent dessus.
  vec3 lueur = texture(halo, (vec2(p) + .5) / vec2(grille * cellule)).rgb; float d = b.b * dessus, ombre = clamp(max(lueur.r, max(lueur.g, lueur.b)) * 3.4, 0., .62), plein = clamp(max(a.r, max(a.g, a.b)) * 1.5, 0., 1.);
  r *= 1. - ombre * d; r = mix(r, a * 1.25, plein * d); o = vec4(max(r, (a + noir) * (1. - b.b)), 1.); }`
};

// Le corps d'un anneau. Chaque point de l'anneau garde le son joué quand la tête de lecture est passée.
const ANNEAU = [`#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
uniform sampler2D sons; uniform int piste; uniform float tete, ecart, rayon, accent; uniform vec4 cadre; uniform mat3 tourne; uniform vec3 teinte; out vec4 trait;
const float TAU = 6.2831853; const int NV = 40; const float NU = 560.;
float bosse(float u, float v) { float x = mod(tete - u, TAU) / TAU * 511., b = (1. - abs(1. - mod(v, TAU) / 3.14159265)) * 11.; int i = min(int(x), 510), k = min(int(b), 10); float f = x - float(i), g = b - float(k); int y = piste * 12 + k;
  return mix(mix(texelFetch(sons, ivec2(i, y), 0).r, texelFetch(sons, ivec2(i + 1, y), 0).r, f), mix(texelFetch(sons, ivec2(i, y + 1), 0).r, texelFetch(sons, ivec2(i + 1, y + 1), 0).r, f), g); }
vec3 lieu(float u, float v) { float b = bosse(u, v) * mix(.45, 1., accent), r = rayon + ecart * (.16 + .20 * clamp(b, 0., 1.3)) * cos(v); return vec3(r * cos(u), r * sin(u), (.03 + .42 * b) * max(sin(v), 0.) + .03 * sin(v)); }
void main() { int i = gl_VertexID / NV, j = gl_VertexID % NV; float u = float(i) / NU * TAU, v = float(j) / float(NV) * TAU, du = TAU / NU, dv = TAU / float(NV);
  float b = bosse(u, v), age = mod(tete - u, TAU) / TAU; vec3 P = tourne * lieu(u, v), N = normalize(cross(tourne * (lieu(u + du, v) - lieu(u - du, v)), tourne * (lieu(u, v + dv) - lieu(u, v - dv))) + 1e-9); if (N.z < 0.) N = -N;
  float lit = pow(clamp(dot(N, vec3(-.45, -.62, .64)), 0., 1.), 1.4), pres = clamp((P.z + 1.3) / 2.6, 0., 1.), frais = exp(-age * 9.), c = .42 + .58 * exp(-age * 2.); c *= 1. - clamp(frais * b - .3, 0., .6);
  float bord = 1. - abs(N.z), L = 1.25 * (.16 + .85 * lit + .16 * bord * bord) * (.34 + .66 * pres) * (.55 + .75 * b) * (.66 + .34 * exp(-age * 2.)) + frais * (.18 + .75 * b);
  trait = vec4(mix(vec3(.88), teinte, c * mix(.6, 1., accent)), L * mix(.38, 1., accent)); float k = 4.6 / (4.6 - P.z);
  gl_Position = vec4((.5 + P.x * k * cadre.x) * 2. - 1., (cadre.y + P.y * k * cadre.x * cadre.z) * 2. - 1., -P.z * .4, 1.); }`,
`#version 300 es
precision highp float; in vec4 trait; out vec4 o; void main() { o = vec4(trait.rgb, clamp(trait.a * .5, 0., 1.)); }`];
const GRAIN = `#version 300 es
precision highp float; layout(location = 0) in vec4 lieu; layout(location = 1) in vec3 teinte; out vec4 trait; void main() { trait = vec4(teinte, lieu.w); gl_Position = vec4(lieu.xyz, 1.); gl_PointSize = 1.; }`;
const COULEURS_PISTES = [[255, 84, 58], [52, 176, 255], [255, 206, 64], [92, 230, 130], [190, 110, 255], [255, 120, 190], [70, 230, 220], [255, 150, 60]];
const tirage = graine => () => { graine = graine + 0x6D2B79F5 | 0; let t = Math.imul(graine ^ graine >>> 15, 1 | graine); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const cloche = r => Math.sqrt(-2 * Math.log(r() + 1e-9)) * Math.cos(6.2831853 * r());
const ETOILES = (() => { const r = tirage(7); return Array.from({ length: 1200 }, () => { const v = [cloche(r), cloche(r), cloche(r)], n = Math.hypot(...v); return [...v.map(x => x / n), r() ** 3, 1 + Math.floor(r() * 8)]; }); })();

class Moteur {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('webgl2');
    this.canvas = canvas; this.prog = {}; this.tex = {}; this.vus = new Map(); this.pret = Promise.resolve();
    const fait = this.fait = (type, texte) => { const s = g.createShader(type); g.shaderSource(s, texte); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); return s; };
    const sommet = fait(g.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }');
    this.lier = (nom, haut, bas) => {
      const p = g.createProgram(); g.attachShader(p, haut); g.attachShader(p, fait(g.FRAGMENT_SHADER, bas)); g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS) && !g.isContextLost()) throw new Error(g.getProgramInfoLog(p));
      const u = {}; for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const a = g.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = g.getUniformLocation(p, a.name); }
      this.prog[nom] = { p, u };
    };
    this.sommet = sommet; for (const n of ['points', 'part', 'lumiere', 'signe', 'pose']) this.lier(n, sommet, TETE + PASSES[n]);
    this.vide = g.createVertexArray(); g.bindVertexArray(this.vide); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
    this.tex.source = this.nouvelle(g.LINEAR); this.tex.planche = this.nouvelle(g.NEAREST); this.tex.formes = this.nouvelle(g.NEAREST);
  }
  nouvelle(filtre) {
    const g = this.g, t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t);
    for (const [k, v] of [[g.TEXTURE_MIN_FILTER, filtre], [g.TEXTURE_MAG_FILTER, filtre], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, k, v);
    return t;
  }
  regler(P, planche) {
    this.P = P; if (planche !== this.planche) { this.planche = planche; this.pret = this.charger(planche); } this.zero();
  }
  async charger(b) {
    const im = new Image(); im.src = b.image; await Promise.all([im.decode(), document.fonts?.load('500 29px JoyLettres', 'aé').catch(() => {})]); if (this.planche !== b) return this.pret;
    const g = this.g, d = new Float32Array(95 * 2 * 4);
    for (let i = 0; i < 95; i++) for (let k = 0; k < 8; k++) d[(k < 4 ? i : 95 + i) * 4 + k % 4] = b.formes[i * 8 + k];
    g.bindTexture(g.TEXTURE_2D, this.tex.planche); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
    g.bindTexture(g.TEXTURE_2D, this.tex.formes); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA32F, 95, 2, 0, g.RGBA, g.FLOAT, d);
    this.cw = b.cw; this.ch = b.ch; this.grille();
  }
  taille(w, h) { this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h; this.grille(); }
  grille() {
    if (!this.w || !this.cw) return;
    const g = this.g, c = this.c = Math.ceil(this.w / this.cw), r = this.r = Math.ceil(this.h / this.ch);
    for (const [n, a, b, f] of [['points', 2 * c, 4 * r, g.LINEAR], ['lumiere', 2 * c, 4 * r, g.NEAREST], ['part0', c, r, g.NEAREST], ['part1', c, r, g.NEAREST], ['signes', c, r, g.NEAREST]]) {
      if (this.tex[n]) { g.deleteTexture(this.tex[n].t); g.deleteFramebuffer(this.tex[n].f); }
      const t = this.nouvelle(f); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, a, b); const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      this.tex[n] = { t, f: fb, a, b };
    }
    this.places = null; this.zero();
  }
  zero() { this.dernier = null; }
  /** Une prise JoyMix : { prise, facon: 'image' | 'pistes' | 'anneaux', liens: [nom de couleur par piste], accent: numéro ou -1 }, ou null. */
  musique(m) { this.M = m; }
  // Tout ce que les anneaux demandent en plus, préparé seulement quand on s'en sert.
  preparer() {
    const g = this.g, T = this.tex, { c, r } = this; if (!this.prog.scene) {
      for (const n of ['lettres', 'encre', 'halo', 'bord', 'scene']) this.lier(n, this.sommet, TETE + PASSES[n]); this.lier('anneau', this.fait(g.VERTEX_SHADER, ANNEAU[0]), ANNEAU[1]); this.lier('grain', this.fait(g.VERTEX_SHADER, GRAIN), ANNEAU[1]);
      const NU = 560, NV = 40, ix = new Uint16Array(NU * NV * 6); for (let i = 0, k = 0; i < NU; i++) for (let j = 0; j < NV; j++) { const a = i * NV + j, b = (i + 1) % NU * NV + j, d = i * NV + (j + 1) % NV, e = (i + 1) % NU * NV + (j + 1) % NV; ix.set([a, b, d, b, e, d], k); k += 6; }
      this.maille = g.createVertexArray(); g.bindVertexArray(this.maille); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, ix, g.STATIC_DRAW); this.nIx = ix.length;
      this.grains = g.createVertexArray(); g.bindVertexArray(this.grains); this.tampon = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, this.tampon); g.enableVertexAttribArray(0); g.vertexAttribPointer(0, 4, g.FLOAT, false, 28, 0); g.enableVertexAttribArray(1); g.vertexAttribPointer(1, 3, g.FLOAT, false, 28, 16); g.bindVertexArray(this.vide);
      T.sons = this.nouvelle(g.NEAREST);
    }
    if (this.places === c + 'x' + r + 'x' + this.w + 'x' + this.h) return; this.places = c + 'x' + r + 'x' + this.w + 'x' + this.h;
    for (const [n, a, b, f] of [['monde', 2 * c, 4 * r, g.NEAREST], ['lettres', c, r, g.NEAREST], ['encre', c, r, g.NEAREST], ['halo', c, r, g.LINEAR], ['bord', c, r, g.NEAREST], ['film', this.w, this.h, g.NEAREST]]) {
      if (T[n]) { g.deleteTexture(T[n].t); g.deleteFramebuffer(T[n].f); } const t = this.nouvelle(f); g.texStorage2D(g.TEXTURE_2D, 1, g.RGBA8, a, b); const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, t, 0);
      if (n === 'monde') { if (this.fondeur) g.deleteRenderbuffer(this.fondeur); g.bindRenderbuffer(g.RENDERBUFFER, this.fondeur = g.createRenderbuffer()); g.renderbufferStorage(g.RENDERBUFFER, g.DEPTH_COMPONENT16, a, b); g.framebufferRenderbuffer(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.RENDERBUFFER, this.fondeur); } T[n] = { t, f: fb, a, b };
    }
  }
  anneaux(t, filme) {
    this.preparer(); const g = this.g, T = this.tex, { prise, accent } = this.M, n = prise.sons.length, TAU = 2 * Math.PI, temps = prise.temps(t), phase = TAU * temps / 32; // un tour d'anneau = 2 mesures, au tempo du moment
    const B = { lieu: .4167, doux: .1667, lettres: .6, dessus: 0, cadre: .156, taille: 1, ...this.M.bord }, large = Math.max(.17, Math.min(.42, .335 * Math.max(B.lieu / .4167, B.dessus))) * B.taille;
    const cadre = filme ? [large, Math.max(B.lieu * .5, .04 + large * .5) + (B.haut ?? 0), this.w / this.h] : [.4, .47, this.w / this.h], ecart = n > 1 ? .74 / n : .5, rayon = k => 1.12 - ecart * (k + .5), force = k => accent < 0 || accent >= n || accent === k ? 1 : 0;
    // Ce que chaque piste a joué pendant le dernier tour, le plus récent à gauche.
    const L = 512, d = this.sons?.length === L * 12 * n ? this.sons : this.sons = new Float32Array(L * 12 * n);
    const quand = Float64Array.from({ length: L }, (_, i) => prise.seconde(temps - i / (L - 1) * 8)); for (let k = 0; k < n; k++) { const s = prise.sons[k]; for (let i = 0; i < L; i++) { const x = quand[i] * 100, j = Math.floor(x), f = x - j, dans = j >= 0 && j < s.n - 1; for (let b = 0; b < 12; b++) d[(k * 12 + b) * L + i] = dans ? s.force[j * 12 + b] * (1 - f) + s.force[j * 12 + 12 + b] * f : 0; } }
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T.sons); g.texImage2D(g.TEXTURE_2D, 0, g.R32F, L, 12 * n, 0, g.RED, g.FLOAT, d);
    const a = .24 * Math.sin(phase + .6), b = .86 + .16 * Math.sin(phase), [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(phase), Math.sin(phase)];
    const R = [[ca * cc - sa * cb * sc, -ca * sc - sa * cb * cc, sa * sb], [sa * cc + ca * cb * sc, -sa * sc + ca * cb * cc, -ca * sb], [sb * sc, sb * cc, cb]], va = (x, y, z) => R.map(l => l[0] * x + l[1] * y + l[2] * z);
    g.bindFramebuffer(g.FRAMEBUFFER, T.monde.f); g.viewport(0, 0, T.monde.a, T.monde.b); g.enable(g.DEPTH_TEST); g.clearColor(1, 1, 1, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT);
    // Poussière au loin, et lettres qui s'envolent à chaque attaque.
    const p = []; for (const [x, y, z, l, v] of ETOILES) { const q = va(x, y, z); p.push(q[0] * .95 * 2, (.46 + q[1] * .62) * 2 - 1, .9, (.05 + .5 * l) * (.55 + .45 * (.5 + .5 * Math.sin(v * 3 * phase + v))) / 2, .745, .745, .745); }
    for (let k = 0; k < n; k++) for (const [h, f] of prise.sons[k].attaques) {
      const age = t - h; if (age >= 1.5) continue; if (age < 0) break; const ici = prise.temps(h), r = tirage(Math.round(h * 100) * 9 + k), c = COULEURS_PISTES[k].map(x => x / 255), m = Math.round((40 + 130 * f) * (force(k) ? 1 : .3)), e = (1 - Math.exp(-2.4 * age)) * (.45 + .55 * f);
      for (let i = 0; i < m; i++) { const u = TAU * ici / 8 + cloche(r) * .07, v = r() * .8 + .2, x = Math.cos(u), y = Math.sin(u), q = va(x * rayon(k) + (x * .55 + cloche(r) * .42) * v * e, y * rayon(k) + (y * .55 + cloche(r) * .42) * v * e, .12 + (cloche(r) * .42 + .55) * v * e), w = 4.6 / (4.6 - q[2]), hue = .35 + .65 * v;
        p.push((.5 + q[0] * w * cadre[0]) * 2 - 1, (cadre[1] + q[1] * w * cadre[0] * cadre[2]) * 2 - 1, -q[2] * .4, .95 * (1 - age / 1.5) ** 1.4 * (.5 + .5 * f) * (.5 + .5 * v) / 2 * 2 * (force(k) ? 1 : .4), ...c.map(z => z * hue + .92 * (1 - hue))); }
    }
    g.bindVertexArray(this.grains); g.bindBuffer(g.ARRAY_BUFFER, this.tampon); g.bufferData(g.ARRAY_BUFFER, new Float32Array(p), g.DYNAMIC_DRAW); g.useProgram(this.prog.grain.p); g.drawArrays(g.POINTS, 0, p.length / 7);
    const { p: A, u } = this.prog.anneau; g.useProgram(A); g.bindVertexArray(this.maille); g.uniform1i(u.sons, 0); g.uniform1f(u.tete, ((TAU * temps / 8) % TAU + TAU) % TAU); g.uniform1f(u.ecart, ecart); g.uniform4f(u.cadre, ...cadre, 0); g.uniformMatrix3fv(u.tourne, true, R.flat());
    for (let k = 0; k < n; k++) { g.uniform1i(u.piste, k); g.uniform1f(u.rayon, rayon(k)); g.uniform1f(u.accent, force(k)); g.uniform3f(u.teinte, ...COULEURS_PISTES[k].map(x => x / 255)); g.drawElements(g.TRIANGLES, this.nIx, g.UNSIGNED_SHORT, 0); }
    g.disable(g.DEPTH_TEST); g.bindVertexArray(this.vide);
    this.passe('lettres', T.lettres, { monde: T.monde, formes: T.formes }); this.passe('encre', T.encre, { monde: T.monde, lettres: T.lettres }); this.passe('halo', T.halo, { encre: T.encre });
    const debutBord = B.lieu - B.doux / 2, plan = [debutBord * this.h, (debutBord + Math.max(.004, B.doux)) * this.h, Math.round(Math.max(0, Math.min(B.cadre, debutBord)) * this.h / this.ch)], matiere = [Math.min(1, B.lettres / .6), Math.max(0, (B.lettres - .6) / .4)], textures = { lettres: T.lettres, encre: T.encre, halo: T.halo, planche: T.planche };
    if (filme) {
      const pouls = Array.from({ length: 16 }, (_, i) => Math.max(0, Math.min(1, prise.a(0, 'moyenne', t - (1 - (i / 15 * 1.4 - .4)) * .38) * 1.7 - .15)));
      this.passe('bord', T.bord, { points: T.points, formes: T.formes }, (g, u) => { g.uniform1fv(u.pouls, pouls); g.uniform3f(u.plan, ...plan); g.uniform2f(u.matiere, ...matiere); }); Object.assign(textures, { video: T.film, points: T.points, bord: T.bord });
    }
    this.passe('scene', null, textures, (g, u) => { g.uniform1i(u.filme, filme ? 1 : 0); g.uniform3f(u.plan, ...plan); g.uniform2f(u.matiere, ...matiere); g.uniform1f(u.dessus, B.dessus); if (!filme) for (const n of ['video', 'points', 'bord']) g.uniform1i(u[n], 0); });
  }
  // Les mots de la prise : nom, date, pistes, tonalité, tempo. Chaque nom s'éclaire quand sa piste joue.
  ecrire(t, noir) {
    const { prise: p, montre: m, accent } = this.M; if (!m) return; const u = Math.min(this.w, this.h) / 1080, haut = this.h > this.w * 1.4, bord = Math.round(70 * u), ligne = Math.round((noir ? 46 : 50) * u), corps = Math.round((noir ? 29 : 33) * u), clair = noir ? 0 : .5; // sur une vidéo : plus grand, plus clair, avec une ombre
    const pistes = m.noms || m.qui ? p.noms.map((nom, k) => ({ nom: m.noms ? nom : '', qui: m.qui ? p.qui[k] : '', c: COULEURS_PISTES[k], v: Math.round((accent < 0 || accent === k ? 1 : .35) * ((noir ? .5 : .72) + (noir ? .5 : .28) * p.a(k, 'niveau', t)) * 12) / 12 })).filter(x => x.nom || x.qui) : [];
    const bpm = m.bpm && p.bpm(t) ? (Math.round(p.bpm(t) * 10) / 10).toString() + ' BPM' : '', droite = [bpm, m.mesure ? `bar ${Math.floor(Math.max(0, p.temps(t) + 1e-6) / 4) + 1}.${Math.floor(Math.max(0, p.temps(t) + 1e-6) % 4) + 1}` : '', ...(m.cle && p.cle ? p.cle.split(/(?= or )/).map(x => x.trim()) : [])].filter(Boolean), n = Math.max(pistes.length, droite.length);
    if (n) this.bloc('bas', JSON.stringify([pistes, droite, u]), n * ligne + 2 * corps, Math.round(this.h * (haut ? .835 : .95)) - n * ligne - corps, (c, W) => {
      c.textBaseline = 'middle'; pistes.forEach((x, i) => { const y = corps + (i + n - pistes.length + .5) * ligne; c.textAlign = 'left'; c.fillStyle = `rgba(${x.c.map(z => Math.round(z + (255 - z) * Math.max(clair, .25 * Math.max(0, x.v - .5) * 2)))}, ${x.v})`; c.fillText(x.nom, bord, y); if (x.qui) { c.fillStyle = `rgba(235, 235, 235, ${.35 + .4 * x.v})`; c.fillText(x.qui, bord + (x.nom ? c.measureText(x.nom + '  ').width : 0), y); } });
      c.textAlign = 'right'; droite.forEach((x, i) => { c.fillStyle = `rgba(240, 240, 240, ${i && noir ? .72 : .96})`; c.fillText(x, W - bord, corps + (i + n - droite.length + .5) * ligne); });
    }, corps, noir);
    if (m.titre) this.bloc('haut', JSON.stringify([p.titre, p.date, u]), ligne + 2 * corps, Math.round(this.h * (haut ? .118 : .04)), (c, W) => { c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = 'rgba(240, 240, 240, .95)'; c.fillText(p.titre, bord, corps + ligne / 2, W * .62); c.textAlign = 'right'; c.fillStyle = 'rgba(240, 240, 240, .72)'; c.fillText(p.date, W - bord, corps + ligne / 2); }, corps, noir);
  }
  bloc(nom, cle, h, y, dessin, corps, noir) {
    const g = this.g, T = this.tex, b = (this.blocs ??= {})[nom] ??= { feuille: document.createElement('canvas') }; if (!this.prog.ecrit) this.lier('ecrit', this.sommet, TETE + PASSES.ecrit); T['mots' + nom] ??= this.nouvelle(g.NEAREST); cle += noir + '|' + this.w;
    if (b.cle !== cle) {
      b.cle = cle; const f = b.feuille; if (f.width !== this.w || f.height !== h) { f.width = this.w; f.height = h; } const c = f.getContext('2d'); c.clearRect(0, 0, f.width, h); c.font = `500 ${corps}px JoyLettres, monospace`; if (!noir) { c.shadowColor = 'rgba(0, 0, 0, .9)'; for (const x of [1.1, .5, .16]) { c.shadowBlur = corps * x; dessin(c, this.w); } c.shadowColor = 'transparent'; } else dessin(c, this.w);
      g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T['mots' + nom]); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, f); g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }
    g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA); g.enable(g.SCISSOR_TEST); g.scissor(0, this.h - y - h, this.w, h); this.passe('ecrit', null, { texte: T['mots' + nom] }, (g, u) => { g.uniform2i(u.coin, 0, y); g.uniform2i(u.etendue, this.w, h); }); g.disable(g.SCISSOR_TEST); g.disable(g.BLEND);
  }
  passe(nom, cible, textures, reste) {
    const g = this.g, { p, u } = this.prog[nom]; g.useProgram(p); g.bindFramebuffer(g.FRAMEBUFFER, cible ? cible.f : null); g.viewport(0, 0, cible ? cible.a : this.w, cible ? cible.b : this.h);
    g.uniform2i(u.grille ?? null, this.c, this.r); g.uniform2i(u.cellule ?? null, this.cw, this.ch); g.uniform2i(u.sortie ?? null, this.w, this.h); g.uniform1i(u.numero ?? null, this.n);
    Object.entries(textures).forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t.t ?? t); g.uniform1i(u[n] ?? null, i); });
    reste?.(g, u); g.drawArrays(g.TRIANGLES, 0, 3);
  }
  /** image : vidéo, canvas ou image, ou null pour les anneaux seuls. temps : secondes dans la vidéo. original : montrer l'image sans symboles. decalage : temps de la prise moins temps de la vidéo. */
  dessiner(image, temps, original = false, decalage = 0) {
    const g = this.g, P = this.P, T = this.tex, M = this.M; if (!this.c) return; const tm = temps + decalage, anneaux = M?.facon === 'anneaux' && !original, pistes = M?.facon === 'pistes';
    if (!image) { this.n = Math.round(temps * 30); if (M) { this.anneaux(tm, false); this.ecrire(tm, true); } return; } if (anneaux) this.preparer();
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T.source); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
    const saut = this.dernier === null || temps < this.dernier || temps - this.dernier > .5, garde = saut ? 0 : P.temps.garde ** ((temps - this.dernier) * 30);
    this.dernier = temps; this.n = Math.round(temps * 30); this.cote = this.cote ? 0 : 1; const part = T['part' + this.cote], avant = T['part' + (1 - this.cote)], teintes = P.teintes.slice(0, 12), l = P.lettre, k = P.couleur;
    this.passe('points', T.points, { source: T.source });
    this.passe('part', part, { points: T.points, avant }, (g, u) => {
      g.uniform1f(u.garde, garde); g.uniform1i(u.combien, teintes.length); if (!teintes.length) return;
      const niveau = teintes.map(t => { if (!pistes) return 1; let v = 0, lie = false; for (let k = 0; k < M.prise.sons.length; k++) if (M.liens[k] === t.cle) { lie = true; v = Math.max(v, M.prise.a(k, 'niveau', tm) * (M.accent < 0 || M.accent === k ? 1 : .35)); } return lie ? v : .25; });
      g.uniform1fv(u.niveau, niveau); g.uniform4fv(u.ta, teintes.flatMap(t => [t.de, t.a, t.bord, 0])); g.uniform4fv(u.tb, teintes.flatMap(t => [t.saturation, t.saturation_bord, t.lumiere, t.lumiere_bord]));
    });
    this.passe('lumiere', T.lumiere, { points: T.points }, (g, u) => { g.uniform4f(u.lettre, l.clarte, l.contraste, l.minimum, l.gamma); g.uniform1i(u.voisins, l.voisinage_points); });
    this.passe('signe', T.signes, { part, lumiere: T.lumiere, formes: T.formes }, (g, u) => {
      g.uniform3f(u.seuil, P.seuil.bas, P.seuil.hasard, P.seuil.pente); g.uniform1f(u.libre, l.hasard); g.uniform1i(u.graine, P.graine); g.uniform1i(u.duree, P.temps.images_par_lettre); g.uniform1i(u.musique, pistes ? 1 : 0);
    });
    this.passe('pose', anneaux ? T.film : null, { source: T.source, points: T.points, signes: T.signes, planche: T.planche }, (g, u) => {
      g.uniform4f(u.couleur, k.glissement_px, k.saturation, k.encre, k.encre_plus / 255); g.uniform3f(u.fond, k.fond, k.fond_video ?? 0, original ? 0 : k.force ?? 1); g.uniform1i(u.graine, P.graine); g.uniform1i(u.retourner, anneaux ? 0 : 1);
    });
    if (anneaux) this.anneaux(tm, true); if (M && !original) this.ecrire(tm, false);
  }
}
