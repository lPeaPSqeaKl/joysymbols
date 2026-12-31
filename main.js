'use strict';
// Un bouton et deux commandes. Le plugin ne lit aucune note et n'envoie rien :
// il ouvre une adresse, ou l'écrit à l'endroit du curseur si on le demande.
const { Plugin } = require('obsidian');
const ADRESSE = 'https://lpeapsqeakl.github.io/joysymbols/';

module.exports = class JoySymbols extends Plugin {
  onload() {
    const ouvrir = () => window.open(ADRESSE, '_blank');
    this.addRibbonIcon('film', 'JoySymbols : ouvrir dans le navigateur', ouvrir);
    this.addCommand({ id: 'ouvrir', name: 'Ouvrir dans le navigateur', callback: ouvrir });
    this.addCommand({ id: 'lien', name: 'Écrire le lien dans la note', editorCallback: editor => editor.replaceSelection(`[JoySymbols](${ADRESSE})`) });
  }
};
