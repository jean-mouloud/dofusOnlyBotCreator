const { ipcRenderer } = require('electron');

// Configuration de la carte complète
// Images disponibles de 1 à 480 via https://api.dofusdb.fr/img/worlds/1/0.6/x.jpg
const TILE_SIZE = 250; // Taille d'une image de tuile en pixels (250x250)
const TILES_PER_ROW = 20; // Nombre d'images par ligne
const TOTAL_TILES = 480; // Nombre total d'images (1 à 480)
const TOTAL_ROWS = TOTAL_TILES / TILES_PER_ROW; // 24 lignes

// Taille de la carte complète
const MAP_WIDTH = TILES_PER_ROW * TILE_SIZE; // 5000px
const MAP_HEIGHT = TOTAL_ROWS * TILE_SIZE; // 6000px

// Configuration des cases de jeu sur la carte complète
const GAME_CELL_WIDTH = 42; // Largeur d'une case de jeu en pixels
const GAME_CELL_HEIGHT = 30; // Hauteur d'une case de jeu en pixels

// Position de la première case de jeu
// La première case commence à pixel (53, 75) de l'image 1 (qui est à pixel 0,0 de la carte complète)
// Cette première case a pour coordonnée (-92, -97)
const FIRST_CELL_PIXEL_X = 53; // Position X en pixels de la première case dans la carte complète
const FIRST_CELL_PIXEL_Y = 75; // Position Y en pixels de la première case dans la carte complète
const FIRST_CELL_GAME_X = -92; // Coordonnée X de jeu de la première case
const FIRST_CELL_GAME_Y = -97; // Coordonnée Y de jeu de la première case

const WORLD_ID = 1;
const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.0;
const ZOOM_STEP = 0.1;
// Centre initial de la carte en coordonnées
// D'après DofusDB, les tuiles visibles vont de pixelX=-2174 à -424
// Pour avoir des tuiles à gauche visibles, on doit centrer sur une coordonnée négative
// Si on veut que pixelX=-1674 soit visible (tuile visible à gauche sur DofusDB):
// mapX = (-1674 - MAP_ORIGIN_PIXEL_X) / TILE_SIZE = (-1674 - (-11)) / 250 = -1663 / 250 ≈ -6.65
// On centre autour de mapX=-8 pour avoir plus de tuiles à gauche
// Centre initial de la vue
const INITIAL_CENTER_X = 0; // Centre initial en coordonnées de jeu
const INITIAL_CENTER_Y = 0; // Centre initial en coordonnées de jeu

// État de l'application
let editMode = false;
let selectedResources = new Set(['fish', 'cereals', 'wood', 'ore', 'herbs']);
let activeProfession = null;
let mapData = new Map(); // Map<coords, {resources: [], arrow: null}>
let arrowSequence = []; // Séquence des flèches pour l'export
let currentZoom = 1.0;

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    setupEventListeners();
    loadMapTiles();
});

// Initialiser la carte
function initializeMap() {
    const mapGrid = document.getElementById('map-grid');
    if (!mapGrid) {
        console.error('map-grid element not found!');
        return;
    }
    
    console.log('Initialisation de la carte...');
    
    // Créer un conteneur pour les tuiles (comme worldmap-map-container)
    const tileContainer = document.createElement('div');
    tileContainer.className = 'tile-container';
    tileContainer.id = 'tile-container';
    tileContainer.style.position = 'absolute';
    tileContainer.style.top = '0px';
    tileContainer.style.left = '0px';
    mapGrid.appendChild(tileContainer);
    
    // Créer une grille de tuiles basée sur les positions en pixels
    // On génère les tuiles autour de la zone visible
    // Augmenter rangeX pour avoir plus de tuiles à gauche
    const rangeX = 40; // Nombre de colonnes (augmenté pour voir la partie gauche)
    const rangeY = 30; // Nombre de lignes
    
    console.log(`Création de ${rangeX * rangeY} tuiles...`);
    
    // Générer les tuiles en utilisant un système de grille
    let tileCount = 0;
    for (let gridY = 0; gridY < rangeY; gridY++) {
        for (let gridX = 0; gridX < rangeX; gridX++) {
            // Convertir la position de grille en coordonnées de carte
            const mapX = INITIAL_CENTER_X + (gridX - Math.floor(rangeX / 2));
            const mapY = INITIAL_CENTER_Y + (gridY - Math.floor(rangeY / 2));
            
            // Position en pixels pour l'affichage
            // La coordonnée de carte (0,0) correspond à la position pixel (MAP_ORIGIN_PIXEL_X, MAP_ORIGIN_PIXEL_Y)
            // Chaque unité de coordonnée de carte = TILE_SIZE pixels
            const pixelX = MAP_ORIGIN_PIXEL_X + (mapX * TILE_SIZE);
            const pixelY = MAP_ORIGIN_PIXEL_Y + (mapY * TILE_SIZE);
            
            const tile = createTileFromPixelPosition(pixelX, pixelY, mapX, mapY);
            tileContainer.appendChild(tile);
            tileCount++;
        }
    }
    
    console.log(`${tileCount} tuiles créées`);
    
    // Calculer le centre en pixels pour centrer la carte
    // Le centre (0, 0) en coordonnées de carte correspond à la position pixel (MAP_ORIGIN_PIXEL_X, MAP_ORIGIN_PIXEL_Y)
    const centerPixelX = MAP_ORIGIN_PIXEL_X + (INITIAL_CENTER_X * TILE_SIZE);
    const centerPixelY = MAP_ORIGIN_PIXEL_Y + (INITIAL_CENTER_Y * TILE_SIZE);
    
    console.log(`Centre calculé: pixel (${centerPixelX}, ${centerPixelY}) pour coords (${INITIAL_CENTER_X}, ${INITIAL_CENTER_Y})`);
    console.log(`Taille mapGrid: ${mapGrid.clientWidth}x${mapGrid.clientHeight}`);
    
    // Ajuster le conteneur pour centrer la vue
    // On veut que le centre de la carte soit au centre de la vue
    const containerOffsetX = (mapGrid.clientWidth / 2) - centerPixelX;
    const containerOffsetY = (mapGrid.clientHeight / 2) - centerPixelY;
    tileContainer.style.transform = `translate(${containerOffsetX}px, ${containerOffsetY}px)`;
    
    console.log(`Conteneur positionné: offset (${containerOffsetX}, ${containerOffsetY})`);
    const firstMapX = INITIAL_CENTER_X + (0 - Math.floor(rangeX / 2));
    const firstMapY = INITIAL_CENTER_Y + (0 - Math.floor(rangeY / 2));
    const firstPixelX = MAP_ORIGIN_PIXEL_X + (firstMapX * TILE_SIZE);
    const firstPixelY = MAP_ORIGIN_PIXEL_Y + (firstMapY * TILE_SIZE);
    console.log(`Première tuile: coords (${firstMapX}, ${firstMapY}), pixel (${firstPixelX}, ${firstPixelY})`);
    
    // Afficher quelques exemples de tuiles pour vérifier
    const tiles = tileContainer.querySelectorAll('.map-tile');
    console.log(`Nombre de tuiles créées: ${tiles.length}`);
    if (tiles.length > 0) {
        const firstTile = tiles[0];
        const lastTile = tiles[tiles.length - 1];
        const middleTile = tiles[Math.floor(tiles.length / 2)];
        
        console.log(`Première tuile: coords (${firstTile.dataset.x}, ${firstTile.dataset.y}), pixel (${firstTile.dataset.pixelX}, ${firstTile.dataset.pixelY})`);
        console.log(`Dernière tuile: coords (${lastTile.dataset.x}, ${lastTile.dataset.y}), pixel (${lastTile.dataset.pixelX}, ${lastTile.dataset.pixelY})`);
        console.log(`Tuile du milieu: coords (${middleTile.dataset.x}, ${middleTile.dataset.y}), pixel (${middleTile.dataset.pixelX}, ${middleTile.dataset.pixelY})`);
        
        // Vérifier les positions réelles après rendu
        setTimeout(() => {
            const firstRect = firstTile.getBoundingClientRect();
            const lastRect = lastTile.getBoundingClientRect();
            const middleRect = middleTile.getBoundingClientRect();
            console.log(`Première tuile rendue à: (${firstRect.left}, ${firstRect.top})`);
            console.log(`Dernière tuile rendue à: (${lastRect.left}, ${lastRect.top})`);
            console.log(`Tuile du milieu rendue à: (${middleRect.left}, ${middleRect.top})`);
        }, 100);
    }
    
    // Créer la grille visible
    createGridOverlay(tileContainer, rangeX, rangeY);
    
    console.log('Carte initialisée');
}

// Créer une tuile à partir d'une position en pixels
function createTileFromPixelPosition(pixelX, pixelY, mapX, mapY) {
    const tile = document.createElement('div');
    tile.className = 'map-tile';
    tile.dataset.x = mapX;
    tile.dataset.y = mapY;
    tile.dataset.pixelX = pixelX;
    tile.dataset.pixelY = pixelY;
    
    // Utiliser position absolute avec transform comme DofusDB
    tile.style.position = 'absolute';
    tile.style.top = '0px';
    tile.style.left = '0px';
    tile.style.transform = `translate(${pixelX}px, ${pixelY}px)`;
    tile.style.width = `${TILE_SIZE}px`;
    tile.style.height = `${TILE_SIZE}px`;
    tile.style.backgroundColor = '#1a1a1a'; // Fond temporaire pour voir les tuiles
    tile.style.border = 'none'; // Pas de bordure
    
    // Calculer l'ID de la tuile basé sur la position en pixels
    const tileId = calculateTileIdFromPixel(pixelX, pixelY);
    console.log(`Création tuile: coords (${mapX}, ${mapY}), pixel (${pixelX}, ${pixelY}), tileId: ${tileId}`);
    loadTileImageById(tile, tileId);
    
    // Gestion des clics pour les flèches
    tile.addEventListener('click', () => {
        if (editMode) {
            toggleArrow(tile, mapX, mapY);
        }
    });
    
    // Afficher les coordonnées au survol
    tile.addEventListener('mousemove', (e) => {
        const rect = tile.getBoundingClientRect();
        const mapGrid = document.getElementById('map-grid');
        const mapGridRect = mapGrid.getBoundingClientRect();
        
        // Calculer les coordonnées relatives à la tuile
        const relativeX = e.clientX - rect.left;
        const relativeY = e.clientY - rect.top;
        
        // Afficher les coordonnées
        document.getElementById('coordinates').textContent = `Coordonnées: ${mapX}, ${mapY}`;
    });
    
    return tile;
}

// Calculer l'ID de tuile à partir de la position en pixels
function calculateTileIdFromPixel(pixelX, pixelY) {
    // Basé sur les observations réelles du site DofusDB:
    // - x=-11, y=-1144 → ID 133 (point de référence vérifié)
    // - x=239, y=-1144 → ID 134 (différence de 250px en X = +1 ID)
    // - x=-11, y=-894 → ID 157 (différence de 250px en Y = +24 ID)
    // - x=489, y=-1144 → ID 135 (différence de 500px en X = +2 ID)
    
    const offsetX = pixelX - REF_PIXEL_X;
    const offsetY = pixelY - REF_PIXEL_Y;
    
    // Calculer les indices de colonne et ligne
    // Chaque colonne (250px) = +1 ID
    // Chaque ligne (250px) = +24 ID
    const colIndex = Math.round(offsetX / TILE_SIZE);
    const rowIndex = Math.round(offsetY / TILE_SIZE);
    
    // Formule: base + colIndex + (rowIndex * 24)
    const tileId = REF_TILE_ID + colIndex + (rowIndex * 24);
    
    return tileId;
}

// Charger l'image par ID
function loadTileImageById(tile, tileId) {
    const imageUrl = `https://api.dofusdb.fr/img/worlds/${WORLD_ID}/0.6/${tileId}.jpg`;
    
    console.log(`Tentative de chargement: ${imageUrl} pour coords (${tile.dataset.x}, ${tile.dataset.y})`);
    
    const img = document.createElement('img');
    img.src = imageUrl;
    img.draggable = false;
    img.style.position = 'absolute';
    img.style.top = '0px';
    img.style.left = '0px';
    img.style.width = `${TILE_SIZE}px`;
    img.style.height = `${TILE_SIZE}px`;
    img.style.objectFit = 'cover';
    img.style.display = 'block';
    img.onerror = (e) => {
        // Si l'image n'existe pas, utiliser un fond par défaut
        tile.style.background = '#2a2a2a';
        tile.style.border = '1px solid #ff0000'; // Bordure rouge pour les erreurs
        console.error(`❌ Image NON trouvée pour tileId: ${tileId} | URL: ${imageUrl} | coords: (${tile.dataset.x}, ${tile.dataset.y}) | pixel: (${tile.dataset.pixelX}, ${tile.dataset.pixelY})`);
    };
    img.onload = () => {
        // Image chargée avec succès
        tile.style.background = 'transparent';
        tile.style.border = '1px solid #00ff00'; // Bordure verte pour les succès
        console.log(`✅ Image chargée: tileId ${tileId} (coords: ${tile.dataset.x}, ${tile.dataset.y})`);
    };
    
    tile.appendChild(img);
}


// Créer la grille visible avec les coordonnées en jeu
function createGridOverlay(container, rangeX, rangeY) {
    // Supprimer l'ancienne grille si elle existe
    const oldGrid = container.querySelector('.grid-overlay');
    if (oldGrid) {
        oldGrid.remove();
    }
    
    const gridOverlay = document.createElement('div');
    gridOverlay.className = 'grid-overlay';
    gridOverlay.style.position = 'absolute';
    gridOverlay.style.top = '0';
    gridOverlay.style.left = '0';
    gridOverlay.style.width = '100%';
    gridOverlay.style.height = '100%';
    gridOverlay.style.pointerEvents = 'none';
    gridOverlay.style.zIndex = '100'; // Augmenté pour être au-dessus des tuiles
    gridOverlay.style.overflow = 'visible'; // Important pour que les lignes soient visibles
    
    // Calculer la plage de coordonnées de jeu à afficher
    // Basé sur la zone visible de la carte
    const gridMapGrid = document.getElementById('map-grid');
    const visibleWidth = gridMapGrid ? gridMapGrid.clientWidth : 1920;
    const visibleHeight = gridMapGrid ? gridMapGrid.clientHeight : 1080;
    
    // Calculer la plage de coordonnées de carte couvertes par les tuiles
    const minMapX = INITIAL_CENTER_X - Math.floor(rangeX / 2);
    const maxMapX = INITIAL_CENTER_X + Math.floor(rangeX / 2);
    const minMapY = INITIAL_CENTER_Y - Math.floor(rangeY / 2);
    const maxMapY = INITIAL_CENTER_Y + Math.floor(rangeY / 2);
    
    // Calculer la plage de cases de grille à afficher
    // Chaque tuile contient 6x6 cases de grille
    const minGridX = (minMapX * GRID_CELLS_PER_TILE) - 2; // Marge
    const maxGridX = ((maxMapX + 1) * GRID_CELLS_PER_TILE) + 2;
    const minGridY = (minMapY * GRID_CELLS_PER_TILE) - 2;
    const maxGridY = ((maxMapY + 1) * GRID_CELLS_PER_TILE) + 2;
    
    // Créer les lignes verticales (une par case de grille)
    for (let gridX = minGridX; gridX <= maxGridX; gridX++) {
        const line = document.createElement('div');
        line.className = 'grid-line grid-line-vertical';
        
        // Convertir case de grille en position pixel
        // Chaque tuile commence à MAP_ORIGIN_PIXEL_X, MAP_ORIGIN_PIXEL_Y
        const mapX = Math.floor(gridX / GRID_CELLS_PER_TILE);
        const cellX = gridX % GRID_CELLS_PER_TILE;
        // Gérer les coordonnées négatives
        const adjustedMapX = cellX < 0 ? mapX - 1 : mapX;
        const adjustedCellX = cellX < 0 ? cellX + GRID_CELLS_PER_TILE : cellX;
        const pixelX = MAP_ORIGIN_PIXEL_X + (adjustedMapX * TILE_SIZE) + (adjustedCellX * GRID_CELL_SIZE);
        
        const startY = MAP_ORIGIN_PIXEL_Y + (minMapY * TILE_SIZE);
        const endY = MAP_ORIGIN_PIXEL_Y + ((maxMapY + 1) * TILE_SIZE);
        
        line.style.position = 'absolute';
        line.style.left = `${pixelX}px`;
        line.style.top = `${startY}px`;
        line.style.width = '1px';
        line.style.height = `${endY - startY}px`;
        line.style.backgroundColor = 'rgba(200, 200, 200, 0.5)';
        line.style.borderLeft = '1px solid rgba(200, 200, 200, 0.5)';
        gridOverlay.appendChild(line);
    }
    
    // Créer les lignes horizontales (une par case de grille)
    for (let gridY = minGridY; gridY <= maxGridY; gridY++) {
        const line = document.createElement('div');
        line.className = 'grid-line grid-line-horizontal';
        
        // Convertir case de grille en position pixel
        const mapY = Math.floor(gridY / GRID_CELLS_PER_TILE);
        const cellY = gridY % GRID_CELLS_PER_TILE;
        const adjustedMapY = cellY < 0 ? mapY - 1 : mapY;
        const adjustedCellY = cellY < 0 ? cellY + GRID_CELLS_PER_TILE : cellY;
        const pixelY = MAP_ORIGIN_PIXEL_Y + (adjustedMapY * TILE_SIZE) + (adjustedCellY * GRID_CELL_SIZE);
        
        const startX = MAP_ORIGIN_PIXEL_X + (minMapX * TILE_SIZE);
        const endX = MAP_ORIGIN_PIXEL_X + ((maxMapX + 1) * TILE_SIZE);
        
        line.style.position = 'absolute';
        line.style.left = `${startX}px`;
        line.style.top = `${pixelY}px`;
        line.style.width = `${endX - startX}px`;
        line.style.height = '1px';
        line.style.backgroundColor = 'rgba(200, 200, 200, 0.5)';
        line.style.borderTop = '1px solid rgba(200, 200, 200, 0.5)';
        gridOverlay.appendChild(line);
    }
    
    // Ajouter les labels de coordonnées de jeu aux intersections importantes
    // Calculer la plage de coordonnées de jeu visible
    const minGameX = Math.floor((minMapX * GRID_CELLS_PER_TILE) / GRID_CELLS_PER_TILE) * 5 - 10;
    const maxGameX = Math.ceil(((maxMapX + 1) * GRID_CELLS_PER_TILE) / GRID_CELLS_PER_TILE) * 5 + 10;
    const minGameY = Math.floor((minMapY * GRID_CELLS_PER_TILE) / GRID_CELLS_PER_TILE) * 5 - 10;
    const maxGameY = Math.ceil(((maxMapY + 1) * GRID_CELLS_PER_TILE) / GRID_CELLS_PER_TILE) * 5 + 10;
    
    // Afficher les coordonnées tous les 5 cases et à 0,0
    for (let gameX = minGameX; gameX <= maxGameX; gameX += 5) {
        for (let gameY = minGameY; gameY <= maxGameY; gameY += 5) {
            // Afficher la coordonnée si c'est un multiple de 5 ou si c'est 0,0
            if ((gameX % 5 === 0 && gameY % 5 === 0) || (gameX === 0 && gameY === 0)) {
                const label = document.createElement('div');
                label.className = 'grid-coordinate';
                label.textContent = `${gameX}, ${gameY}`;
                
                // Convertir coordonnée de jeu directement en position pixel
                const pixelX = GAME_ORIGIN_PIXEL_X + (gameX * CELL_SIZE_X);
                const pixelY = GAME_ORIGIN_PIXEL_Y + (gameY * CELL_SIZE_Y);
                
                label.style.position = 'absolute';
                label.style.transform = `translate(${pixelX + 2}px, ${pixelY + 2}px)`;
                label.style.color = 'rgba(255, 255, 255, 0.8)';
                label.style.fontSize = '10px';
                label.style.fontFamily = 'monospace';
                label.style.backgroundColor = 'rgba(0, 0, 0, 0.5)';
                label.style.padding = '1px 3px';
                label.style.borderRadius = '2px';
                label.style.pointerEvents = 'none';
                gridOverlay.appendChild(label);
            }
        }
    }
    
    // Mettre en évidence la coordonnée 0,0
    const originLabel = document.createElement('div');
    originLabel.className = 'grid-coordinate grid-origin';
    originLabel.textContent = '0, 0';
    
    // La coordonnée 0,0 en jeu correspond à pixel (GAME_ORIGIN_PIXEL_X, GAME_ORIGIN_PIXEL_Y)
    originLabel.style.position = 'absolute';
    originLabel.style.transform = `translate(${GAME_ORIGIN_PIXEL_X + 2}px, ${GAME_ORIGIN_PIXEL_Y + 2}px)`;
    originLabel.style.color = 'rgba(255, 255, 0, 1)';
    originLabel.style.fontSize = '12px';
    originLabel.style.fontWeight = 'bold';
    originLabel.style.fontFamily = 'monospace';
    originLabel.style.backgroundColor = 'rgba(255, 0, 0, 0.7)';
    originLabel.style.padding = '2px 4px';
    originLabel.style.borderRadius = '3px';
    originLabel.style.pointerEvents = 'none';
    gridOverlay.appendChild(originLabel);
    
    container.appendChild(gridOverlay);
}

// Charger les ressources depuis l'API
async function loadResources(resourceIds) {
    if (!resourceIds || resourceIds.length === 0) {
        // Supprimer toutes les ressources affichées
        clearAllResources();
        return;
    }
    
    try {
        // Charger les ressources depuis l'API /recoltables2
        const resourceIdsParam = resourceIds.map(id => `resources[$in][]=${id}`).join('&');
        let allRecoltables = [];
        let skip = 0;
        const limit = 50;
        
        // Charger toutes les pages
        while (true) {
            const response = await fetch(`https://api.dofusdb.fr/recoltables2?${resourceIdsParam}&$skip=${skip}&$limit=${limit}&lang=fr`);
            const data = await response.json();
            
            if (!data.data || data.data.length === 0) break;
            
            allRecoltables = allRecoltables.concat(data.data);
            
            if (data.data.length < limit) break;
            skip += limit;
        }
        
        // Traiter les données des ressources
        processRecoltablesData(allRecoltables);
    } catch (error) {
        console.error('Erreur lors du chargement des ressources:', error);
    }
}

// Traiter les données des récoltables
function processRecoltablesData(recoltables) {
    // Supprimer les anciennes ressources
    clearAllResources();
    
    recoltables.forEach(recoltable => {
        const posX = recoltable.pos.posX;
        const posY = recoltable.pos.posY;
        const coords = `${posX},${posY}`;
        
        // Initialiser les données de la case si nécessaire
        if (!mapData.has(coords)) {
            mapData.set(coords, { resources: [], arrow: null });
        }
        
        // Ajouter les ressources de cette case
        recoltable.quantities.forEach(quantity => {
            if (recoltable.resources.includes(quantity.item)) {
                mapData.get(coords).resources.push({
                    itemId: quantity.item,
                    quantity: quantity.quantity,
                    cell: quantity.cell,
                    type: getResourceType(quantity.item)
                });
            }
        });
        
        // Mettre à jour l'affichage
        updateTileDisplay(posX, posY);
    });
}

// Obtenir le type de ressource à partir de l'ID
function getResourceType(itemId) {
    // Mapping simplifié - à compléter selon les besoins
    // 7059 = Graine de Pandouille (herbs)
    const resourceTypes = {
        7059: 'herbs', // Graine de Pandouille
        // Ajouter d'autres mappings selon les IDs de ressources
    };
    return resourceTypes[itemId] || 'unknown';
}

// Supprimer toutes les ressources affichées
function clearAllResources() {
    mapData.forEach((data, coords) => {
        data.resources = [];
        const [x, y] = coords.split(',').map(Number);
        updateTileDisplay(x, y);
    });
}

// Charger les tuiles de la carte
async function loadMapTiles() {
    // Cette fonction est maintenant utilisée uniquement pour l'initialisation
    // Les ressources seront chargées via loadResources() quand un filtre est activé
}

// Mapping des IDs de ressources (à compléter selon les besoins)
const RESOURCE_IDS = {
    // Graine de Pandouille
    'pandouille': 7059,
    // Ajouter d'autres ressources selon les besoins
};

// Obtenir les IDs de ressources à partir des filtres sélectionnés
function getResourceIdsFromFilters() {
    const resourceIds = [];
    
    // Pour l'instant, on utilise un mapping simple
    // À améliorer avec une vraie liste de ressources
    if (selectedResources.has('herbs')) {
        resourceIds.push(7059); // Graine de Pandouille
    }
    
    return resourceIds;
}

// Mettre à jour l'affichage d'une tuile
function updateTileDisplay(x, y) {
    const tile = document.querySelector(`[data-x="${x}"][data-y="${y}"]`);
    if (!tile) return;
    
    const coords = `${x},${y}`;
    const data = mapData.get(coords);
    
    if (!data) return;
    
    // Supprimer les anciennes ressources affichées
    const existingResources = tile.querySelectorAll('.resource');
    existingResources.forEach(r => r.remove());
    
    // Filtrer les ressources selon les filtres actifs
    const visibleResources = data.resources.filter(r => {
        // Vérifier si le type de ressource est sélectionné
        return selectedResources.has(r.type);
    });
    
    // Afficher les ressources visibles
    if (visibleResources.length > 0) {
        visibleResources.forEach((resource, index) => {
            const resourceElement = document.createElement('div');
            resourceElement.className = 'resource';
            resourceElement.textContent = resource.quantity || '1';
            resourceElement.title = `Item ID: ${resource.itemId}, Quantité: ${resource.quantity}`;
            resourceElement.style.top = `${2 + index * 18}px`; // Empiler les ressources
            tile.appendChild(resourceElement);
        });
    }
}

// Configurer les écouteurs d'événements
function setupEventListeners() {
    // Bouton mode édition
    document.getElementById('edit-mode-btn').addEventListener('click', () => {
        editMode = !editMode;
        const btn = document.getElementById('edit-mode-btn');
        btn.classList.toggle('active', editMode);
        btn.textContent = editMode ? 'Mode Édition (Actif)' : 'Mode Édition';
        document.body.classList.toggle('edit-mode', editMode);
    });
    
    // Bouton export
    document.getElementById('export-btn').addEventListener('click', () => {
        exportToLua();
    });
    
    // Filtres de profession
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            // Permettre de désélectionner en cliquant à nouveau
            if (btn.classList.contains('active')) {
                btn.classList.remove('active');
                activeProfession = null;
            } else {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeProfession = btn.dataset.filter;
            }
            refreshMapDisplay();
        });
    });
    
    // Filtres de ressources
    document.querySelectorAll('input[type="checkbox"][data-resource]').forEach(checkbox => {
        checkbox.addEventListener('change', async () => {
            const resource = checkbox.dataset.resource;
            if (checkbox.checked) {
                selectedResources.add(resource);
            } else {
                selectedResources.delete(resource);
            }
            await refreshMapDisplay();
        });
    });
    
    // Afficher les coordonnées au survol de la carte
    const mapGrid = document.getElementById('map-grid');
    mapGrid.addEventListener('mousemove', (e) => {
        // Calculer les coordonnées de la carte à partir de la position de la souris
        const rect = mapGrid.getBoundingClientRect();
        const tileContainer = document.getElementById('tile-container');
        
        if (!tileContainer) return;
        
        // Position de la souris relative à la zone de carte
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;
        
        // Obtenir la transformation du conteneur
        const containerStyle = window.getComputedStyle(tileContainer);
        const transform = containerStyle.transform;
        
        let offsetX = 0;
        let offsetY = 0;
        
        if (transform && transform !== 'none') {
            const matrix = new DOMMatrix(transform);
            offsetX = matrix.e;
            offsetY = matrix.f;
        }
        
        // Position relative au conteneur de tuiles
        const relativeX = mouseX - offsetX;
        const relativeY = mouseY - offsetY;
        
        // Convertir en coordonnées de carte
        // Les positions en pixels sont calculées comme: pixelX = MAP_ORIGIN_PIXEL_X + (mapX * TILE_SIZE)
        // Donc: mapX = (pixelX - MAP_ORIGIN_PIXEL_X) / TILE_SIZE
        const mapX = Math.floor((relativeX - MAP_ORIGIN_PIXEL_X) / TILE_SIZE);
        const mapY = Math.floor((relativeY - MAP_ORIGIN_PIXEL_Y) / TILE_SIZE);
        
        document.getElementById('coordinates').textContent = `Coordonnées: ${mapX}, ${mapY}`;
    });
    
    // Zoom avec la molette
    mapGrid.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) {
            e.preventDefault();
            const delta = e.deltaY > 0 ? -ZOOM_STEP : ZOOM_STEP;
            setZoom(currentZoom + delta);
        }
    });
}

// Gérer le zoom
function setZoom(zoom) {
    currentZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    const mapGrid = document.getElementById('map-grid');
    mapGrid.style.transform = `scale(${currentZoom})`;
    mapGrid.style.transformOrigin = 'top left';
    
    // Mettre à jour l'affichage du zoom
    const zoomDisplay = document.getElementById('zoom-level');
    if (zoomDisplay) {
        zoomDisplay.textContent = `Zoom: ${Math.round(currentZoom * 100)}%`;
    }
}

// Rafraîchir l'affichage de la carte
async function refreshMapDisplay() {
    // Charger les ressources selon les filtres actifs
    const resourceIds = getResourceIdsFromFilters();
    if (resourceIds.length > 0) {
        await loadResources(resourceIds);
    } else {
        clearAllResources();
    }
    
    // Mettre à jour l'affichage des tuiles
    mapData.forEach((data, coords) => {
        const [x, y] = coords.split(',').map(Number);
        updateTileDisplay(x, y);
    });
}

// Toggle flèche sur une tuile
function toggleArrow(tile, x, y) {
    const coords = `${x},${y}`;
    
    if (!mapData.has(coords)) {
        mapData.set(coords, { resources: [], arrow: null });
    }
    
    const data = mapData.get(coords);
    const directions = ['top', 'right', 'bottom', 'left', null];
    const currentIndex = directions.indexOf(data.arrow);
    const nextIndex = (currentIndex + 1) % directions.length;
    data.arrow = directions[nextIndex];
    
    // Mettre à jour l'affichage
    const existingArrow = tile.querySelector('.arrow');
    if (existingArrow) {
        existingArrow.remove();
    }
    
    if (data.arrow) {
        const arrow = document.createElement('div');
        arrow.className = 'arrow';
        arrow.textContent = getArrowSymbol(data.arrow);
        tile.appendChild(arrow);
        tile.classList.add('has-arrow');
    } else {
        tile.classList.remove('has-arrow');
    }
    
    // Mettre à jour la séquence pour l'export
    updateArrowSequence();
}

// Obtenir le symbole de flèche
function getArrowSymbol(direction) {
    const symbols = {
        'top': '↑',
        'right': '→',
        'bottom': '↓',
        'left': '←'
    };
    return symbols[direction] || '';
}

// Mettre à jour la séquence de flèches
function updateArrowSequence() {
    arrowSequence = [];
    mapData.forEach((data, coords) => {
        if (data.arrow) {
            const [x, y] = coords.split(',').map(Number);
            arrowSequence.push({ x, y, direction: data.arrow });
        }
    });
    
    // Trier par ordre de création (pour l'instant, par coordonnées)
    arrowSequence.sort((a, b) => {
        if (a.y !== b.y) return a.y - b.y;
        return a.x - b.x;
    });
}

// Exporter en Lua
async function exportToLua() {
    if (arrowSequence.length === 0) {
        alert('Aucune flèche à exporter. Veuillez ajouter des flèches en mode édition.');
        return;
    }
    
    // Demander le chemin de sauvegarde
    const filePath = await ipcRenderer.invoke('save-dialog');
    if (!filePath) return;
    
    // Générer le contenu Lua
    const luaContent = generateLuaContent();
    
    // Sauvegarder
    const result = await ipcRenderer.invoke('export-lua', {
        filePath,
        content: luaContent
    });
    
    if (result.success) {
        alert('Fichier Lua exporté avec succès !');
    } else {
        alert(`Erreur lors de l'export: ${result.error}`);
    }
}

// Générer le contenu Lua
function generateLuaContent() {
    const lines = [];
    
    // En-tête
    lines.push('-- Generated On Dofus-Map with Owl Scripts --');
    lines.push('-- Nom : ');
    lines.push('-- Zone : ');
    lines.push('-- Type : ');
    lines.push('-- Version : 1.0');
    lines.push('-- Auteur : ');
    lines.push('');
    lines.push('ELEMENTS_TO_GATHER = {108, 109, 110, 30, 112}');
    lines.push('');
    lines.push('MAX_MONSTERS = 8');
    lines.push('MIN_MONSTERS = 1');
    lines.push('');
    lines.push('MAX_PODS = 90');
    lines.push('chemin = 1');
    lines.push('');
    lines.push('function move()');
    lines.push('\treturn {');
    
    // Générer les instructions de mouvement
    arrowSequence.forEach((arrow, index) => {
        const coords = `${arrow.x},${arrow.y}`;
        const mapId = calculateMapId(arrow.x, arrow.y);
        
        // Convertir la direction en format Lua
        let changeMap = '';
        if (arrow.direction === 'top') {
            changeMap = 'top';
        } else if (arrow.direction === 'right') {
            changeMap = 'right';
        } else if (arrow.direction === 'bottom') {
            changeMap = 'bottom';
        } else if (arrow.direction === 'left') {
            changeMap = 'left';
        }
        
        // Déterminer si on doit gather
        const data = mapData.get(coords);
        const shouldGather = data && data.resources.length > 0;
        
        // Construire la ligne Lua
        let line = `\t\t{map = "${coords}", changeMap = "${changeMap}"`;
        
        if (shouldGather) {
            line += ', gather = true';
        }
        
        // Ajouter un commentaire avec les coordonnées pour la première ligne
        if (index === 0) {
            line += `}, -- ${coords}`;
        } else {
            line += '},';
        }
        
        lines.push(line);
    });
    
    lines.push('\t}');
    lines.push('end');
    lines.push('');
    
    return lines.join('\n');
}

// Calculer l'ID de map (simplifié, à ajuster selon les vraies données DofusDB)
function calculateMapId(x, y) {
    // Pour l'instant, on utilise les coordonnées directement
    // Dans un vrai cas, il faudrait mapper les coordonnées aux IDs de map réels
    return `${x},${y}`;
}

