import * as THREE from 'three';
import type { EntityId, GridPoint, HardwareId, Point } from '../types/schema';
import type { Pose } from './entityActions';
import { CENTERS, clamp, HARDWARE, HATCH, TILE_W } from './constants';
import {
  createDualArm,
  createGpuNode,
  createPaletteMaterials,
  createQuadruped,
  createSensorRig,
  createSimHatch,
  createVrRig,
  createWaypointFlag,
  type AnimatedHardware,
  type AnimatedHatch,
} from './HardwareModels3D';

// Exact 2:1 isometric orthonormal basis matching isoMath.gridToScreen pixel-for-pixel:
// R = (1/sqrt2, 0, -1/sqrt2)
// U = (-1/(2*sqrt2), sqrt3/2, -1/(2*sqrt2))
// F = (sqrt3/(2*sqrt2), 1/2, sqrt3/(2*sqrt2))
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

  const vec3 OBSIDIAN   = vec3(0.0392, 0.0392, 0.0471); // #0a0a0c
  const vec3 FLOOR_GOLD = vec3(0.6600, 0.5150, 0.2200); // calm antique floor gold
  const vec3 MID_GOLD   = vec3(0.6600, 0.5150, 0.2250); // sculpted shadow gold
  const vec3 GOLD       = vec3(0.9020, 0.7608, 0.4078); // #e6c268
  const vec3 BRIGHT     = vec3(0.9804, 0.8824, 0.6118); // #fae19c

  float bayer4(vec2 p) {
    int x = int(mod(floor(p.x), 4.0));
    int y = int(mod(floor(p.y), 4.0));
    int idx = y * 4 + x;
    if (idx == 0)  return 0.0 / 16.0;
    if (idx == 1)  return 8.0 / 16.0;
    if (idx == 2)  return 2.0 / 16.0;
    if (idx == 3)  return 10.0 / 16.0;
    if (idx == 4)  return 12.0 / 16.0;
    if (idx == 5)  return 4.0 / 16.0;
    if (idx == 6)  return 14.0 / 16.0;
    if (idx == 7)  return 6.0 / 16.0;
    if (idx == 8)  return 3.0 / 16.0;
    if (idx == 9)  return 11.0 / 16.0;
    if (idx == 10) return 1.0 / 16.0;
    if (idx == 11) return 9.0 / 16.0;
    if (idx == 12) return 15.0 / 16.0;
    if (idx == 13) return 7.0 / 16.0;
    if (idx == 14) return 13.0 / 16.0;
    return 5.0 / 16.0;
  }

  void main() {
    vec2 px = 1.0 / uResolution;
    vec4 c = texture2D(tDiffuse, vUv);
    float d = texture2D(tDepth, vUv).r;
    float b = bayer4(gl_FragCoord.xy);

    // Abyss 3D wireframe mode
    if (uAbyss > 0.5) {
      float lum = max(c.r, c.b);
      vec2 delta = (vUv - vec2(0.5)) * vec2(1.15, 1.0);
      float vig = clamp(1.0 - smoothstep(0.32, 0.85, length(delta)), 0.0, 1.0);
      float val = lum * vig;
      if (val > 0.72) {
        gl_FragColor = vec4(BRIGHT, 1.0);
      } else if (val > b * 0.75 + 0.04) {
        gl_FragColor = vec4(GOLD, 1.0);
      } else {
        gl_FragColor = vec4(OBSIDIAN, 1.0);
      }
      return;
    }

    // Neighbor sampling for razor-sharp 1px sculptural outlines & hover rims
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

    // 1. Bright champagne 1px rim outside hovered hardware silhouette
    if (outsideNeighborHovered && !isEmissive) {
      gl_FragColor = vec4(BRIGHT, 1.0);
      return;
    }

    // 2. Pure bright emissive accents (LEDs, lenses, LiDAR ring, A* path)
    if (isEmissive) {
      gl_FragColor = vec4(BRIGHT, 1.0);
      return;
    }

    // 3. Translucent Bayer-dithered holo beams (LiDAR wedge, VR cone)
    if (isHolo) {
      gl_FragColor = vec4(b < 0.38 ? BRIGHT : OBSIDIAN, 1.0);
      return;
    }

    // 4. Sculptural 3D Hardware shaded into crisp 4-tone Black & Gold Bayer dithering
    if (isHW) {
      if (outerSilhouette && !isHovered) {
        gl_FragColor = vec4(OBSIDIAN, 1.0);
        return;
      }
      if (internalCrease) {
        gl_FragColor = vec4(OBSIDIAN, 1.0);
        return;
      }
      float lum = clamp(pow(c.r, 0.82) * 1.12, 0.0, 1.0);
      if (isHovered) lum = clamp(lum + 0.14, 0.0, 1.0);

      vec3 col;
      if (lum < 0.36) {
        float t = lum / 0.36;
        col = t > b ? MID_GOLD : OBSIDIAN;
      } else if (lum < 0.78) {
        float t = (lum - 0.36) / 0.42;
        col = t > b ? GOLD : MID_GOLD;
      } else {
        float t = (lum - 0.78) / 0.22;
        col = t > b ? BRIGHT : GOLD;
      }
      gl_FragColor = vec4(col, 1.0);
      return;
    }

    // 5. Calm, atmospheric monumental checkerboard floor with pure velvet-obsidian dark tiles & radial Bayer vignette
    if (c.g > 0.005) {
      vec2 spotCenter = mix(vec2(0.5, 0.49), uPointer, 0.16);
      vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);
      float dist = length((vUv - spotCenter) * aspect);
      float maxR = uMobile > 0.5 ? 0.58 : 0.78;
      float vignette = 1.0 - smoothstep(maxR * 0.38, maxR, dist);
      float focusMask = 1.0 - uFocus;
      float floorDensity = clamp(c.g * 0.72, 0.0, 0.48) * vignette * focusMask;
      vec3 col = floorDensity > b ? FLOOR_GOLD : OBSIDIAN;
      gl_FragColor = vec4(col, 1.0);
      return;
    }

    gl_FragColor = vec4(OBSIDIAN, 1.0);
  }
`;

export class Scene3DRenderer {
  private renderer: THREE.WebGLRenderer;
  private rt: THREE.WebGLRenderTarget;
  private scene = new THREE.Scene();
  private camera: THREE.OrthographicCamera;
  private postScene = new THREE.Scene();
  private postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private postMat: THREE.ShaderMaterial;

  private floorGroup = new THREE.Group();
  private bayLines: THREE.LineLoop;
  private pathLines: THREE.LineSegments;
  private pathGoal: THREE.Mesh;

  private hardware = new Map<HardwareId, AnimatedHardware>();
  private hatch: AnimatedHatch;

  // 3D Sim2Real Abyss corridor scene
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

    // Three-point architectural lighting (generous fill so isolated robots stay rich & sculptural on black)
    const ambient = new THREE.AmbientLight(0xffffff, 0.48);
    this.scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.50);
    keyLight.position.set(10, 18, 6);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 45;
    const sc = 9;
    keyLight.shadow.camera.left = -sc;
    keyLight.shadow.camera.right = sc;
    keyLight.shadow.camera.top = sc;
    keyLight.shadow.camera.bottom = -sc;
    keyLight.shadow.bias = -0.0015;
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xffffff, 0.62);
    rimLight.position.set(-10, 10, -8);
    this.scene.add(rimLight);

    // Monumental 36x36 edge-to-edge checkerboard floor (green-channel coded, receives crisp cast shadows)
    this.buildFloor();
    this.scene.add(this.floorGroup);

    // Projects 2-tile bay perimeter outline on the floor
    this.bayLines = this.buildProjectsBayOutline();
    this.floorGroup.add(this.bayLines);

    // Dynamic 3D A* hover navigation path + goal reticle on the floor
    this.pathLines = new THREE.LineSegments(
      new THREE.BufferGeometry(),
      new THREE.LineBasicMaterial({ color: 0x0000ff }),
    );
    this.pathLines.position.y = 0.025;
    this.pathLines.visible = false;
    this.floorGroup.add(this.pathLines);

    this.pathGoal = new THREE.Mesh(
      new THREE.RingGeometry(0.18, 0.24, 4),
      new THREE.MeshBasicMaterial({ color: 0x0000ff, side: THREE.DoubleSide }),
    );
    this.pathGoal.rotation.x = -Math.PI / 2;
    this.pathGoal.position.y = 0.028;
    this.pathGoal.visible = false;
    this.floorGroup.add(this.pathGoal);

    // Build all 6 real Embodied AI research hardware 3D sculptures
    const mats = createPaletteMaterials();
    const builders: Record<HardwareId, () => AnimatedHardware> = {
      sensor: () => createSensorRig(mats),
      gpu: () => createGpuNode(mats),
      dog: () => createQuadruped(mats),
      arms: () => createDualArm(mats),
      vr: () => createVrRig(mats),
      flag: () => createWaypointFlag(mats),
    };
    for (const item of HARDWARE) {
      const rig = builders[item.id]();
      rig.root.position.set(item.grid.gx, 0, item.grid.gy);
      this.hardware.set(item.id, rig);
      this.scene.add(rig.root);
    }

    // Hidden Sim2Real floor hatch
    this.hatch = createSimHatch(mats);
    this.hatch.root.position.set(HATCH.gx, 0, HATCH.gy);
    this.scene.add(this.hatch.root);

    // Fullscreen post-process quad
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

    // Build 3D wireframe Sim2Real Abyss tunnel
    this.abyssCamera = new THREE.PerspectiveCamera(62, this.width / this.height, 0.1, 60);
    this.buildAbyssCorridor();
  }

  private buildFloor(): void {
    // 2x2 crisp tile checkerboard DataTexture in Green channel (light tile = 136, dark tile = 0 pure obsidian!)
    const texData = new Uint8Array([
      0, 136, 0, 255,   0, 0, 0, 255,
      0, 0, 0, 255,     0, 136, 0, 255,
    ]);
    const tex = new THREE.DataTexture(texData, 2, 2, THREE.RGBAFormat);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(18, 18); // 36x36 tiles across 36x36 world plane
    tex.offset.set(0.25, 0.25); // Center each tile exactly on integer (gx, gy)!
    tex.needsUpdate = true;

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(36, 36),
      new THREE.MeshLambertMaterial({ map: tex }),
    );
    plane.rotation.x = -Math.PI / 2;
    plane.receiveShadow = true;
    this.floorGroup.add(plane);

    // Subtle origin calibration cross at (0, 0)
    const crossGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.22, 0.02, 0), new THREE.Vector3(0.22, 0.02, 0),
      new THREE.Vector3(0, 0.02, -0.22), new THREE.Vector3(0, 0.02, 0.22),
    ]);
    const cross = new THREE.LineSegments(crossGeo, new THREE.LineBasicMaterial({ color: 0x0000aa }));
    this.floorGroup.add(cross);
  }

  private buildProjectsBayOutline(): THREE.LineLoop {
    // Clean 2-tile rectangular perimeter tightly framing Unitree Go2 (1,-2) & ALOHA Dual-Arm (2,-3)
    const corners = [
      new THREE.Vector3(0.46, 0.022, -1.46),
      new THREE.Vector3(1.54, 0.022, -1.46),
      new THREE.Vector3(2.54, 0.022, -2.46),
      new THREE.Vector3(2.54, 0.022, -3.54),
      new THREE.Vector3(1.46, 0.022, -3.54),
      new THREE.Vector3(0.46, 0.022, -2.54),
    ];
    const geo = new THREE.BufferGeometry().setFromPoints(corners);
    return new THREE.LineLoop(geo, new THREE.LineBasicMaterial({ color: 0x000050 }));
  }

  private buildAbyssCorridor(): void {
    const wireMat = new THREE.LineBasicMaterial({ color: 0xff0000 });
    const brightMat = new THREE.MeshBasicMaterial({ color: 0x0000ff, wireframe: true });

    // 18 recurring architectural corridor ribs receding into the abyss
    const ribGeo = new THREE.EdgesGeometry(new THREE.BoxGeometry(5.6, 3.8, 0.08));
    for (let i = 0; i < 18; i++) {
      const rib = new THREE.LineSegments(ribGeo, wireMat);
      rib.position.z = -i * 2.4;
      this.abyssFrames.push(rib);
      this.abyssScene.add(rib);
    }

    // Floor navigation rails
    const railPts: THREE.Vector3[] = [];
    for (const x of [-2.8, -1.2, 0, 1.2, 2.8]) {
      railPts.push(new THREE.Vector3(x, -1.9, 2), new THREE.Vector3(x, -1.9, -44));
    }
    this.abyssScene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(railPts), wireMat));

    // Floating wireframe octahedral VLA / Navigation waypoints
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
    hover: EntityId | 'hatch' | null;
    focus: number;
    path: GridPoint[];
    hatchOpen: number;
    time: number;
    poses: Map<EntityId, Pose>;
    mobile: boolean;
  }): void {
    this.syncIsoCamera(params.camX, params.camY);

    // Update Projects bay outline visibility & highlight
    const bayMat = this.bayLines.material as THREE.LineBasicMaterial;
    bayMat.color.setHex(params.hover === 'projects' || params.activeEntity === 'projects' ? 0x0000ff : 0x000055);
    this.floorGroup.visible = params.focus < 0.96;

    // Update 3D A* hover navigation path on the floor
    if (params.path.length > 1 && !params.activeEntity && params.focus < 0.05) {
      const segPts: THREE.Vector3[] = [];
      for (let i = 1; i < params.path.length; i++) {
        const a = params.path[i - 1], b = params.path[i];
        // Subdivide into dashed ticks with subtle marching animation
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
      this.pathGoal.position.set(last.gx, 0.028, last.gy);
      this.pathGoal.visible = true;
    } else {
      this.pathLines.visible = false;
      this.pathGoal.visible = false;
    }

    // Update all 6 hardware sculptures & isolate active unit cleanly when focused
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

    // Update hidden hatch
    this.hatch.root.visible = !params.activeEntity && params.focus < 0.35;
    if (this.hatch.root.visible) {
      this.hatch.update(params.hatchOpen, params.hover === 'hatch', params.time);
    }

    // Pass 1: Render 3D scene to half-res RenderTarget
    this.renderer.setRenderTarget(this.rt);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);

    // Pass 2: Black & Gold Bayer dithering + crisp silhouette post-process onto canvas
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
