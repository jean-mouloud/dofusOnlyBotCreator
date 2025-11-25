const { ipcRenderer } = require('electron');

// Configuration de la carte complète
// Images disponibles de 1 à 480 via https://api.dofusdb.fr/img/worlds/1/0.6/x.jpg
const TILE_SIZE = 250; // Taille d'une image de tuile en pixels (250x250)
const TILES_PER_ROW = 24; // Nombre d'images par ligne
const TOTAL_TILES = 480; // Nombre total d'images (1 à 480)
const TOTAL_ROWS = TOTAL_TILES / TILES_PER_ROW; // 20 lignes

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

// Centre initial de la vue en coordonnées de jeu
const INITIAL_CENTER_X = 0;
const INITIAL_CENTER_Y = 0;

// État de l'application
let editMode = false;
let selectedResources = new Set(['fish', 'cereals', 'wood', 'ore', 'herbs']);
let activeProfession = null;
let mapData = new Map();
let arrowSequence = [];
let currentZoom = 1.0;

// Fonctions utilitaires

// Calculer l'ID de tuile à partir de la position dans la carte complète (0,0 = coin haut gauche)
function calculateTileIdFromMapPosition(mapPixelX, mapPixelY) {
    // Calculer la colonne et la ligne de l'image
    const col = Math.floor(mapPixelX / TILE_SIZE);
    const row = Math.floor(mapPixelY / TILE_SIZE);
    
    // Vérifier les limites
    if (col < 0 || col >= TILES_PER_ROW || row < 0 || row >= TOTAL_ROWS) {
        return null; // Hors limites
    }
    
    // Calculer l'ID : row * TILES_PER_ROW + col + 1 (car les IDs commencent à 1)
    const tileId = row * TILES_PER_ROW + col + 1;
    
    return tileId;
}

// Convertir coordonnée de jeu en position pixel dans la carte complète
function gameCoordToPixel(gameX, gameY) {
    // Calculer le décalage depuis la première case
    const offsetX = gameX - FIRST_CELL_GAME_X;
    const offsetY = gameY - FIRST_CELL_GAME_Y;
    
    // Calculer la position pixel
    const pixelX = FIRST_CELL_PIXEL_X + (offsetX * GAME_CELL_WIDTH);
    const pixelY = FIRST_CELL_PIXEL_Y + (offsetY * GAME_CELL_HEIGHT);
    
    return { x: pixelX, y: pixelY };
}

// Convertir position pixel dans la carte complète en coordonnée de jeu
function pixelToGameCoord(pixelX, pixelY) {
    // Calculer le décalage depuis la première case
    const offsetX = pixelX - FIRST_CELL_PIXEL_X;
    const offsetY = pixelY - FIRST_CELL_PIXEL_Y;
    
    // Calculer la coordonnée de jeu
    const gameX = FIRST_CELL_GAME_X + Math.floor(offsetX / GAME_CELL_WIDTH);
    const gameY = FIRST_CELL_GAME_Y + Math.floor(offsetY / GAME_CELL_HEIGHT);
    
    return { x: gameX, y: gameY };
}

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    setupEventListeners();
});

// Initialiser la carte
function initializeMap() {
    const mapGrid = document.getElementById('map-grid');
    if (!mapGrid) {
        console.error('map-grid element not found!');
        return;
    }
    
    console.log('Initialisation de la carte...');
    
    // Créer un conteneur pour les tuiles
    const tileContainer = document.createElement('div');
    tileContainer.className = 'tile-container';
    tileContainer.id = 'tile-container';
    tileContainer.style.position = 'absolute';
    tileContainer.style.top = '0px';
    tileContainer.style.left = '0px';
    mapGrid.appendChild(tileContainer);
    
    // Charger toutes les tuiles de 1 à 480 dans l'ordre
    // 24 tuiles par ligne, 20 lignes au total
    console.log(`Chargement de toutes les tuiles (1 à ${TOTAL_TILES})...`);
    
    let tileCount = 0;
    for (let row = 0; row < TOTAL_ROWS; row++) {
        for (let col = 0; col < TILES_PER_ROW; col++) {
            const tileId = row * TILES_PER_ROW + col + 1;
            const pixelX = col * TILE_SIZE;
            const pixelY = row * TILE_SIZE;
            
            const tile = createTile(tileId, pixelX, pixelY, col, row);
            tileContainer.appendChild(tile);
            tileCount++;
        }
    }
    
    console.log(`${tileCount} tuiles créées`);
    
    // Calculer la position du centre en pixels de la carte complète
    const centerPixel = gameCoordToPixel(INITIAL_CENTER_X, INITIAL_CENTER_Y);
    
    // Centrer la vue sur le centre initial
    const visibleWidth = mapGrid.clientWidth;
    const visibleHeight = mapGrid.clientHeight;
    const containerOffsetX = (visibleWidth / 2) - centerPixel.x;
    const containerOffsetY = (visibleHeight / 2) - centerPixel.y;
    tileContainer.style.transform = `translate(${containerOffsetX}px, ${containerOffsetY}px)`;
    
    console.log(`Conteneur positionné: offset (${containerOffsetX}, ${containerOffsetY})`);
    console.log(`Centre de la carte: pixel (${centerPixel.x}, ${centerPixel.y}) pour coordonnée de jeu (${INITIAL_CENTER_X}, ${INITIAL_CENTER_Y})`);
    
    // Créer la grille
    createGridOverlay(tileContainer);
    
    console.log('Carte initialisée');
}

// Créer une tuile
function createTile(tileId, pixelX, pixelY, col, row) {
    const tile = document.createElement('div');
    tile.className = 'map-tile';
    tile.dataset.tileId = tileId;
    tile.dataset.col = col;
    tile.dataset.row = row;
    tile.dataset.pixelX = pixelX;
    tile.dataset.pixelY = pixelY;
    
    tile.style.position = 'absolute';
    tile.style.top = '0px';
    tile.style.left = '0px';
    tile.style.transform = `translate(${pixelX}px, ${pixelY}px)`;
    tile.style.width = `${TILE_SIZE}px`;
    tile.style.height = `${TILE_SIZE}px`;
    tile.style.backgroundColor = '#1a1a1a';
    tile.style.border = 'none';
    
    // Charger l'image
    const imageUrl = `https://api.dofusdb.fr/img/worlds/${WORLD_ID}/0.6/${tileId}.jpg`;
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
    
    img.onerror = () => {
        tile.style.background = '#2a2a2a';
        console.error(`Image non trouvée: tileId ${tileId}`);
    };
    
    img.onload = () => {
        tile.style.background = 'transparent';
    };
    
    tile.appendChild(img);
    
    // Gestion des clics pour les flèches
    tile.addEventListener('click', () => {
        if (editMode) {
            const gameCoord = pixelToGameCoord(pixelX + TILE_SIZE / 2, pixelY + TILE_SIZE / 2);
            toggleArrow(tile, gameCoord.x, gameCoord.y);
        }
    });
    
    // Afficher les coordonnées au survol
    tile.addEventListener('mousemove', (e) => {
        const rect = tile.getBoundingClientRect();
        const relativeX = e.clientX - rect.left;
        const relativeY = e.clientY - rect.top;
        const gameCoord = pixelToGameCoord(pixelX + relativeX, pixelY + relativeY);
        document.getElementById('coordinates').textContent = `Coordonnées: ${gameCoord.x}, ${gameCoord.y}`;
    });
    
    return tile;
}

// Créer la grille visible
function createGridOverlay(container) {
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
    gridOverlay.style.zIndex = '100';
    gridOverlay.style.overflow = 'visible';
    
    // Calculer la plage de cases de jeu visibles
    const mapGrid = document.getElementById('map-grid');
    const visibleWidth = mapGrid.clientWidth;
    const visibleHeight = mapGrid.clientHeight;
    
    const centerPixel = gameCoordToPixel(INITIAL_CENTER_X, INITIAL_CENTER_Y);
    
    // Calculer la plage de coordonnées de jeu visibles
    const startPixelX = centerPixel.x - visibleWidth / 2;
    const endPixelX = centerPixel.x + visibleWidth / 2;
    const startPixelY = centerPixel.y - visibleHeight / 2;
    const endPixelY = centerPixel.y + visibleHeight / 2;
    
    const startGameCoord = pixelToGameCoord(startPixelX, startPixelY);
    const endGameCoord = pixelToGameCoord(endPixelX, endPixelY);
    
    const minGameX = startGameCoord.x - 2;
    const maxGameX = endGameCoord.x + 2;
    const minGameY = startGameCoord.y - 2;
    const maxGameY = endGameCoord.y + 2;
    
    // Créer les lignes verticales
    for (let gameX = minGameX; gameX <= maxGameX; gameX++) {
        const pixel = gameCoordToPixel(gameX, minGameY);
        const pixelEnd = gameCoordToPixel(gameX, maxGameY);
        
        const line = document.createElement('div');
        line.className = 'grid-line grid-line-vertical';
        line.style.position = 'absolute';
        line.style.left = `${pixel.x}px`;
        line.style.top = `${pixel.y}px`;
        line.style.width = '1px';
        line.style.height = `${pixelEnd.y - pixel.y}px`;
        line.style.backgroundColor = 'rgba(200, 200, 200, 0.5)';
        line.style.borderLeft = '1px solid rgba(200, 200, 200, 0.5)';
        gridOverlay.appendChild(line);
    }
    
    // Créer les lignes horizontales
    for (let gameY = minGameY; gameY <= maxGameY; gameY++) {
        const pixel = gameCoordToPixel(minGameX, gameY);
        const pixelEnd = gameCoordToPixel(maxGameX, gameY);
        
        const line = document.createElement('div');
        line.className = 'grid-line grid-line-horizontal';
        line.style.position = 'absolute';
        line.style.left = `${pixel.x}px`;
        line.style.top = `${pixel.y}px`;
        line.style.width = `${pixelEnd.x - pixel.x}px`;
        line.style.height = '1px';
        line.style.backgroundColor = 'rgba(200, 200, 200, 0.5)';
        line.style.borderTop = '1px solid rgba(200, 200, 200, 0.5)';
        gridOverlay.appendChild(line);
    }
    
    // Ajouter les labels de coordonnées
    for (let gameX = minGameX; gameX <= maxGameX; gameX += 5) {
        for (let gameY = minGameY; gameY <= maxGameY; gameY += 5) {
            if (gameX % 5 === 0 && gameY % 5 === 0) {
                const pixel = gameCoordToPixel(gameX, gameY);
                
                const label = document.createElement('div');
                label.className = 'grid-coordinate';
                label.textContent = `${gameX}, ${gameY}`;
                label.style.position = 'absolute';
                label.style.transform = `translate(${pixel.x + 2}px, ${pixel.y + 2}px)`;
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
    const originPixel = gameCoordToPixel(0, 0);
    const originLabel = document.createElement('div');
    originLabel.className = 'grid-coordinate grid-origin';
    originLabel.textContent = '0, 0';
    originLabel.style.position = 'absolute';
    originLabel.style.transform = `translate(${originPixel.x + 2}px, ${originPixel.y + 2}px)`;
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

// Fonctions à compléter (setupEventListeners, toggleArrow, etc.)
function setupEventListeners() {
    // À implémenter
}

function toggleArrow(tile, gameX, gameY) {
    // À implémenter
}

