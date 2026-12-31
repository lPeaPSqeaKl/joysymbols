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
  part: `uniform sampler2D points, avant; uniform float garde; uniform int combien; uniform vec4 ta[12], tb[12];
float choisir(vec3 a) { float mx = max(a.r, max(a.g, a.b)), mn = min(a.r, min(a.g, a.b)), d = mx - mn + 1e-6;
  float t = mx == a.r ? (a.g - a.b) / d : mx == a.g ? 2. + (a.b - a.r) / d : 4. + (a.r - a.g) / d; t *= 60.; float s = d / (mx + 1e-6), m = 0.;
  for (int i = 0; i < combien; i++) { float c = (ta[i].x + ta[i].y) * .5, h = mod(t - c + 540., 360.) - 180. + c;
    m = max(m, rampe(h, ta[i].x, ta[i].z) * (1. - rampe(h, ta[i].y, ta[i].z)) * rampe(s, tb[i].x, tb[i].y) * rampe(mx, tb[i].z, tb[i].w)); }
  return m; }
void main() { ivec2 c = ivec2(gl_FragCoord.xy); float s = 0.;
  for (int j = 0; j < 4; j++) for (int i = 0; i < 2; i++) s += choisir(texelFetch(points, c * ivec2(2, 4) + ivec2(i, j), 0).rgb);
  s /= 8.; o = vec4(ranger(garde > 0. ? garde * sortir(texelFetch(avant, c, 0).rg) + (1. - garde) * s : s), 0., 1.); }`,
  // 5a. La lumière de chaque point par rapport à ses voisins.
  lumiere: `uniform sampler2D points; uniform vec4 lettre; uniform int voisins;
float y(ivec2 p) { vec3 a = texelFetch(points, clamp(p, ivec2(0), grille * ivec2(2, 4) - 1), 0).rgb; return max(a.r, max(a.g, a.b)); }
void main() { ivec2 p = ivec2(gl_FragCoord.xy); float s = 0.; int r = voisins / 2;
  for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++) s += y(p + ivec2(i, j));
  o = vec4(pow(clamp(lettre.x + (y(p) - s / float(voisins * voisins)) * lettre.y, lettre.z, 1.), lettre.w)); }`,
  // 4 et 5b. Force de la case, et symbole dont la forme ressemble le plus à sa lumière.
  signe: `uniform sampler2D part, lumiere, formes; uniform vec3 seuil; uniform float libre; uniform int graine, duree;
void main() { ivec2 c = ivec2(gl_FragCoord.xy); uint bord = melange(uint(c.x), uint(c.y), uint(graine));
  float force = clamp((sortir(texelFetch(part, c, 0).rg) - seuil.x - seuil.y * float(bord) / 65535.) * seuil.z, 0., 1.);
  if (force <= 0.) { o = vec4(0.); return; }
  vec4 a, b; float haut = 0.; ivec2 p = c * ivec2(2, 4);
  for (int k = 0; k < 4; k++) { a[k] = texelFetch(lumiere, p + ivec2(k % 2, k / 2), 0).r; b[k] = texelFetch(lumiere, p + ivec2(k % 2, 2 + k / 2), 0).r; haut = max(haut, max(a[k], b[k])); }
  int tour = duree > 0 ? (numero + int(bord * 1000u / 65535u)) / duree : 0, bon = 1; float pres = 1e9;
  for (int i = 1; i < 95; i++) { vec4 x = a * 1.12 - texelFetch(formes, ivec2(i, 0), 0), z = b * 1.12 - texelFetch(formes, ivec2(i, 1), 0);
    float d = dot(x, x) + dot(z, z) + libre * hasard(c, graine + 10 + tour * 97 + i); if (d < pres) { pres = d; bon = i; } }
  o = vec4(float(bon) / 255., haut, force, 1.); }`,
  // 6 et 7. La couleur, prise un peu à côté, et la pose sur la vraie image.
  pose: `uniform sampler2D source, points, signes, planche; uniform vec4 couleur; uniform vec3 fond; uniform int graine; uniform bool retourner;
void main() { ivec2 p = ivec2(gl_FragCoord.xy); if (retourner) p.y = sortie.y - 1 - p.y;
  vec3 v = texture(source, (vec2(p) + .5) / vec2(sortie)).rgb; ivec2 c = p / cellule; vec4 s = texelFetch(signes, c, 0); o = vec4(v, 1.); if (s.b <= 0.) return;
  float encre = clamp(texelFetch(planche, ivec2(int(s.r * 255. + .5) * cellule.x + p.x % cellule.x, p.y % cellule.y), 0).r * clamp(.2 + s.g, 0., 1.) * 1.35, 0., 1.);
  ivec2 q = clamp(p + ivec2(round((vec2(hasard(c, graine + 1), hasard(c, graine + 2)) * 2. - 1.) * couleur.x)), ivec2(0), sortie - 1);
  vec3 r = texture(points, (vec2(q) + .5) / vec2(grille * cellule)).rgb; float m = dot(r, vec3(1. / 3.)); r = clamp(m + (r - m) * couleur.y, 0., 1.);
  vec3 neuf = mix(r, v, fond.y) * fond.x * (1. - encre) + clamp(r * couleur.z + couleur.w, 0., 1.) * encre; o = vec4(mix(v, neuf, s.b * fond.z), 1.); }`
};

class Moteur {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: false, antialias: false, powerPreference: 'high-performance' });
    if (!g) throw new Error('webgl2');
    this.canvas = canvas; this.prog = {}; this.tex = {}; this.vus = new Map(); this.pret = Promise.resolve();
    const fait = (type, texte) => { const s = g.createShader(type); g.shaderSource(s, texte); g.compileShader(s); if (!g.getShaderParameter(s, g.COMPILE_STATUS) && !g.isContextLost()) throw new Error(g.getShaderInfoLog(s)); return s; };
    const sommet = fait(g.VERTEX_SHADER, '#version 300 es\nvoid main() { gl_Position = vec4(vec2(gl_VertexID & 1, gl_VertexID >> 1) * 4. - 1., 0., 1.); }');
    for (const n in PASSES) {
      const p = g.createProgram(); g.attachShader(p, sommet); g.attachShader(p, fait(g.FRAGMENT_SHADER, TETE + PASSES[n])); g.linkProgram(p);
      const u = {}; for (let i = g.getProgramParameter(p, g.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const a = g.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = g.getUniformLocation(p, a.name); }
      this.prog[n] = { p, u };
    }
    g.bindVertexArray(g.createVertexArray()); g.pixelStorei(g.UNPACK_ALIGNMENT, 1);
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
    const im = new Image(); im.src = b.image; await im.decode(); if (this.planche !== b) return this.pret;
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
    this.zero();
  }
  zero() { this.dernier = null; }
  passe(nom, cible, textures, reste) {
    const g = this.g, { p, u } = this.prog[nom]; g.useProgram(p); g.bindFramebuffer(g.FRAMEBUFFER, cible ? cible.f : null); g.viewport(0, 0, cible ? cible.a : this.w, cible ? cible.b : this.h);
    g.uniform2i(u.grille ?? null, this.c, this.r); g.uniform2i(u.cellule ?? null, this.cw, this.ch); g.uniform2i(u.sortie ?? null, this.w, this.h); g.uniform1i(u.numero ?? null, this.n);
    Object.entries(textures).forEach(([n, t], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t.t ?? t); g.uniform1i(u[n] ?? null, i); });
    reste?.(g, u); g.drawArrays(g.TRIANGLES, 0, 3);
  }
  /** image : vidéo, canvas ou image. temps : secondes dans la vidéo. original : montrer l'image sans symboles. */
  dessiner(image, temps, original = false) {
    const g = this.g, P = this.P, T = this.tex; if (!this.c) return;
    g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, T.source); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, image);
    const saut = this.dernier === null || temps < this.dernier || temps - this.dernier > .5, garde = saut ? 0 : P.temps.garde ** ((temps - this.dernier) * 30);
    this.dernier = temps; this.n = Math.round(temps * 30); this.cote = this.cote ? 0 : 1; const part = T['part' + this.cote], avant = T['part' + (1 - this.cote)], teintes = P.teintes.slice(0, 12), l = P.lettre, k = P.couleur;
    this.passe('points', T.points, { source: T.source });
    this.passe('part', part, { points: T.points, avant }, (g, u) => {
      g.uniform1f(u.garde, garde); g.uniform1i(u.combien, teintes.length); if (!teintes.length) return;
      g.uniform4fv(u.ta, teintes.flatMap(t => [t.de, t.a, t.bord, 0])); g.uniform4fv(u.tb, teintes.flatMap(t => [t.saturation, t.saturation_bord, t.lumiere, t.lumiere_bord]));
    });
    this.passe('lumiere', T.lumiere, { points: T.points }, (g, u) => { g.uniform4f(u.lettre, l.clarte, l.contraste, l.minimum, l.gamma); g.uniform1i(u.voisins, l.voisinage_points); });
    this.passe('signe', T.signes, { part, lumiere: T.lumiere, formes: T.formes }, (g, u) => {
      g.uniform3f(u.seuil, P.seuil.bas, P.seuil.hasard, P.seuil.pente); g.uniform1f(u.libre, l.hasard); g.uniform1i(u.graine, P.graine); g.uniform1i(u.duree, P.temps.images_par_lettre);
    });
    this.passe('pose', null, { source: T.source, points: T.points, signes: T.signes, planche: T.planche }, (g, u) => {
      g.uniform4f(u.couleur, k.glissement_px, k.saturation, k.encre, k.encre_plus / 255); g.uniform3f(u.fond, k.fond, k.fond_video ?? 0, original ? 0 : k.force ?? 1); g.uniform1i(u.graine, P.graine); g.uniform1i(u.retourner, 1);
    });
  }
}
