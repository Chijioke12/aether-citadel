const STORAGE_KEY = 'aether_citadel_save_v1';

export const RIG_SPECS = {
  sparrow: {
    id: 'sparrow',
    name: 'Sparrow Wing',
    subtitle: 'Agile sky-interceptor with balanced pulse fire',
    cost: 0,
    baseHull: 3,
    speedBonus: 1.0,
    fireRateBonus: 1.0,
    primaryColor: '#f59e0b',
    accentColor: '#06b6d4',
    trimColor: '#f8fafc',
  },
  bastion: {
    id: 'bastion',
    name: 'Bastion Skiff',
    subtitle: 'Heavy armored catamaran with +1 reinforced hull',
    cost: 120,
    baseHull: 4,
    speedBonus: 0.96,
    fireRateBonus: 1.15,
    primaryColor: '#38bdf8',
    accentColor: '#f97316',
    trimColor: '#e2e8f0',
  },
  tempest: {
    id: 'tempest',
    name: 'Tempest Razor',
    subtitle: 'Forward-swept chrono craft with rapid cannons',
    cost: 280,
    baseHull: 3,
    speedBonus: 1.1,
    fireRateBonus: 1.4,
    primaryColor: '#ef4444',
    accentColor: '#fbbf24',
    trimColor: '#f1f5f9',
  },
};

export const SECTOR_THEMES = [
  {
    id: 'sunspire',
    name: 'Sunspire Aqueducts',
    skyTop: '#0e4d92',
    skyHorizon: '#ffd089',
    fogColor: '#f3c78a',
    sunColor: '#fff1d0',
    hemiSky: '#7dd3fc',
    hemiGround: '#9a5b32',
    stonePrimary: '#d9a066',
    stoneSecondary: '#9c5a3c',
    accentColor: '#0d9488',
    energyColor: '#22d3ee',
    bossName: 'Helios Viaduct Warden',
  },
  {
    id: 'obsidian',
    name: 'Obsidian Clockwork',
    skyTop: '#1e1b4b',
    skyHorizon: '#f97316',
    fogColor: '#4c2b36',
    sunColor: '#fdba74',
    hemiSky: '#818cf8',
    hemiGround: '#334155',
    stonePrimary: '#475569',
    stoneSecondary: '#1e293b',
    accentColor: '#d97706',
    energyColor: '#f43f5e',
    bossName: 'Chronos Gear Sovereign',
  },
  {
    id: 'veridian',
    name: 'Veridian Monolith',
    skyTop: '#064e3b',
    skyHorizon: '#a7f3d0',
    fogColor: '#6ee7b7',
    sunColor: '#ecfdf5',
    hemiSky: '#a7f3d0',
    hemiGround: '#0f766e',
    stonePrimary: '#e2e8f0',
    stoneSecondary: '#64748b',
    accentColor: '#059669',
    energyColor: '#facc15',
    bossName: 'Aether Prism Archon',
  },
];

export const DEFAULT_SAVE = {
  shards: 60,
  highScore: 0,
  bestDistance: 0,
  bossesDefeated: 0,
  unlockedRigs: ['sparrow'],
  selectedRig: 'sparrow',
  startingSector: 'sunspire',
  upgrades: {
    hull: 0,
    cannon: 0,
    chrono: 0,
    magnet: 0,
  },
  muted: false,
  viewMode: 'fullscreen',
};

export function loadSaveData() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      unlockedRigs:
        Array.isArray(parsed.unlockedRigs) && parsed.unlockedRigs.length > 0
          ? parsed.unlockedRigs
          : ['sparrow'],
      upgrades: {
        ...DEFAULT_SAVE.upgrades,
        ...(parsed.upgrades || {}),
      },
    };
  } catch {
    return { ...DEFAULT_SAVE, upgrades: { ...DEFAULT_SAVE.upgrades } };
  }
}

export function persistSaveData(data) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUpgradeCost(key, currentLevel) {
  const base = {
    hull: 90,
    cannon: 65,
    chrono: 70,
    magnet: 55,
  };
  return Math.round(base[key] * Math.pow(1.65, currentLevel));
}

export function getUpgradeMaxLevel(key) {
  return key === 'hull' ? 3 : 4;
}

export function getSectorById(id) {
  return SECTOR_THEMES.find((s) => s.id === id) || SECTOR_THEMES[0];
}
