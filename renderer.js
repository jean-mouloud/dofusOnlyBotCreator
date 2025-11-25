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
// Taille exacte mesurée sur DofusDB
const GAME_CELL_WIDTH = 41.7; // Largeur d'une case de jeu en pixels (mesurée: 41.7px)
const GAME_CELL_HEIGHT = 29.82; // Hauteur d'une case de jeu en pixels (mesurée: 29.82px)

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
let selectedResources = new Set(); // IDs des ressources sélectionnées
let activeProfession = null;
let professionResources = new Map(); // Map professionId -> [{id, name, icon}]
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
    // Calculer le décalage depuis le coin supérieur gauche de la première case
    const offsetX = pixelX - FIRST_CELL_PIXEL_X;
    const offsetY = pixelY - FIRST_CELL_PIXEL_Y;
    
    // Calculer la coordonnée de jeu
    // Utiliser Math.floor car la première case commence exactement à FIRST_CELL_PIXEL_X
    // et on veut la coordonnée de la case qui contient ce pixel
    const gameX = FIRST_CELL_GAME_X + Math.floor(offsetX / GAME_CELL_WIDTH);
    const gameY = FIRST_CELL_GAME_Y + Math.floor(offsetY / GAME_CELL_HEIGHT);
    
    return { x: gameX, y: gameY };
}

// Initialisation
document.addEventListener('DOMContentLoaded', () => {
    initializeMap();
    setupEventListeners();
    loadProfessionsAndResources();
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
            // Calculer l'ID de tuile : row * 24 + col + 1
            // Ligne 0: IDs 1-24, Ligne 1: IDs 25-48, etc.
            const tileId = row * TILES_PER_ROW + col + 1;
            const pixelX = col * TILE_SIZE;
            const pixelY = row * TILE_SIZE;
            
            const tile = createTile(tileId, pixelX, pixelY, col, row);
            tileContainer.appendChild(tile);
            tileCount++;
            
            // Log pour les premières tuiles pour vérifier
            if (tileCount <= 5 || (tileCount > 475)) {
                console.log(`Tuile ${tileCount}: ID=${tileId}, col=${col}, row=${row}, pixel=(${pixelX}, ${pixelY})`);
            }
        }
    }
    
    console.log(`${tileCount} tuiles créées (devrait être ${TOTAL_TILES})`);
    
    // Définir la taille du conteneur pour permettre le scroll
    // La carte complète fait 24 colonnes * 250px = 6000px de large
    // et 20 lignes * 250px = 5000px de haut
    tileContainer.style.width = `${MAP_WIDTH}px`;
    tileContainer.style.height = `${MAP_HEIGHT}px`;
    
    // Calculer la taille totale nécessaire pour la grille (de -92,-97 à 48,58)
    const totalGameCellsX = 48 - (-92) + 1; // 141 cases
    const totalGameCellsY = 58 - (-97) + 1; // 156 cases
    const totalGridWidth = FIRST_CELL_PIXEL_X + (totalGameCellsX * GAME_CELL_WIDTH);
    const totalGridHeight = FIRST_CELL_PIXEL_Y + (totalGameCellsY * GAME_CELL_HEIGHT);
    
    // S'assurer que le conteneur est assez grand pour la grille
    const requiredWidth = Math.max(MAP_WIDTH, totalGridWidth);
    const requiredHeight = Math.max(MAP_HEIGHT, totalGridHeight);
    
    // Ajuster la taille du conteneur si nécessaire
    if (requiredWidth > MAP_WIDTH || requiredHeight > MAP_HEIGHT) {
        tileContainer.style.width = `${requiredWidth}px`;
        tileContainer.style.height = `${requiredHeight}px`;
        console.log(`Conteneur agrandi: ${requiredWidth}x${requiredHeight}px pour la grille`);
    }
    
    // Calculer la position du centre en pixels de la carte complète
    const centerPixel = gameCoordToPixel(INITIAL_CENTER_X, INITIAL_CENTER_Y);
    
    // Centrer la vue sur le centre initial
    const visibleWidth = mapGrid.clientWidth;
    const visibleHeight = mapGrid.clientHeight;
    const containerOffsetX = (visibleWidth / 2) - centerPixel.x;
    const containerOffsetY = (visibleHeight / 2) - centerPixel.y;
    tileContainer.style.transform = `translate(${containerOffsetX}px, ${containerOffsetY}px)`;
    
    // Initialiser les variables de pan
    currentOffsetX = containerOffsetX;
    currentOffsetY = containerOffsetY;
    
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
    tile.style.outline = 'none';
    tile.style.margin = '0';
    tile.style.padding = '0';
    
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
    
    // Afficher les coordonnées au survol (géré globalement dans setupEventListeners)
    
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
    
    // Étendre la grille pour couvrir toute la carte (de -92,-97 à 48,58)
    const minGameX = -92;
    const maxGameX = 48;
    const minGameY = -97;
    const maxGameY = 58;
    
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

// Variables pour le pan (déplacement de la carte)
let isPanning = false;
let panStartX = 0;
let panStartY = 0;
let currentOffsetX = 0;
let currentOffsetY = 0;

// Infobulle
let tooltip = null;

// Configurer les écouteurs d'événements
function setupEventListeners() {
    // Bouton mode édition
    const editBtn = document.getElementById('edit-mode-btn');
    if (editBtn) {
        editBtn.addEventListener('click', () => {
            editMode = !editMode;
            editBtn.classList.toggle('active', editMode);
            editBtn.textContent = editMode ? 'Mode Édition (Actif)' : 'Mode Édition';
            document.body.classList.toggle('edit-mode', editMode);
        });
    }
    
    // Bouton export
    const exportBtn = document.getElementById('export-btn');
    if (exportBtn) {
        exportBtn.addEventListener('click', () => {
            exportToLua();
        });
    }
    
    // Filtres de profession
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            if (btn.classList.contains('active')) {
                btn.classList.remove('active');
                activeProfession = null;
                selectedResources.clear();
            } else {
                document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                activeProfession = btn.dataset.filter;
                selectedResources.clear(); // Réinitialiser les ressources sélectionnées
            }
            updateProfessionResourcesUI();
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
    
    // Créer l'infobulle
    tooltip = document.createElement('div');
    tooltip.id = 'map-tooltip';
    tooltip.style.position = 'fixed';
    tooltip.style.pointerEvents = 'none';
    tooltip.style.backgroundColor = 'rgba(0, 0, 0, 0.8)';
    tooltip.style.color = '#fff';
    tooltip.style.padding = '5px 10px';
    tooltip.style.borderRadius = '4px';
    tooltip.style.fontSize = '12px';
    tooltip.style.fontFamily = 'monospace';
    tooltip.style.zIndex = '1000';
    tooltip.style.display = 'none';
    document.body.appendChild(tooltip);
    
    // Pan (déplacement) de la carte avec la souris
    const mapGrid = document.getElementById('map-grid');
    const tileContainer = document.getElementById('tile-container');
    
    if (mapGrid && tileContainer) {
        // Récupérer l'offset initial
        const initialTransform = tileContainer.style.transform;
        if (initialTransform) {
            const match = initialTransform.match(/translate\(([^,]+)px,\s*([^)]+)px\)/);
            if (match) {
                currentOffsetX = parseFloat(match[1]);
                currentOffsetY = parseFloat(match[2]);
            }
        }
        
        // Démarrer le pan
        mapGrid.addEventListener('mousedown', (e) => {
            if (e.button === 0) { // Clic gauche
                isPanning = true;
                panStartX = e.clientX - currentOffsetX;
                panStartY = e.clientY - currentOffsetY;
                mapGrid.style.cursor = 'grabbing';
            }
        });
        
        // Pan en cours
        document.addEventListener('mousemove', (e) => {
            if (isPanning) {
                currentOffsetX = e.clientX - panStartX;
                currentOffsetY = e.clientY - panStartY;
                tileContainer.style.transform = `translate(${currentOffsetX}px, ${currentOffsetY}px)`;
            } else {
                // Afficher l'infobulle avec les coordonnées
                updateTooltip(e);
            }
        });
        
        // Arrêter le pan
        document.addEventListener('mouseup', () => {
            if (isPanning) {
                isPanning = false;
                mapGrid.style.cursor = 'default';
            }
        });
        
        // Afficher les coordonnées au survol
        mapGrid.addEventListener('mousemove', (e) => {
            if (!isPanning) {
                const rect = mapGrid.getBoundingClientRect();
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
                
                // Position relative au conteneur de tuiles (carte complète)
                const relativeX = mouseX - offsetX;
                const relativeY = mouseY - offsetY;
                
                // Convertir en coordonnées de jeu
                const gameCoord = pixelToGameCoord(relativeX, relativeY);
                
                // Mettre à jour l'affichage des coordonnées
                const coordDisplay = document.getElementById('coordinates');
                if (coordDisplay) {
                    coordDisplay.textContent = `Coordonnées: ${gameCoord.x}, ${gameCoord.y}`;
                }
            }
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
}

// Mettre à jour l'infobulle
function updateTooltip(e) {
    if (!tooltip) return;
    
    const mapGrid = document.getElementById('map-grid');
    const tileContainer = document.getElementById('tile-container');
    if (!mapGrid || !tileContainer) return;
    
    const rect = mapGrid.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || 
        e.clientY < rect.top || e.clientY > rect.bottom) {
        tooltip.style.display = 'none';
        return;
    }
    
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
    
    // Trouver la tuile sous la souris
    const col = Math.floor(relativeX / TILE_SIZE);
    const row = Math.floor(relativeY / TILE_SIZE);
    
    if (col >= 0 && col < TILES_PER_ROW && row >= 0 && row < TOTAL_ROWS) {
        const tileId = row * TILES_PER_ROW + col + 1;
        const gameCoord = pixelToGameCoord(relativeX, relativeY);
        
        tooltip.textContent = `Tuile: ${tileId} (col: ${col}, row: ${row}) | Coord: ${gameCoord.x}, ${gameCoord.y}`;
        tooltip.style.display = 'block';
        tooltip.style.left = `${e.clientX + 10}px`;
        tooltip.style.top = `${e.clientY + 10}px`;
    } else {
        tooltip.style.display = 'none';
    }
}

// Toggle flèche sur une tuile
function toggleArrow(tile, gameX, gameY) {
    const coords = `${gameX},${gameY}`;
    
    if (!mapData.has(coords)) {
        mapData.set(coords, { resources: [], arrow: null });
    }
    
    const data = mapData.get(coords);
    const directions = ['top', 'right', 'bottom', 'left', null];
    const currentIndex = directions.indexOf(data.arrow);
    const nextIndex = (currentIndex + 1) % directions.length;
    data.arrow = directions[nextIndex];
    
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
    
    arrowSequence.sort((a, b) => {
        if (a.y !== b.y) return a.y - b.y;
        return a.x - b.x;
    });
}

// Charger les ressources depuis l'API
async function loadResources(resourceIds) {
    if (!resourceIds || resourceIds.length === 0) {
        clearAllResources();
        return;
    }
    
    try {
        const resourceIdsParam = resourceIds.map(id => `resources[$in][]=${id}`).join('&');
        let allRecoltables = [];
        let skip = 0;
        const limit = 50;
        
        while (true) {
            const response = await fetch(`https://api.dofusdb.fr/recoltables2?${resourceIdsParam}&$skip=${skip}&$limit=${limit}&lang=fr`);
            const data = await response.json();
            
            if (!data.data || data.data.length === 0) break;
            
            allRecoltables = allRecoltables.concat(data.data);
            
            if (data.data.length < limit) break;
            skip += limit;
        }
        
        processRecoltablesData(allRecoltables);
    } catch (error) {
        console.error('Erreur lors du chargement des ressources:', error);
    }
}

// Traiter les données des récoltables
function processRecoltablesData(recoltables) {
    clearAllResources();
    
    console.log(`Traitement de ${recoltables.length} récoltables...`);
    let processedCount = 0;
    
    recoltables.forEach(recoltable => {
        const posX = recoltable.pos.posX;
        const posY = recoltable.pos.posY;
        const coords = `${posX},${posY}`;
        
        if (!mapData.has(coords)) {
            mapData.set(coords, { resources: [], arrow: null });
        }
        
        recoltable.quantities.forEach(quantity => {
            if (recoltable.resources.includes(quantity.item)) {
                mapData.get(coords).resources.push({
                    itemId: quantity.item,
                    quantity: quantity.quantity,
                    cell: quantity.cell
                });
                processedCount++;
            }
        });
        
        updateTileDisplay(posX, posY);
    });
    
    console.log(`${processedCount} ressources placées sur ${mapData.size} cases`);
}

// Cette fonction n'est plus nécessaire car on utilise directement les IDs

// Supprimer toutes les ressources affichées
function clearAllResources() {
    mapData.forEach((data, coords) => {
        data.resources = [];
        const [x, y] = coords.split(',').map(Number);
        updateTileDisplay(x, y);
    });
}

// Charger les professions et leurs ressources depuis l'API
async function loadProfessionsAndResources() {
    try {
        // Charger les professions (jobs)
        const jobIds = [1, 2, 24, 26, 28, 36]; // Alchimiste, Pêcheur, Paysan, Bûcheron, Mineur, etc.
        const jobsResponse = await fetch(`https://api.dofusdb.fr/jobs?$skip=0&id[$in][]=${jobIds.join('&id[$in][]=')}&lang=fr`);
        const jobsData = await jobsResponse.json();
        
        // Charger toutes les compétences (skills) avec gatheredRessourceItem
        let allSkills = [];
        let skip = 0;
        const limit = 50;
        
        while (true) {
            const skillsResponse = await fetch(`https://api.dofusdb.fr/skills?$skip=${skip}&gatheredRessourceItem[$ne]=-1&parentJobId[$gt]=0&$sort[parentJobId]=1&$sort[levelMin]=1&$limit=${limit}&lang=fr`);
            const skillsData = await skillsResponse.json();
            
            if (!skillsData.data || skillsData.data.length === 0) break;
            
            allSkills = allSkills.concat(skillsData.data);
            
            if (skillsData.data.length < limit) break;
            skip += limit;
        }
        
        // Organiser les ressources par profession
        // IDs corrigés selon l'API : 1=Base, 2=Bûcheron, 24=Mineur, 26=Alchimiste, 28=Paysan, 36=Pêcheur
        const professionMap = {
            'alchemist': 26, // Alchimiste (ID 26)
            'fisherman': 36, // Pêcheur (ID 36)
            'farmer': 28, // Paysan (ID 28)
            'lumberjack': 2, // Bûcheron (ID 2)
            'miner': 24 // Mineur (ID 24)
        };
        
        console.log('Chargement des professions:', professionMap);
        
        professionResources.clear();
        
        // Collecter tous les IDs d'items uniques
        const itemIdsByProfession = new Map();
        Object.entries(professionMap).forEach(([professionKey, jobId]) => {
            const itemIds = new Set();
            allSkills.forEach(skill => {
                if (skill.parentJobId === jobId && skill.gatheredRessourceItem && skill.gatheredRessourceItem !== -1) {
                    itemIds.add(skill.gatheredRessourceItem);
                }
            });
            const itemIdsArray = Array.from(itemIds);
            itemIdsByProfession.set(professionKey, itemIdsArray);
            console.log(`Profession ${professionKey} (jobId ${jobId}): ${itemIdsArray.length} items trouvés:`, itemIdsArray.slice(0, 10));
        });
        
        // Charger tous les items uniques
        const allItemIds = new Set();
        itemIdsByProfession.forEach(ids => ids.forEach(id => allItemIds.add(id)));
        
        // Charger les items depuis l'API
        const itemsArray = Array.from(allItemIds);
        console.log(`Chargement de ${itemsArray.length} items uniques depuis l'API...`);
        const itemsMap = new Map();
        
        // Charger les items par lots de 50
        for (let i = 0; i < itemsArray.length; i += 50) {
            const batch = itemsArray.slice(i, i + 50);
            const itemsParam = batch.map(id => `id[$in][]=${id}`).join('&');
            const itemsUrl = `https://api.dofusdb.fr/items?${itemsParam}&lang=fr`;
            console.log(`Chargement batch ${Math.floor(i/50) + 1}: ${batch.length} items`);
            
            const itemsResponse = await fetch(itemsUrl);
            const itemsData = await itemsResponse.json();
            
            if (itemsData.data) {
                itemsData.data.forEach(item => {
                    // Utiliser iconId si disponible, sinon utiliser l'ID de l'item
                    // L'iconId est l'ID utilisé pour l'image, l'id est l'ID de l'item dans la base
                    // IMPORTANT: Pour l'API /recoltables2, on utilise l'ID de l'item, pas l'iconId
                    const iconId = item.iconId !== undefined && item.iconId !== null ? item.iconId : item.id;
                    itemsMap.set(item.id, {
                        id: item.id, // ID utilisé pour l'API /recoltables2
                        iconId: iconId, // ID utilisé pour l'image
                        name: item.name?.fr || item.name || `Item ${item.id}`,
                        icon: `https://api.dofusdb.fr/img/items/${iconId}.png`
                    });
                });
                console.log(`  → ${itemsData.data.length} items chargés`);
            } else {
                console.warn(`  → Aucune donnée pour le batch ${Math.floor(i/50) + 1}`);
            }
        }
        
        console.log(`Total items chargés: ${itemsMap.size}`);
        
        // Organiser les ressources par profession avec les vrais noms
        professionResources.clear();
        Object.entries(professionMap).forEach(([professionKey, jobId]) => {
            const itemIds = itemIdsByProfession.get(professionKey);
            const resources = itemIds
                .map(itemId => {
                    const item = itemsMap.get(itemId);
                    if (!item) {
                        console.warn(`Item ${itemId} non trouvé dans itemsMap pour profession ${professionKey}`);
                    }
                    return item;
                })
                .filter(item => item !== undefined)
                .sort((a, b) => a.name.localeCompare(b.name)); // Trier par nom
            
            professionResources.set(professionKey, resources);
            console.log(`Profession ${professionKey} (jobId ${jobId}): ${resources.length} ressources chargées sur ${itemIds.length} items trouvés`);
            if (resources.length > 0) {
                console.log(`  Exemples: ${resources.slice(0, 5).map(r => `${r.name} (${r.id})`).join(', ')}`);
            }
        });
        
        // Mettre à jour l'interface
        updateProfessionResourcesUI();
        
    } catch (error) {
        console.error('Erreur lors du chargement des professions et ressources:', error);
    }
}

// Mettre à jour l'interface des ressources par profession
function updateProfessionResourcesUI() {
    const container = document.getElementById('profession-resources');
    if (!container) return;
    
    container.innerHTML = '';
    
    if (activeProfession && professionResources.has(activeProfession)) {
        const resources = professionResources.get(activeProfession);
        
        if (resources.length > 0) {
            const title = document.createElement('h3');
            title.textContent = 'Ressources';
            container.appendChild(title);
            
            const checkboxesContainer = document.createElement('div');
            checkboxesContainer.className = 'filter-checkboxes';
            
            console.log(`Affichage de ${resources.length} ressources pour profession ${activeProfession}`);
            
            resources.forEach((resource, index) => {
                const label = document.createElement('label');
                label.style.display = 'flex';
                label.style.alignItems = 'center';
                label.style.gap = '8px';
                label.style.marginBottom = '4px';
                
                const checkbox = document.createElement('input');
                checkbox.type = 'checkbox';
                checkbox.dataset.resourceId = resource.id;
                checkbox.checked = selectedResources.has(resource.id.toString());
                
                checkbox.addEventListener('change', async () => {
                    console.log(`Ressource ${resource.name} (ID: ${resource.id}) ${checkbox.checked ? 'sélectionnée' : 'désélectionnée'}`);
                    if (checkbox.checked) {
                        selectedResources.add(resource.id.toString());
                    } else {
                        selectedResources.delete(resource.id.toString());
                    }
                    await refreshMapDisplay();
                });
                
                if (resource.icon) {
                    const img = document.createElement('img');
                    img.src = resource.icon;
                    img.style.width = '20px';
                    img.style.height = '20px';
                    img.onerror = () => {
                        console.warn(`Image non trouvée pour ressource ${resource.name} (ID: ${resource.id}): ${resource.icon}`);
                    };
                    label.appendChild(img);
                }
                
                label.appendChild(checkbox);
                label.appendChild(document.createTextNode(resource.name));
                
                checkboxesContainer.appendChild(label);
            });
            
            container.appendChild(checkboxesContainer);
        }
    }
}

// Obtenir les IDs de ressources à partir des filtres sélectionnés
function getResourceIdsFromFilters() {
    return Array.from(selectedResources).map(id => parseInt(id));
}

// Mettre à jour l'affichage d'une tuile
function updateTileDisplay(gameX, gameY) {
    const pixel = gameCoordToPixel(gameX, gameY);
    const tile = findTileAtPixel(pixel.x, pixel.y);
    
    const coords = `${gameX},${gameY}`;
    const data = mapData.get(coords);
    
    if (!tile) {
        // Log seulement si on a des données pour cette case mais pas de tuile
        if (data && data.resources.length > 0) {
            console.warn(`Tuile non trouvée pour coordonnée (${gameX}, ${gameY}) = pixel (${pixel.x}, ${pixel.y})`);
        }
        return;
    }
    
    if (!data) return;
    
    const existingResources = tile.querySelectorAll('.resource');
    existingResources.forEach(r => r.remove());
    
    // Filtrer les ressources visibles
    const visibleResources = data.resources.filter(r => {
        return selectedResources.has(r.itemId.toString());
    });
    
    if (visibleResources.length > 0) {
        // Regrouper les ressources par itemId et additionner les quantités
        const groupedResources = new Map();
        
        visibleResources.forEach(resource => {
            const itemId = resource.itemId;
            const quantity = resource.quantity || 1;
            
            if (groupedResources.has(itemId)) {
                // Additionner les quantités si la ressource existe déjà
                groupedResources.set(itemId, groupedResources.get(itemId) + quantity);
            } else {
                groupedResources.set(itemId, quantity);
            }
        });
        
        // Afficher les ressources regroupées
        let index = 0;
        groupedResources.forEach((totalQuantity, itemId) => {
            const resourceElement = document.createElement('div');
            resourceElement.className = 'resource';
            resourceElement.textContent = totalQuantity.toString();
            resourceElement.title = `Item ID: ${itemId}, Quantité totale: ${totalQuantity}`;
            resourceElement.style.position = 'absolute';
            
            // Centrer dans la case
            resourceElement.style.top = '50%';
            resourceElement.style.left = '50%';
            resourceElement.style.transform = 'translate(-50%, -50%)';
            
            resourceElement.style.backgroundColor = 'rgba(0, 0, 0, 0.7)';
            resourceElement.style.color = '#fff';
            resourceElement.style.padding = '2px 4px';
            resourceElement.style.borderRadius = '2px';
            resourceElement.style.fontSize = '10px';
            resourceElement.style.pointerEvents = 'none';
            resourceElement.style.zIndex = '1000';
            
            tile.appendChild(resourceElement);
            index++;
        });
    }
}

// Trouver la tuile à une position pixel donnée
function findTileAtPixel(pixelX, pixelY) {
    const col = Math.floor(pixelX / TILE_SIZE);
    const row = Math.floor(pixelY / TILE_SIZE);
    
    if (col < 0 || col >= TILES_PER_ROW || row < 0 || row >= TOTAL_ROWS) {
        return null;
    }
    
    return document.querySelector(`[data-col="${col}"][data-row="${row}"]`);
}

// Rafraîchir l'affichage de la carte
async function refreshMapDisplay() {
    const resourceIds = getResourceIdsFromFilters();
    if (resourceIds.length > 0) {
        await loadResources(resourceIds);
    } else {
        clearAllResources();
    }
    
    mapData.forEach((data, coords) => {
        const [x, y] = coords.split(',').map(Number);
        updateTileDisplay(x, y);
    });
}

// Gérer le zoom
function setZoom(zoom) {
    currentZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, zoom));
    const mapGrid = document.getElementById('map-grid');
    if (mapGrid) {
        mapGrid.style.transform = `scale(${currentZoom})`;
        mapGrid.style.transformOrigin = 'top left';
        
        const zoomDisplay = document.getElementById('zoom-level');
        if (zoomDisplay) {
            zoomDisplay.textContent = `Zoom: ${Math.round(currentZoom * 100)}%`;
        }
    }
}

// Exporter en Lua
async function exportToLua() {
    if (arrowSequence.length === 0) {
        alert('Aucune flèche à exporter. Veuillez ajouter des flèches en mode édition.');
        return;
    }
    
    const filePath = await ipcRenderer.invoke('save-dialog');
    if (!filePath) return;
    
    const luaContent = generateLuaContent();
    
    await ipcRenderer.invoke('export-lua', filePath, luaContent);
    alert(`Fichier Lua exporté avec succès: ${filePath}`);
}

// Générer le contenu Lua
function generateLuaContent() {
    let lua = 'ELEMENTS_TO_GATHER = {}\n';
    lua += 'MAX_MONSTERS = 8\n';
    lua += 'MIN_MONSTERS = 1\n';
    lua += 'MAX_PODS = 90\n\n';
    lua += 'function move()\n';
    lua += '    return {\n';
    
    arrowSequence.forEach((arrow, index) => {
        const mapId = calculateMapId(arrow.x, arrow.y);
        lua += `        {map = ${mapId}, changeMap = "${getChangeMapDirection(arrow.direction)}", gather = true},\n`;
    });
    
    lua += '    }\n';
    lua += 'end\n';
    
    return lua;
}

// Calculer l'ID de map à partir des coordonnées de jeu
function calculateMapId(gameX, gameY) {
    // À implémenter selon la logique de Dofus
    // Pour l'instant, retourner un ID basique
    return 1;
}

// Obtenir la direction de changement de map
function getChangeMapDirection(direction) {
    const directions = {
        'top': 'top',
        'right': 'right',
        'bottom': 'bottom',
        'left': 'left'
    };
    return directions[direction] || 'top';
}

