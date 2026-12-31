# JoySymbols

Des couleurs choisies d'une vidéo deviennent des symboles, dans les couleurs de la vidéo elle-même.
Tout suit des règles fixes exécutées par du code, sans IA.

**La page :** https://lpeapsqeakl.github.io/joysymbols/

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
- Les lettres des planches viennent de JetBrains Mono, SIL Open Font License
