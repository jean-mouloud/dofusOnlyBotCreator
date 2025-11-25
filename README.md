# Dofus Map - Application Windows

Application Windows pour recréer la carte des ressources du jeu vidéo Dofus, avec possibilité d'ajouter des flèches de navigation et d'exporter en fichier Lua.

## Fonctionnalités

- ✅ Affichage de la carte du monde Dofus avec les tuiles depuis l'API DofusDB
- ✅ Filtres de ressources par profession (Alchimiste, Pêcheur, Paysan, Bûcheron, Mineur)
- ✅ Filtres par type de ressource (Poissons, Céréales, Bois, Minerais, Herbes)
- ✅ Mode édition pour ajouter des flèches de direction sur chaque case
- ✅ Export en fichier Lua compatible avec les scripts Owl

## Installation

1. Installer les dépendances :
```bash
npm install
```

2. Lancer l'application :
```bash
npm start
```

## Utilisation

### Affichage de la carte

- La carte se charge automatiquement au démarrage
- Utilisez la molette de la souris ou les barres de défilement pour naviguer
- Les coordonnées de la case survolée s'affichent en bas de l'écran

### Filtres de ressources

- **Professions** : Cliquez sur les boutons pour filtrer par profession
- **Types de ressources** : Cochez/décochez les cases pour afficher/masquer les types de ressources

### Mode édition

1. Cliquez sur le bouton "Mode Édition" pour activer le mode édition
2. Cliquez sur une case de la carte pour ajouter une flèche
3. Cliquez plusieurs fois sur la même case pour changer la direction (↑ → ↓ ←)
4. Cliquez encore pour supprimer la flèche

### Export en Lua

1. Ajoutez des flèches sur la carte en mode édition
2. Cliquez sur "Exporter en Lua"
3. Choisissez l'emplacement et le nom du fichier
4. Le fichier sera généré au format compatible avec les scripts Owl

## Format d'export Lua

Le fichier généré suit le format de l'exemple `exemples/bambou.lua` :

```lua
function move()
	return {
		{map = "20,-29", changeMap = "bottom", gather = true},
		{map = "20,-28", changeMap = "bottom", gather = true},
		-- ...
	}
end
```

Chaque flèche ajoutée sur la carte correspond à une instruction de mouvement dans le fichier Lua.

## Structure du projet

- `main.js` - Processus principal Electron
- `index.html` - Interface utilisateur
- `renderer.js` - Logique de la carte et des interactions
- `styles.css` - Styles de l'interface
- `exemples/bambou.lua` - Exemple de fichier Lua

## Technologies utilisées

- Electron - Framework pour applications desktop
- API DofusDB - Source des données de la carte

## Notes

- Les données de ressources sont actuellement simulées. Pour une intégration complète avec l'API DofusDB, il faudrait accéder aux endpoints qui fournissent les coordonnées exactes des ressources.
- Les IDs de map dans l'export Lua utilisent les coordonnées. Pour utiliser les vrais IDs de map, il faudrait une table de correspondance.

## Licence

MIT



