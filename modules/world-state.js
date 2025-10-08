// Centralized game state management
// Extracted from app.js for better organization

export function createWorldState(config = {}) {
  const {
    WORLD_COLS = 408,
    WORLD_ROWS = 408,
    TARGET_COLS = 40,
    TARGET_ROWS = 20,
    BUFFER = 5,
    initialPlayerX = 885,
    initialPlayerY = 14975,
    initialTileSize = 40,
  } = config;

  // Core world config (read-only)
  const worldConfig = {
    WORLD_COLS,
    WORLD_ROWS,
    TARGET_COLS,
    TARGET_ROWS,
    BUFFER,
  };

  // Mutable game state
  let tileSize = initialTileSize;
  let placementGridSize = initialTileSize;
  let gameStarted = false;
  let mode = 'combat'; // 'combat' | 'build'
  let worldX = 0;
  let worldY = 0;
  let playerWorldX = initialPlayerX;
  let playerWorldY = initialPlayerY;
  let stashPlaced = false;
  let waveLevel = 0;
  let timePaused = false;
  let currentSaveName = '';
  let savedTodElapsedMs = null;

  // Collections
  const resources = { wood: 20, stone: 20, gold: 0, tokens: 0 };
  const buildings = [];
  const natureNodes = [];

  // Getters and setters
  return {
    // Config (read-only)
    getConfig: () => ({ ...worldConfig }),
    
    // Tile size
    getTileSize: () => tileSize,
    setTileSize: (val) => { tileSize = val; },
    
    // Placement grid
    getPlacementGridSize: () => placementGridSize,
    setPlacementGridSize: (val) => { placementGridSize = val; },
    
    // Game state
    getGameStarted: () => gameStarted,
    setGameStarted: (val) => { gameStarted = !!val; },
    
    getMode: () => mode,
    setMode: (val) => { mode = val === 'build' ? 'build' : 'combat'; },
    
    // Camera position
    getWorldX: () => worldX,
    getWorldY: () => worldY,
    setWorldX: (val) => { worldX = val; },
    setWorldY: (val) => { worldY = val; },
    
    // Player position
    getPlayerWorldX: () => playerWorldX,
    getPlayerWorldY: () => playerWorldY,
    setPlayerWorldX: (val) => { playerWorldX = val; },
    setPlayerWorldY: (val) => { playerWorldY = val; },
    
    // Resources
    getResources: () => resources,
    setResource: (key, val) => { resources[key] = val; },
    
    // Buildings
    getBuildings: () => buildings,
    addBuilding: (building) => { buildings.push(building); },
    clearBuildings: () => { buildings.length = 0; },
    
    // Nature nodes
    getNatureNodes: () => natureNodes,
    addNatureNode: (node) => { natureNodes.push(node); },
    clearNatureNodes: () => { natureNodes.length = 0; },
    
    // Stash
    isStashPlaced: () => stashPlaced,
    setStashPlaced: (val) => { stashPlaced = !!val; },
    
    // Wave
    getWaveLevel: () => waveLevel,
    setWaveLevel: (val) => { waveLevel = val; },
    
    // Time
    isTimePaused: () => timePaused,
    setTimePaused: (val) => { timePaused = !!val; },
    
    // Save state
    getCurrentSaveName: () => currentSaveName,
    setCurrentSaveName: (val) => { currentSaveName = val; },
    
    getSavedTodElapsedMs: () => savedTodElapsedMs,
    setSavedTodElapsedMs: (val) => { savedTodElapsedMs = val; },
  };
}
