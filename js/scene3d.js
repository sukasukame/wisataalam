/**
 * Mesin Diorama 3D Prosedural (Three.js) untuk Website Puncak Panorama.
 * Menghasilkan lanskap pegunungan low-poly, telaga, pepohonan pinus, awan,
 * dan penanda spot interaktif yang bergerak halus mengikuti posisi scroll.
 */

import * as THREE from 'three';

/**
 * Fungsi tinggi medan pegunungan deterministik agar bentuk gunung, lembah telaga,
 * dan punggungan selaras dengan koordinat spot pada data JSON.
 * @param {number} x
 * @param {number} z
 * @returns {number}
 */
function sampleTerrainHeight(x, z) {
  const distCenter = Math.sqrt(x * x + z * z);

  // Puncak utama di dekat (0, -0.2)
  const peakMain = 4.05 * Math.exp(-(x * x + (z + 0.2) * (z + 0.2)) / 6.2);

  // Punggungan barat & timur
  const ridgeWest = 1.65 * Math.exp(-((x + 2.4) * (x + 2.4) + (z + 0.6) * (z + 0.6)) / 5.5);
  const ridgeEast = 2.05 * Math.exp(-((x - 2.1) * (x - 2.1) + (z + 1.9) * (z + 1.9)) / 4.8);

  // Cekungan telaga lembah di sekitar (2.6, 2.2)
  const lakeDip = 1.35 * Math.exp(-((x - 2.6) * (x - 2.6) + (z - 2.2) * (z - 2.2)) / 2.2);

  // Variasi kontur alami
  const wave =
    0.26 * Math.sin(x * 0.85) * Math.cos(z * 0.75) +
    0.14 * Math.sin(x * 1.9 + z * 1.4);

  // Pelandaian menuju tepi diorama
  const edgeFalloff = Math.max(0, 1 - Math.pow(distCenter / 7.2, 2.4));

  const rawHeight = (0.35 + peakMain + ridgeWest + ridgeEast + wave - lakeDip) * edgeFalloff;
  return Math.max(0.08, rawHeight);
}

export class PanoramaDiorama {
  /**
   * @param {HTMLElement} container
   * @param {{onSelectSpot?: (spotId: string) => void, onStatusChange?: (status: {webglAvailable: boolean, liteMode: boolean}) => void}} options
   */
  constructor(container, options = {}) {
    this.container = container;
    this.onSelectSpot = options.onSelectSpot || function () {};
    this.onStatusChange = options.onStatusChange || function () {};

    this.webglAvailable = true;
    this.liteMode = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.disposed = false;
    this.rafId = null;

    this.spots = [];
    this.markers = [];
    this.clouds = [];
    this.pineGroup = null;
    this.activeSpotId = null;

    // Status interpolasi kamera & rotasi diorama berbasis scroll
    this.currentCamPos = new THREE.Vector3(0.5, 5.4, 11.4);
    this.targetCamPos = new THREE.Vector3(0.5, 5.4, 11.4);
    this.currentLookAt = new THREE.Vector3(0, 1.5, 0);
    this.targetLookAt = new THREE.Vector3(0, 1.5, 0);
    this.currentRotY = -0.35;
    this.targetRotY = -0.35;

    this.pointer = new THREE.Vector2(0, 0);
    this.raycaster = new THREE.Raycaster();
    this.clock = new THREE.Clock();

    this._initRenderer();
  }

  _initRenderer() {
    try {
      this.scene = new THREE.Scene();
      this.scene.fog = new THREE.FogExp2(0xe8eff5, 0.024);

      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;

      this.camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
      this.camera.position.copy(this.currentCamPos);
      this.camera.lookAt(this.currentLookAt);

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });

      const maxDpr = this.liteMode ? 1 : 1.5;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.renderer.setSize(width, height);
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.06;

      this.container.appendChild(this.renderer.domElement);

      this.dioramaGroup = new THREE.Group();
      this.scene.add(this.dioramaGroup);

      this._setupLights();
      this._buildTerrain();
      this._buildPlinth();
      this._buildLake();
      this._buildLandmarks();
      this._buildPines();
      this._buildClouds();
      this._bindEvents();

      this.onStatusChange({ webglAvailable: true, liteMode: this.liteMode });
      this._animate();
    } catch (err) {
      this.webglAvailable = false;
      this.onStatusChange({ webglAvailable: false, liteMode: true });
    }
  }

  _setupLights() {
    const hemi = new THREE.HemisphereLight(0xf8fafc, 0x334155, 1.05);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
    sun.position.set(10, 14, 8);
    this.scene.add(sun);

    const rim = new THREE.DirectionalLight(0x99f6e4, 0.45);
    rim.position.set(-9, 6, -10);
    this.scene.add(rim);
  }

  _buildTerrain() {
    const segs = 64;
    const geo = new THREE.PlaneGeometry(13.6, 13.6, segs, segs);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = [];

    const cValley = new THREE.Color(0x1f5c46);
    const cForest = new THREE.Color(0x2d6a4f);
    const cRock = new THREE.Color(0x64748b);
    const cPeak = new THREE.Color(0xe2e8f0);

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const y = sampleTerrainHeight(x, z);
      pos.setY(i, y);

      const color = new THREE.Color();
      if (y < 1.2) {
        color.copy(cValley).lerp(cForest, y / 1.2);
      } else if (y < 2.7) {
        color.copy(cForest).lerp(cRock, (y - 1.2) / 1.5);
      } else {
        color.copy(cRock).lerp(cPeak, Math.min(1, (y - 2.7) / 1.25));
      }
      colors.push(color.r, color.g, color.b);
    }

    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.88,
      metalness: 0.04,
      flatShading: true
    });

    const terrainMesh = new THREE.Mesh(geo, mat);
    this.dioramaGroup.add(terrainMesh);
  }

  _buildPlinth() {
    const plinthGeo = new THREE.CylinderGeometry(6.8, 6.2, 0.55, 24);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.7,
      metalness: 0.15
    });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = -0.22;
    this.dioramaGroup.add(plinth);
  }

  _buildLake() {
    const lakeGeo = new THREE.CylinderGeometry(1.15, 1.05, 0.12, 24);
    const lakeMat = new THREE.MeshStandardMaterial({
      color: 0x0d9488,
      roughness: 0.18,
      metalness: 0.25,
      transparent: true,
      opacity: 0.86
    });
    const lake = new THREE.Mesh(lakeGeo, lakeMat);
    lake.position.set(2.6, 0.52, 2.2);
    this.dioramaGroup.add(lake);
  }

  _buildLandmarks() {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 });
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.5, metalness: 0.3 });

    // Gardu Pandang di puncak
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.1, 0.65), deckMat);
    deck.position.set(0, 4.02, -0.2);
    this.dioramaGroup.add(deck);

    // Jembatan kecil di lembah kabut
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.26), woodMat);
    bridge.position.set(-1.2, 1.78, 1.4);
    bridge.rotation.y = 0.5;
    this.dioramaGroup.add(bridge);

    // 2 Tenda segitiga di Bukit Tenda
    const tentMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.65, flatShading: true });
    const tentGeo = new THREE.ConeGeometry(0.22, 0.3, 4);
    const tent1 = new THREE.Mesh(tentGeo, tentMat);
    tent1.position.set(2.05, 2.35, -1.8);
    tent1.rotation.y = 0.4;
    const tent2 = new THREE.Mesh(tentGeo, tentMat);
    tent2.position.set(2.42, 2.25, -2.1);
    tent2.rotation.y = 1.1;
    this.dioramaGroup.add(tent1, tent2);
  }

  _buildPines() {
    this.pineGroup = new THREE.Group();
    const foliageMat = new THREE.MeshStandardMaterial({
      color: 0x14532d,
      roughness: 0.85,
      flatShading: true
    });
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const coneGeo = new THREE.ConeGeometry(0.18, 0.55, 5);
    const trunkGeo = new THREE.CylinderGeometry(0.03, 0.04, 0.18, 5);

    // Posisi pohon deterministik di sekitar hutan pinus dan lereng tengah
    for (let i = 0; i < 42; i++) {
      const angle = i * 2.39996; // Golden angle distribution
      const radius = 1.7 + (i % 9) * 0.48;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      // Hindari area telaga
      const distLake = Math.hypot(x - 2.6, z - 2.2);
      if (distLake < 1.35) continue;

      const y = sampleTerrainHeight(x, z);
      if (y > 2.65 || y < 0.3) continue;

      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(trunkGeo, trunkMat);
      trunk.position.y = 0.09;
      const crown = new THREE.Mesh(coneGeo, foliageMat);
      crown.position.y = 0.38;
      const scale = 0.75 + (i % 4) * 0.18;
      tree.scale.setScalar(scale);
      tree.position.set(x, y - 0.04, z);
      tree.add(trunk, crown);
      this.pineGroup.add(tree);
    }

    this.dioramaGroup.add(this.pineGroup);
  }

  _buildClouds() {
    const cloudMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.95,
      transparent: true,
      opacity: 0.78,
      flatShading: true
    });

    const cloudConfigs = [
      { x: -3.2, y: 3.1, z: -2.6, scale: 0.9 },
      { x: 3.5, y: 3.4, z: 0.5, scale: 0.75 },
      { x: -1.4, y: 4.3, z: 2.8, scale: 0.65 },
      { x: 1.1, y: 4.5, z: -3.1, scale: 0.85 }
    ];

    cloudConfigs.forEach((cfg, idx) => {
      const group = new THREE.Group();
      const puff1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), cloudMat);
      const puff2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), cloudMat);
      puff2.position.set(0.35, -0.06, 0.08);
      const puff3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), cloudMat);
      puff3.position.set(-0.34, -0.08, -0.05);
      group.add(puff1, puff2, puff3);
      group.position.set(cfg.x, cfg.y, cfg.z);
      group.scale.setScalar(cfg.scale);
      group.userData = { baseX: cfg.x, baseY: cfg.y, phase: idx * 1.4 };
      this.clouds.push(group);
      this.dioramaGroup.add(group);
    });
  }

  /**
   * Memasang penanda hotspot 3D secara dinamis berdasarkan data JSON spot wisata.
   * @param {Array} spots
   */
  setSpots(spots) {
    if (!this.webglAvailable) return;

    this.spots = Array.isArray(spots) ? spots : [];
    this.markers.forEach((m) => {
      this.dioramaGroup.remove(m.group);
    });
    this.markers = [];

    this.spots.forEach((spot) => {
      if (!spot.koordinat3D || !Array.isArray(spot.koordinat3D.marker)) return;
      const coords = spot.koordinat3D.marker;
      const color = new THREE.Color(spot.warnaAksen || '#059669');

      const group = new THREE.Group();
      group.position.set(coords[0], coords[1], coords[2]);

      const ringGeo = new THREE.RingGeometry(0.18, 0.27, 24);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: color,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.78
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.y = 0.04;

      const pinGeo = new THREE.OctahedronGeometry(0.16, 0);
      const pinMat = new THREE.MeshStandardMaterial({
        color: color,
        emissive: color,
        emissiveIntensity: 0.25,
        roughness: 0.3
      });
      const pin = new THREE.Mesh(pinGeo, pinMat);
      pin.position.y = 0.35;
      pin.userData = { spotId: spot.id };

      group.add(ring, pin);
      this.dioramaGroup.add(group);
      this.markers.push({ spotId: spot.id, group: group, pin: pin, ring: ring });
    });
  }

  /**
   * Mengarahkan target kamera dan rotasi diorama berdasarkan progres scroll (0..1)
   * atau chapter aktif.
   * @param {number} progress - Nilai 0 sampai 1 sepanjang halaman scroll story
   * @param {Array} chapters - Daftar chapter spot
   */
  updateScrollState(progress, chapters) {
    if (!this.webglAvailable || !chapters || chapters.length === 0) return;

    const clamped = Math.max(0, Math.min(1, progress));
    const keyframes = [
      {
        cam: [0.5, 5.4, 11.4],
        look: [0, 1.5, 0],
        rotY: -0.35,
        spotId: null
      }
    ];

    chapters.forEach((ch) => {
      if (ch.koordinat3D) {
        keyframes.push({
          cam: ch.koordinat3D.cameraPos,
          look: ch.koordinat3D.lookAt,
          rotY: ch.koordinat3D.rotY,
          spotId: ch.id
        });
      }
    });

    const scaled = clamped * (keyframes.length - 1);
    const idx = Math.min(keyframes.length - 2, Math.floor(scaled));
    const frac = scaled - idx;
    const smoothFrac = frac * frac * (3 - 2 * frac);

    const a = keyframes[idx];
    const b = keyframes[idx + 1];

    this.targetCamPos.set(
      THREE.MathUtils.lerp(a.cam[0], b.cam[0], smoothFrac),
      THREE.MathUtils.lerp(a.cam[1], b.cam[1], smoothFrac),
      THREE.MathUtils.lerp(a.cam[2], b.cam[2], smoothFrac)
    );
    this.targetLookAt.set(
      THREE.MathUtils.lerp(a.look[0], b.look[0], smoothFrac),
      THREE.MathUtils.lerp(a.look[1], b.look[1], smoothFrac),
      THREE.MathUtils.lerp(a.look[2], b.look[2], smoothFrac)
    );
    this.targetRotY = THREE.MathUtils.lerp(a.rotY, b.rotY, smoothFrac);

    const nearest = frac > 0.5 ? b.spotId : a.spotId;
    this.activeSpotId = nearest;
  }

  /**
   * Mengaktifkan atau menonaktifkan Mode Ringan 3D (hemat baterai & GPU).
   * @param {boolean} enabled
   */
  setLiteMode(enabled) {
    this.liteMode = Boolean(enabled);
    if (this.webglAvailable && this.renderer) {
      const maxDpr = this.liteMode ? 1 : 1.5;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
      this.clouds.forEach((c) => {
        c.visible = !this.liteMode;
      });
    }
    this.onStatusChange({ webglAvailable: this.webglAvailable, liteMode: this.liteMode });
  }

  _bindEvents() {
    this._onResize = () => {
      if (!this.webglAvailable || !this.renderer) return;
      const width = this.container.clientWidth || window.innerWidth;
      const height = this.container.clientHeight || window.innerHeight;
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(width, height);
    };

    this._onPointerMove = (e) => {
      if (this.liteMode) return;
      const rect = this.container.getBoundingClientRect();
      this.pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    };

    this._onClick = (e) => {
      if (!this.webglAvailable) return;
      const rect = this.container.getBoundingClientRect();
      const clickVec = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      this.raycaster.setFromCamera(clickVec, this.camera);
      const pinMeshes = this.markers.map((m) => m.pin);
      const hits = this.raycaster.intersectObjects(pinMeshes, false);
      if (hits.length > 0 && hits[0].object.userData.spotId) {
        this.onSelectSpot(hits[0].object.userData.spotId);
      }
    };

    window.addEventListener('resize', this._onResize);
    window.addEventListener('pointermove', this._onPointerMove, { passive: true });
    this.container.addEventListener('click', this._onClick);
  }

  _animate() {
    if (this.disposed || !this.webglAvailable) return;
    this.rafId = requestAnimationFrame(() => this._animate());

    const elapsed = this.clock.getElapsedTime();
    const lerpSpeed = this.liteMode ? 0.14 : 0.08;

    const parallaxX = this.liteMode ? 0 : this.pointer.x * 0.25;
    const parallaxY = this.liteMode ? 0 : this.pointer.y * 0.15;

    const desiredCam = new THREE.Vector3(
      this.targetCamPos.x + parallaxX,
      this.targetCamPos.y + parallaxY,
      this.targetCamPos.z
    );

    this.currentCamPos.lerp(desiredCam, lerpSpeed);
    this.currentLookAt.lerp(this.targetLookAt, lerpSpeed);
    this.currentRotY = THREE.MathUtils.lerp(this.currentRotY, this.targetRotY, lerpSpeed);

    this.camera.position.copy(this.currentCamPos);
    this.camera.lookAt(this.currentLookAt);
    this.dioramaGroup.rotation.y = this.currentRotY;

    if (!this.liteMode) {
      this.clouds.forEach((cloud) => {
        const d = cloud.userData;
        cloud.position.x = d.baseX + Math.sin(elapsed * 0.25 + d.phase) * 0.35;
        cloud.position.y = d.baseY + Math.cos(elapsed * 0.4 + d.phase) * 0.08;
      });
    }

    this.markers.forEach((m, index) => {
      const isActive = m.spotId === this.activeSpotId;
      const targetScale = isActive ? 1.35 : 1.0;
      m.pin.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.12);
      m.pin.position.y = 0.35 + (this.liteMode ? 0 : Math.sin(elapsed * 2.2 + index) * 0.06);
      m.pin.rotation.y += this.liteMode ? 0.005 : 0.018;
    });

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.disposed = true;
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
    window.removeEventListener('pointermove', this._onPointerMove);
    if (this.container) {
      this.container.removeEventListener('click', this._onClick);
    }
    if (this.renderer) {
      this.renderer.dispose();
    }
  }
}
