import * as THREE from 'three';
import {
  createCelGradientTexture,
  createCelMaterial,
  createCelSkyDome,
  createContactShadowTexture,
  detectSoftwareWebGLFromContext,
  isMobileGpu,
  isNativeKaiOS,
} from './celEngine.js';
import {
  buildBackgroundAqueductGeometry,
  buildBossGuardianGroup,
  buildCitadelTowerGeometry,
  buildFloatingIslandGeometry,
  buildPlayerRigGroup,
  buildViaductSegmentGeometry,
} from './structures.js';
import { gameAudio } from './audio.js';
import { getSectorById, RIG_SPECS, SECTOR_THEMES } from './storage.js';

const _mat4 = new THREE.Matrix4();
const _vec3 = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scale = new THREE.Vector3();

const LANES = [-3.2, 0, 3.2];
const SEGMENT_LENGTH = 24;
const SEGMENT_COUNT = 13;
const SECTOR_BOSS_DISTANCE = 720;

export class GameEngine {
  constructor(container, initialSave, onHudUpdate, onRunEnd) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onRunEnd = onRunEnd;
    this.saveData = initialSave;
    this.currentRigId = initialSave.selectedRig;
    this.sectorIndex = Math.max(
      0,
      SECTOR_THEMES.findIndex((s) => s.id === initialSave.startingSector),
    );
    this.currentTheme = getSectorById(initialSave.startingSector);

    this.viaductGroup = new THREE.Group();
    this.viaductSegments = [];
    this.viaductSolids = [];
    this.viaductEdges = [];
    this.builtViaductThemeId = null;
    this.towerItems = [];
    this.islandItems = [];
    this.aqueductItems = [];
    this.cloudItems = [];

    this.playerAnchor = new THREE.Group();
    this.playerRig = null;

    this.obstacles = [];
    this.shards = [];
    this.rings = [];
    this.ramps = [];
    this.bolts = [];
    this.bossWaves = [];
    this.particles = [];

    this.phase = 'menu';
    this.scrollZ = 0;
    this.nextSpawnZ = -65;
    this.distance = 0;
    this.sectorDistance = 0;
    this.score = 0;
    this.shardsRun = 0;
    this.multiplier = 1;
    this.comboCount = 0;
    this.comboTimer = 0;

    this.laneIndex = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.jumpsUsed = 0;
    this.slideTimer = 0;
    this.hull = 3;
    this.maxHull = 3;
    this.invulnTimer = 0;
    this.fireCooldown = 0;
    this.empCharge = 1.0;
    this.chronoCharge = 1.0;
    this.chronoTimer = 0;
    this.shieldTimer = 0;
    this.shakeTimer = 0;
    this.bannerText = null;
    this.bannerTimer = 0;
    this.contextLost = false;
    this.lowResMode = false;

    this.bossActive = false;
    this.bossHp = 100;
    this.bossMaxHp = 100;
    this.bossPylonHp = [35, 35, 35];
    this.bossAttackTimer = 0;
    this.bossCoreExposed = false;
    this.bossHitFlash = 0;
    this.bossDefeatedCount = 0;

    this.clock = new THREE.Clock();
    this.frameId = 0;
    this.disposed = false;
    this.hudThrottle = 0;
    this.menuOrbitAngle = 0;
    this.fireHeld = false;

    this.handleContextLostBound = (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.emitHud();
    };

    this.handleContextRestoredBound = () => {
      this.contextLost = false;
      this.emitHud();
    };

    this.handleResizeBound = () => {
      this.resize();
    };

    this.isKaiDevice = isNativeKaiOS();
    this.isMobileDevice = isMobileGpu();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isMobileDevice,
      powerPreference: 'high-performance',
    });
    this.isSoftwareGl = detectSoftwareWebGLFromContext(this.renderer.getContext());
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = false;
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.display = 'block';
    this.container.appendChild(this.renderer.domElement);

    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLostBound,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextrestored',
      this.handleContextRestoredBound,
    );

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(this.currentTheme.fogColor, 0.0052);
    this.scene.background = new THREE.Color(this.currentTheme.skyHorizon);

    this.camera = new THREE.PerspectiveCamera(58, 1, 0.5, 520);
    this.camera.position.set(0, 5.2, 11.5);

    this.envTexture = null;
    this.gradientMap = createCelGradientTexture([72, 138, 208, 255]);

    this.hemiLight = new THREE.HemisphereLight(
      this.currentTheme.hemiSky,
      this.currentTheme.hemiGround,
      0.9,
    );
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(this.currentTheme.sunColor, 1.45);
    this.sunLight.position.set(28, 46, 22);
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.rimLight = new THREE.DirectionalLight(0x93c5fd, 0.55);
    this.rimLight.position.set(-22, 18, -32);
    this.scene.add(this.rimLight);

    this.skyDome = createCelSkyDome();
    this.scene.add(this.skyDome.mesh);
    this.scene.add(this.skyDome.sunDisc);
    this.scene.add(this.skyDome.sunHalo);

    this.buildViaductTrack();
    this.buildArchitecturalBackdrop();
    this.buildPlayer();
    this.buildEntityPools();
    this.buildBoss();
    this.applySectorTheme(this.currentTheme);

    this.resize();
    window.addEventListener('resize', this.handleResizeBound);

    this.emitHud();
    this.clock.start();
    this.updateSimulation(0.016, 0);
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  getTargetPixelRatio() {
    if (this.lowResMode || this.isSoftwareGl || this.isKaiDevice) return 1;
    if (this.isMobileDevice) return Math.min(window.devicePixelRatio || 1, 1.25);
    return Math.min(window.devicePixelRatio || 1, 2);
  }

  buildViaductTrack() {
    this.viaductMat = createCelMaterial(0xffffff, this.gradientMap, {
      vertexColors: true,
    });
    this.viaductEdgeMat = new THREE.LineBasicMaterial({ color: 0x0f172a });
    this.scene.add(this.viaductGroup);
  }

  rebuildViaductGeometry(theme) {
    if (this.builtViaductThemeId === theme.id && this.viaductSegments.length > 0) {
      return;
    }
    this.builtViaductThemeId = theme.id;

    while (this.viaductGroup.children.length > 0) {
      this.viaductGroup.remove(this.viaductGroup.children[0]);
    }
    this.viaductSolids.forEach((g) => g.dispose());
    this.viaductEdges.forEach((e) => e.dispose());
    this.viaductSolids = [];
    this.viaductEdges = [];
    this.viaductSegments = [];

    const plain = buildViaductSegmentGeometry(
      theme.stonePrimary,
      theme.stoneSecondary,
      theme.accentColor,
      theme.energyColor,
      false,
    );
    const arched = buildViaductSegmentGeometry(
      theme.stonePrimary,
      theme.stoneSecondary,
      theme.accentColor,
      theme.energyColor,
      true,
    );
    this.viaductSolids.push(plain.solid, arched.solid);
    this.viaductEdges.push(plain.edges, arched.edges);

    for (let i = 0; i < SEGMENT_COUNT; i++) {
      const useArch = i % 2 === 1;
      const seg = new THREE.Group();
      const mesh = new THREE.Mesh(
        useArch ? arched.solid : plain.solid,
        this.viaductMat,
      );
      seg.add(mesh);

      const lines = new THREE.LineSegments(
        useArch ? arched.edges : plain.edges,
        this.viaductEdgeMat,
      );
      seg.add(lines);

      seg.position.set(0, 0, -i * SEGMENT_LENGTH);
      this.viaductGroup.add(seg);
      this.viaductSegments.push(seg);
    }
  }

  buildArchitecturalBackdrop() {
    const instMat = createCelMaterial(0xffffff, this.gradientMap, {
      vertexColors: true,
    });

    const towerGeo = buildCitadelTowerGeometry();
    const towerCount = this.isMobileDevice ? 20 : 30;
    this.towerInstanced = new THREE.InstancedMesh(towerGeo, instMat, towerCount);
    this.towerInstanced.frustumCulled = false;
    this.scene.add(this.towerInstanced);

    for (let i = 0; i < towerCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.towerItems.push({
        x: side * (22 + ((i * 13) % 44)),
        y: -26 - ((i * 7) % 14),
        z: -((i / 2) * (320 / (towerCount / 2))) + 12,
        scale: 0.72 + ((i * 17) % 10) * 0.06,
        rotY: (i * 0.7) % (Math.PI * 2),
        tint: new THREE.Color(0xffffff),
      });
    }

    const islandGeo = buildFloatingIslandGeometry();
    const islandCount = this.isMobileDevice ? 14 : 22;
    this.islandInstanced = new THREE.InstancedMesh(
      islandGeo,
      instMat,
      islandCount,
    );
    this.islandInstanced.frustumCulled = false;
    this.scene.add(this.islandInstanced);

    for (let i = 0; i < islandCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      this.islandItems.push({
        x: side * (17 + ((i * 19) % 58)),
        y: 6 + ((i * 11) % 24),
        z: -(i * (312 / islandCount)) + 10,
        scale: 0.65 + ((i * 23) % 10) * 0.075,
        rotY: (i * 1.1) % (Math.PI * 2),
        tint: new THREE.Color(0xffffff),
      });
    }

    const aqGeo = buildBackgroundAqueductGeometry();
    const aqCount = this.isMobileDevice ? 6 : 10;
    this.aqueductInstanced = new THREE.InstancedMesh(aqGeo, instMat, aqCount);
    this.aqueductInstanced.frustumCulled = false;
    this.scene.add(this.aqueductInstanced);

    for (let i = 0; i < aqCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      this.aqueductItems.push({
        x: side * (46 + (i % 3) * 18),
        y: -16 + (i % 4) * 7,
        z: -(i * (320 / aqCount)),
        scale: 0.9 + (i % 3) * 0.25,
        rotY: side * (0.28 + (i % 3) * 0.22),
        tint: new THREE.Color(0xffffff),
      });
    }

    const cloudGeo = new THREE.IcosahedronGeometry(4.2, 0);
    const cloudMat = createCelMaterial(0xffffff, this.gradientMap, {
      transparent: true,
      opacity: 0.88,
    });
    const cloudCount = this.isMobileDevice ? 22 : 40;
    this.cloudInstanced = new THREE.InstancedMesh(cloudGeo, cloudMat, cloudCount);
    this.cloudInstanced.frustumCulled = false;
    this.scene.add(this.cloudInstanced);

    for (let i = 0; i < cloudCount; i++) {
      this.cloudItems.push({
        x: ((i * 37) % 160) - 80,
        y: -20 - ((i * 5) % 10),
        z: -(i * (330 / cloudCount)) + 18,
        scale: 0.8 + ((i * 13) % 10) * 0.14,
        rotY: i * 0.5,
        tint: new THREE.Color(0xffffff),
      });
    }

    this.syncBackdropMatrices(0);
  }

  buildPlayer() {
    this.scene.add(this.playerAnchor);
    const shadowGeo = new THREE.PlaneGeometry(3.4, 3.8);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      map: createContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.52,
    });
    this.contactShadow = new THREE.Mesh(shadowGeo, shadowMat);
    this.contactShadow.position.set(0, 0.04, 0);
    this.scene.add(this.contactShadow);

    this.rebuildPlayerRig(this.currentRigId);
  }

  rebuildPlayerRig(rigId) {
    this.currentRigId = rigId;
    while (this.playerAnchor.children.length > 0) {
      this.playerAnchor.remove(this.playerAnchor.children[0]);
    }
    this.playerRig = buildPlayerRigGroup(rigId, this.gradientMap);
    this.playerAnchor.add(this.playerRig.root);
  }

  buildBoss() {
    this.bossRig = buildBossGuardianGroup(this.gradientMap);
    this.bossRig.root.visible = false;
    this.scene.add(this.bossRig.root);
  }

  buildEntityPools() {
    const pylonMat = createCelMaterial(0x1e293b, this.gradientMap);
    const beamMat = createCelMaterial(0xf43f5e, this.gradientMap, {
      emissive: 0xf43f5e,
      emissiveIntensity: 0.55,
    });
    const pillarMat = createCelMaterial(0xf59e0b, this.gradientMap);
    const droneMat = createCelMaterial(0x6366f1, this.gradientMap, {
      emissive: 0x4f46e5,
      emissiveIntensity: 0.35,
    });

    const postGeo = new THREE.BoxGeometry(0.42, 2.1, 0.42);
    const lowBeamGeo = new THREE.BoxGeometry(2.7, 0.58, 0.48);
    const highBeamGeo = new THREE.BoxGeometry(2.7, 1.35, 0.5);
    const tallPostGeo = new THREE.BoxGeometry(0.4, 3.4, 0.4);
    const monolithGeo = new THREE.CylinderGeometry(0.95, 1.15, 3.6, 6);
    const droneBodyGeo = new THREE.OctahedronGeometry(0.95, 0);
    const droneWingGeo = new THREE.BoxGeometry(2.3, 0.16, 0.55);

    for (let i = 0; i < 14; i++) {
      const group = new THREE.Group();
      group.visible = false;
      this.scene.add(group);
      this.obstacles.push({
        active: false,
        type: 'low_barrier',
        lane: 1,
        z: 0,
        hp: 1,
        hitFlash: 0,
        group,
        phaseOffset: i * 0.9,
      });

      const lowHolder = new THREE.Group();
      lowHolder.name = 'low_barrier';
      const pL = new THREE.Mesh(postGeo, pylonMat);
      pL.position.set(-1.35, 1.05, 0);
      const pR = new THREE.Mesh(postGeo, pylonMat);
      pR.position.set(1.35, 1.05, 0);
      const lb = new THREE.Mesh(lowBeamGeo, beamMat);
      lb.position.set(0, 0.82, 0);
      lowHolder.add(pL, pR, lb);

      const highHolder = new THREE.Group();
      highHolder.name = 'high_gate';
      const hpL = new THREE.Mesh(tallPostGeo, pylonMat);
      hpL.position.set(-1.35, 1.7, 0);
      const hpR = new THREE.Mesh(tallPostGeo, pylonMat);
      hpR.position.set(1.35, 1.7, 0);
      const hb = new THREE.Mesh(highBeamGeo, beamMat);
      hb.position.set(0, 2.35, 0);
      highHolder.add(hpL, hpR, hb);

      const pillarHolder = new THREE.Group();
      pillarHolder.name = 'pillar';
      const mon = new THREE.Mesh(monolithGeo, pillarMat);
      mon.position.set(0, 1.8, 0);
      pillarHolder.add(mon);

      const droneHolder = new THREE.Group();
      droneHolder.name = 'drone';
      const dBody = new THREE.Mesh(droneBodyGeo, droneMat);
      dBody.position.set(0, 1.5, 0);
      const dWing = new THREE.Mesh(droneWingGeo, beamMat);
      dWing.position.set(0, 1.5, 0);
      droneHolder.add(dBody, dWing);

      group.add(lowHolder, highHolder, pillarHolder, droneHolder);
    }

    const shardGeo = new THREE.OctahedronGeometry(0.46, 0);
    const shardMat = createCelMaterial(0x38bdf8, this.gradientMap, {
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
    });
    this.shardInstanced = new THREE.InstancedMesh(shardGeo, shardMat, 48);
    this.shardInstanced.frustumCulled = false;
    this.scene.add(this.shardInstanced);
    for (let i = 0; i < 48; i++) {
      this.shards.push({ active: false, x: 0, y: -999, z: 0, rot: i * 0.4 });
    }

    const ringGeo = new THREE.TorusGeometry(1.45, 0.16, 6, 16);
    const ringMat = createCelMaterial(0xfbbf24, this.gradientMap, {
      emissive: 0xf59e0b,
      emissiveIntensity: 0.5,
    });
    this.ringInstanced = new THREE.InstancedMesh(ringGeo, ringMat, 16);
    this.ringInstanced.frustumCulled = false;
    this.scene.add(this.ringInstanced);
    for (let i = 0; i < 16; i++) {
      this.rings.push({ active: false, x: 0, y: -999, z: 0, passed: false });
    }

    const rampShape = new THREE.Shape();
    rampShape.moveTo(0, 0);
    rampShape.lineTo(3.6, 0);
    rampShape.lineTo(3.6, 1.25);
    rampShape.closePath();
    const rampGeo = new THREE.ExtrudeGeometry(rampShape, {
      depth: 2.4,
      bevelEnabled: false,
    });
    rampGeo.rotateY(Math.PI / 2);
    rampGeo.center();
    const rampMat = createCelMaterial(0x10b981, this.gradientMap, {
      emissive: 0x059669,
      emissiveIntensity: 0.3,
    });
    this.rampInstanced = new THREE.InstancedMesh(rampGeo, rampMat, 6);
    this.rampInstanced.frustumCulled = false;
    this.scene.add(this.rampInstanced);
    for (let i = 0; i < 6; i++) {
      this.ramps.push({ active: false, lane: 1, z: -999 });
    }

    const boltGeo = new THREE.BoxGeometry(0.24, 0.24, 1.7);
    const boltMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
    this.boltInstanced = new THREE.InstancedMesh(boltGeo, boltMat, 24);
    this.boltInstanced.frustumCulled = false;
    this.scene.add(this.boltInstanced);
    for (let i = 0; i < 24; i++) {
      this.bolts.push({ active: false, x: 0, y: -999, z: 0, vx: 0 });
    }

    const waveGeo = new THREE.BoxGeometry(2.8, 0.85, 0.75);
    const waveMat = createCelMaterial(0xf43f5e, this.gradientMap, {
      emissive: 0xe11d48,
      emissiveIntensity: 0.6,
    });
    this.bossWaveInstanced = new THREE.InstancedMesh(waveGeo, waveMat, 16);
    this.bossWaveInstanced.frustumCulled = false;
    this.scene.add(this.bossWaveInstanced);
    for (let i = 0; i < 16; i++) {
      this.bossWaves.push({
        active: false,
        type: 'low',
        lane: 1,
        z: -999,
        speed: 32,
      });
    }

    const partGeo = new THREE.OctahedronGeometry(0.32, 0);
    const partMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleInstanced = new THREE.InstancedMesh(partGeo, partMat, 64);
    this.particleInstanced.frustumCulled = false;
    this.scene.add(this.particleInstanced);
    for (let i = 0; i < 64; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -999,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0xffffff),
        size: 1,
      });
    }
  }

  applySectorTheme(theme) {
    this.currentTheme = theme;
    this.scene.background = new THREE.Color(theme.skyHorizon);
    this.scene.fog = new THREE.FogExp2(theme.fogColor, 0.0052);
    this.hemiLight.color.set(theme.hemiSky);
    this.hemiLight.groundColor.set(theme.hemiGround);
    this.sunLight.color.set(theme.sunColor);
    this.skyDome.updateThemeColors(
      theme.skyTop,
      theme.skyHorizon,
      theme.sunColor,
    );
    this.rebuildViaductGeometry(theme);

    const towerBase = new THREE.Color(theme.stonePrimary);
    const towerAlt = new THREE.Color(theme.stoneSecondary);
    for (let i = 0; i < this.towerItems.length; i++) {
      const t = (i % 4) * 0.16;
      this.towerItems[i].tint.copy(towerBase).lerp(towerAlt, t);
      this.towerInstanced.setColorAt(i, this.towerItems[i].tint);
    }
    if (this.towerInstanced.instanceColor) {
      this.towerInstanced.instanceColor.needsUpdate = true;
    }

    const islandTint = new THREE.Color(theme.stonePrimary).lerp(
      new THREE.Color(theme.accentColor),
      0.25,
    );
    for (let i = 0; i < this.islandItems.length; i++) {
      this.islandItems[i].tint.copy(islandTint);
      this.islandInstanced.setColorAt(i, this.islandItems[i].tint);
    }
    if (this.islandInstanced.instanceColor) {
      this.islandInstanced.instanceColor.needsUpdate = true;
    }

    const aqTint = new THREE.Color(theme.stoneSecondary).lerp(
      new THREE.Color(theme.fogColor),
      0.32,
    );
    for (let i = 0; i < this.aqueductItems.length; i++) {
      this.aqueductItems[i].tint.copy(aqTint);
      this.aqueductInstanced.setColorAt(i, this.aqueductItems[i].tint);
    }
    if (this.aqueductInstanced.instanceColor) {
      this.aqueductInstanced.instanceColor.needsUpdate = true;
    }
  }

  updateSaveData(nextSave) {
    const rigChanged = nextSave.selectedRig !== this.currentRigId;
    const sectorChanged =
      nextSave.startingSector !== this.saveData.startingSector &&
      this.phase === 'menu';
    this.saveData = nextSave;
    if (rigChanged) {
      this.rebuildPlayerRig(nextSave.selectedRig);
    }
    if (sectorChanged) {
      this.sectorIndex = Math.max(
        0,
        SECTOR_THEMES.findIndex((s) => s.id === nextSave.startingSector),
      );
      this.applySectorTheme(SECTOR_THEMES[this.sectorIndex]);
    }
    this.emitHud();
  }

  setLowResMode(enabled) {
    this.lowResMode = Boolean(enabled);
    this.resize();
  }

  setFireHeld(held) {
    this.fireHeld = Boolean(held);
  }

  startRun() {
    const spec = RIG_SPECS[this.saveData.selectedRig];
    this.maxHull = spec.baseHull + this.saveData.upgrades.hull;
    this.hull = this.maxHull;
    this.sectorIndex = Math.max(
      0,
      SECTOR_THEMES.findIndex((s) => s.id === this.saveData.startingSector),
    );
    this.applySectorTheme(SECTOR_THEMES[this.sectorIndex]);

    this.distance = 0;
    this.sectorDistance = 0;
    this.score = 0;
    this.shardsRun = 0;
    this.multiplier = 1;
    this.comboCount = 0;
    this.comboTimer = 0;
    this.bossDefeatedCount = 0;

    this.laneIndex = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.jumpsUsed = 0;
    this.slideTimer = 0;
    this.invulnTimer = 0;
    this.empCharge = 1.0;
    this.chronoCharge = 1.0;
    this.chronoTimer = 0;
    this.shieldTimer = 0;
    this.scrollZ = 0;
    this.nextSpawnZ = -60;
    this.bossActive = false;
    this.bossRig.root.visible = false;

    this.clearAllEntities();
    this.phase = 'playing';
    this.showBanner(`${this.currentTheme.name}`, 2.4);
    gameAudio.playRingBoost();
    this.emitHud();
  }

  returnToMenu() {
    this.phase = 'menu';
    this.bossActive = false;
    this.bossRig.root.visible = false;
    this.clearAllEntities();
    this.laneIndex = 1;
    this.playerX = 0;
    this.playerY = 0;
    this.playerVy = 0;
    this.playerAnchor.position.set(0, 0.3, 0);
    this.playerAnchor.rotation.set(0, 0, 0);
    this.emitHud();
  }

  togglePause() {
    if (this.phase === 'playing' || this.phase === 'boss') {
      this.phase = 'paused';
      gameAudio.playClick();
      this.emitHud();
    } else if (this.phase === 'paused') {
      this.phase = this.bossActive ? 'boss' : 'playing';
      gameAudio.playClick();
      this.emitHud();
    }
  }

  handleInput(action) {
    if (this.phase === 'menu' || this.phase === 'gameover') {
      return;
    }

    if (action === 'BACK') {
      this.togglePause();
      return;
    }

    if (this.phase === 'paused') {
      if (action === 'OK') this.togglePause();
      return;
    }

    switch (action) {
      case 'LEFT':
        if (this.laneIndex > 0) {
          this.laneIndex -= 1;
          gameAudio.playLaneShift();
        }
        break;
      case 'RIGHT':
        if (this.laneIndex < 2) {
          this.laneIndex += 1;
          gameAudio.playLaneShift();
        }
        break;
      case 'UP':
        if (this.jumpsUsed < 2) {
          this.playerVy = this.jumpsUsed === 0 ? 15.5 : 13.0;
          this.jumpsUsed += 1;
          this.slideTimer = 0;
          gameAudio.playJump();
          this.spawnBurst(this.playerX, this.playerY + 0.4, 0.8, 0x38bdf8, 6);
        }
        break;
      case 'DOWN':
        if (this.playerY > 0.25) {
          this.playerVy = -26;
        } else {
          this.slideTimer = 0.65;
          gameAudio.playLaneShift();
        }
        break;
      case 'OK':
        this.tryFireCannon();
        break;
      case 'SOFT_LEFT':
        this.activateEmp();
        break;
      case 'SOFT_RIGHT':
        this.activateChrono();
        break;
    }
  }

  tryFireCannon() {
    if (this.fireCooldown > 0) return;
    const spec = RIG_SPECS[this.saveData.selectedRig];
    const rateUpgrade = 1 + this.saveData.upgrades.cannon * 0.14;
    this.fireCooldown = 0.24 / (spec.fireRateBonus * rateUpgrade);

    const slot = this.bolts.find((b) => !b.active);
    if (!slot) return;
    slot.active = true;
    slot.x = this.playerX;
    slot.y = this.playerY + (this.slideTimer > 0 ? 0.55 : 0.95);
    slot.z = -1.6;
    slot.vx = 0;
    gameAudio.playFire();
  }

  activateEmp() {
    if (this.empCharge < 1) return;
    this.empCharge = 0;
    this.shieldTimer = 2.6;
    this.invulnTimer = Math.max(this.invulnTimer, 2.6);
    this.shakeTimer = 0.28;
    gameAudio.playEmp();
    this.showBanner('Aegis EMP Pulse', 1.5);
    this.spawnBurst(this.playerX, this.playerY + 1, 0, 0x22d3ee, 20);

    for (const obs of this.obstacles) {
      if (obs.active && obs.z > -75 && obs.z < 6) {
        obs.active = false;
        obs.group.visible = false;
        this.score += 35 * this.multiplier;
        this.spawnBurst(LANES[obs.lane], 1.5, obs.z, 0xfbbf24, 8);
      }
    }
    for (const w of this.bossWaves) {
      if (w.active && w.z > -50) {
        w.active = false;
        this.spawnBurst(LANES[w.lane], 1.2, w.z, 0x22d3ee, 6);
      }
    }
    if (this.bossActive) {
      this.damageBoss(16, this.laneIndex);
    }
  }

  activateChrono() {
    if (this.chronoCharge < 1 || this.chronoTimer > 0) return;
    this.chronoCharge = 0;
    this.chronoTimer = 4.2 + this.saveData.upgrades.chrono * 0.85;
    gameAudio.playChrono();
    this.showBanner('Chrono Slow Engaged', 1.5);
  }

  showBanner(text, duration) {
    this.bannerText = text;
    this.bannerTimer = duration;
  }

  clearAllEntities() {
    for (const o of this.obstacles) {
      o.active = false;
      o.group.visible = false;
    }
    for (const s of this.shards) s.active = false;
    for (const r of this.rings) r.active = false;
    for (const rm of this.ramps) rm.active = false;
    for (const b of this.bolts) b.active = false;
    for (const w of this.bossWaves) w.active = false;
    for (const p of this.particles) p.active = false;
  }

  spawnBurst(x, y, z, hex, count) {
    let spawned = 0;
    for (const p of this.particles) {
      if (p.active) continue;
      p.active = true;
      p.x = x;
      p.y = y;
      p.z = z;
      const angle = Math.random() * Math.PI * 2;
      const spd = 4 + Math.random() * 11;
      p.vx = Math.cos(angle) * spd;
      p.vy = 2 + Math.random() * 8;
      p.vz = Math.sin(angle) * spd;
      p.maxLife = 0.45 + Math.random() * 0.3;
      p.life = p.maxLife;
      p.color.setHex(hex);
      p.size = 0.7 + Math.random() * 0.8;
      spawned += 1;
      if (spawned >= count) break;
    }
  }

  spawnPatternChunk() {
    if (this.bossActive || this.sectorDistance > SECTOR_BOSS_DISTANCE - 95) {
      return;
    }

    const zBase = -150;
    const roll = Math.random();

    if (roll < 0.24) {
      const lane = Math.floor(Math.random() * 3);
      const ramp = this.ramps.find((r) => !r.active);
      if (ramp) {
        ramp.active = true;
        ramp.lane = lane;
        ramp.z = zBase;
      }
      for (let i = 0; i < 2; i++) {
        const ring = this.rings.find((r) => !r.active);
        if (ring) {
          ring.active = true;
          ring.x = LANES[lane];
          ring.y = 3.6 + i * 0.8;
          ring.z = zBase - 14 - i * 13;
          ring.passed = false;
        }
      }
      this.spawnShardLine(lane, zBase - 10, 4, 3.8);
    } else if (roll < 0.56) {
      const safeLane = Math.floor(Math.random() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === safeLane) continue;
        const type = Math.random() < 0.5 ? 'low_barrier' : 'high_gate';
        this.activateObstacle(type, l, zBase);
      }
      this.spawnShardLine(safeLane, zBase + 4, 4, 1.0);
    } else if (roll < 0.8) {
      const l1 = Math.floor(Math.random() * 3);
      const l2 = (l1 + 1) % 3;
      this.activateObstacle('drone', l1, zBase);
      this.activateObstacle('drone', l2, zBase - 9);
      this.spawnShardLine((l1 + 2) % 3, zBase - 4, 3, 1.0);
    } else {
      const pLane = Math.floor(Math.random() * 3);
      this.activateObstacle('pillar', pLane, zBase);
      this.activateObstacle('low_barrier', (pLane + 1) % 3, zBase - 11);
      const ring = this.rings.find((r) => !r.active);
      if (ring) {
        ring.active = true;
        ring.x = LANES[(pLane + 2) % 3];
        ring.y = 1.6;
        ring.z = zBase - 6;
        ring.passed = false;
      }
    }

    this.nextSpawnZ = -28 - Math.random() * 14;
  }

  activateObstacle(type, lane, z) {
    const obs = this.obstacles.find((o) => !o.active);
    if (!obs) return;
    obs.active = true;
    obs.type = type;
    obs.lane = lane;
    obs.z = z;
    obs.hp = type === 'drone' ? 2 : type === 'pillar' ? 4 : 99;
    obs.hitFlash = 0;
    obs.group.visible = true;
    obs.group.position.set(LANES[lane], 0, z);

    for (const child of obs.group.children) {
      child.visible = child.name === type;
    }
  }

  spawnShardLine(lane, startZ, count, y) {
    for (let i = 0; i < count; i++) {
      const s = this.shards.find((item) => !item.active);
      if (!s) break;
      s.active = true;
      s.x = LANES[lane];
      s.y = y;
      s.z = startZ - i * 4.5;
    }
  }

  startBossBattle() {
    this.bossActive = true;
    this.phase = 'boss';
    const scaleFactor = 1 + this.bossDefeatedCount * 0.35;
    this.bossMaxHp = Math.round(160 * scaleFactor);
    this.bossHp = this.bossMaxHp;
    const pylonHp = Math.round(28 * scaleFactor);
    this.bossPylonHp = [pylonHp, pylonHp, pylonHp];
    this.bossCoreExposed = false;
    this.bossAttackTimer = 1.6;
    this.bossRig.root.visible = true;
    this.bossRig.root.position.set(0, 12, -46);

    for (let i = 0; i < 3; i++) {
      this.bossRig.pylons[i].visible = true;
      this.bossRig.pylonMaterials[i].color.setHex(0x22d3ee);
      this.bossRig.pylonMaterials[i].emissive.setHex(0x06b6d4);
    }

    gameAudio.playBossWarning();
    this.showBanner(`${this.currentTheme.bossName}`, 2.6);
    this.emitHud();
  }

  damageBoss(amount, targetLane) {
    if (!this.bossActive) return;
    this.bossHitFlash = 0.12;

    if (!this.bossCoreExposed) {
      let idx = targetLane;
      let mult = 1;
      if (this.bossPylonHp[idx] <= 0) {
        idx = this.bossPylonHp.findIndex((hp) => hp > 0);
        mult = 0.55;
      }
      if (idx >= 0) {
        this.bossPylonHp[idx] = Math.max(
          0,
          this.bossPylonHp[idx] - amount * mult,
        );
        this.bossHp = Math.max(20, this.bossHp - amount * 0.55 * mult);
        if (this.bossPylonHp[idx] <= 0) {
          this.bossRig.pylons[idx].visible = false;
          this.spawnBurst(LANES[idx], 2.0, -34, 0x22d3ee, 16);
          gameAudio.playHit(true);
        }
      }
      if (this.bossPylonHp.every((hp) => hp <= 0)) {
        this.bossCoreExposed = true;
        this.showBanner('Core Exposed — Strike Center!', 2.0);
      }
    } else {
      this.bossHp = Math.max(0, this.bossHp - amount * 1.45);
    }

    if (this.bossHp <= 0) {
      this.defeatBoss();
    }
  }

  defeatBoss() {
    this.bossActive = false;
    this.bossRig.root.visible = false;
    this.bossDefeatedCount += 1;
    this.shardsRun += 45;
    this.score += 1200 * this.multiplier;
    this.multiplier = Math.min(8, this.multiplier + 1);
    this.hull = Math.min(this.maxHull, this.hull + 1);
    this.empCharge = 1;
    this.chronoCharge = 1;

    for (const w of this.bossWaves) w.active = false;
    this.spawnBurst(0, 4.5, -36, 0xfbbf24, 34);
    this.spawnBurst(0, 3.5, -36, 0xf43f5e, 26);
    gameAudio.playBossDefeat();

    this.sectorDistance = 0;
    this.sectorIndex = (this.sectorIndex + 1) % SECTOR_THEMES.length;
    this.applySectorTheme(SECTOR_THEMES[this.sectorIndex]);
    this.phase = 'playing';
    this.nextSpawnZ = -48;
    this.showBanner(`Sector Clear · ${this.currentTheme.name}`, 2.6);
    this.emitHud();
  }

  damagePlayer() {
    if (this.invulnTimer > 0) return;
    this.hull -= 1;
    this.invulnTimer = 1.65;
    this.shakeTimer = 0.34;
    this.multiplier = 1;
    this.comboCount = 0;
    gameAudio.playHit(true);
    this.spawnBurst(this.playerX, this.playerY + 0.9, 0, 0xf43f5e, 16);

    if (this.hull <= 0) {
      this.phase = 'gameover';
      this.bossActive = false;
      this.bossRig.root.visible = false;
      this.onRunEnd({
        score: Math.round(this.score),
        distance: Math.round(this.distance),
        shards: this.shardsRun,
        bosses: this.bossDefeatedCount,
      });
    }
    this.emitHud();
  }

  getForwardSpeed() {
    const spec = RIG_SPECS[this.saveData.selectedRig];
    const distRamp = Math.min(18, this.distance * 0.0085);
    return (34 + distRamp) * spec.speedBonus;
  }

  updateSimulation(dt, elapsed) {
    const worldScale = this.chronoTimer > 0 ? 0.45 : 1.0;
    const worldDt = dt * worldScale;

    if (this.phase === 'menu') {
      this.menuOrbitAngle += dt * 0.24;
      const idleSpeed = 14;
      this.scrollZ += idleSpeed * dt;
      this.recycleViaduct(idleSpeed * dt);
      this.syncBackdropMatrices(idleSpeed * dt);

      this.playerAnchor.position.set(0, 0.35 + Math.sin(elapsed * 2.2) * 0.14, 0);
      this.playerAnchor.rotation.set(0, 0, Math.sin(elapsed * 1.4) * 0.06);
      this.contactShadow.position.set(0, 0.04, 0);

      const camX = Math.sin(this.menuOrbitAngle) * 7.8;
      const camZ = 8.4 + Math.cos(this.menuOrbitAngle) * 2.5;
      this.camera.position.set(
        camX,
        3.8 + Math.sin(elapsed * 0.6) * 0.35,
        camZ,
      );
      this.camera.lookAt(0, 1.4, -8);
      this.animateRigEffects(elapsed, 1);
      return;
    }

    if (this.phase === 'paused' || this.phase === 'gameover') {
      return;
    }

    if (this.bannerTimer > 0) {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0) this.bannerText = null;
    }
    if (this.fireCooldown > 0) this.fireCooldown -= dt;
    if (this.fireHeld) this.tryFireCannon();
    if (this.invulnTimer > 0) this.invulnTimer -= dt;
    if (this.shieldTimer > 0) this.shieldTimer -= dt;
    if (this.slideTimer > 0) this.slideTimer -= dt;
    if (this.shakeTimer > 0) this.shakeTimer -= dt;
    if (this.chronoTimer > 0) this.chronoTimer = Math.max(0, this.chronoTimer - dt);
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.comboCount = 0;
    }

    const chronoRechargeRate = 0.065 + this.saveData.upgrades.chrono * 0.015;
    if (this.chronoTimer <= 0) {
      this.chronoCharge = Math.min(1, this.chronoCharge + dt * chronoRechargeRate);
    }
    this.empCharge = Math.min(1, this.empCharge + dt * 0.055);

    const speed = this.getForwardSpeed();
    const advance = speed * worldDt;
    this.distance += advance;
    this.sectorDistance += advance;
    this.score += advance * 1.6 * this.multiplier;

    if (
      this.phase === 'playing' &&
      !this.bossActive &&
      this.sectorDistance >= SECTOR_BOSS_DISTANCE
    ) {
      this.startBossBattle();
    }

    const targetX = LANES[this.laneIndex];
    const prevX = this.playerX;
    this.playerX = THREE.MathUtils.damp(this.playerX, targetX, 15, dt);
    const lateralVel = (this.playerX - prevX) / Math.max(dt, 0.001);

    if (this.playerY > 0 || this.playerVy > 0) {
      const gravity = this.playerVy < 0 && this.jumpsUsed >= 2 ? 22 : 38;
      this.playerVy -= gravity * dt;
      this.playerY += this.playerVy * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVy = 0;
        this.jumpsUsed = 0;
      }
    }

    const hoverY = this.slideTimer > 0 ? -0.18 : Math.sin(elapsed * 7) * 0.06;
    this.playerAnchor.position.set(this.playerX, this.playerY + hoverY, 0);
    const targetRoll = THREE.MathUtils.clamp(-lateralVel * 0.036, -0.48, 0.48);
    const targetPitch =
      this.slideTimer > 0
        ? -0.24
        : THREE.MathUtils.clamp(this.playerVy * 0.025, -0.35, 0.35);
    this.playerAnchor.rotation.z = THREE.MathUtils.damp(
      this.playerAnchor.rotation.z,
      targetRoll,
      14,
      dt,
    );
    this.playerAnchor.rotation.x = THREE.MathUtils.damp(
      this.playerAnchor.rotation.x,
      targetPitch,
      14,
      dt,
    );
    this.playerAnchor.scale.y = THREE.MathUtils.damp(
      this.playerAnchor.scale.y,
      this.slideTimer > 0 ? 0.58 : 1.0,
      16,
      dt,
    );

    if (this.invulnTimer > 0 && this.shieldTimer <= 0) {
      this.playerAnchor.visible = Math.floor(elapsed * 20) % 2 === 0;
    } else {
      this.playerAnchor.visible = true;
    }
    if (this.playerRig) {
      this.playerRig.shieldBubble.visible = this.shieldTimer > 0;
      this.playerRig.shieldBubble.rotation.y += dt * 2.5;
    }

    const shadowScale = THREE.MathUtils.clamp(1 - this.playerY * 0.09, 0.35, 1);
    this.contactShadow.position.set(this.playerX, 0.04, 0);
    this.contactShadow.scale.setScalar(shadowScale);
    this.contactShadow.material.opacity = 0.52 * shadowScale;

    this.animateRigEffects(elapsed, this.chronoTimer > 0 ? 1.5 : 1.0);

    const targetFov =
      this.chronoTimer > 0 ? 64 : 58 + Math.min(10, (speed - 34) * 0.35);
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, targetFov, 6, dt);
    this.camera.updateProjectionMatrix();

    const shakeX = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.55 : 0;
    const shakeY = this.shakeTimer > 0 ? (Math.random() - 0.5) * 0.45 : 0;
    this.camera.position.x =
      THREE.MathUtils.damp(this.camera.position.x, this.playerX * 0.62, 7, dt) +
      shakeX;
    this.camera.position.y =
      THREE.MathUtils.damp(
        this.camera.position.y,
        4.6 + this.playerY * 0.48,
        7,
        dt,
      ) + shakeY;
    this.camera.position.z = 10.6;
    this.camera.lookAt(this.playerX * 0.35, 1.45 + this.playerY * 0.35, -18);

    this.recycleViaduct(advance);
    this.syncBackdropMatrices(advance);

    this.nextSpawnZ += advance;
    if (this.nextSpawnZ >= 0) {
      this.spawnPatternChunk();
    }

    this.updateObstacles(advance, dt, elapsed);
    this.updateShards(advance, dt, elapsed);
    this.updateRings(advance, elapsed);
    this.updateRamps(advance);
    this.updateBolts(dt);
    this.updateBoss(dt, worldDt, elapsed);
    this.updateParticles(dt);
  }

  animateRigEffects(elapsed, intensity) {
    if (!this.playerRig) return;
    for (const flame of this.playerRig.thrusters) {
      const pulse = (0.85 + Math.sin(elapsed * 42) * 0.22) * intensity;
      flame.scale.set(1, 1, pulse);
    }
    if (this.playerRig.gyroRing) {
      this.playerRig.gyroRing.rotation.z = elapsed * 3.8;
    }
  }

  recycleViaduct(advance) {
    for (const seg of this.viaductSegments) {
      seg.position.z += advance;
      if (seg.position.z > SEGMENT_LENGTH) {
        seg.position.z -= SEGMENT_COUNT * SEGMENT_LENGTH;
      }
    }
  }

  syncBackdropMatrices(advance) {
    const syncPool = (items, mesh, resetZ, maxZ, parallax = 1) => {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        it.z += advance * parallax;
        if (it.z > maxZ) {
          it.z -= resetZ;
        }
        _vec3.set(it.x, it.y, it.z);
        _euler.set(0, it.rotY, 0);
        _quat.setFromEuler(_euler);
        _scale.setScalar(it.scale);
        _mat4.compose(_vec3, _quat, _scale);
        mesh.setMatrixAt(i, _mat4);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };

    syncPool(this.towerItems, this.towerInstanced, 320, 28, 1.0);
    syncPool(this.islandItems, this.islandInstanced, 312, 26, 0.85);
    syncPool(this.aqueductItems, this.aqueductInstanced, 320, 32, 0.7);
    syncPool(this.cloudItems, this.cloudInstanced, 330, 30, 0.55);
  }

  updateObstacles(advance, dt, elapsed) {
    const playerH = this.slideTimer > 0 ? 0.85 : 1.7;

    for (const obs of this.obstacles) {
      if (!obs.active) continue;
      obs.z += advance;
      if (obs.z > 12) {
        obs.active = false;
        obs.group.visible = false;
        continue;
      }

      if (obs.type === 'drone') {
        const hover = Math.sin(elapsed * 4.5 + obs.phaseOffset) * 0.45;
        obs.group.position.set(LANES[obs.lane], hover, obs.z);
        obs.group.children[3].rotation.y = elapsed * 2.8;
      } else {
        obs.group.position.set(LANES[obs.lane], 0, obs.z);
      }

      if (obs.hitFlash > 0) obs.hitFlash -= dt;

      if (
        Math.abs(obs.z) < 1.15 &&
        Math.abs(this.playerX - LANES[obs.lane]) < 1.35
      ) {
        if (obs.type === 'low_barrier') {
          if (this.playerY < 1.05) this.damagePlayer();
        } else if (obs.type === 'high_gate') {
          if (this.playerY + playerH > 1.55 && this.playerY < 2.95) {
            this.damagePlayer();
          }
        } else if (obs.type === 'pillar') {
          if (this.playerY < 3.4) this.damagePlayer();
        } else if (obs.type === 'drone') {
          if (this.playerY < 2.4) this.damagePlayer();
        }
      }
    }
  }

  updateShards(advance, dt, elapsed) {
    const magnetRadius = 2.1 + this.saveData.upgrades.magnet * 1.15;

    for (let i = 0; i < this.shards.length; i++) {
      const s = this.shards[i];
      if (!s.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.shardInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      s.z += advance;
      if (s.z > 10) {
        s.active = false;
        continue;
      }

      const dx = this.playerX - s.x;
      const dy = this.playerY + 0.8 - s.y;
      const dz = -s.z;
      const distSq = dx * dx + dy * dy + dz * dz;
      if (distSq < magnetRadius * magnetRadius * 2.2) {
        s.x = THREE.MathUtils.damp(s.x, this.playerX, 12, dt);
        s.y = THREE.MathUtils.damp(s.y, this.playerY + 0.8, 12, dt);
      }

      if (
        Math.abs(s.z) < 1.5 &&
        Math.abs(this.playerX - s.x) < 1.45 &&
        Math.abs(this.playerY + 0.8 - s.y) < 1.6
      ) {
        s.active = false;
        this.shardsRun += 1;
        this.comboCount += 1;
        this.comboTimer = 2.2;
        this.score += 25 * this.multiplier;
        gameAudio.playShard(this.comboCount);
        this.spawnBurst(s.x, s.y, s.z, 0x38bdf8, 4);
        continue;
      }

      _vec3.set(s.x, s.y + Math.sin(elapsed * 5 + s.rot) * 0.16, s.z);
      _euler.set(0, elapsed * 3.4 + s.rot, 0.25);
      _quat.setFromEuler(_euler);
      _scale.setScalar(1);
      _mat4.compose(_vec3, _quat, _scale);
      this.shardInstanced.setMatrixAt(i, _mat4);
    }
    this.shardInstanced.instanceMatrix.needsUpdate = true;
  }

  updateRings(advance, elapsed) {
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      if (!r.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.ringInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      r.z += advance;
      if (r.z > 10) {
        r.active = false;
        continue;
      }

      if (
        !r.passed &&
        Math.abs(r.z) < 1.5 &&
        Math.abs(this.playerX - r.x) < 1.75 &&
        Math.abs(this.playerY + 0.8 - r.y) < 1.8
      ) {
        r.passed = true;
        r.active = false;
        this.multiplier = Math.min(8, this.multiplier + 1);
        this.score += 120 * this.multiplier;
        this.empCharge = Math.min(1, this.empCharge + 0.18);
        gameAudio.playRingBoost();
        this.spawnBurst(r.x, r.y, 0, 0xfbbf24, 10);
        continue;
      }

      _vec3.set(r.x, r.y, r.z);
      _euler.set(0, 0, elapsed * 2.2);
      _quat.setFromEuler(_euler);
      _scale.setScalar(1);
      _mat4.compose(_vec3, _quat, _scale);
      this.ringInstanced.setMatrixAt(i, _mat4);
    }
    this.ringInstanced.instanceMatrix.needsUpdate = true;
  }

  updateRamps(advance) {
    for (let i = 0; i < this.ramps.length; i++) {
      const rm = this.ramps[i];
      if (!rm.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.rampInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      rm.z += advance;
      if (rm.z > 12) {
        rm.active = false;
        continue;
      }

      if (
        Math.abs(rm.z) < 1.8 &&
        Math.abs(this.playerX - LANES[rm.lane]) < 1.5 &&
        this.playerY < 1.4
      ) {
        this.playerVy = 18.5;
        this.jumpsUsed = 1;
        this.slideTimer = 0;
        gameAudio.playJump();
        this.spawnBurst(this.playerX, 0.6, 0, 0x10b981, 8);
      }

      _vec3.set(LANES[rm.lane], 0.62, rm.z);
      _quat.identity();
      _scale.setScalar(1);
      _mat4.compose(_vec3, _quat, _scale);
      this.rampInstanced.setMatrixAt(i, _mat4);
    }
    this.rampInstanced.instanceMatrix.needsUpdate = true;
  }

  updateBolts(dt) {
    const boltDamage = 1 + this.saveData.upgrades.cannon * 0.45;

    for (let i = 0; i < this.bolts.length; i++) {
      const b = this.bolts[i];
      if (!b.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.boltInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      b.z -= 92 * dt;
      if (b.z < -120) {
        b.active = false;
        continue;
      }

      let hit = false;
      for (const obs of this.obstacles) {
        if (!obs.active) continue;
        if (obs.type !== 'drone' && obs.type !== 'pillar') continue;
        if (
          Math.abs(b.z - obs.z) < 2.2 &&
          Math.abs(b.x - LANES[obs.lane]) < 1.5
        ) {
          obs.hp -= boltDamage;
          b.active = false;
          hit = true;
          this.spawnBurst(b.x, b.y, b.z, 0x38bdf8, 5);
          if (obs.hp <= 0) {
            obs.active = false;
            obs.group.visible = false;
            this.score += 80 * this.multiplier;
            this.shardsRun += 2;
            gameAudio.playHit(false);
            this.spawnBurst(LANES[obs.lane], 1.5, obs.z, 0xfbbf24, 12);
          }
          break;
        }
      }

      if (!hit && this.bossActive && b.z <= -32) {
        const laneHit = b.x < -1.6 ? 0 : b.x > 1.6 ? 2 : 1;
        this.damageBoss(boltDamage * 4.5, laneHit);
        b.active = false;
        this.spawnBurst(b.x, b.y, -33, 0xf43f5e, 5);
        continue;
      }

      if (b.active) {
        _vec3.set(b.x, b.y, b.z);
        _quat.identity();
        _scale.setScalar(1);
        _mat4.compose(_vec3, _quat, _scale);
        this.boltInstanced.setMatrixAt(i, _mat4);
      }
    }
    this.boltInstanced.instanceMatrix.needsUpdate = true;
  }

  updateBoss(dt, worldDt, elapsed) {
    if (this.bossActive) {
      this.bossRig.root.position.y = THREE.MathUtils.damp(
        this.bossRig.root.position.y,
        1.0 + Math.sin(elapsed * 1.6) * 0.55,
        4,
        dt,
      );
      this.bossRig.root.position.z = THREE.MathUtils.damp(
        this.bossRig.root.position.z,
        -35,
        3.5,
        dt,
      );

      this.bossRig.coreMesh.rotation.y += dt * 1.8;
      this.bossRig.coreMesh.rotation.x += dt * 0.9;
      this.bossRig.shieldRing.rotation.z +=
        dt * (this.bossCoreExposed ? 3.2 : 1.1);
      this.bossRig.shieldRing.scale.setScalar(
        THREE.MathUtils.damp(
          this.bossRig.shieldRing.scale.x,
          this.bossCoreExposed ? 1.55 : 1.0,
          6,
          dt,
        ),
      );
      this.bossRig.wingLeft.position.y = Math.sin(elapsed * 2.2) * 0.3;
      this.bossRig.wingRight.position.y = Math.cos(elapsed * 2.2) * 0.3;

      for (let i = 0; i < 3; i++) {
        this.bossRig.pylons[i].rotation.y = elapsed * 3.0 + i;
      }

      if (this.bossHitFlash > 0) {
        this.bossHitFlash -= dt;
        this.bossRig.coreMaterial.emissive.setHex(0xffffff);
      } else {
        this.bossRig.coreMaterial.emissive.setHex(
          this.bossCoreExposed ? 0xfbbf24 : 0xf43f5e,
        );
      }

      this.bossAttackTimer -= worldDt;
      if (this.bossAttackTimer <= 0) {
        const pattern = Math.random();
        if (pattern < 0.42) {
          const openLane = Math.floor(Math.random() * 3);
          for (let l = 0; l < 3; l++) {
            if (l === openLane) continue;
            this.spawnBossWave('low', l);
          }
        } else if (pattern < 0.72) {
          for (let l = 0; l < 3; l++) {
            this.spawnBossWave('low', l);
          }
        } else {
          const l1 = Math.floor(Math.random() * 3);
          this.spawnBossWave('high', l1);
          this.spawnBossWave('high', (l1 + 1) % 3);
        }
        this.bossAttackTimer = Math.max(
          1.05,
          1.85 - this.bossDefeatedCount * 0.14,
        );
      }
    }

    const playerH = this.slideTimer > 0 ? 0.85 : 1.7;
    for (let i = 0; i < this.bossWaves.length; i++) {
      const w = this.bossWaves[i];
      if (!w.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.bossWaveInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      w.z += w.speed * worldDt;
      if (w.z > 10) {
        w.active = false;
        continue;
      }

      const wy = w.type === 'high' ? 2.15 : 0.65;
      if (
        Math.abs(w.z) < 1.2 &&
        Math.abs(this.playerX - LANES[w.lane]) < 1.4
      ) {
        if (w.type === 'low' && this.playerY < 1.1) {
          this.damagePlayer();
        } else if (
          w.type === 'high' &&
          this.playerY + playerH > 1.5 &&
          this.playerY < 2.8
        ) {
          this.damagePlayer();
        }
      }

      _vec3.set(LANES[w.lane], wy, w.z);
      _quat.identity();
      _scale.setScalar(1);
      _mat4.compose(_vec3, _quat, _scale);
      this.bossWaveInstanced.setMatrixAt(i, _mat4);
    }
    this.bossWaveInstanced.instanceMatrix.needsUpdate = true;
  }

  spawnBossWave(type, lane) {
    const slot = this.bossWaves.find((w) => !w.active);
    if (!slot) return;
    slot.active = true;
    slot.type = type;
    slot.lane = lane;
    slot.z = -32;
    slot.speed = 32 + this.bossDefeatedCount * 4;
  }

  updateParticles(dt) {
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (!p.active) {
        _vec3.set(0, -999, 0);
        _scale.setScalar(0.001);
        _quat.identity();
        _mat4.compose(_vec3, _quat, _scale);
        this.particleInstanced.setMatrixAt(i, _mat4);
        continue;
      }

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        continue;
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vy -= 14 * dt;

      const t = p.life / p.maxLife;
      _vec3.set(p.x, p.y, p.z);
      _euler.set(p.life * 6, p.life * 4, 0);
      _quat.setFromEuler(_euler);
      _scale.setScalar(p.size * t);
      _mat4.compose(_vec3, _quat, _scale);
      this.particleInstanced.setMatrixAt(i, _mat4);
      this.particleInstanced.setColorAt(i, p.color);
    }
    this.particleInstanced.instanceMatrix.needsUpdate = true;
    if (this.particleInstanced.instanceColor) {
      this.particleInstanced.instanceColor.needsUpdate = true;
    }
  }

  emitHud() {
    this.onHudUpdate({
      phase: this.phase,
      score: Math.round(this.score),
      distance: Math.round(this.distance),
      shardsRun: this.shardsRun,
      multiplier: this.multiplier,
      hull: this.hull,
      maxHull: this.maxHull,
      speedKmh: Math.round(this.getForwardSpeed() * 7.2),
      sector: this.currentTheme,
      sectorIndex: this.sectorIndex,
      progressToBoss: Math.min(1, this.sectorDistance / SECTOR_BOSS_DISTANCE),
      empCharge: this.empCharge,
      chronoCharge: this.chronoCharge,
      chronoActive: this.chronoTimer > 0,
      shieldActive: this.shieldTimer > 0,
      bossActive: this.bossActive,
      bossName: this.currentTheme.bossName,
      bossHp: Math.round(this.bossHp),
      bossMaxHp: this.bossMaxHp,
      bossPhaseHint: this.bossCoreExposed
        ? 'Shield shattered — fire at the center core'
        : 'Blast glowing lane pylons & dodge waves',
      bannerText: this.bannerText,
      contextLost: this.contextLost,
    });
  }

  afterDraw(cb) {
    const gl = this.renderer.getContext();
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  scheduleNextTick() {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  tick() {
    if (this.disposed) return;
    const rawDelta = this.clock.getDelta();
    const dt = Math.min(rawDelta, 0.05);
    const elapsed = this.clock.getElapsedTime();

    this.updateSimulation(dt, elapsed);
    this.renderer.render(this.scene, this.camera);

    this.hudThrottle += dt;
    if (this.hudThrottle >= 0.08 && this.phase !== 'menu') {
      this.hudThrottle = 0;
      this.emitHud();
    }

    this.scheduleNextTick();
  }

  reparentCanvas(target) {
    if (this.container === target) return;
    this.container = target;
    target.appendChild(this.renderer.domElement);
    this.resize();
  }

  resize() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(this.getTargetPixelRatio());
    this.renderer.setSize(w, h, false);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('resize', this.handleResizeBound);
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLostBound,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextrestored',
      this.handleContextRestoredBound,
    );

    this.scene.traverse((obj) => {
      if (obj.geometry) {
        obj.geometry.dispose();
      }
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    });

    if (this.envTexture) {
      this.envTexture.dispose();
    }
    this.gradientMap.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
