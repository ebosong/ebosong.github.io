import * as THREE from 'three';
import type { EntityId, GridPoint, HardwareId, Point } from '../types/schema';
import type { Pose } from './entityActions';
import { CENTERS, clamp, HARDWARE, HATCH, LAB_PROPS, TILE_W, type LabPropId } from './constants';
import {
  createDualArm,
  createGpuNode,
  createPaletteMaterials,
  createRoamingQuadruped,
  createSensorRig,
  createSimHatch,
  createVrRig,
  createWaypointFlag,
  type AnimatedHardware,
  type AnimatedHatch,
  type RoamingDogHandle,
} from './HardwareModels3D';
import { createAllLabProps, type AnimatedLabProp } from './LabProps3D';

const INV_SQRT2 = Math.SQRT1_2;
const SQRT3_2 = Math.sqrt(3) / 2;
const ISO_R = new THREE.Vector3(INV_SQRT2, 0, -INV_SQRT2);
const ISO_U = new THREE.Vector3(-0.5 * INV_SQRT2, SQRT3_2, -0.5 * INV_SQRT2);
const ISO_F = new THREE.Vector3(SQRT3_2 * INV_SQRT2, 0.5, SQRT3_2 * INV_SQRT2);

const POST_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Crisp Minecraft-style Black & Gold Voxel / Pixel-Block Shader
// Rich architectural charcoal-slate & brushed-gold lab floor (never flat pure black!) + flat-faceted gold voxel hardware.
const POST_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D tDiffuse;
  uniform sampler2D tDepth;
  uniform vec2 uResolution;
  uniform vec2 uPointer;
  uniform float uFocus;
  uniform float uAbyss;
  uniform float uMobile;
  varying vec2 vUv;

  const vec3 OBSIDIAN     = vec3(0.0392, 0.0392, 0.0471); // #0a0a0c
  const vec3 FLOOR_SHADOW = vec3(0.0550, 0.0530, 0.0640); // rich dark cast shadow under robots
  const vec3 FLOOR_SEAM   = vec3(0.0720, 0.0700, 0.0840); // crisp mortar groove between slabs
  const vec3 FLOOR_DARK   = vec3(0.1180, 0.1140, 0.1340); // #1e1d22 warm dark slate slab A
  const vec3 FLOOR_LIGHT  = vec3(0.1550, 0.1490, 0.1720); // #27262c warm architectural slate slab B
  const vec3 FLOOR_BEVEL  = vec3(0.2100, 0.1980, 0.2120); // crisp 1px top-left voxel stone bevel
  const vec3 INLAY_GOLD   = vec3(0.6800, 0.5350, 0.2200); // #ad8838 inlaid floor gold calibration block

  const vec3 HW_DARK      = vec3(0.1550, 0.1260, 0.0720); // #272012 deep bronze shadow
  const vec3 HW_SHADE     = vec3(0.4700, 0.3650, 0.1450); // #785d25 shaded antique gold
  const vec3 HW_MID       = vec3(0.7350, 0.5800, 0.2380); // #bb943d mid metallic gold
  const vec3 HW_GOLD      = vec3(0.9098, 0.7804, 0.4392); // #e8c770 primary champagne gold
  const vec3 HW_BRIGHT    = vec3(0.9843, 0.9020, 0.6353); // #fbe6a2 sunlit top-face highlight
  const vec3 EMISSIVE     = vec3(1.0000, 0.9450, 0.7450); // #fff1be glowing LEDs / optics

  void main() {
    vec2 px = 1.0 / uResolution;
    vec4 c = texture2D(tDiffuse, vUv);
    float d = texture2D(tDepth, vUv).r;

    if (uAbyss > 0.5) {
      float lum = max(c.r, c.b);
      vec2 delta = (vUv - vec2(0.5)) * vec2(1.15, 1.0);
      float vig = clamp(1.0 - smoothstep(0.35, 0.92, length(delta)), 0.0, 1.0);
      float v = lum * vig;
      if (v > 0.55) gl_FragColor = vec4(HW_BRIGHT, 1.0);
      else if (v > 0.18) gl_FragColor = vec4(HW_GOLD, 1.0);
      else if (v > 0.05) gl_FragColor = vec4(HW_SHADE, 1.0);
      else gl_FragColor = vec4(OBSIDIAN, 1.0);
      return;
    }

    vec4 cL = texture2D(tDiffuse, vUv + vec2(-px.x, 0.0));
    vec4 cR = texture2D(tDiffuse, vUv + vec2( px.x, 0.0));
    vec4 cU = texture2D(tDiffuse, vUv + vec2(0.0,  px.y));
    vec4 cD = texture2D(tDiffuse, vUv + vec2(0.0, -px.y));

    float dL = texture2D(tDepth, vUv + vec2(-px.x, 0.0)).r;
    float dR = texture2D(tDepth, vUv + vec2( px.x, 0.0)).r;
    float dU = texture2D(tDepth, vUv + vec2(0.0,  px.y)).r;
    float dD = texture2D(tDepth, vUv + vec2(0.0, -px.y)).r;

    bool isHW = c.r > 0.02;
    bool isEmissive = c.b > 0.65;
    bool isHolo = !isHW && c.b > 0.16 && c.b <= 0.65;
    bool isHovered = isHW && c.b > 0.07 && c.b <= 0.45;

    bool nL = cL.r > 0.02;
    bool nR = cR.r > 0.02;
    bool nU = cU.r > 0.02;
    bool nD = cD.r > 0.02;

    bool outerSilhouette = isHW && (!nL || !nR || !nU || !nD);
    bool outsideNeighborHovered = !isHW && (
      (cL.r > 0.02 && cL.b > 0.07 && cL.b <= 0.45) ||
      (cR.r > 0.02 && cR.b > 0.07 && cR.b <= 0.45) ||
      (cU.r > 0.02 && cU.b > 0.07 && cU.b <= 0.45) ||
      (cD.r > 0.02 && cD.b > 0.07 && cD.b <= 0.45)
    );

    float depthJump = max(max(abs(d - dL), abs(d - dR)), max(abs(d - dU), abs(d - dD)));
    bool internalCrease = isHW && depthJump > 0.0085;

    // 1. Crisp 1px glowing champagne rim around hovered hardware / Easter-egg prop
    if (outsideNeighborHovered && !isEmissive) {
      gl_FragColor = vec4(EMISSIVE, 1.0);
      return;
    }

    // 2. Glowing pixel accents (LEDs, lenses, LiDAR scan ring, A* path)
    if (isEmissive) {
      gl_FragColor = vec4(EMISSIVE, 1.0);
      return;
    }

    // 3. Clean flat inlaid gold arena lanes & holo overlays
    if (isHolo) {
      vec3 holoCol = mix(FLOOR_LIGHT, HW_GOLD, c.b > 0.34 ? 0.56 : 0.32);
      gl_FragColor = vec4(mix(holoCol, OBSIDIAN, uFocus), 1.0);
      return;
    }

    // 4. Flat-faceted Minecraft-style Black & Gold Voxel Hardware & Props
    if (isHW) {
      if (outerSilhouette && !isHovered) {
        gl_FragColor = vec4(OBSIDIAN, 1.0);
        return;
      }
      if (internalCrease) {
        gl_FragColor = vec4(OBSIDIAN, 1.0);
        return;
      }
      float lum = clamp(c.r * 1.08 + (isHovered ? 0.12 : 0.0), 0.0, 1.0);
      vec3 col;
      if (lum < 0.18) col = HW_DARK;
      else if (lum < 0.42) col = HW_SHADE;
      else if (lum < 0.64) col = HW_MID;
      else if (lum < 0.84) col = HW_GOLD;
      else col = HW_BRIGHT;
      gl_FragColor = vec4(col, 1.0);
      return;
    }

    // 5. Full-bleed Architectural Slate & Gold-Inlaid Open Robotics Lab Floor
    if (c.g > 0.002) {
      vec2 spotCenter = mix(vec2(0.5, 0.5), uPointer, 0.12);
      vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float dist = length((vUv - spotCenter) * aspect);
      float lightFalloff = mix(1.06, 0.68, smoothstep(0.22, 1.08, dist));

      vec3 floorCol;
      if (c.g > 0.76) {
        floorCol = mix(HW_SHADE, INLAY_GOLD, lightFalloff);
      } else if (c.g > 0.56) {
        floorCol = FLOOR_BEVEL * lightFalloff;
      } else if (c.g > 0.43) {
        floorCol = FLOOR_LIGHT * lightFalloff;
      } else if (c.g > 0.27) {
        floorCol = FLOOR_DARK * lightFalloff;
      } else if (c.g > 0.15) {
        floorCol = FLOOR_SEAM * lightFalloff;
      } else {
        floorCol = FLOOR_SHADOW;
      }

      gl_FragColor = vec4(mix(floorCol, OBSIDIAN, uFocus), 1.0);
      return;
    }

    gl_FragColor = vec4(OBSIDIAN, 1.0);
  }
`;

export interface RoamingDogState {
  x: number;
  z: number;
  yaw: number;
  trotting: boolean;
  gaitPhase: number;
  resting: boolean;
  charging: boolean;
  battery: number;
  turbo: boolean;
  climbY: number;
  climbPitch: number;
  stairGait: boolean;
  spinning: boolean;
  greetBounce: number;
  diveProgress: number;
  hovered: boolean;
}

export interface PropRenderState {
  activeFrac: number;
  clickCount: number;
  toggled: boolean;
  stage: number;
  progress: number;
}

export class Scene3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private rt: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMat: THREE.ShaderMaterial;

  private floorGroup = new THREE.Group();
  private perimeterGroup = new THREE.Group();
  private pathLines: THREE.LineSegments;
  private pathGoal: THREE.Mesh;

  private hardware = new Map<Exclude<HardwareId, 'dog'>, AnimatedHardware>();
  private props: Map<LabPropId, AnimatedLabProp>;
  private roamingDog: RoamingDogHandle;
  private hatch: AnimatedHatch;

  private abyssScene = new THREE.Scene();
  private abyssCamera: THREE.PerspectiveCamera;
  private abyssFrames: THREE.LineSegments[] = [];
  private abyssGates: THREE.Mesh[] = [];

  private width = 640;
  private height = 400;

  constructor(canvas: HTMLCanvasElement, width: number, height: number) {
    this.width = Math.max(160, width);
    this.height = Math.max(160, height);

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(this.width, this.height, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.BasicShadowMap;
    this.renderer.setClearColor(0x000000, 1);

    const depthTexture = new THREE.DepthTexture(this.width, this.height);
    depthTexture.type = THREE.UnsignedIntType;
    this.rt = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      format: THREE.RGBAFormat,
      depthBuffer: true,
      depthTexture,
    });

    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 120);
    this.updateCameraFrustum();

    const ambient = new THREE.AmbientLight(0xffffff, 0.38);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.48);
    keyLight.position.set(10, 20, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 70;
    const sc = 19;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0015;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.44);
    rimLight.position.set(-12, 8, -9);
    this.scene.add(rimLight);

    // Rich Full-Bleed Architectural Slate & Gold-Inlaid Voxel Robotics Lab Floor
    this.buildVoxelLabFloor();
    this.scene.add(this.floorGroup);

    // Dynamic 3D A* hover navigation path + goal reticle
    this.pathLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x0000ff }),
    );
    this.pathLines.position.y = 0.028;
    this.pathLines.visible = false;
    this.floorGroup.add(this.pathLines);

    this.pathGoal = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.24, 4),
      new THREE.MeshBasicMaterial({ color: 0x0000ff, side: THREE.DoubleSide }),
    );
    this.pathGoal.rotation.x = -Math.PI / 2;
    this.pathGoal.position.y = 0.03;
    this.pathGoal.visible = false;
    this.floorGroup.add(this.pathGoal);

    // Build all 5 widely distributed core hardware stations
    const mats = createPaletteMaterials();
    const builders: Record<Exclude<HardwareId, 'dog'>, () => AnimatedHardware> = {
      sensor: () => createSensorRig(mats),
      gpu: () => createGpuNode(mats),
      arms: () => createDualArm(mats),
      vr: () => createVrRig(mats),
      flag: () => createWaypointFlag(mats),
    };
    for (const item of HARDWARE) {
      const rig = builders[item.id]();
      rig.root.position.set(item.grid.gx, 0, item.grid.gy);
      // Size the tall Humanoid cleanly at 1.02 so its full helmet-to-feet silhouette fits above #rotulo with zero clipping!
      rig.root.scale.setScalar(item.id === 'sensor' ? 1.02 : 1.16);
      this.hardware.set(item.id, rig);
      this.scene.add(rig.root);
    }

    // Build all 16 scattered interactive voxel lab props / Easter eggs
    this.props = createAllLabProps(mats);
    for (const def of LAB_PROPS) {
      const prop = this.props.get(def.id)!;
      prop.root.position.set(def.grid.gx, 0, def.grid.gy);
      prop.root.scale.setScalar(1.06);
      this.scene.add(prop.root);
    }

    // Build architectural Black & Gold arena perimeter (curbs, corner truss towers, outer cabinets & crates)
    this.buildLabPerimeter(mats);
    this.scene.add(this.perimeterGroup);

    // Build autonomous roaming Unitree Go2 companion
    this.roamingDog = createRoamingQuadruped(mats);
    this.roamingDog.root.scale.setScalar(1.08);
    this.scene.add(this.roamingDog.root);

    // Hidden Sim2Real floor hatch (closer to center-left!)
    this.hatch = createSimHatch(mats);
    this.hatch.root.position.set(HATCH.gx, 0, HATCH.gy);
    this.scene.add(this.hatch.root);

    this.postMat = new THREE.ShaderMaterial({
      vertexShader: POST_VERTEX,
      fragmentShader: POST_FRAGMENT,
      uniforms: {
        tDiffuse: { value: this.rt.texture },
        tDepth: { value: this.rt.depthTexture },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uPointer: { value: new THREE.Vector2(0.5, 0.5) },
        uFocus: { value: 0 },
        uAbyss: { value: 0 },
        uMobile: { value: 0 },
      },
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.postMat);
    this.postScene.add(quad);

    this.abyssCamera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.1, 60);
    this.buildAbyssCorridor();
  }

  private buildVoxelLabFloor(): void {
    // 64x64 procedural Minecraft-style warm slate & gold-inlaid laboratory slab texture (2x2 blocks)
    const size = 64;
    const half = 32;
    const data = new Uint8Array(size * size * 4);

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const i = (y * size + x) * 4;
        const bx = Math.floor(x / half);
        const by = Math.floor(y / half);
        const lx = x % half;
        const ly = y % half;

        const isSeam = lx === 0 || ly === 0;
        const isBevel = !isSeam && (lx === 1 || ly === 1);
        const isGoldCross =
          (x === 0 && (y <= 5 || y >= size - 5)) ||
          (y === 0 && (x <= 5 || x >= size - 5));
        const isGoldCornerTrim = (lx === 15 || lx === 16) && (ly === 15 || ly === 16) && bx === 0 && by === 0;

        // Subtle voxel stone block variation
        const hash = ((x * 73 + y * 139) ^ (x * 19)) & 31;
        let g = (bx + by) % 2 === 0 ? 124 : 96;
        if (hash === 0) g = 136;
        if (isBevel) g = 164;
        if (isSeam) g = 54;
        if (isGoldCross || isGoldCornerTrim) g = 248;

        data[i] = 0;
        data[i + 1] = g;
        data[i + 2] = 0;
        data[i + 3] = 255;
      }
    }

    const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(36, 36); // 72x72 world blocks -> spans 100% viewport even at max outer wing pan!
    tex.offset.set(0.25, 0.25);
    tex.needsUpdate = true;

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(72, 72),
      new THREE.MeshLambertMaterial({ map: tex }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    this.floorGroup.add(plane);

    // Inlaid brushed-gold laboratory testing-zone rings + subtle X/Z navigation runway dashes!
    // (Hex 0x98 / 0xa8 convert in linear space to ~0.31 / ~0.39, triggering warm inlaid gold in the shader!)
    const laneMat = new THREE.MeshBasicMaterial({ color: 0x000096, side: THREE.DoubleSide });
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x0000aa, side: THREE.DoubleSide });
    const bayMat = new THREE.MeshBasicMaterial({ color: 0x000090, side: THREE.DoubleSide });

    const innerRing = new THREE.Mesh(new THREE.RingGeometry(1.75, 1.82, 48), ringMat);
    innerRing.rotation.x = -Math.PI / 2;
    innerRing.position.y = 0.015;
    this.floorGroup.add(innerRing);

    const outerRing = new THREE.Mesh(new THREE.RingGeometry(6.25, 6.33, 72), laneMat);
    outerRing.rotation.x = -Math.PI / 2;
    outerRing.position.y = 0.014;
    this.floorGroup.add(outerRing);

    // Subtle gold dashed navigation runway markers radiating along X and Z lab axes
    const dashGeoX = new THREE.PlaneGeometry(0.42, 0.08);
    const dashGeoZ = new THREE.PlaneGeometry(0.08, 0.42);
    for (let k = -9; k <= 9; k++) {
      if (Math.abs(k) <= 1) continue;
      const dx = new THREE.Mesh(dashGeoX, laneMat);
      dx.rotation.x = -Math.PI / 2;
      dx.position.set(k, 0.016, 0);
      this.floorGroup.add(dx);

      const dz = new THREE.Mesh(dashGeoZ, laneMat);
      dz.rotation.x = -Math.PI / 2;
      dz.position.set(0, 0.016, k);
      this.floorGroup.add(dz);
    }

    // Clean inlaid gold floor bay squares under each of the 5 major hardware stations
    for (const h of HARDWARE) {
      const bay = new THREE.Mesh(new THREE.RingGeometry(0.56, 0.62, 4), bayMat);
      bay.rotation.x = -Math.PI / 2;
      bay.rotation.z = Math.PI / 4;
      bay.position.set(h.grid.gx, 0.017, h.grid.gy);
      this.floorGroup.add(bay);
    }
  }

  private buildLabPerimeter(m: ReturnType<typeof createPaletteMaterials>): void {
    const B = 7.4;

    // 1. 4 Corner Vicon Truss Pillars with glowing overhead calibration beacons
    for (const cx of [-B, B]) {
      for (const cz of [-B, B]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.62), m.mid);
        plinth.position.set(cx, 0.11, cz);
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.55, 0.32), m.primary);
        col.position.set(cx, 0.92, cz);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), m.light);
        cap.position.set(cx, 1.72, cz);
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.18), m.emissive);
        beacon.position.set(cx, 1.82, cz);
        this.perimeterGroup.add(plinth, col, cap, beacon);
      }
    }

    // 2. Low architectural arena safety curbs framing the 4 perimeter walls (leaving sleek axis gates)
    const curbSegments = [-4.6, 4.6];
    for (const seg of curbSegments) {
      for (const side of [-B, B]) {
        // North / South horizontal curbs
        const curbZ = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.18, 0.24), m.mid);
        curbZ.position.set(seg, 0.09, side);
        const trimZ = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.04, 0.26), m.light);
        trimZ.position.set(seg, 0.19, side);
        this.perimeterGroup.add(curbZ, trimZ);

        // East / West vertical curbs
        const curbX = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 4.4), m.mid);
        curbX.position.set(side, 0.09, seg);
        const trimX = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 4.4), m.light);
        trimX.position.set(side, 0.19, seg);
        this.perimeterGroup.add(curbX, trimX);
      }
    }

    // 3. Outer bay bollards with tiny glowing amber tops at cardinal entryways
    for (const [bx, bz] of [
      [-1.8, -B], [1.8, -B], [-1.8, B], [1.8, B],
      [-B, -1.8], [-B, 1.8], [B, -1.8], [B, 1.8],
    ]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.44, 0.22), m.primary);
      post.position.set(bx, 0.22, bz);
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.16), m.emissive);
      top.position.set(bx, 0.47, bz);
      this.perimeterGroup.add(post, top);
    }

    // 4. Atmospheric outer robotics lab equipment clusters (Pelican cases, battery lockers, auxiliary server bays)
    const addCrateStack = (x: number, z: number, tall: boolean) => {
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.42, 0.56), m.primary);
      c1.position.set(x, 0.21, z);
      const l1 = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.05, 0.58), m.light);
      l1.position.set(x, 0.43, z);
      this.perimeterGroup.add(c1, l1);
      if (tall) {
        const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.44), m.mid);
        c2.position.set(x - 0.06, 0.62, z);
        const latch = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.04), m.emissive);
        latch.position.set(x - 0.06, 0.68, z + 0.23);
        this.perimeterGroup.add(c2, latch);
      }
    };

    const addCabinet = (x: number, z: number, rotY = 0) => {
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.68, 1.02, 0.54), m.mid);
      body.position.y = 0.51;
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.05, 0.56), m.light);
      top.position.y = 1.04;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.78, 0.04), m.dark);
      panel.position.set(0, 0.50, 0.26);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.04, 0.03), m.emissive);
      led.position.set(0, 0.80, 0.28);
      g.add(body, top, panel, led);
      this.perimeterGroup.add(g);
    };

    const addCableTray = (x: number, z: number, w: number, d: number) => {
      const tray = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), m.dark);
      tray.position.set(x, 0.03, z);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.02, d * 0.32), m.primary);
      stripe.position.set(x, 0.065, z);
      this.perimeterGroup.add(tray, stripe);
    };

    // Populate all 4 outer flanks cleanly outside the patrol arena
    addCabinet(-6.6, -5.6, 0.35);
    addCabinet(-5.4, -6.5, 0.15);
    addCrateStack(-3.6, -6.6, true);

    addCrateStack(4.2, -6.5, true);
    addCabinet(5.8, -6.0, -0.3);
    addCrateStack(6.7, -1.2, false);

    addCabinet(-6.5, 5.2, 0.6);
    addCrateStack(-3.2, 6.5, true);
    addCrateStack(-1.4, 6.6, false);

    addCrateStack(3.4, 6.5, true);
    addCabinet(6.4, 2.2, -Math.PI / 2);
    addCrateStack(6.5, 5.6, false);

    // Subtle floor cable conduits bridging hardware clusters toward perimeter racks
    addCableTray(-5.4, -3.5, 0.24, 1.8);
    addCableTray(5.3, -4.4, 1.6, 0.24);
    addCableTray(-5.2, 5.2, 1.4, 0.24);
    addCableTray(3.0, 4.8, 1.6, 0.24);

    this.perimeterGroup.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
      }
    });
  }

  private buildAbyssCorridor(): void {
    const wireMat = new THREE.LineBasicMaterial({ color: 0xff0000 });
    const brightMat = new THREE.MeshBasicMaterial({ color: 0x0000ff, wireframe: true });

    const ribGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(5.6, 3.8, 0.08));
    for (let i = 0; i < 18; i++) {
      const rib = new THREE.LineSegments(ribGeo, wireMat);
      rib.position.z = -i * 2.4;
      this.abyssFrames.push(rib);
      this.abyssScene.add(rib);
    }

    const railPts: THREE.Vector3[] = [];
    for (const x of [-2.8, -1.2, 0, 1.2, 2.8]) {
      railPts.push(new THREE.Vector3(x, -1.9, 2), new THREE.Vector3(x, -1.9, -44));
    }
    this.abyssScene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(railPts), wireMat));

    const gateGeo = new THREE.OctahedronGeometry(0.42, 0);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Mesh(gateGeo, brightMat);
      g.position.set(Math.sin(i * 1.4) * 1.1, -0.3 + Math.cos(i) * 0.45, -4 - i * 6.5);
      this.abyssGates.push(g);
      this.abyssScene.add(g);
    }
  }

  private updateCameraFrustum(): void {
    const halfW = this.width / (TILE_W * Math.SQRT2);
    const halfH = this.height / (TILE_W * Math.SQRT2);
    this.camera.left = -halfW;
    this.camera.right = halfW;
    this.camera.top = halfH;
    this.camera.bottom = -halfH;
    this.camera.updateProjectionMatrix();
  }

  resize(width: number, height: number): void {
    this.width = Math.max(160, width);
    this.height = Math.max(160, height);
    this.renderer.setSize(this.width, this.height, false);
    this.rt.setSize(this.width, this.height);
    this.postMat.uniforms.uResolution.value.set(this.width, this.height);
    this.updateCameraFrustum();
    this.abyssCamera.aspect = this.width / this.height;
    this.abyssCamera.updateProjectionMatrix();
  }

  private syncIsoCamera(camX: number, camY: number): void {
    const scale = Math.SQRT2 / TILE_W;
    const target = new THREE.Vector3()
      .addScaledVector(ISO_R, camX * scale)
      .addScaledVector(ISO_U, -camY * scale);
    this.camera.position.copy(target).addScaledVector(ISO_F, 36);
    this.camera.up.copy(ISO_U);
    this.camera.lookAt(target);
  }

  renderLab(params: {
    camX: number;
    camY: number;
    pointer: Point;
    activeEntity: EntityId | null;
    hover: EntityId | LabPropId | 'hatch' | 'dog' | null;
    focus: number;
    path: GridPoint[];
    hatchOpen: number;
    time: number;
    poses: Map<EntityId, Pose>;
    propStates: Map<LabPropId, PropRenderState>;
    dog: RoamingDogState;
    mobile: boolean;
  }): void {
    this.syncIsoCamera(params.camX, params.camY);
    this.floorGroup.visible = params.focus < 0.96;

    if (params.path.length > 1 && !params.activeEntity && params.focus < 0.05) {
      const segPts: THREE.Vector3[] = [];
      for (let i = 1; i < params.path.length; i++) {
        const a = params.path[i - 1], b = params.path[i];
        const steps = 6;
        const shift = ((params.time * 0.003) % 1) / steps;
        for (let s = 0; s < steps; s += 2) {
          const t0 = clamp(s / steps + shift);
          const t1 = clamp((s + 1) / steps + shift);
          segPts.push(
            new THREE.Vector3(a.gx + (b.gx - a.gx) * t0, 0, a.gy + (b.gy - a.gy) * t0),
            new THREE.Vector3(a.gx + (b.gx - a.gx) * t1, 0, a.gy + (b.gy - a.gy) * t1),
          );
        }
      }
      this.pathLines.geometry.dispose();
      this.pathLines.geometry = new THREE.BufferGeometry().setFromPoints(segPts);
      this.pathLines.visible = true;
      const last = params.path[params.path.length - 1];
      this.pathGoal.position.set(last.gx, 0.03, last.gy);
      this.pathGoal.visible = true;
    } else {
      this.pathLines.visible = false;
      this.pathGoal.visible = false;
    }

    for (const item of HARDWARE) {
      const rig = this.hardware.get(item.id)!;
      const isActive = params.activeEntity === item.entity;
      const isHovered = params.hover === item.entity;
      rig.root.visible = !params.activeEntity || isActive || params.focus < 0.35;
      if (rig.root.visible) {
        const pose = params.poses.get(item.entity)!;
        rig.update(pose, isHovered);
      }
    }

    // Update all 16 scattered interactive voxel lab props + architectural perimeter
    this.perimeterGroup.visible = !params.activeEntity && params.focus < 0.35;
    for (const def of LAB_PROPS) {
      const prop = this.props.get(def.id)!;
      prop.root.visible = !params.activeEntity && params.focus < 0.35;
      if (prop.root.visible) {
        const st = params.propStates.get(def.id)!;
        prop.update({
          time: params.time,
          hovered: params.hover === def.id,
          activeFrac: st.activeFrac,
          clickCount: st.clickCount,
          toggled: st.toggled,
          stage: st.stage,
          progress: st.progress,
          dogX: params.dog.x,
          dogZ: params.dog.z,
          dogYaw: params.dog.yaw,
          dogBattery: params.dog.battery,
          dogCharging: params.dog.charging,
          gridX: def.grid.gx,
          gridZ: def.grid.gy,
        });
      }
    }

    this.roamingDog.root.visible = !params.activeEntity && params.focus < 0.35 && params.dog.diveProgress < 0.99;
    if (this.roamingDog.root.visible) {
      this.roamingDog.updateRoaming({
        ...params.dog,
        hovered: params.hover === 'dog',
        time: params.time,
      });
    }

    this.hatch.root.visible = !params.activeEntity && params.focus < 0.35;
    if (this.hatch.root.visible) {
      this.hatch.update(params.hatchOpen, params.hover === 'hatch', params.time);
    }

    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    this.postMat.uniforms.uAbyss.value = 0;
    this.postMat.uniforms.uFocus.value = params.focus;
    this.postMat.uniforms.uMobile.value = params.mobile ? 1 : 0;
    this.postMat.uniforms.uPointer.value.set(
      clamp(params.pointer.x / this.width),
      clamp(1 - params.pointer.y / this.height),
    );

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  renderAbyss(time: number, pointer: Point, progress: number): void {
    const t = time * 0.001;
    const nx = (pointer.x / Math.max(1, this.width) - 0.5) * 2;
    const ny = (pointer.y / Math.max(1, this.height) - 0.5) * 2;

    this.abyssCamera.position.set(nx * 0.55, -ny * 0.35, 1.5 - (1 - progress) * 4);
    this.abyssCamera.lookAt(nx * 0.25, -ny * 0.2, -16);

    const speed = t * 5.2;
    this.abyssFrames.forEach((rib, i) => {
      const z = -((i * 2.4 - speed) % (18 * 2.4));
      rib.position.z = z > 0 ? z - 18 * 2.4 : z;
    });

    this.abyssGates.forEach((g, i) => {
      g.rotation.y = t * 1.4 + i;
      g.rotation.x = t * 0.7;
      const z = -((i * 6.5 + 4 - speed) % 39);
      g.position.z = z > 0 ? z - 39 : z;
    });

    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(this.abyssScene, this.abyssCamera);

    this.postMat.uniforms.uAbyss.value = 1;
    this.postMat.uniforms.uFocus.value = 0;
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }

  dispose(): void {
    this.rt.dispose();
    this.postMat.dispose();
    this.renderer.dispose();
  }
}

export { CENTERS };
