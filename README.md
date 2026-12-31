# JoySymbols

Des couleurs choisies d'une vidéo deviennent des symboles, dans les couleurs de la vidéo elle-même.
Tout suit des règles fixes exécutées par du code, sans IA.

**La page :** https://lpeapsqeakl.github.io/joysymbols/

## Avec une prise JoyMix

OPEN TAKE ouvre tous les fichiers d'une prise : `00 MIX.wav`, les pistes et `TAKE.txt`.

- **Sans vidéo** : la page fait l'image elle-même, un anneau de symboles par piste, avec le son du mix.
- **Avec une vidéo** : elle trouve l'endroit de la prise en comparant les deux sons, et met le son propre à la place de celui de la vidéo. PICTURE laisse l'image tranquille, TRACKS allume une couleur par piste, RINGS met les anneaux au-dessus.

**Entre les anneaux et la vidéo** (RINGS, vidéo verticale) : trois départs, SHORT, LONG et INSIDE (les anneaux dans la vidéo), puis EDGE (où passe la limite), SOFTNESS (à quelle vitesse la vidéo devient noire), LETTERS (d'un simple fondu à des symboles qui mangent la vidéo), OVER (les anneaux entrent dans la vidéo), RINGS, HEIGHT et FRAMING. Glisser le doigt sur l'image déplace la limite.

Toucher une piste la met en avant à l'image. Le son ne change pas.

**Écrit dans la vidéo**, au choix : noms des pistes, tonalité, tempo (il suit les changements), mesure, titre et date, musiciens (éteint au départ). Tout vient de `TAKE.txt`, ou des étiquettes des WAV s'il manque. La tonalité est seulement celle notée par les musiciens, jamais celle que JoyMix croit entendre. Les moments marqués pendant la prise deviennent des boutons.

## Tes vidéos restent chez toi

La vidéo est lue, transformée et enregistrée par le navigateur, sur l'appareil. La page n'a pas le droit de contacter un serveur (règle `connect-src 'none'` dans `docs/index.html`). Les réglages sont gardés dans le navigateur.

## Dans Obsidian, avec BRAT

1. Installer le plugin BRAT et l'activer.
2. BRAT > Add beta plugin > `lPeaPSqeaKl/joysymbols`.
3. Le bouton en forme de film ouvre la page dans le navigateur. Une commande écrit le lien dans une note.

## Ce qu'il y a ici

| Fichier | Rôle |
| --- | --- |
| `docs/` | la page, publiée par GitHub Pages |
| `docs/moteur.js` | les règles, en WebGL2 |
| `docs/prise.js` | lecture des WAV, écoute des pistes, calage avec la vidéo |
| `docs/donnees.js` | les trois niveaux et les planches de lettres |
| `docs/horsligne.js` | garde la page sur l'appareil pour l'ouvrir sans internet |
| `docs/page.js`, `docs/style.css` | l'écran, dans le style des plugins JOY |
| `main.js`, `manifest.json` | le plugin Obsidian |

Nouvelle version du plugin : changer `version` dans `manifest.json` et `versions.json`. La publication pour BRAT se fait toute seule. La page, elle, est à jour dès que `docs/` change.

## Navigateurs

Il faut WebGL2 et WebCodecs : Chrome récent, ou Safari récent. Sur les iPad plus anciens, l'enregistrement peut manquer ou perdre le son ; la page le dit.

## Outils des autres

- [Mediabunny](https://mediabunny.dev), MPL-2.0 (`docs/mediabunny-LICENSE.txt`)
- Fira Sans, SIL Open Font License (`docs/FiraSans-OFL.txt`)
- [@mediabunny/aac-encoder](https://www.npmjs.com/package/@mediabunny/aac-encoder), MPL-2.0, avec une partie de FFmpeg, LGPL-2.1 (`docs/aac-ffmpeg-LGPL.txt`). Chargé seulement si le navigateur ne sait pas écrire le son AAC
- Les lettres des planches et les mots écrits dans la vidéo viennent de JetBrains Mono, SIL Open Font License (`docs/JetBrainsMono-OFL.txt`)
