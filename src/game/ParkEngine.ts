import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { STARTING_PLOTS } from './land';
import { SkyTraffic } from './skyTraffic';
import { BASE_UNLOCKED_SPECIES_IDS, CELL_SIZE, CYCLE_DURATION, DEFAULT_DAY_CYCLE_SECONDS, DEFAULT_PARK_NAME, DEFAULT_SOUND_VOLUME, DEFAULT_TICKET_PRICE, DEFAULT_WEATHER_STAGE_SECONDS, GRID_SIZE, START_FEED, START_MONEY } from './config';
import { GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { ClownActSetting, AnimalEntity, AnalyticsPoint, DiaryEntry, EggEntity, CameraMode, DinoEntity, FacilityKey, FinancialSummary, GameSnapshot, GridCellObject, GridCellSave, LitterEntity, StaffEntity, TechId, TimeMode, ToolMode, WeatherMode, WeatherType } from './types';
import { GateSignageHandle } from './worldBuilder';
import { ParkSoundEffects } from './soundEffects';
import { Visitor } from './Visitor';
import { WeatherSystem } from './weatherSystem';
import { _vec3A, _vec3B, detectSoftwareGl, emptyFinance, EngineCallbacks, VisitorInteractionEvent, ActivePopup } from './engine/shared';
export type { EngineCallbacks, VisitorInteractionEvent } from './engine/shared';
import { persistenceMethods, type PersistenceMethods } from './engine/persistence';
import { visitorSystemMethods, type VisitorSystemMethods } from './engine/visitorSystem';
import { sceneSetupMethods, type SceneSetupMethods } from './engine/sceneSetup';
import { cameraControlMethods, type CameraControlMethods } from './engine/cameraControl';
import { researchArenaMethods, type ResearchArenaMethods } from './engine/researchArena';
import { settingsMethods, type SettingsMethods } from './engine/settings';
import { staffSystemMethods, type StaffSystemMethods } from './engine/staffSystem';
import { dinoSystemMethods, type DinoSystemMethods } from './engine/dinoSystem';
import { dayWeatherMethods, type DayWeatherMethods } from './engine/dayWeather';
import { gridInputMethods, type GridInputMethods } from './engine/gridInput';
import { economyMethods, type EconomyMethods } from './engine/economy';
import { landSystemMethods, type LandSystemMethods } from './engine/landSystem';
import { animalSystemMethods, type AnimalSystemMethods } from './engine/animalSystem';
import { progressionSystemMethods, type ProgressionSystemMethods } from './engine/progressionSystem';
import { celebrationSystemMethods, type CelebrationSystemMethods, type CelebrationFx } from './engine/celebrationSystem';
import { createPlayerVisitState, playerVisitMethods, type PlayerVisitMethods, type PlayerVisitState } from './engine/playerVisit';
import { createQualityState, qualityMethods, type QualityMethods, type QualityState } from './engine/quality';
import type { CelebrationKind } from './celebration';
import type { AnimalKind, BiomeKey } from './animals/animalSpecies';
import type { SeasonKey } from './progression';

export class ParkEngine {
  container: HTMLElement;
  callbacks: EngineCallbacks;
  isSoftwareGl: boolean;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  controls: OrbitControls;
  envMap: THREE.Texture | null = null;

  ambientLight!: THREE.AmbientLight;
  hemiLight!: THREE.HemisphereLight;
  sunLight!: THREE.DirectionalLight;
  rimLight!: THREE.DirectionalLight;
  moonGroup!: THREE.Group;
  moonMesh!: THREE.Mesh;
  sunMesh!: THREE.Mesh;
  starField!: THREE.Points;
  starMaterial!: THREE.ShaderMaterial;
  starPivot!: THREE.Group;
  skyTraffic!: SkyTraffic;
  meteor!: THREE.Mesh;
  meteorVel = new THREE.Vector3();
  meteorLife = 0;
  meteorDuration = 1;
  meteorTimer = 20;
  skyTime = 0;
  moonTexture!: THREE.CanvasTexture;

  grassTileMeshes: THREE.Mesh[] = [];
  oceanMesh!: THREE.Mesh;
  gateSignage!: GateSignageHandle;
  wavePools: THREE.Group[] = [];
  waveTime = 0;
  facilityAnimTime = 0;
  /** 表演員累計收到的打賞 */
  performerTips = 0;
  hoverIndicator: THREE.Mesh;
  raycaster = new THREE.Raycaster();
  dinoGltfLoader = new GLTFLoader();
  dinoGltfCache = new Map<string, Promise<GLTF>>();
  soundEffects = new ParkSoundEffects();
  weatherSystem!: WeatherSystem;
  pointerNDC = new THREE.Vector2();
  pointerDownPos = { x: 0, y: 0 };
  hoveredCell: { gx: number; gz: number } | null = null;
  lastHoverRaycast = 0;

  // Game state
  parkName = DEFAULT_PARK_NAME;
  ticketPrice = DEFAULT_TICKET_PRICE;
  money = START_MONEY;
  feedStock = START_FEED;
  autoBuyFeed = true;
  clownAct: ClownActSetting = 'random';
  activeTool: ToolMode = 'inspect';
  selectedDinoType = 1;
  selectedFacilityKey: FacilityKey = 'drink';

  // Day-Night Cycle state
  timeMode: TimeMode = 'auto';
  dayCycleDuration = DEFAULT_DAY_CYCLE_SECONDS;
  dayProgress = 0.34; // Start around crisp morning (~08:10)

  // Weather Cycle state (sunny -> rainy -> foggy)
  weatherMode: WeatherMode = 'auto';
  currentWeather: WeatherType = 'sunny';
  weatherCycleIndex = 0;
  weatherTimer = DEFAULT_WEATHER_STAGE_SECONDS;

  grid: (GridCellObject | null)[][] = Array.from({ length: GRID_SIZE }, () =>
    Array(GRID_SIZE).fill(null)
  );
  dinosaurs: DinoEntity[] = [];
  visitors: Visitor[] = [];
  visitorListeners = new Set<(event: VisitorInteractionEvent) => void>();
  staff: StaffEntity[] = [];
  litter: LitterEntity[] = [];
  popups: ActivePopup[] = [];

  satisfaction = 62;
  safetyRating = 85;
  cleanlinessRating = 100;
  visitorSpawnTimer = 1.0;
  satisfactionTimer = 0;
  cycleTimer = CYCLE_DURATION;
  uiEmitTimer = 0;
  nextId = 1;

  // Research Lab & Tech Tree state
  unlockedTechs = new Set<TechId>();
  unlockedSpeciesIds = new Set<number>(BASE_UNLOCKED_SPECIES_IDS);
  fenceTier: 1 | 2 | 3 = 1;
  arenaPopularityBonus = 0;

  // 土地：已擁有的地塊（見 land.ts）
  ownedPlots = new Set<string>(STARTING_PLOTS);
  landTileMats: { owned: [THREE.Material, THREE.Material]; locked: THREE.Material; animal: THREE.Material } | null = null;
  landSignGroup: THREE.Group | null = null;

  // 動物區：動物、地形
  animals: AnimalEntity[] = [];
  biomeMap = new Map<string, BiomeKey>();
  biomeDecor = new Map<string, THREE.Object3D>();
  biomeTileMats: Record<BiomeKey, [THREE.Material, THREE.Material]> | null = null;
  selectedAnimalKind: AnimalKind = 'penguin';
  selectedBiome: BiomeKey = 'savanna';
  habitatTimer = 0;
  musicSceneTimer = 0;

  // 慶祝活動：白天氣球彩帶、晚上煙火
  celebrationActive: CelebrationKind | null = null;
  celebrationFx: CelebrationFx | null = null;
  celebrationTime = 0;
  celebrationCooldown = 0;
  celebrationBoost = 0;
  celebrationTips = 0;
  celebrationCheerTimer = 0;

  // 第三階段：等級、成就、四季、日記、恐龍蛋
  parkLevel = 1;
  servedVisitors = 0;
  babiesBorn = 0;
  eggsHatched = 0;
  showsPerformed = 0;
  achievementsDone = new Set<string>();
  season: SeasonKey = 'spring';
  seasonElapsed = 0;
  seasonsSeen = new Set<SeasonKey>(['spring']);
  parkDay = 1;
  /** 孵蛋要幾天、小恐龍長大要幾天（玩家可以調整） */
  hatchDays = 2;
  growDays = 6;
  /** 今天進來幾位遊客、今天一開始有多少錢（做一天回顧用） */
  todayVisitors = 0;
  dayStartMoney = -1;
  /** 玩家自己當遊客的這一趟 */
  playerVisit: PlayerVisitState = createPlayerVisitState();
  prevDayProgress = 0.34;
  diary: DiaryEntry[] = [];
  nextDiaryId = 1;
  eggs: EggEntity[] = [];
  paintedBiomes = new Set<BiomeKey>();
  breedTimers = new Map<string, number>();
  layTimers = new Map<number, number>();
  progressTimer = 0;
  seasonParticles: THREE.Points | null = null;
  seasonDotTexture: THREE.CanvasTexture | null = null;
  seasonParticleTime = 0;

  // First-Person Visitor Mode Camera state
  cameraMode: CameraMode = 'overview';
  savedOverviewCamPos = new THREE.Vector3(6, 32, 40);
  savedOverviewTarget = new THREE.Vector3(6, 0, 12);
  fpYaw = 0;
  fpPitch = -0.04;
  fpKeys = new Set<string>();
  fpDragging = false;
  fpLastPointer = { x: 0, y: 0 };
  fpWalkPhase = 0;

  // Analytics & Revenue Growth History
  cumulativeRevenue = 0;
  intervalRevenue = 0;
  analyticsTimer = 0;
  analyticsIndex = 0;
  analyticsHistory: AnalyticsPoint[] = [];

  currentFinance: FinancialSummary = emptyFinance();
  lastFinance: FinancialSummary = emptyFinance();

  frameId = 0;
  quality: QualityState = createQualityState();
  /** 遊客視角時藏起來的地面格線 */
  gridHelper: THREE.Object3D | null = null;
  lastTime = performance.now();
  disposed = false;

  readonly skyScratch = new THREE.Color();
  readonly ambScratch = new THREE.Color();
  readonly sunScratch = new THREE.Color();
  readonly hemiSkyScratch = new THREE.Color();
  readonly hemiGroundScratch = new THREE.Color();

  readonly DEFAULT_CAM_POS = new THREE.Vector3(6, 32, 40);
  readonly DEFAULT_CAM_TARGET = new THREE.Vector3(6, 0, 12);

  constructor(
    container: HTMLElement,
    callbacks: EngineCallbacks,
    initialSave?: { snapshot?: Partial<GameSnapshot>; gridLayout?: GridCellSave[] }
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x93c5fd);
    this.scene.fog = new THREE.Fog(0x93c5fd, 95, 200);

    const w = Math.max(container.clientWidth, window.innerWidth);
    const h = Math.max(container.clientHeight, window.innerHeight);

    this.camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 320);
    this.camera.position.copy(this.DEFAULT_CAM_POS);
    this.camera.lookAt(this.DEFAULT_CAM_TARGET);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    // Studio RoomEnvironment reflection for metallic/glass details
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envMap = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.envMap;
    pmrem.dispose();

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.copy(this.DEFAULT_CAM_TARGET);
    this.controls.enableDamping = !this.isSoftwareGl;
    this.controls.dampingFactor = 0.08;
    this.controls.maxPolarAngle = Math.PI / 2.06;
    this.controls.minPolarAngle = Math.PI / 8;
    this.controls.minDistance = 12;
    this.controls.maxDistance = 86;
    this.controls.update();

    // 3-Point Tropical Daylight + Dynamic Day-Night Rig
    this.ambientLight = new THREE.AmbientLight(0xffffff, 0.45);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xe0f2fe, 0x3f6212, 0.5);
    this.hemiLight.position.set(0, 32, 0);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfffbeb, 1.05);
    this.sunLight.position.set(22, 36, 18);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 140;
    const d = 34;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunLight);

    this.rimLight = new THREE.DirectionalLight(0xbae6fd, 0.35);
    this.rimLight.position.set(-20, 16, -22);
    this.scene.add(this.rimLight);

    // Celestial Objects: Rotating Moon Mesh, Sun Mesh & Starfield
    this.buildCelestialSky();
    // 白天偶爾飛過的鳥群和飛機
    this.skyTraffic = new SkyTraffic(this.scene);

    // Weather Particle System (Sunny / Rainy / Foggy)
    this.weatherSystem = new WeatherSystem(this.scene, this.isSoftwareGl);
    this.soundEffects.setVolume(DEFAULT_SOUND_VOLUME / 100);

    // Build 28x28 island world & load real 3D tree model assets
    this.loadSceneEnvironment();

    // Restore persisted player progress from localStorage if available
    if (initialSave?.snapshot || initialSave?.gridLayout) {
      this.applySavedState(initialSave.snapshot, initialSave.gridLayout);
    }
    if (!initialSave?.snapshot?.progress) {
      this.applySeasonVisuals();
    }
    this.prevDayProgress = this.dayProgress;

    // Hover indicator
    this.hoverIndicator = new THREE.Mesh(
      new THREE.BoxGeometry(CELL_SIZE - 0.08, 0.14, CELL_SIZE - 0.08),
      new THREE.MeshBasicMaterial({ color: 0x10b981, transparent: true, opacity: 0.58 })
    );
    this.hoverIndicator.visible = false;
    this.hoverIndicator.position.y = 0.08;
    this.scene.add(this.hoverIndicator);

    this.updateDayNight(0);
    this.updateWeather(0);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.applyQualityLevel();
    this.bindEvents();
    this.registerVisitorAudioListeners();
    this.recalcMetrics();
    if (this.analyticsHistory.length === 0) {
      this.recordAnalyticsSample();
    }
    this.emitSnapshot();
    this.startLoop();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    for (const dino of this.dinosaurs) {
      this.disposeDinoMixer(dino);
    }
    this.dinoGltfCache.clear();
    this.visitorListeners.clear();
    this.disposeCelebrationFx();
    this.soundEffects.dispose();
    this.weatherSystem?.dispose();
    this.seasonDotTexture?.dispose();
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.removeEventListener('pointermove', this.onPointerMove);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.onPointerUp);
    this.controls.dispose();
    this.moonTexture.dispose();
    this.starMaterial.dispose();
    this.starField.geometry.dispose();
    this.meteor.geometry.dispose();
    this.skyTraffic.dispose();
    (this.meteor.material as THREE.Material).dispose();
    this.gateSignage?.dispose();
    if (this.envMap) this.envMap.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  onKeyDown = (e: KeyboardEvent): void => {
    if (this.cameraMode !== 'first_person') return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const key = e.key.toLowerCase();
    if (key === 'escape') {
      this.setCameraMode('overview');
      return;
    }
    if (key === 'e') {
      if (!e.repeat) this.playerInteract();
      return;
    }
    if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
      this.fpKeys.add(key);
    }
  };

  onKeyUp = (e: KeyboardEvent): void => {
    this.fpKeys.delete(e.key.toLowerCase());
  };

  onResize = (): void => {
    const w = Math.max(this.container.clientWidth, window.innerWidth);
    const h = Math.max(this.container.clientHeight, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  onPointerMove = (e: PointerEvent): void => {
    if (this.cameraMode === 'first_person') {
      if (this.fpDragging) {
        const dx = e.clientX - this.fpLastPointer.x;
        const dy = e.clientY - this.fpLastPointer.y;
        this.fpLastPointer = { x: e.clientX, y: e.clientY };
        this.fpYaw -= dx * 0.0052;
        this.fpPitch = THREE.MathUtils.clamp(this.fpPitch - dy * 0.004, -0.68, 0.72);
        this.updateFirstPersonOrientation();
      }
      return;
    }

    const now = performance.now();
    if (now - this.lastHoverRaycast < 28) return;
    this.lastHoverRaycast = now;
    this.updatePointerHover(e.clientX, e.clientY);
  };

  onPointerDown = (e: PointerEvent): void => {
    this.soundEffects.unlock();
    if (e.button === 0) {
      this.pointerDownPos = { x: e.clientX, y: e.clientY };
      if (this.cameraMode === 'first_person') {
        this.fpDragging = true;
        this.fpLastPointer = { x: e.clientX, y: e.clientY };
      }
    }
  };

  onPointerUp = (e: PointerEvent): void => {
    if (e.button !== 0) return;
    if (this.cameraMode === 'first_person') {
      this.fpDragging = false;
      return;
    }

    const dist = Math.hypot(e.clientX - this.pointerDownPos.x, e.clientY - this.pointerDownPos.y);
    if (dist >= 6) return;

    // In inspect mode, allow clicking directly on any dinosaur mesh, arena facility, the main gate, OR grass tile under dinosaur
    if (this.activeTool === 'inspect') {
      this.updateNDC(e.clientX, e.clientY);
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      const dinoMeshes = this.dinosaurs.map((d) => d.mesh);
      const dinoHits = this.raycaster.intersectObjects(dinoMeshes, true);
      if (dinoHits.length > 0) {
        let obj: THREE.Object3D | null = dinoHits[0].object;
        while (obj && obj.parent && obj.parent !== this.scene) {
          obj = obj.parent;
        }
        const clickedDino = this.dinosaurs.find((d) => d.mesh === obj);
        if (clickedDino) {
          this.callbacks.onSelectDinoForShowcase(clickedDino.id, clickedDino.type);
          return;
        }
      }

      if (this.animals.length > 0) {
        const animalHits = this.raycaster.intersectObjects(
          this.animals.map((a) => a.mesh),
          true
        );
        if (animalHits.length > 0) {
          let obj: THREE.Object3D | null = animalHits[0].object;
          while (obj && obj.parent && obj.parent !== this.scene) obj = obj.parent;
          const clicked = this.animals.find((a) => a.mesh === obj);
          if (clicked) {
            this.callbacks.onSelectAnimal?.(clicked.id);
            return;
          }
        }
      }

      if (this.eggs.length > 0) {
        const eggHits = this.raycaster.intersectObjects(
          this.eggs.map((e) => e.mesh),
          true
        );
        if (eggHits.length > 0) {
          let obj: THREE.Object3D | null = eggHits[0].object;
          while (obj && obj.parent && obj.parent !== this.scene) obj = obj.parent;
          const egg = this.eggs.find((e) => e.mesh === obj);
          if (egg) {
            this.describeEgg(egg);
            return;
          }
        }
      }

      if (this.gateSignage) {
        const gateHits = this.raycaster.intersectObject(this.gateSignage.gateGroup, true);
        if (gateHits.length > 0) {
          this.callbacks.onOpenGateSettings?.();
          return;
        }
      }

      // 點擊恐龍競技場設施時直接開啟 3D 對決模擬面板
      const arenaMeshes: THREE.Object3D[] = [];
      for (let x = 0; x < GRID_SIZE; x++) {
        for (let z = 0; z < GRID_SIZE; z++) {
          const c = this.grid[x][z];
          if (c && c.type === 'facility' && c.facilityKey === 'arena') {
            arenaMeshes.push(c.mesh);
          }
        }
      }
      if (arenaMeshes.length > 0) {
        const arenaHits = this.raycaster.intersectObjects(arenaMeshes, true);
        if (arenaHits.length > 0) {
          this.callbacks.onOpenArena?.();
          return;
        }
      }

      this.updatePointerHover(e.clientX, e.clientY);
      if (this.hoveredCell) {
        const dino = this.findDinoAtCell(this.hoveredCell.gx, this.hoveredCell.gz);
        if (dino) {
          this.callbacks.onSelectDinoForShowcase(dino.id, dino.type);
        } else {
          const animal = this.findAnimalAtCell(this.hoveredCell.gx, this.hoveredCell.gz);
          if (animal) this.callbacks.onSelectAnimal?.(animal.id);
        }
      }
      return;
    }

    this.updatePointerHover(e.clientX, e.clientY);
    if (this.hoveredCell) {
      this.handleGridClick(this.hoveredCell.gx, this.hoveredCell.gz);
    }
  };

  // ===========================================================================
  // Main Loop with Software WebGL Pacing
  // ===========================================================================
  afterDraw(cb: () => void): void {
    try {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
        return;
      }
    } catch {
      // fallback
    }
    this.frameId = window.setTimeout(cb, 80);
  }

  startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const realDt = (now - this.lastTime) / 1000;
      const dt = Math.min(0.05, realDt);
      this.updateAutoQuality(realDt);
      this.lastTime = now;

      if (this.cameraMode === 'first_person') {
        this.updateFirstPersonCamera(dt);
        this.updatePlayerVisit(dt);
      } else {
        this.controls.update();
        this.clampOverviewTarget();
      }
      this.camera.updateMatrixWorld();
      this.soundEffects.updateListener(this.camera);
      this.updateDayNight(dt);
      this.updateWeather(dt);
      this.updateWaterWaves(dt);
      this.updateFacilityAnimations(dt);
      this.updateDinosaurs(dt);
      this.updateAnimals(dt);
      this.updateProgression(dt);
      this.updateCelebration(dt);
      this.updateVisitors(dt);
      this.updateStaff(dt);
      this.updatePopups(dt);

      this.musicSceneTimer += dt;
      if (this.musicSceneTimer >= 1) {
        this.musicSceneTimer = 0;
        this.updateMusicScene();
      }

      this.habitatTimer += dt;
      if (this.habitatTimer >= 2) {
        this.habitatTimer = 0;
        this.refreshAnimalHabitats();
      }

      this.satisfactionTimer += dt;
      if (this.satisfactionTimer >= 1.5) {
        this.satisfactionTimer = 0;
        this.recalcMetrics();
      }

      this.analyticsTimer += dt;
      if (this.analyticsTimer >= 4.0) {
        this.analyticsTimer = 0;
        this.recordAnalyticsSample();
      }

      this.cycleTimer -= dt;
      if (this.cycleTimer <= 0) {
        this.cycleTimer = CYCLE_DURATION;
        this.settleFinancialCycle();
        this.recalcMetrics();
      }

      this.uiEmitTimer += dt;
      if (this.uiEmitTimer >= 0.35) {
        this.uiEmitTimer = 0;
        this.emitSnapshot();
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }
}

// 方法依功能分在 src/game/engine/ 各檔，這裡併回同一個類別。
export interface ParkEngine extends PersistenceMethods, VisitorSystemMethods, SceneSetupMethods, CameraControlMethods, ResearchArenaMethods, SettingsMethods, StaffSystemMethods, DinoSystemMethods, DayWeatherMethods, GridInputMethods, EconomyMethods, LandSystemMethods, AnimalSystemMethods, ProgressionSystemMethods, CelebrationSystemMethods, PlayerVisitMethods, QualityMethods {}

Object.assign(ParkEngine.prototype, persistenceMethods, visitorSystemMethods, sceneSetupMethods, cameraControlMethods, researchArenaMethods, settingsMethods, staffSystemMethods, dinoSystemMethods, dayWeatherMethods, gridInputMethods, economyMethods, landSystemMethods, animalSystemMethods, progressionSystemMethods, celebrationSystemMethods, playerVisitMethods, qualityMethods);
