// The 3D mixing tin, paint surface, pour stream and stirring paddle.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/RoomEnvironment.js';

export class TinScene {
  constructor(canvas, field) {
    this.field = field;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const scene = this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    this.camera.position.set(0, 5.6, 4.1);
    this.camera.lookAt(0, -0.15, 0);

    const key = new THREE.DirectionalLight(0xfff1dd, 1.6); key.position.set(2.5, 6, 3); key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024); Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); key.shadow.radius = 8;
    scene.add(key, new THREE.HemisphereLight(0xfff6ea, 0xb9a88f, 0.5));

    // table shadow catcher
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.ShadowMaterial({ opacity: 0.16 }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.62; ground.receiveShadow = true; scene.add(ground);

    // tin: brushed metal lathe with rolled rim
    const R = this.R = 1.35, H = 1.05, bottom = this.bottom = -0.6 + 0.06;
    const prof = [[0, -0.6], [R - 0.06, -0.6], [R, -0.56], [R, 0.4], [R + 0.05, 0.44], [R + 0.05, 0.49], [R - 0.01, 0.5], [R - 0.04, 0.46], [R - 0.04, -0.52], [R - 0.1, bottom], [0, bottom]].map(([x, y]) => new THREE.Vector2(x, y));
    const metal = new THREE.MeshStandardMaterial({ color: 0xd9d6d0, metalness: 1, roughness: 0.28, envMapIntensity: 1.1 });
    const tin = new THREE.Mesh(new THREE.LatheGeometry(prof, 128), metal);
    tin.castShadow = true; tin.receiveShadow = true; scene.add(tin);
    // subtle ridges on the outside
    for (const y of [-0.3, 0.05]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(R + 0.005, 0.018, 8, 128), metal);
      ring.rotation.x = Math.PI / 2; ring.position.y = y; scene.add(ring);
    }
    this.H = H; this.innerR = R - 0.04;

    // paint surface
    const N = field.N;
    this.colorTex = new THREE.DataTexture(field.rgba, N, N, THREE.RGBAFormat);
    this.colorTex.colorSpace = THREE.SRGBColorSpace; this.colorTex.magFilter = THREE.LinearFilter; this.colorTex.minFilter = THREE.LinearFilter; this.colorTex.needsUpdate = true;
    this.bumpTex = new THREE.DataTexture(field.bump, N, N, THREE.RGBAFormat);
    this.bumpTex.magFilter = THREE.LinearFilter; this.bumpTex.minFilter = THREE.LinearFilter; this.bumpTex.needsUpdate = true;
    this.paintMat = new THREE.MeshPhysicalMaterial({ color: 0xc8c8c8, map: this.colorTex, transparent: true, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, bumpMap: this.bumpTex, bumpScale: 2.2, envMapIntensity: 0.45, depthWrite: false });
    const disc = new THREE.CircleGeometry(this.innerR - 0.01, 128);
    disc.rotateX(-Math.PI / 2);
    // map disc uv so that texture x,y == field x,y
    const pos = disc.attributes.position, uv = disc.attributes.uv;
    for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) / (this.innerR - 0.01) + 1) / 2, (pos.getZ(i) / (this.innerR - 0.01) + 1) / 2);
    this.paint = new THREE.Mesh(disc, this.paintMat); this.paint.position.y = bottom + 0.004; this.paint.receiveShadow = true;
    this.paint.renderOrder = 2; scene.add(this.paint);
    this.colorTex.flipY = false; this.bumpTex.flipY = false;

    // pour stream
    this.streamMat = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.2, clearcoat: 1 });
    this.stream = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 20, 1, true), this.streamMat);
    this.stream.visible = false; scene.add(this.stream);
    this.blob = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), this.streamMat); this.blob.visible = false; scene.add(this.blob);

    // stirring paddle
    const wood = new THREE.MeshStandardMaterial({ color: 0xc89b62, roughness: 0.65 });
    const paddle = new THREE.Group();
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.2, 0.035), wood); blade.position.y = 0.2;
    const tip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.035, 20), wood); tip.rotation.x = Math.PI / 2; tip.position.y = -0.4;
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.6, 0.035), wood); handle.position.y = 1.5;
    paddle.add(blade, tip, handle); paddle.traverse(o => { if (o.isMesh) o.castShadow = true; });
    paddle.visible = false; this.paddle = paddle; scene.add(paddle);

    this.pourPoint = null; this.pourColor = new THREE.Color();
  }
  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    const narrow = w / h < 0.95;
    this.camera.fov = narrow ? 30 + (0.95 - w / h) * 26 : 30;
    this.camera.updateProjectionMatrix();
  }
  surfaceY() { return this.bottom + 0.004 + Math.min(0.75, this.field.total() * 0.022); }
  // dx,dy in disc coords
  setPour(active, dx = 0, dy = 0, hex = '#fff', rate = 1, t = 0) {
    if (!active) { this.stream.visible = this.blob.visible = false; return; }
    const sy = this.surfaceY();
    const x = dx * (this.innerR - 0.05), z = dy * (this.innerR - 0.05);
    const top = 3.6, len = top - sy;
    const w = 0.025 + Math.min(0.06, rate * 0.016);
    this.streamMat.color.set(hex);
    this.stream.visible = true;
    this.stream.scale.set(w + Math.sin(t * 40) * 0.003, len, w);
    this.stream.position.set(x, sy + len / 2, z);
    this.blob.visible = true; this.blob.scale.set(w * 2.2, w * 0.9, w * 2.2); this.blob.position.set(x, sy + 0.01, z);
  }
  setPaddle(on, angle = 0, s = 0) {
    this.paddle.visible = on;
    if (!on) return;
    const r = 0.55 * (this.innerR) * (0.6 + 0.4 * Math.sin(s * 9));
    this.paddle.position.set(Math.cos(angle) * r, this.surfaceY() + 0.35, Math.sin(angle) * r);
    this.paddle.rotation.set(0.25 * Math.sin(angle * 2), -angle - Math.PI / 2, 0.18);
  }
  render() {
    if (this.field.render()) { this.colorTex.needsUpdate = true; this.bumpTex.needsUpdate = true; }
    this.paint.position.y = this.surfaceY();
    this.paint.visible = this.field.total() > 0;
    this.renderer.render(this.scene, this.camera);
  }
}
