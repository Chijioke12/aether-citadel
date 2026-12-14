import './style.css';
import { gameAudio } from './game/audio.js';
import { isNativeKaiOS } from './game/celEngine.js';
import { GameEngine } from './game/GameEngine.js';
import {
  getSectorById,
  getUpgradeCost,
  getUpgradeMaxLevel,
  loadSaveData,
  persistSaveData,
  RIG_SPECS,
  SECTOR_THEMES,
} from './game/storage.js';
import { ICONS, TOY } from './ui/icons.js';
import { handleModalKey, renderWorkshopModal, resetModalFocus } from './ui/modal.js';

const root = document.getElementById('root');
const nativeKaiDevice = isNativeKaiOS();

let saveData = loadSaveData();
gameAudio.setMuted(saveData.muted);

let modalTab = null;
let dockCollapsed = false;
let lastRunSummary = null;
let kaiMenuIndex = 0; // 0: Launch, 1: Craft, 2: Sector, 3: Sound

let hud = {
  phase: 'menu',
  score: 0,
  distance: 0,
  shardsRun: 0,
  multiplier: 1,
  hull: 3,
  maxHull: 3,
  speedKmh: 245,
  sector: getSectorById(saveData.startingSector),
  sectorIndex: 0,
  progressToBoss: 0,
  empCharge: 1,
  chronoCharge: 1,
  chronoActive: false,
  shieldActive: false,
  bossActive: false,
  bossName: getSectorById(saveData.startingSector).bossName,
  bossHp: 160,
  bossMaxHp: 160,
  bossPhaseHint: '',
  bannerText: null,
  contextLost: false,
};

// Build static DOM skeleton once so WebGL canvas mounts remain stable
root.innerHTML = `
  <div class="app-shell">
    <div id="fullscreen-mount" class="webgl-fullscreen-mount"></div>

    <div id="context-lost-banner" class="overlay-backdrop hidden" style="z-index:50;background:#090d16;">
      <div class="dialog-card" style="text-align:center;">
        <h2 class="font-display" style="margin:0;font-size:20px;color:#fff;">Graphics Context Paused</h2>
        <p style="margin:10px 0 0;font-size:13px;color:#94a3b8;">Your browser suspended WebGL rendering. Focus or reload this tab to resume.</p>
      </div>
    </div>

    <!-- Native KaiOS 2.5 Fullscreen Shell (Simulator Auto-Hidden when installed/on KaiOS) -->
    <div id="kai-native-shell" class="kai-native-shell hidden">
      <div class="kai-native-viewport">
        <div id="kai-native-mount" style="position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;"></div>

        <div id="kns-hud-top" class="hidden" style="position:absolute;top:0;left:0;right:0;padding:5px 8px;background:rgba(9,13,22,0.86);border-bottom:1px solid rgba(255,255,255,0.1);display:flex;align-items:center;justify-content:space-between;font-size:11px;pointer-events:none;">
          <div id="kns-hull-strip" style="display:flex;align-items:center;"></div>
          <div class="font-mono-num" style="font-weight:700;color:#fff;">
            <span id="kns-score">0</span><span id="kns-mult" style="color:#fbbf24;margin-left:4px;">×1</span>
          </div>
        </div>

        <div id="kns-boss-bar" class="hidden" style="position:absolute;top:27px;left:8px;right:8px;pointer-events:none;">
          <div id="kns-boss-name" class="font-display" style="font-size:10px;font-weight:700;color:#fda4af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
          <div style="width:100%;height:6px;background:#0f172a;border:1px solid rgba(255,255,255,0.15);border-radius:2px;overflow:hidden;">
            <div id="kns-boss-hp-fill" class="progress-fill-rose" style="width:100%;"></div>
          </div>
        </div>

        <div id="kns-banner" class="hidden" style="position:absolute;top:48px;left:50%;transform:translateX(-50%);padding:4px 10px;background:rgba(9,13,22,0.9);border:1px solid rgba(245,158,11,0.6);border-radius:6px;font-family:var(--font-display);font-size:11px;font-weight:700;color:#fcd34d;white-space:nowrap;pointer-events:none;"></div>

        <div id="kns-menu-overlay" style="position:absolute;top:0;right:0;bottom:0;left:0;padding:8px;background:rgba(9,13,22,0.44);display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;">
          <div class="toy-kai-title-card">
            <h1 class="font-display" style="margin:0;font-size:17px;font-weight:700;color:#fff;line-height:1.1;text-shadow:0 2px 0 #090d16;">Aether Citadel</h1>
            <div class="toy-kai-meta-row font-mono-num">
              <span class="toy-kai-meta-item">${TOY.trophy}<span id="kns-best">0</span></span>
              <span class="toy-kai-meta-item" style="color:#7dd3fc;">${TOY.shard}<span id="kns-shards">0</span></span>
            </div>
          </div>
          <div id="kns-menu-list" class="kai-menu-list"></div>
        </div>

        <div id="kns-state-overlay" class="hidden" style="position:absolute;top:0;right:0;bottom:0;left:0;padding:12px;background:rgba(9,13,22,0.56);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;">
          <div class="toy-kai-state-card">
            <div id="kns-state-icon" style="display:inline-flex;margin-bottom:4px;">${TOY.trophy}</div>
            <div id="kns-state-title" class="font-display" style="font-size:16px;font-weight:700;color:#fff;"></div>
            <div id="kns-state-sub" class="font-mono-num" style="font-size:11px;color:#fbbf24;margin-top:4px;"></div>
            <div id="kns-state-hint" style="font-size:10px;color:#cbd5e1;margin-top:6px;"></div>
          </div>
        </div>
      </div>

      <div class="kaios-softbar">
        <button type="button" id="kns-soft-left" style="color:#38bdf8;max-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;"></button>
        <button type="button" id="kns-soft-center" class="font-display" style="color:#fbbf24;font-weight:700;"></button>
        <button type="button" id="kns-soft-right" style="color:#34d399;max-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:right;"></button>
      </div>
    </div>

    <!-- Desktop KaiOS Device Simulator Stage (Hidden on native KaiOS devices) -->
    <div id="kaios-stage" class="kaios-stage hidden">
      <div class="kaios-layout">
        <div class="kaios-info">
          <h2 class="font-display" style="margin:0;font-size:24px;font-weight:700;color:#fff;">KaiOS Device Preview</h2>
          <p style="margin:0;font-size:13px;line-height:1.55;color:#94a3b8;">
            Simulates a 240×320 KaiOS 2.5 smart feature phone viewport. When installed on KaiOS, the simulator hides automatically.
          </p>
          <div style="border-top:1px solid #1e293b;padding-top:14px;display:flex;flex-direction:column;font-size:12px;">
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span style="color:#94a3b8;">Steer / Jump / Dive</span><span class="font-mono-num" style="color:#e2e8f0;">D-Pad / Arrows</span></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span style="color:#94a3b8;">Pulse Cannon</span><span class="font-mono-num" style="color:#e2e8f0;">OK / Space</span></div>
            <div style="display:flex;justify-content:space-between;margin-bottom:8px;"><span style="color:#94a3b8;">Aegis EMP Pulse</span><span class="font-mono-num" style="color:#e2e8f0;">SoftLeft / Q</span></div>
            <div style="display:flex;justify-content:space-between;"><span style="color:#94a3b8;">Chrono Slow</span><span class="font-mono-num" style="color:#e2e8f0;">SoftRight / E</span></div>
          </div>
          <button type="button" id="kai-exit-desktop-btn" class="btn-primary" style="align-self:flex-start;">Return to Full Screen</button>
        </div>

        <div class="kaios-handset">
          <div class="kaios-speaker"></div>
          <div class="kaios-screen-frame">
            <div class="kaios-viewport">
              <div id="kaios-screen-mount" style="position:absolute;top:0;right:0;bottom:0;left:0;width:100%;height:100%;"></div>

              <div id="kai-hud-top" class="hidden" style="position:absolute;top:0;left:0;right:0;padding:5px 8px;background:rgba(9,13,22,0.86);border-bottom:2px solid #090d16;display:flex;align-items:center;justify-content:space-between;font-size:11px;pointer-events:none;">
                <div id="kai-hull-strip" style="display:flex;align-items:center;"></div>
                <div class="font-mono-num" style="font-weight:700;color:#fff;">
                  <span id="kai-score">0</span><span id="kai-mult" style="color:#fbbf24;margin-left:4px;">×1</span>
                </div>
              </div>

              <div id="kai-boss-bar" class="hidden" style="position:absolute;top:27px;left:8px;right:8px;pointer-events:none;">
                <div id="kai-boss-name" class="font-display" style="font-size:10px;font-weight:700;color:#fda4af;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;"></div>
                <div style="width:100%;height:6px;background:#0f172a;border:1px solid rgba(255,255,255,0.15);border-radius:2px;overflow:hidden;">
                  <div id="kai-boss-hp-fill" class="progress-fill-rose" style="width:100%;"></div>
                </div>
              </div>

              <div id="kai-menu-overlay" style="position:absolute;top:0;right:0;bottom:0;left:0;padding:9px;background:rgba(9,13,22,0.44);display:flex;flex-direction:column;justify-content:space-between;pointer-events:none;">
                <div class="toy-kai-title-card">
                  <h1 class="font-display" style="margin:0;font-size:18px;font-weight:700;color:#fff;line-height:1.1;text-shadow:0 2px 0 #090d16;">Aether Citadel</h1>
                  <div class="toy-kai-meta-row font-mono-num">
                    <span class="toy-kai-meta-item">${TOY.trophy}<span id="kai-menu-best">0</span></span>
                    <span class="toy-kai-meta-item" style="color:#7dd3fc;">${TOY.shard}<span id="kai-menu-shards">0</span></span>
                  </div>
                </div>
                <div id="kai-menu-summary" class="kai-menu-list"></div>
              </div>

              <div id="kai-state-overlay" class="hidden" style="position:absolute;top:0;right:0;bottom:0;left:0;padding:12px;background:rgba(9,13,22,0.56);display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;pointer-events:none;">
                <div class="toy-kai-state-card">
                  <div id="kai-state-icon" style="display:inline-flex;margin-bottom:4px;">${TOY.trophy}</div>
                  <div id="kai-state-title" class="font-display" style="font-size:16px;font-weight:700;color:#fff;"></div>
                  <div id="kai-state-sub" class="font-mono-num" style="font-size:11px;color:#fbbf24;margin-top:4px;"></div>
                  <div id="kai-state-hint" style="font-size:10px;color:#cbd5e1;margin-top:6px;"></div>
                </div>
              </div>
            </div>

            <div class="kaios-softbar">
              <button type="button" id="kai-soft-left" style="color:#38bdf8;max-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:left;"></button>
              <button type="button" id="kai-soft-center" class="font-display" style="color:#fbbf24;font-weight:700;"></button>
              <button type="button" id="kai-soft-right" style="color:#34d399;max-width:78px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-align:right;"></button>
            </div>

            <div id="kai-sim-modal" class="toy-kai-sim-overlay hidden"></div>
          </div>

          <div class="kaios-keypad">
            <div class="kaios-softkey-row">
              <button type="button" id="hw-soft-left" class="kaios-hw-btn" style="color:#7dd3fc;">${ICONS.shield}<span>SoftLeft</span></button>
              <div></div>
              <button type="button" id="hw-soft-right" class="kaios-hw-btn" style="color:#6ee7b7;">${ICONS.zap}<span>SoftRight</span></button>
            </div>

            <div class="kaios-dpad-row">
              <button type="button" id="hw-emp-btn" class="kaios-side-btn" style="color:#cbd5e1;">EMP</button>
              <div class="kaios-dpad">
                <div></div>
                <button type="button" id="hw-up" class="dpad-dir" aria-label="D-Pad Up">${ICONS.chevronUp}</button>
                <div></div>
                <button type="button" id="hw-left" class="dpad-dir" aria-label="D-Pad Left">${ICONS.chevronLeft}</button>
                <button type="button" id="hw-ok" class="dpad-ok" aria-label="Center OK">OK</button>
                <button type="button" id="hw-right" class="dpad-dir" aria-label="D-Pad Right">${ICONS.chevronRight}</button>
                <div></div>
                <button type="button" id="hw-down" class="dpad-dir" aria-label="D-Pad Down">${ICONS.chevronDown}</button>
                <div></div>
              </div>
              <button type="button" id="hw-back-btn" class="kaios-side-btn" style="color:#fb7185;" aria-label="Back or Pause">${ICONS.back}</button>
            </div>

            <div class="kaios-num-grid" id="kaios-num-grid"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Desktop Fullscreen Overlays -->
    <div id="fs-menu-ui">
      <header class="top-bar">
        <a href="#top" id="brand-home" class="brand-title">Aether Citadel</a>
        <nav class="nav-links">
          <button type="button" class="nav-link" id="nav-play">Play</button>
          <button type="button" class="nav-link" id="nav-hangar">Hangar</button>
          <button type="button" class="nav-link" id="nav-sectors">Sectors</button>
          <button type="button" class="nav-link" id="nav-controls">Controls</button>
        </nav>
        <button type="button" class="btn-primary" id="btn-launch-top">Launch Run</button>
      </header>

      <div class="menu-hero-anchor">
        <h1>Cel-Shaded Sky Citadel</h1>
        <p>Pilot low-draw-call architectural viaducts, shatter sentinel drones, and topple sector guardians.</p>
        <div class="menu-meta-line" id="menu-meta-line"></div>
      </div>

      <div id="bottom-dock-wrap" class="bottom-dock-wrap">
        <button type="button" id="dock-toggle-btn" class="dock-toggle-btn"></button>
        <div class="bottom-dock">
          <div id="dock-rig-group" class="segmented-group"></div>
          <div id="dock-sector-group" class="segmented-group"></div>
          <button type="button" id="dock-kaios-btn" class="dock-icon-btn">
            <span style="color:#fbbf24;display:inline-flex;">${ICONS.phone}</span>
            <span>KaiOS Keypad</span>
          </button>
          <button type="button" id="dock-mute-btn" class="dock-icon-btn" aria-label="Toggle audio"></button>
        </div>
      </div>
    </div>

    <!-- In-Game Fullscreen HUD -->
    <div id="fs-game-hud" class="hidden">
      <div class="game-hud-top">
        <div style="display:flex;align-items:center;min-width:0;">
          <div id="fs-hull-strip" class="hull-strip" style="margin-right:10px;"></div>
          <div class="hud-sector-meta">
            <strong id="fs-sector-name" style="color:#fff;"></strong>
            <span aria-hidden="true">·</span>
            <span id="fs-distance" class="font-mono-num">0m</span>
          </div>
        </div>

        <div class="hud-center">
          <div id="fs-boss-panel" class="hidden" style="width:100%;">
            <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:4px;">
              <span id="fs-boss-name" class="font-display" style="font-weight:700;color:#fda4af;"></span>
              <span id="fs-boss-hp-text" class="font-mono-num" style="color:#cbd5e1;"></span>
            </div>
            <div class="progress-track">
              <div id="fs-boss-hp-fill" class="progress-fill-rose" style="width:100%;"></div>
            </div>
            <div id="fs-boss-hint" style="font-size:11px;color:#cbd5e1;text-align:center;margin-top:4px;"></div>
          </div>

          <div id="fs-progress-panel" style="width:100%;max-width:300px;">
            <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-bottom:4px;">
              <span>Guardian Approach</span>
              <span id="fs-progress-pct" class="font-mono-num">0%</span>
            </div>
            <div class="progress-track">
              <div id="fs-progress-fill" class="progress-fill-sky" style="width:0%;"></div>
            </div>
          </div>
        </div>

        <div class="hud-score-box">
          <div class="font-mono-num" style="text-align:right;">
            <div id="fs-score" style="font-size:16px;font-weight:700;color:#fff;line-height:1;">0</div>
            <div style="font-size:11px;margin-top:3px;">
              <span id="fs-mult" style="color:#fbbf24;">×1</span>
              <span style="color:#64748b;margin:0 4px;">·</span>
              <span style="display:inline-flex;align-items:center;color:#38bdf8;">${TOY.shard}<span id="fs-shards" style="margin-left:4px;">0</span></span>
            </div>
          </div>
          <button type="button" id="fs-pause-btn" aria-label="Pause Game" class="dock-icon-btn" style="padding:8px;">
            ${ICONS.pause}
          </button>
        </div>
      </div>

      <div id="fs-banner" class="hud-banner hidden"></div>

      <div class="hud-bottom-strip">
        <button type="button" id="fs-emp-btn" class="softkey-btn">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;">
            <span style="display:inline-flex;align-items:center;"><span style="color:#38bdf8;display:inline-flex;margin-right:6px;">${ICONS.shield}</span><span>EMP Pulse</span></span>
            <span class="font-mono-num" style="font-size:11px;color:#38bdf8;">Q</span>
          </div>
          <div class="softkey-bar"><div id="fs-emp-fill" style="height:100%;background:#38bdf8;width:100%;"></div></div>
        </button>

        <div class="touch-pad">
          <button type="button" id="touch-left" class="touch-btn" aria-label="Move Left">${ICONS.chevronLeft}</button>
          <div style="display:flex;flex-direction:column;">
            <button type="button" id="touch-up" class="touch-btn" style="height:30px;margin-bottom:4px;" aria-label="Jump">${ICONS.chevronUp}</button>
            <button type="button" id="touch-down" class="touch-btn" style="height:30px;" aria-label="Dive">${ICONS.chevronDown}</button>
          </div>
          <button type="button" id="touch-right" class="touch-btn" aria-label="Move Right">${ICONS.chevronRight}</button>
          <button type="button" id="touch-fire" class="btn-primary" style="height:44px;">FIRE</button>
        </div>

        <button type="button" id="fs-chrono-btn" class="softkey-btn">
          <div style="display:flex;justify-content:space-between;align-items:center;font-size:12px;font-weight:600;">
            <span style="display:inline-flex;align-items:center;"><span style="color:#34d399;display:inline-flex;margin-right:6px;">${ICONS.zap}</span><span id="fs-chrono-label">Chrono Slow</span></span>
            <span class="font-mono-num" style="font-size:11px;color:#34d399;">E</span>
          </div>
          <div class="softkey-bar"><div id="fs-chrono-fill" style="height:100%;background:#34d399;width:100%;"></div></div>
        </button>
      </div>
    </div>

    <!-- Pause Overlay -->
    <div id="fs-pause-overlay" class="overlay-backdrop hidden">
      <div class="dialog-card">
        <h2 class="font-display" style="margin:0;font-size:24px;color:#fff;">Run Paused</h2>
        <p id="pause-meta" style="margin:6px 0 20px;font-size:12px;color:#94a3b8;"></p>
        <div style="display:flex;flex-direction:column;">
          <button type="button" id="btn-resume" class="btn-primary" style="width:100%;padding:11px;margin-bottom:10px;">Resume</button>
          <button type="button" id="btn-restart-pause" class="btn-secondary" style="width:100%;margin-bottom:10px;">Restart Run</button>
          <button type="button" id="btn-menu-pause" class="btn-ghost" style="width:100%;">Main Menu</button>
        </div>
      </div>
    </div>

    <!-- Game Over Overlay -->
    <div id="fs-gameover-overlay" class="overlay-backdrop hidden">
      <div class="dialog-card" style="max-width:440px;">
        <div style="font-size:12px;font-weight:600;color:#fb7185;">Hull Breached</div>
        <h2 id="gameover-title" class="font-display" style="margin:4px 0 0;font-size:24px;color:#fff;">Run Complete</h2>
        <div class="grid-2" style="margin:18px 0;padding:16px 0;border-top:1px solid #1e293b;border-bottom:1px solid #1e293b;">
          <div>
            <div style="font-size:11px;color:#94a3b8;">Final Score</div>
            <div id="go-score" class="font-mono-num" style="font-size:20px;font-weight:700;color:#fbbf24;margin-top:2px;">0</div>
          </div>
          <div>
            <div style="font-size:11px;color:#94a3b8;">Distance</div>
            <div id="go-distance" class="font-mono-num" style="font-size:20px;font-weight:700;color:#fff;margin-top:2px;">0m</div>
          </div>
          <div>
            <div style="font-size:11px;color:#94a3b8;">Shards Banked</div>
            <div id="go-shards" class="font-mono-num" style="font-size:15px;font-weight:600;color:#38bdf8;margin-top:2px;">+0</div>
          </div>
          <div>
            <div style="font-size:11px;color:#94a3b8;">Guardians Defeated</div>
            <div id="go-bosses" class="font-mono-num" style="font-size:15px;font-weight:600;color:#34d399;margin-top:2px;">0</div>
          </div>
        </div>
        <div style="display:flex;flex-wrap:wrap;">
          <button type="button" id="btn-play-again" class="btn-primary" style="flex:1;padding:11px;margin-right:8px;">Play Again</button>
          <button type="button" id="btn-go-hangar" class="btn-secondary" style="flex:1;margin-right:8px;">Hangar</button>
          <button type="button" id="btn-go-menu" class="btn-ghost">Menu</button>
        </div>
      </div>
    </div>

    <!-- Workshop Modal Container -->
    <div id="workshop-modal" class="overlay-backdrop hidden"></div>
  </div>
`;

const els = {
  fsMount: document.getElementById('fullscreen-mount'),
  kaiStage: document.getElementById('kaios-stage'),
  kaiMount: document.getElementById('kaios-screen-mount'),
  kaiNativeShell: document.getElementById('kai-native-shell'),
  kaiNativeMount: document.getElementById('kai-native-mount'),
  contextLost: document.getElementById('context-lost-banner'),
  fsMenuUi: document.getElementById('fs-menu-ui'),
  fsGameHud: document.getElementById('fs-game-hud'),
  fsPauseOverlay: document.getElementById('fs-pause-overlay'),
  fsGameoverOverlay: document.getElementById('fs-gameover-overlay'),
  workshopModal: document.getElementById('workshop-modal'),
  kaiSimModal: document.getElementById('kai-sim-modal'),
  menuMetaLine: document.getElementById('menu-meta-line'),
  bottomDockWrap: document.getElementById('bottom-dock-wrap'),
  dockToggleBtn: document.getElementById('dock-toggle-btn'),
  dockRigGroup: document.getElementById('dock-rig-group'),
  dockSectorGroup: document.getElementById('dock-sector-group'),
  dockMuteBtn: document.getElementById('dock-mute-btn'),

  fsHullStrip: document.getElementById('fs-hull-strip'),
  fsSectorName: document.getElementById('fs-sector-name'),
  fsDistance: document.getElementById('fs-distance'),
  fsBossPanel: document.getElementById('fs-boss-panel'),
  fsBossName: document.getElementById('fs-boss-name'),
  fsBossHpText: document.getElementById('fs-boss-hp-text'),
  fsBossHpFill: document.getElementById('fs-boss-hp-fill'),
  fsBossHint: document.getElementById('fs-boss-hint'),
  fsProgressPanel: document.getElementById('fs-progress-panel'),
  fsProgressPct: document.getElementById('fs-progress-pct'),
  fsProgressFill: document.getElementById('fs-progress-fill'),
  fsScore: document.getElementById('fs-score'),
  fsMult: document.getElementById('fs-mult'),
  fsShards: document.getElementById('fs-shards'),
  fsBanner: document.getElementById('fs-banner'),
  fsEmpBtn: document.getElementById('fs-emp-btn'),
  fsEmpFill: document.getElementById('fs-emp-fill'),
  fsChronoBtn: document.getElementById('fs-chrono-btn'),
  fsChronoLabel: document.getElementById('fs-chrono-label'),
  fsChronoFill: document.getElementById('fs-chrono-fill'),

  pauseMeta: document.getElementById('pause-meta'),
  gameoverTitle: document.getElementById('gameover-title'),
  goScore: document.getElementById('go-score'),
  goDistance: document.getElementById('go-distance'),
  goShards: document.getElementById('go-shards'),
  goBosses: document.getElementById('go-bosses'),

  // Native KaiOS HUD elements
  knsHudTop: document.getElementById('kns-hud-top'),
  knsHullStrip: document.getElementById('kns-hull-strip'),
  knsScore: document.getElementById('kns-score'),
  knsMult: document.getElementById('kns-mult'),
  knsBossBar: document.getElementById('kns-boss-bar'),
  knsBossName: document.getElementById('kns-boss-name'),
  knsBossHpFill: document.getElementById('kns-boss-hp-fill'),
  knsBanner: document.getElementById('kns-banner'),
  knsMenuOverlay: document.getElementById('kns-menu-overlay'),
  knsBest: document.getElementById('kns-best'),
  knsShards: document.getElementById('kns-shards'),
  knsMenuList: document.getElementById('kns-menu-list'),
  knsStateOverlay: document.getElementById('kns-state-overlay'),
  knsStateIcon: document.getElementById('kns-state-icon'),
  knsStateTitle: document.getElementById('kns-state-title'),
  knsStateSub: document.getElementById('kns-state-sub'),
  knsStateHint: document.getElementById('kns-state-hint'),
  knsSoftLeft: document.getElementById('kns-soft-left'),
  knsSoftCenter: document.getElementById('kns-soft-center'),
  knsSoftRight: document.getElementById('kns-soft-right'),

  // Simulator HUD elements
  kaiHudTop: document.getElementById('kai-hud-top'),
  kaiHullStrip: document.getElementById('kai-hull-strip'),
  kaiScore: document.getElementById('kai-score'),
  kaiMult: document.getElementById('kai-mult'),
  kaiBossBar: document.getElementById('kai-boss-bar'),
  kaiBossName: document.getElementById('kai-boss-name'),
  kaiBossHpFill: document.getElementById('kai-boss-hp-fill'),
  kaiMenuOverlay: document.getElementById('kai-menu-overlay'),
  kaiMenuBest: document.getElementById('kai-menu-best'),
  kaiMenuShards: document.getElementById('kai-menu-shards'),
  kaiMenuSummary: document.getElementById('kai-menu-summary'),
  kaiStateOverlay: document.getElementById('kai-state-overlay'),
  kaiStateIcon: document.getElementById('kai-state-icon'),
  kaiStateTitle: document.getElementById('kai-state-title'),
  kaiStateSub: document.getElementById('kai-state-sub'),
  kaiStateHint: document.getElementById('kai-state-hint'),
  kaiSoftLeft: document.getElementById('kai-soft-left'),
  kaiSoftCenter: document.getElementById('kai-soft-center'),
  kaiSoftRight: document.getElementById('kai-soft-right'),
};

function updateSave(mutator) {
  saveData = mutator(saveData);
  persistSaveData(saveData);
  gameAudio.setMuted(saveData.muted);
  engine.updateSaveData(saveData);
  renderStaticUi();
}

function getModalProps() {
  return {
    activeTab: modalTab,
    saveData,
    isNativeKai: nativeKaiDevice || saveData.viewMode === 'kaios',
    onTabChange: (tab) => {
      modalTab = tab;
      renderModal();
    },
    onSelectOrBuyRig: (rigId) => {
      const rig = RIG_SPECS[rigId];
      updateSave((prev) => {
        if (prev.unlockedRigs.includes(rigId)) {
          gameAudio.playClick();
          return { ...prev, selectedRig: rigId };
        }
        if (prev.shards < rig.cost) return prev;
        gameAudio.playRingBoost();
        return {
          ...prev,
          shards: prev.shards - rig.cost,
          unlockedRigs: [...prev.unlockedRigs, rigId],
          selectedRig: rigId,
        };
      });
      renderModal();
    },
    onUpgrade: (key) => {
      updateSave((prev) => {
        const lvl = prev.upgrades[key];
        const max = getUpgradeMaxLevel(key);
        if (lvl >= max) return prev;
        const cost = getUpgradeCost(key, lvl);
        if (prev.shards < cost) return prev;
        gameAudio.playRingBoost();
        return {
          ...prev,
          shards: prev.shards - cost,
          upgrades: { ...prev.upgrades, [key]: lvl + 1 },
        };
      });
      renderModal();
    },
    onSelectSector: (sectorId) => {
      gameAudio.playClick();
      updateSave((prev) => ({ ...prev, startingSector: sectorId }));
      renderModal();
    },
    onClose: () => {
      modalTab = null;
      resetModalFocus();
      renderModal();
    },
  };
}

function getActiveModalContainer() {
  if (nativeKaiDevice) return els.workshopModal;
  if (saveData.viewMode === 'kaios') return els.kaiSimModal;
  return els.workshopModal;
}

function renderModal() {
  const activeContainer = getActiveModalContainer();
  const inactiveContainer =
    activeContainer === els.kaiSimModal ? els.workshopModal : els.kaiSimModal;
  inactiveContainer.classList.add('hidden');
  inactiveContainer.innerHTML = '';
  els.workshopModal.classList.toggle('modal-kai-full', nativeKaiDevice);
  renderWorkshopModal(activeContainer, getModalProps());
}

function renderNativeKaiMenu() {
  const rigName = RIG_SPECS[saveData.selectedRig].name.split(' ')[0];
  const secName = getSectorById(saveData.startingSector).name.split(' ')[0];
  const soundIcon = saveData.muted ? ICONS.volumeOff : ICONS.volumeOn;
  const items = [
    { icon: TOY.play, label: 'Launch', value: 'GO' },
    { icon: TOY.rig[saveData.selectedRig], label: 'Craft', value: rigName },
    { icon: TOY.sector[saveData.startingSector], label: 'Sector', value: secName },
    { icon: soundIcon, label: 'Audio', value: saveData.muted ? 'Off' : 'On' },
  ];
  els.knsBest.textContent = saveData.highScore.toLocaleString();
  els.knsShards.textContent = String(saveData.shards);
  els.knsMenuList.innerHTML = items
    .map(
      (it, idx) =>
        `<div class="kai-menu-item ${idx === kaiMenuIndex ? 'active' : ''}"><span class="kai-menu-item-left">${it.icon}<span>${it.label}</span></span><span>${it.value}</span></div>`,
    )
    .join('');
}

function syncStageVisibility() {
  if (nativeKaiDevice) {
    els.fsMount.classList.add('hidden');
    els.kaiStage.classList.add('hidden');
    els.fsMenuUi.classList.add('hidden');
    els.kaiNativeShell.classList.remove('hidden');
    return;
  }
  const isKaiSim = saveData.viewMode === 'kaios';
  els.kaiNativeShell.classList.add('hidden');
  els.fsMount.classList.toggle('hidden', isKaiSim);
  els.kaiStage.classList.toggle('hidden', !isKaiSim);
}

function renderStaticUi() {
  syncStageVisibility();
  if (nativeKaiDevice) {
    renderNativeKaiMenu();
    return;
  }

  els.menuMetaLine.innerHTML = `
    <span class="toy-stat-chip">${TOY.trophy}<span>Best ${saveData.highScore.toLocaleString()}</span></span>
    <span class="toy-stat-chip" style="color:#7dd3fc;">${TOY.shard}<span>${saveData.shards} Shards</span></span>
    <span class="toy-stat-chip" style="color:#fcd34d;"><span>${saveData.bossesDefeated} Guardians</span></span>
  `;

  els.bottomDockWrap.classList.toggle('collapsed', dockCollapsed);
  els.dockToggleBtn.innerHTML = dockCollapsed
    ? `${ICONS.chevronUp}<span>Show Controls (H)</span>`
    : `${ICONS.chevronDown}<span>Hide Controls (H)</span>`;

  els.dockRigGroup.innerHTML = Object.keys(RIG_SPECS)
    .map((id) => {
      const unlocked = saveData.unlockedRigs.includes(id);
      const active = saveData.selectedRig === id;
      const cls = active ? 'active-amber' : unlocked ? '' : 'locked';
      return `<button type="button" class="seg-btn ${cls}" data-dock-rig="${id}">${RIG_SPECS[id].name.split(' ')[0]}</button>`;
    })
    .join('');

  els.dockRigGroup.querySelectorAll('[data-dock-rig]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-dock-rig');
      if (saveData.unlockedRigs.includes(id)) {
        gameAudio.playClick();
        updateSave((prev) => ({ ...prev, selectedRig: id }));
      } else {
        modalTab = 'hangar';
        renderModal();
      }
    });
  });

  els.dockSectorGroup.innerHTML = SECTOR_THEMES.map((sec) => {
    const active = saveData.startingSector === sec.id;
    return `<button type="button" class="seg-btn ${active ? 'active-sky' : ''}" data-dock-sector="${sec.id}">${sec.name.split(' ')[0]}</button>`;
  }).join('');

  els.dockSectorGroup.querySelectorAll('[data-dock-sector]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.getAttribute('data-dock-sector');
      gameAudio.playClick();
      updateSave((prev) => ({ ...prev, startingSector: id }));
    });
  });

  els.dockMuteBtn.innerHTML = saveData.muted
    ? `<span style="color:#94a3b8;display:inline-flex;">${ICONS.volumeOff}</span>`
    : `<span style="color:#fbbf24;display:inline-flex;">${ICONS.volumeOn}</span>`;
}

function renderHud() {
  els.contextLost.classList.toggle('hidden', !hud.contextLost);

  const isMenu = hud.phase === 'menu';
  const isPlaying = hud.phase === 'playing' || hud.phase === 'boss';
  const isPaused = hud.phase === 'paused';
  const isGameOver = hud.phase === 'gameover';

  if (nativeKaiDevice) {
    els.fsMenuUi.classList.add('hidden');
    els.fsGameHud.classList.add('hidden');
    els.fsPauseOverlay.classList.add('hidden');
    els.fsGameoverOverlay.classList.add('hidden');

    els.knsHudTop.classList.toggle('hidden', !isPlaying);
    els.knsBossBar.classList.toggle('hidden', !isPlaying || !hud.bossActive);
    els.knsMenuOverlay.classList.toggle('hidden', !isMenu);
    els.knsStateOverlay.classList.toggle('hidden', !isPaused && !isGameOver);
    els.knsBanner.classList.toggle('hidden', !isPlaying || !hud.bannerText);
    if (isPlaying && hud.bannerText) els.knsBanner.textContent = hud.bannerText;

    if (isPlaying) {
      let kh = '';
      for (let i = 0; i < hud.maxHull; i++) {
        kh += `<span style="width:11px;height:9px;border-radius:3px;border:2px solid #090d16;margin-right:3px;background:${i < hud.hull ? '#fbbf24' : '#334155'};"></span>`;
      }
      els.knsHullStrip.innerHTML = kh;
      els.knsScore.textContent = hud.score.toLocaleString();
      els.knsMult.textContent = `×${hud.multiplier}`;
      if (hud.bossActive) {
        els.knsBossName.textContent = hud.bossName;
        els.knsBossHpFill.style.width = `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`;
      }
    }

    if (isMenu) {
      renderNativeKaiMenu();
    }

    if (isPaused || isGameOver) {
      els.knsStateIcon.innerHTML = isPaused ? ICONS.pause : TOY.trophy;
      els.knsStateTitle.textContent = isPaused ? 'Run Paused' : 'Hull Breached';
      els.knsStateSub.textContent = `${hud.score.toLocaleString()} pts · ${hud.distance}m`;
      els.knsStateHint.textContent = `Press OK to ${isPaused ? 'resume' : 'relaunch'}`;
    }

    els.knsSoftLeft.textContent = isPlaying
      ? hud.empCharge >= 1
        ? 'EMP Ready'
        : `EMP ${Math.round(hud.empCharge * 100)}%`
      : isPaused
        ? 'Menu'
        : 'Hangar';

    els.knsSoftCenter.textContent = isPlaying
      ? 'FIRE'
      : isMenu
        ? 'SELECT'
        : isPaused
          ? 'RESUME'
          : 'RETRY';

    els.knsSoftRight.textContent = isPlaying
      ? hud.chronoActive
        ? 'Slow Active'
        : hud.chronoCharge >= 1
          ? 'Chrono'
          : `${Math.round(hud.chronoCharge * 100)}%`
      : isPaused
        ? 'Restart'
        : isGameOver
          ? 'Menu'
          : 'Sectors';
    return;
  }

  const isKaiSim = saveData.viewMode === 'kaios';
  els.fsMenuUi.classList.toggle('hidden', isKaiSim || !isMenu);
  els.fsGameHud.classList.toggle('hidden', isKaiSim || !isPlaying);
  els.fsPauseOverlay.classList.toggle('hidden', isKaiSim || !isPaused);
  els.fsGameoverOverlay.classList.toggle('hidden', isKaiSim || !isGameOver);

  if (!isKaiSim && isPlaying) {
    let hullHtml = '';
    for (let i = 0; i < hud.maxHull; i++) {
      hullHtml += `<span class="hull-seg ${i < hud.hull ? 'filled' : ''}"></span>`;
    }
    els.fsHullStrip.innerHTML = hullHtml;
    els.fsSectorName.textContent = hud.sector.name;
    els.fsDistance.textContent = `${hud.distance}m`;

    els.fsBossPanel.classList.toggle('hidden', !hud.bossActive);
    els.fsProgressPanel.classList.toggle('hidden', hud.bossActive);

    if (hud.bossActive) {
      els.fsBossName.textContent = hud.bossName;
      els.fsBossHpText.textContent = `${hud.bossHp}/${hud.bossMaxHp}`;
      els.fsBossHpFill.style.width = `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`;
      els.fsBossHint.textContent = hud.bossPhaseHint;
    } else {
      const pct = Math.round(hud.progressToBoss * 100);
      els.fsProgressPct.textContent = `${pct}%`;
      els.fsProgressFill.style.width = `${pct}%`;
    }

    els.fsScore.textContent = hud.score.toLocaleString();
    els.fsMult.textContent = `×${hud.multiplier}`;
    els.fsShards.textContent = String(hud.shardsRun);

    els.fsBanner.classList.toggle('hidden', !hud.bannerText);
    if (hud.bannerText) els.fsBanner.textContent = hud.bannerText;

    els.fsEmpBtn.classList.toggle('ready-sky', hud.empCharge >= 1);
    els.fsEmpFill.style.width = `${hud.empCharge * 100}%`;

    els.fsChronoBtn.classList.toggle('active-amber', hud.chronoActive);
    els.fsChronoBtn.classList.toggle('ready-emerald', !hud.chronoActive && hud.chronoCharge >= 1);
    els.fsChronoLabel.textContent = hud.chronoActive ? 'Slow Active' : 'Chrono Slow';
    els.fsChronoFill.style.width = `${hud.chronoCharge * 100}%`;
  }

  if (!isKaiSim && isPaused) {
    els.pauseMeta.textContent = `${hud.sector.name} · ${hud.distance}m · ${hud.score.toLocaleString()} pts`;
  }

  if (!isKaiSim && isGameOver) {
    els.gameoverTitle.textContent = lastRunSummary?.isNewBest ? 'New High Score' : 'Run Complete';
    els.goScore.textContent = (lastRunSummary?.score ?? hud.score).toLocaleString();
    els.goDistance.textContent = `${lastRunSummary?.distance ?? hud.distance}m`;
    els.goShards.textContent = `+${lastRunSummary?.shards ?? hud.shardsRun}`;
    els.goBosses.textContent = String(lastRunSummary?.bosses ?? 0);
  }

  if (isKaiSim) {
    els.kaiHudTop.classList.toggle('hidden', !isPlaying);
    els.kaiBossBar.classList.toggle('hidden', !isPlaying || !hud.bossActive);
    els.kaiMenuOverlay.classList.toggle('hidden', !isMenu);
    els.kaiStateOverlay.classList.toggle('hidden', !isPaused && !isGameOver);

    if (isPlaying) {
      let kh = '';
      for (let i = 0; i < hud.maxHull; i++) {
        kh += `<span style="width:11px;height:9px;border-radius:3px;border:2px solid #090d16;margin-right:3px;background:${i < hud.hull ? '#fbbf24' : '#334155'};"></span>`;
      }
      els.kaiHullStrip.innerHTML = kh;
      els.kaiScore.textContent = hud.score.toLocaleString();
      els.kaiMult.textContent = `×${hud.multiplier}`;
      if (hud.bossActive) {
        els.kaiBossName.textContent = hud.bossName;
        els.kaiBossHpFill.style.width = `${Math.max(0, (hud.bossHp / hud.bossMaxHp) * 100)}%`;
      }
    }

    if (isMenu) {
      els.kaiMenuBest.textContent = saveData.highScore.toLocaleString();
      els.kaiMenuShards.textContent = String(saveData.shards);
      const rigName = RIG_SPECS[saveData.selectedRig].name.split(' ')[0];
      const secName = hud.sector.name.split(' ')[0];
      els.kaiMenuSummary.innerHTML = `
        <div class="kai-menu-item active"><span class="kai-menu-item-left">${TOY.play}<span>Launch</span></span><span>OK</span></div>
        <div class="kai-menu-item"><span class="kai-menu-item-left">${TOY.rig[saveData.selectedRig]}<span>Craft</span></span><span>${rigName}</span></div>
        <div class="kai-menu-item"><span class="kai-menu-item-left">${TOY.sector[hud.sector.id]}<span>Sector</span></span><span>${secName}</span></div>
      `;
    }

    if (isPaused || isGameOver) {
      els.kaiStateIcon.innerHTML = isPaused ? ICONS.pause : TOY.trophy;
      els.kaiStateTitle.textContent = isPaused ? 'Run Paused' : 'Hull Breached';
      els.kaiStateSub.textContent = `${hud.score.toLocaleString()} pts · ${hud.distance}m`;
      els.kaiStateHint.textContent = `Press OK to ${isPaused ? 'resume' : 'relaunch'}`;
    }

    els.kaiSoftLeft.textContent = isPlaying
      ? hud.empCharge >= 1
        ? 'EMP Ready'
        : `EMP ${Math.round(hud.empCharge * 100)}%`
      : isPaused
        ? 'Menu'
        : 'Hangar';

    els.kaiSoftCenter.textContent = isPlaying
      ? 'FIRE'
      : isMenu
        ? 'LAUNCH'
        : isPaused
          ? 'RESUME'
          : 'RETRY';

    els.kaiSoftRight.textContent = isPlaying
      ? hud.chronoActive
        ? 'Slow Active'
        : hud.chronoCharge >= 1
          ? 'Chrono'
          : `${Math.round(hud.chronoCharge * 100)}%`
      : isPaused
        ? 'Exit'
        : 'Full View';
  }
}

syncStageVisibility();

const initialMount = nativeKaiDevice
  ? els.kaiNativeMount
  : saveData.viewMode === 'kaios'
    ? els.kaiMount
    : els.fsMount;

const engine = new GameEngine(
  initialMount,
  saveData,
  (snapshot) => {
    hud = snapshot;
    renderHud();
  },
  (result) => {
    const isNewBest = result.score > saveData.highScore;
    lastRunSummary = { ...result, isNewBest };
    updateSave((prev) => ({
      ...prev,
      shards: prev.shards + result.shards,
      highScore: Math.max(prev.highScore, result.score),
      bestDistance: Math.max(prev.bestDistance, result.distance),
      bossesDefeated: prev.bossesDefeated + result.bosses,
    }));
  },
);
engine.setLowResMode(nativeKaiDevice || saveData.viewMode === 'kaios');
requestAnimationFrame(() => engine.resize());

function startRun() {
  modalTab = null;
  resetModalFocus();
  lastRunSummary = null;
  renderModal();
  engine.startRun();
}

function returnToMenu() {
  lastRunSummary = null;
  engine.returnToMenu();
}

function toggleViewMode() {
  if (nativeKaiDevice) return;
  gameAudio.playClick();
  const nextMode = saveData.viewMode === 'fullscreen' ? 'kaios' : 'fullscreen';
  updateSave((prev) => ({ ...prev, viewMode: nextMode }));
  const target = nextMode === 'kaios' ? els.kaiMount : els.fsMount;
  engine.reparentCanvas(target);
  engine.setLowResMode(nextMode === 'kaios');
  requestAnimationFrame(() => engine.resize());
  if (modalTab) renderModal();
  renderHud();
}

function handleSoftLeft() {
  if (hud.phase === 'playing' || hud.phase === 'boss') {
    engine.handleInput('SOFT_LEFT');
  } else if (hud.phase === 'paused') {
    returnToMenu();
  } else {
    modalTab = 'hangar';
    resetModalFocus();
    renderModal();
  }
}

function handleSoftRight() {
  if (hud.phase === 'playing' || hud.phase === 'boss') {
    engine.handleInput('SOFT_RIGHT');
  } else if (nativeKaiDevice) {
    if (hud.phase === 'paused') {
      startRun();
    } else if (hud.phase === 'gameover') {
      returnToMenu();
    } else {
      modalTab = 'sectors';
      resetModalFocus();
      renderModal();
    }
  } else {
    toggleViewMode();
  }
}

function handleCenterOk() {
  if (hud.phase === 'playing' || hud.phase === 'boss') {
    engine.handleInput('OK');
  } else if (nativeKaiDevice && hud.phase === 'menu') {
    if (kaiMenuIndex === 0) {
      startRun();
    } else if (kaiMenuIndex === 1) {
      modalTab = 'hangar';
      resetModalFocus();
      renderModal();
    } else if (kaiMenuIndex === 2) {
      cycleKaiSector(1);
    } else if (kaiMenuIndex === 3) {
      updateSave((prev) => ({ ...prev, muted: !prev.muted }));
    }
  } else if (hud.phase === 'menu' || hud.phase === 'gameover') {
    startRun();
  } else if (hud.phase === 'paused') {
    engine.togglePause();
  }
}

function cycleKaiRig(dir) {
  const unlocked = saveData.unlockedRigs;
  const idx = unlocked.indexOf(saveData.selectedRig);
  const next = unlocked[(idx + dir + unlocked.length) % unlocked.length];
  gameAudio.playClick();
  updateSave((prev) => ({ ...prev, selectedRig: next }));
}

function cycleKaiSector(dir) {
  const idx = SECTOR_THEMES.findIndex((s) => s.id === saveData.startingSector);
  const next = SECTOR_THEMES[(idx + dir + SECTOR_THEMES.length) % SECTOR_THEMES.length];
  gameAudio.playClick();
  updateSave((prev) => ({ ...prev, startingSector: next.id }));
}

// Wire Menu & Dock buttons
document.getElementById('brand-home').addEventListener('click', (e) => e.preventDefault());
document.getElementById('nav-play').addEventListener('click', startRun);
document.getElementById('btn-launch-top').addEventListener('click', startRun);
document.getElementById('nav-hangar').addEventListener('click', () => {
  modalTab = 'hangar';
  resetModalFocus();
  renderModal();
});
document.getElementById('nav-sectors').addEventListener('click', () => {
  modalTab = 'sectors';
  resetModalFocus();
  renderModal();
});
document.getElementById('nav-controls').addEventListener('click', () => {
  modalTab = 'controls';
  resetModalFocus();
  renderModal();
});

els.dockToggleBtn.addEventListener('click', () => {
  dockCollapsed = !dockCollapsed;
  renderStaticUi();
});
document.getElementById('dock-kaios-btn').addEventListener('click', toggleViewMode);
els.dockMuteBtn.addEventListener('click', () => {
  updateSave((prev) => ({ ...prev, muted: !prev.muted }));
});

// Wire Fullscreen Gameplay HUD & Overlays
document.getElementById('fs-pause-btn').addEventListener('click', () => engine.togglePause());
els.fsEmpBtn.addEventListener('click', () => engine.handleInput('SOFT_LEFT'));
els.fsChronoBtn.addEventListener('click', () => engine.handleInput('SOFT_RIGHT'));
document.getElementById('btn-resume').addEventListener('click', () => engine.togglePause());
document.getElementById('btn-restart-pause').addEventListener('click', startRun);
document.getElementById('btn-menu-pause').addEventListener('click', returnToMenu);
document.getElementById('btn-play-again').addEventListener('click', startRun);
document.getElementById('btn-go-hangar').addEventListener('click', () => {
  modalTab = 'hangar';
  resetModalFocus();
  renderModal();
});
document.getElementById('btn-go-menu').addEventListener('click', returnToMenu);

// Wire Native KaiOS Softkey Bar
els.knsSoftLeft.addEventListener('click', handleSoftLeft);
els.knsSoftCenter.addEventListener('click', handleCenterOk);
els.knsSoftRight.addEventListener('click', handleSoftRight);

// Wire Mobile Touch Pad
document.getElementById('touch-left').addEventListener('click', () => engine.handleInput('LEFT'));
document.getElementById('touch-right').addEventListener('click', () => engine.handleInput('RIGHT'));
document.getElementById('touch-up').addEventListener('click', () => engine.handleInput('UP'));
document.getElementById('touch-down').addEventListener('click', () => engine.handleInput('DOWN'));
const touchFire = document.getElementById('touch-fire');
touchFire.addEventListener('pointerdown', () => engine.setFireHeld(true));
touchFire.addEventListener('pointerup', () => engine.setFireHeld(false));
touchFire.addEventListener('pointerleave', () => engine.setFireHeld(false));
touchFire.addEventListener('click', () => engine.handleInput('OK'));

// Wire Simulator KaiOS Handset Controls
function dispatchSimHardwareKey(key, fallback) {
  if (modalTab && handleModalKey(key, getActiveModalContainer(), getModalProps())) {
    return;
  }
  fallback();
}

document.getElementById('kai-exit-desktop-btn').addEventListener('click', toggleViewMode);
els.kaiSoftLeft.addEventListener('click', handleSoftLeft);
els.kaiSoftCenter.addEventListener('click', handleCenterOk);
els.kaiSoftRight.addEventListener('click', handleSoftRight);
document.getElementById('hw-soft-left').addEventListener('click', () =>
  dispatchSimHardwareKey('SoftLeft', handleSoftLeft),
);
document.getElementById('hw-soft-right').addEventListener('click', () =>
  dispatchSimHardwareKey('SoftRight', handleSoftRight),
);
document.getElementById('hw-emp-btn').addEventListener('click', () => engine.handleInput('SOFT_LEFT'));
document.getElementById('hw-back-btn').addEventListener('click', () =>
  dispatchSimHardwareKey('Backspace', () => engine.handleInput('BACK')),
);
document.getElementById('hw-up').addEventListener('click', () =>
  dispatchSimHardwareKey('ArrowUp', () => engine.handleInput('UP')),
);
document.getElementById('hw-down').addEventListener('click', () =>
  dispatchSimHardwareKey('ArrowDown', () => engine.handleInput('DOWN')),
);
document.getElementById('hw-left').addEventListener('click', () =>
  dispatchSimHardwareKey('ArrowLeft', () => engine.handleInput('LEFT')),
);
document.getElementById('hw-right').addEventListener('click', () =>
  dispatchSimHardwareKey('ArrowRight', () => engine.handleInput('RIGHT')),
);
const hwOk = document.getElementById('hw-ok');
hwOk.addEventListener('pointerdown', () => {
  if (!modalTab && (hud.phase === 'playing' || hud.phase === 'boss')) engine.setFireHeld(true);
});
hwOk.addEventListener('pointerup', () => engine.setFireHeld(false));
hwOk.addEventListener('pointerleave', () => engine.setFireHeld(false));
hwOk.addEventListener('click', () => dispatchSimHardwareKey('Enter', handleCenterOk));

// Build KaiOS Numeric Matrix (1-9)
const numKeys = [
  { key: '1', sub: 'EMP', act: () => engine.handleInput('SOFT_LEFT') },
  { key: '2', sub: 'JUMP', act: () => engine.handleInput('UP') },
  { key: '3', sub: 'SLOW', act: () => engine.handleInput('SOFT_RIGHT') },
  { key: '4', sub: 'LEFT', act: () => engine.handleInput('LEFT') },
  { key: '5', sub: 'FIRE', act: handleCenterOk },
  { key: '6', sub: 'RIGHT', act: () => engine.handleInput('RIGHT') },
  { key: '7', sub: '', act: () => {} },
  { key: '8', sub: 'DIVE', act: () => engine.handleInput('DOWN') },
  { key: '9', sub: '', act: () => {} },
];
const numGrid = document.getElementById('kaios-num-grid');
numGrid.innerHTML = numKeys
  .map(
    (k) =>
      `<button type="button" class="kaios-num-btn" data-num="${k.key}"><strong>${k.key}</strong>${
        k.sub ? `<span style="font-size:8px;color:#94a3b8;">${k.sub}</span>` : ''
      }</button>`,
  )
  .join('');
numGrid.querySelectorAll('[data-num]').forEach((btn, idx) => {
  btn.addEventListener('click', numKeys[idx].act);
});

// Global Keyboard Bindings (KaiOS SoftLeft / SoftRight + D-Pad + Desktop Convenience)
window.addEventListener('keydown', (e) => {
  const key = e.key;

  if (modalTab) {
    if (handleModalKey(key, getActiveModalContainer(), getModalProps())) {
      e.preventDefault();
    }
    return;
  }

  if (key === 'SoftLeft') {
    e.preventDefault();
    handleSoftLeft();
    return;
  }

  if (key === 'SoftRight') {
    e.preventDefault();
    handleSoftRight();
    return;
  }

  if ((key === 'h' || key === 'H') && !nativeKaiDevice && hud.phase === 'menu') {
    dockCollapsed = !dockCollapsed;
    renderStaticUi();
    return;
  }

  // Native KaiOS D-Pad menu navigation
  if (nativeKaiDevice && hud.phase === 'menu') {
    if (key === 'ArrowUp') {
      e.preventDefault();
      kaiMenuIndex = (kaiMenuIndex + 3) % 4;
      gameAudio.playClick();
      renderNativeKaiMenu();
      return;
    }
    if (key === 'ArrowDown') {
      e.preventDefault();
      kaiMenuIndex = (kaiMenuIndex + 1) % 4;
      gameAudio.playClick();
      renderNativeKaiMenu();
      return;
    }
    if (key === 'ArrowLeft' || key === 'ArrowRight') {
      const dir = key === 'ArrowRight' ? 1 : -1;
      if (kaiMenuIndex === 1) cycleKaiRig(dir);
      else if (kaiMenuIndex === 2) cycleKaiSector(dir);
      else if (kaiMenuIndex === 3) updateSave((prev) => ({ ...prev, muted: !prev.muted }));
      e.preventDefault();
      return;
    }
    if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      handleCenterOk();
      return;
    }
  }

  if (hud.phase === 'menu' || hud.phase === 'gameover') {
    if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      startRun();
    }
    return;
  }

  if (hud.phase === 'paused') {
    if (key === 'Enter' || key === ' ') {
      e.preventDefault();
      engine.togglePause();
      return;
    }
  }

  switch (key) {
    case 'ArrowLeft':
    case 'a':
    case 'A':
    case '4':
      e.preventDefault();
      engine.handleInput('LEFT');
      break;
    case 'ArrowRight':
    case 'd':
    case 'D':
    case '6':
      e.preventDefault();
      engine.handleInput('RIGHT');
      break;
    case 'ArrowUp':
    case 'w':
    case 'W':
    case '2':
      e.preventDefault();
      engine.handleInput('UP');
      break;
    case 'ArrowDown':
    case 's':
    case 'S':
    case '8':
      e.preventDefault();
      engine.handleInput('DOWN');
      break;
    case ' ':
    case 'Enter':
    case '5':
      e.preventDefault();
      engine.setFireHeld(true);
      engine.handleInput('OK');
      break;
    case 'q':
    case 'Q':
    case '1':
      e.preventDefault();
      engine.handleInput('SOFT_LEFT');
      break;
    case 'e':
    case 'E':
    case '3':
      e.preventDefault();
      engine.handleInput('SOFT_RIGHT');
      break;
    case 'Escape':
    case 'Backspace':
      e.preventDefault();
      engine.handleInput('BACK');
      break;
  }
});

window.addEventListener('keyup', (e) => {
  if (e.key === ' ' || e.key === 'Enter' || e.key === '5') {
    engine.setFireHeld(false);
  }
});

renderStaticUi();
renderHud();
