import { RotateCcw, Sparkles, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { playMagicSfx } from '../lib/magicAudio';

export type ArtifactId = 'snitch' | 'wand' | 'hourglass' | 'lantern' | 'potion';

interface ArtifactSpec {
  id: ArtifactId;
  emoji: string;
  title: string;
  subtitle: string;
  spell: string;
  botIdea: string;
}

const ARTIFACTS: ArtifactSpec[] = [
  {
    id: 'snitch',
    emoji: '🪽',
    title: 'Oltin Snitch',
    subtitle: 'Tezkor qanotli oltin shar — barcha buyurtmalarni birinchi bo‘lib tuting.',
    spell: 'Wingardium Leviosa!',
    botIdea: 'Tezkor xabarnoma va VIP konkurs botlari ramzi',
  },
  {
    id: 'wand',
    emoji: '🪄',
    title: 'Sehrli Tayoqcha',
    subtitle: 'O‘yma yog‘och tayoqcha va porlovchi Lumos uchi.',
    spell: 'Lumos Maxima!',
    botIdea: 'AI avto-javob va aqlli avtomatlashtirish ramzi',
  },
  {
    id: 'hourglass',
    emoji: '⏳',
    title: 'Vaqt Qumsoati',
    subtitle: 'Aylanuvchi oltin halqali billur qumsoat va yaltiroq oltin qum zarrachalari.',
    spell: 'Tempus Revelio!',
    botIdea: 'Jonli soat, 24/7 avto-javob va taymerli aksiyalar ramzi',
  },
  {
    id: 'lantern',
    emoji: '🏮',
    title: 'Sehrli Fonus',
    subtitle: 'Hovli yo‘lini yorituvchi klassik jez fonus va miltillovchi iliq alanga.',
    spell: 'Incendio Solem!',
    botIdea: 'Yangi mijozlarni kutib oluvchi salomlashish va qo‘llab-quvvatlash botlari ramzi',
  },
  {
    id: 'potion',
    emoji: '🧪',
    title: 'Sehrli Damlima',
    subtitle: 'Billur kolba, yaltiroq suyuqlik va ko‘tariluvchi oltin pufakchalar.',
    spell: 'Felix Felicis!',
    botIdea: 'Konversiyani oshiruvchi promokod va aksiyalar ramzi',
  },
];

const HOUSE_COLORS: Record<string, { primary: number; secondary: number; glow: number }> = {
  gryffindor: { primary: 0xd4af37, secondary: 0x9b1b30, glow: 0xffd27d },
  slytherin: { primary: 0x34d399, secondary: 0xc0c8d0, glow: 0x6ee7b7 },
  ravenclaw: { primary: 0x60a5fa, secondary: 0xc89a56, glow: 0x93c5fd },
  hufflepuff: { primary: 0xfbbf24, secondary: 0x78551f, glow: 0xfde68a },
};

function detectSoftwareGl(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function buildSnitchGroup(goldMat: THREE.MeshStandardMaterial, silverMat: THREE.MeshStandardMaterial) {
  const group = new THREE.Group();

  // Primary golden orb
  const orbGeo = new THREE.SphereGeometry(0.62, 36, 36);
  const orb = new THREE.Mesh(orbGeo, goldMat);
  orb.castShadow = true;
  group.add(orb);

  // Decorative recessed-look seam rings
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x6e4e10,
    metalness: 0.9,
    roughness: 0.45,
  });
  for (let i = 0; i < 3; i++) {
    const ringGeo = new THREE.TorusGeometry(0.622, 0.018, 12, 48);
    const ring = new THREE.Mesh(ringGeo, seamMat);
    ring.rotation.x = i === 0 ? Math.PI / 2 : Math.PI / 4;
    ring.rotation.y = i === 2 ? Math.PI / 2 : i * 0.6;
    group.add(ring);
  }

  // Wing shoulder mounts
  const mountGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.18, 16);
  const leftMount = new THREE.Mesh(mountGeo, goldMat);
  leftMount.position.set(-0.62, 0.12, 0);
  leftMount.rotation.z = Math.PI / 2;
  group.add(leftMount);
  const rightMount = leftMount.clone();
  rightMount.position.x = 0.62;
  group.add(rightMount);

  // Articulated feathered wings
  const buildWing = (dir: 1 | -1) => {
    const wing = new THREE.Group();
    wing.position.set(dir * 0.66, 0.12, 0);

    // Main curved wing spine
    const spineShape = new THREE.Shape();
    spineShape.moveTo(0, 0);
    spineShape.quadraticCurveTo(dir * 0.75, 0.52, dir * 1.95, 0.65);
    spineShape.quadraticCurveTo(dir * 1.15, 0.18, dir * 0.1, -0.14);
    spineShape.closePath();

    const spineGeo = new THREE.ExtrudeGeometry(spineShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.01,
      bevelSegments: 2,
    });
    const spine = new THREE.Mesh(spineGeo, silverMat);
    spine.position.z = -0.02;
    wing.add(spine);

    // Layered filigree feather blades
    const feathers = [
      { len: 1.65, w: 0.16, y: 0.25, rot: 0.22 },
      { len: 1.4, w: 0.15, y: 0.08, rot: 0.05 },
      { len: 1.12, w: 0.14, y: -0.06, rot: -0.12 },
      { len: 0.85, w: 0.12, y: -0.16, rot: -0.28 },
    ];
    for (const f of feathers) {
      const fShape = new THREE.Shape();
      fShape.moveTo(0, 0);
      fShape.quadraticCurveTo(dir * f.len * 0.6, f.w, dir * f.len, f.w * 0.15);
      fShape.quadraticCurveTo(dir * f.len * 0.65, -f.w * 0.65, 0, -f.w * 0.45);
      const fGeo = new THREE.ExtrudeGeometry(fShape, {
        depth: 0.024,
        bevelEnabled: true,
        bevelThickness: 0.006,
        bevelSize: 0.006,
        bevelSegments: 1,
      });
      const fMesh = new THREE.Mesh(fGeo, silverMat);
      fMesh.position.set(dir * 0.1, f.y, -0.012);
      fMesh.rotation.z = dir * f.rot;
      wing.add(fMesh);
    }

    return wing;
  };

  const leftWing = buildWing(-1);
  const rightWing = buildWing(1);
  group.add(leftWing, rightWing);

  group.userData = { leftWing, rightWing };
  return group;
}

function buildWandGroup(goldMat: THREE.MeshStandardMaterial, glowColor: number) {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.68,
    metalness: 0.08,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x221209,
    roughness: 0.78,
    metalness: 0.05,
  });

  // Tapered shaft via LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.005, -1.65),
    new THREE.Vector2(0.11, -1.55),
    new THREE.Vector2(0.09, -1.0),
    new THREE.Vector2(0.075, -0.3),
    new THREE.Vector2(0.058, 0.55),
    new THREE.Vector2(0.04, 1.35),
    new THREE.Vector2(0.02, 1.72),
    new THREE.Vector2(0.003, 1.78),
  ];
  const shaftGeo = new THREE.LatheGeometry(pts, 28);
  const shaft = new THREE.Mesh(shaftGeo, woodMat);
  shaft.castShadow = true;
  group.add(shaft);

  // Carved elder-style spherical nodes along grip
  const nodePositions = [-1.25, -0.92, -0.58, -0.25, 0.15];
  nodePositions.forEach((y, i) => {
    const r = 0.115 - i * 0.01;
    const node = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 18), i % 2 === 0 ? darkWoodMat : woodMat);
    node.position.y = y;
    node.scale.set(1, 0.72, 1);
    group.add(node);
  });

  // Brass ferrule collars
  const collarGeo = new THREE.TorusGeometry(0.09, 0.022, 14, 32);
  const c1 = new THREE.Mesh(collarGeo, goldMat);
  c1.rotation.x = Math.PI / 2;
  c1.position.y = -0.76;
  const c2 = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.016, 12, 32), goldMat);
  c2.rotation.x = Math.PI / 2;
  c2.position.y = 0.36;
  group.add(c1, c2);

  // Crystal pommel
  const pommel = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: glowColor,
      emissive: glowColor,
      emissiveIntensity: 0.75,
      roughness: 0.18,
      metalness: 0.3,
    }),
  );
  pommel.position.y = -1.7;
  group.add(pommel);

  // Lumos glowing tip orb
  const tipMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.085, 20, 20), tipMat);
  tip.position.y = 1.82;
  group.add(tip);

  const haloMat = new THREE.MeshBasicMaterial({
    color: glowColor,
    transparent: true,
    opacity: 0.35,
  });
  const halo = new THREE.Mesh(new THREE.SphereGeometry(0.22, 20, 20), haloMat);
  halo.position.y = 1.82;
  group.add(halo);

  // Levitating rune ring around middle
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.014, 12, 56), goldMat);
  runeRing.rotation.x = Math.PI / 2.2;
  runeRing.position.y = 0.25;
  group.add(runeRing);

  group.rotation.z = -0.45;
  group.userData = { runeRing, halo };
  return group;
}

function buildHourglassGroup(
  goldMat: THREE.MeshStandardMaterial,
  glowColor: number,
  isSoftwareGl: boolean,
) {
  const group = new THREE.Group();

  // Outer & inner Time-Turner brass gyroscope rings
  const outerRing = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.06, 20, 72), goldMat);
  const innerRing = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.045, 18, 64), goldMat);
  group.add(outerRing, innerRing);

  // Decorative pin rivets linking outer and inner rings
  const pinGeo = new THREE.CylinderGeometry(0.032, 0.032, 0.34, 12);
  const leftPin = new THREE.Mesh(pinGeo, goldMat);
  leftPin.rotation.z = Math.PI / 2;
  leftPin.position.x = -1.27;
  const rightPin = leftPin.clone();
  rightPin.position.x = 1.27;
  outerRing.add(leftPin, rightPin);

  // Top & bottom ornate caps around the glass hourglass
  const capMat = new THREE.MeshStandardMaterial({
    color: 0xb88d2c,
    metalness: 0.9,
    roughness: 0.25,
  });
  const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.42, 0.14, 32), capMat);
  topCap.position.y = 0.86;
  const botCap = topCap.clone();
  botCap.position.y = -0.86;
  innerRing.add(topCap, botCap);

  // Twin vertical brass rods supporting the glass
  const rodGeo = new THREE.CylinderGeometry(0.024, 0.024, 1.72, 12);
  const rodL = new THREE.Mesh(rodGeo, goldMat);
  rodL.position.x = -0.44;
  const rodR = rodL.clone();
  rodR.position.x = 0.44;
  innerRing.add(rodL, rodR);

  // Hourglass crystal glass silhouette via LatheGeometry
  const pts: THREE.Vector2[] = [
    new THREE.Vector2(0.01, -0.78),
    new THREE.Vector2(0.36, -0.76),
    new THREE.Vector2(0.39, -0.46),
    new THREE.Vector2(0.24, -0.18),
    new THREE.Vector2(0.06, 0),
    new THREE.Vector2(0.24, 0.18),
    new THREE.Vector2(0.39, 0.46),
    new THREE.Vector2(0.36, 0.76),
    new THREE.Vector2(0.01, 0.78),
  ];
  const glassGeo = new THREE.LatheGeometry(pts, 32);
  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xf4f8ff,
        transparent: true,
        opacity: 0.34,
        roughness: 0.1,
        metalness: 0.18,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.06,
        metalness: 0.0,
        transmission: 0.86,
        thickness: 0.35,
        ior: 1.46,
        transparent: true,
        opacity: 0.62,
      });
  const glass = new THREE.Mesh(glassGeo, glassMat);
  innerRing.add(glass);

  // Glowing golden sand mounds in upper & lower bulbs
  const sandMat = new THREE.MeshStandardMaterial({
    color: glowColor,
    emissive: glowColor,
    emissiveIntensity: 0.75,
    roughness: 0.45,
    metalness: 0.35,
  });
  const topSand = new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 20), sandMat);
  topSand.scale.set(1, 0.75, 1);
  topSand.position.y = 0.42;
  const botSand = new THREE.Mesh(new THREE.SphereGeometry(0.31, 20, 20), sandMat);
  botSand.scale.set(1, 0.65, 1);
  botSand.position.y = -0.58;
  innerRing.add(topSand, botSand);

  // Falling glowing sand stream grains
  const grains: THREE.Mesh[] = [];
  const grainMat = new THREE.MeshBasicMaterial({ color: 0xfff5c0 });
  for (let i = 0; i < 6; i++) {
    const g = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 10), grainMat);
    g.position.set(0, 0.25 - i * 0.12, 0);
    g.userData = { speed: 0.75 + i * 0.08 };
    grains.push(g);
    innerRing.add(g);
  }

  group.userData = { outerRing, innerRing, grains };
  return group;
}

function buildLanternGroup(
  goldMat: THREE.MeshStandardMaterial,
  glowColor: number,
  isSoftwareGl: boolean,
) {
  const group = new THREE.Group();

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e1b29,
    metalness: 0.72,
    roughness: 0.38,
  });

  // Heavy base plinth
  const baseBottom = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.88, 0.18, 8), ironMat);
  baseBottom.position.y = -0.96;
  const baseRim = new THREE.Mesh(new THREE.TorusGeometry(0.76, 0.045, 12, 32), goldMat);
  baseRim.rotation.x = Math.PI / 2;
  baseRim.position.y = -0.84;
  group.add(baseBottom, baseRim);

  // Warm cylindrical glass chamber
  const glassGeo = new THREE.CylinderGeometry(0.56, 0.56, 1.38, 28, 1, true);
  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.25,
        roughness: 0.1,
        metalness: 0.15,
        side: THREE.DoubleSide,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xfff9e6,
        transparent: true,
        opacity: 0.48,
        roughness: 0.08,
        metalness: 0.0,
        transmission: 0.8,
        thickness: 0.2,
        side: THREE.DoubleSide,
      });
  const chamber = new THREE.Mesh(glassGeo, glassMat);
  chamber.position.y = -0.14;
  group.add(chamber);

  // 4 ornate corner pillars framing the glass
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + Math.PI / 4;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 1.5, 12), goldMat);
    pillar.position.set(Math.cos(angle) * 0.65, -0.14, Math.sin(angle) * 0.65);
    group.add(pillar);
  }

  // Wax candle & flickering golden flame core inside
  const candle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.15, 0.48, 20),
    new THREE.MeshStandardMaterial({ color: 0xf7eed4, roughness: 0.85, metalness: 0.0 }),
  );
  candle.position.y = -0.58;
  group.add(candle);

  const flameMat = new THREE.MeshBasicMaterial({ color: 0xfff7d1 });
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.12, 18, 18), flameMat);
  flame.scale.set(0.75, 1.65, 0.75);
  flame.position.y = -0.18;
  group.add(flame);

  const flameHalo = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 18, 18),
    new THREE.MeshBasicMaterial({ color: glowColor, transparent: true, opacity: 0.34 }),
  );
  flameHalo.position.y = -0.16;
  group.add(flameHalo);

  // Ornate domed brass roof
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.055, 14, 32), goldMat);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.58;
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.64, 28, 18, 0, Math.PI * 2, 0, Math.PI / 2),
    ironMat,
  );
  dome.position.y = 0.58;
  const finial = new THREE.Mesh(new THREE.SphereGeometry(0.11, 18, 18), goldMat);
  finial.position.y = 1.28;
  group.add(topRim, dome, finial);

  // Top hanging ring
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.036, 14, 32), goldMat);
  handle.position.y = 1.54;
  group.add(handle);

  // Gentle orbiting golden light ring
  const runeRing = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.015, 10, 64), goldMat);
  runeRing.rotation.x = Math.PI / 2;
  runeRing.position.y = -0.14;
  group.add(runeRing);

  group.userData = { flame, flameHalo, runeRing };
  return group;
}

function buildPotionGroup(goldMat: THREE.MeshStandardMaterial, accentColor: number, isSoftwareGl: boolean) {
  const group = new THREE.Group();

  // Glass flask silhouette via LatheGeometry
  const pts = [
    new THREE.Vector2(0.005, -0.95),
    new THREE.Vector2(0.45, -0.92),
    new THREE.Vector2(0.76, -0.62),
    new THREE.Vector2(0.84, -0.25),
    new THREE.Vector2(0.68, 0.16),
    new THREE.Vector2(0.24, 0.56),
    new THREE.Vector2(0.22, 1.05),
    new THREE.Vector2(0.32, 1.18),
    new THREE.Vector2(0.24, 1.24),
  ];
  const flaskGeo = new THREE.LatheGeometry(pts, 36);
  const glassMat = isSoftwareGl
    ? new THREE.MeshStandardMaterial({
        color: 0xeef6ff,
        transparent: true,
        opacity: 0.32,
        roughness: 0.1,
        metalness: 0.2,
      })
    : new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.08,
        metalness: 0.0,
        transmission: 0.88,
        thickness: 0.45,
        ior: 1.48,
        transparent: true,
        opacity: 0.6,
      });
  const flask = new THREE.Mesh(flaskGeo, glassMat);
  group.add(flask);

  // Glowing magical elixir liquid core
  const liquidMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.85,
    roughness: 0.18,
    metalness: 0.25,
  });
  const liquid = new THREE.Mesh(new THREE.SphereGeometry(0.64, 28, 28), liquidMat);
  liquid.position.y = -0.32;
  liquid.scale.set(1, 0.84, 1);
  group.add(liquid);

  // Rising glowing bubbles inside flask
  const bubbles: THREE.Mesh[] = [];
  const bubbleMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc, transparent: true, opacity: 0.85 });
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.05 + (i % 3) * 0.025, 12, 12), bubbleMat);
    b.position.set((Math.random() - 0.5) * 0.45, -0.5 + i * 0.18, (Math.random() - 0.5) * 0.45);
    b.userData = { speed: 0.35 + Math.random() * 0.45, baseX: b.position.x, phase: i * 1.1 };
    bubbles.push(b);
    group.add(b);
  }

  // Brass neck collar & emblem chain
  const neckCollar = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.04, 14, 32), goldMat);
  neckCollar.rotation.x = Math.PI / 2;
  neckCollar.position.y = 0.66;
  group.add(neckCollar);

  // Cork stopper
  const corkMat = new THREE.MeshStandardMaterial({
    color: 0x8b5a2b,
    roughness: 0.9,
    metalness: 0.0,
  });
  const cork = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.34, 20), corkMat);
  cork.position.y = 1.28;
  group.add(cork);

  // Decorative brass stopper cap ring
  const cap = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.028, 10, 28), goldMat);
  cap.rotation.x = Math.PI / 2;
  cap.position.y = 1.14;
  group.add(cap);

  // Base pedestal disc so potion sits anchored nicely
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x161224,
    roughness: 0.42,
    metalness: 0.55,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.98, 0.16, 36), baseMat);
  base.position.y = -1.04;
  const baseTrim = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.025, 12, 48), goldMat);
  baseTrim.rotation.x = Math.PI / 2;
  baseTrim.position.y = -0.96;
  group.add(base, baseTrim);

  group.userData = { bubbles, liquid };
  return group;
}

export function MagicArtifacts3D({
  houseId,
  onTryIdeas,
}: {
  houseId: string;
  onTryIdeas?: (artifact: ArtifactId) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [activeArtifact, setActiveArtifact] = useState<ArtifactId>('snitch');
  const [spellCount, setSpellCount] = useState(0);
  const [webglError, setWebglError] = useState(false);

  const spellBoostRef = useRef(0);
  const resetCamRef = useRef<(() => void) | null>(null);

  const spec = ARTIFACTS.find((a) => a.id === activeArtifact) || ARTIFACTS[0];

  useEffect(() => {
    const host = containerRef.current;
    if (!host) return;

    const isSoftwareGl = detectSoftwareGl();
    const palette = HOUSE_COLORS[houseId] || HOUSE_COLORS.gryffindor;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglError(true);
      return;
    }

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    const width = Math.max(240, host.clientWidth || 360);
    const height = Math.max(260, host.clientHeight || 340);
    renderer.setSize(width, height);
    host.innerHTML = '';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Studio environment reflection for realistic PBR metals/glass
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = envTex;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    camera.position.set(0, 0.55, 5.2);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.8;
    controls.maxDistance = 8.0;
    controls.target.set(0, 0, 0);

    resetCamRef.current = () => {
      camera.position.set(0, 0.55, 5.2);
      controls.target.set(0, 0, 0);
      controls.update();
    };

    // Lighting rig
    scene.add(new THREE.AmbientLight(0xfff1d6, 0.55));
    const keyLight = new THREE.DirectionalLight(0xffebc2, 2.2);
    keyLight.position.set(4, 5, 4);
    keyLight.castShadow = !isSoftwareGl;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(palette.primary, 16, 14);
    rimLight.position.set(-3.5, 2.2, -2.5);
    scene.add(rimLight);

    const accentLight = new THREE.PointLight(palette.secondary, 10, 12);
    accentLight.position.set(2.8, -2, 2.5);
    scene.add(accentLight);

    // Shared PBR metals
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xe6be53,
      metalness: 0.92,
      roughness: 0.22,
    });
    const silverMat = new THREE.MeshStandardMaterial({
      color: 0xeaf0f6,
      metalness: 0.88,
      roughness: 0.26,
    });

    // Build selected artifact
    let artifactGroup: THREE.Group;
    if (activeArtifact === 'snitch') {
      artifactGroup = buildSnitchGroup(goldMat, silverMat);
    } else if (activeArtifact === 'wand') {
      artifactGroup = buildWandGroup(goldMat, palette.glow);
    } else if (activeArtifact === 'hourglass') {
      artifactGroup = buildHourglassGroup(goldMat, palette.glow, isSoftwareGl);
    } else if (activeArtifact === 'lantern') {
      artifactGroup = buildLanternGroup(goldMat, palette.glow, isSoftwareGl);
    } else {
      artifactGroup = buildPotionGroup(goldMat, palette.primary, isSoftwareGl);
    }
    scene.add(artifactGroup);

    // Ambient floating golden dust particles
    const starCount = 110;
    const starPositions = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const radius = 1.6 + Math.random() * 2.8;
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.5) * Math.PI;
      starPositions[i * 3] = Math.cos(theta) * Math.cos(phi) * radius;
      starPositions[i * 3 + 1] = Math.sin(phi) * radius * 0.85;
      starPositions[i * 3 + 2] = Math.sin(theta) * Math.cos(phi) * radius;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const starMat = new THREE.PointsMaterial({
      color: palette.glow,
      size: 0.065,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    const stars = new THREE.Points(starGeo, starMat);
    scene.add(stars);

    // ResizeObserver for responsive container
    const ro = new ResizeObserver(() => {
      const w = Math.max(240, host.clientWidth || 360);
      const h = Math.max(260, host.clientHeight || 340);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(host);

    let disposed = false;
    let frameId = 0;
    let timeoutId = 0;
    let elapsed = 0;
    let lastTs = performance.now();

    const afterDraw = (cb: () => void) => {
      try {
        const gl = renderer.getContext() as WebGL2RenderingContext;
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            timeoutId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            timeoutId = window.setTimeout(cb, 80);
          }
        };
        timeoutId = window.setTimeout(poll, 5);
      } catch {
        timeoutId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      elapsed += dt;

      // Decay spell boost
      if (spellBoostRef.current > 0) {
        spellBoostRef.current = Math.max(0, spellBoostRef.current - dt * 1.1);
      }
      const boost = spellBoostRef.current;

      // Gentle levitation + rotation
      artifactGroup.rotation.y += dt * (0.48 + boost * 3.4);
      artifactGroup.position.y = Math.sin(elapsed * (1.8 + boost * 2.5)) * (0.14 + boost * 0.16);

      // Artifact-specific animations
      if (activeArtifact === 'snitch') {
        const { leftWing, rightWing } = artifactGroup.userData as {
          leftWing?: THREE.Group;
          rightWing?: THREE.Group;
        };
        const flap = Math.sin(elapsed * (14 + boost * 18)) * 0.42;
        if (leftWing) leftWing.rotation.y = flap;
        if (rightWing) rightWing.rotation.y = -flap;
      } else if (activeArtifact === 'wand') {
        const { runeRing, halo } = artifactGroup.userData as {
          runeRing?: THREE.Mesh;
          halo?: THREE.Mesh;
        };
        if (runeRing) {
          runeRing.rotation.z += dt * (1.1 + boost * 4);
        }
        if (halo) {
          const s = 1 + Math.sin(elapsed * 4.5) * 0.18 + boost * 0.9;
          halo.scale.set(s, s, s);
        }
      } else if (activeArtifact === 'hourglass') {
        const { outerRing, innerRing, grains } = artifactGroup.userData as {
          outerRing?: THREE.Mesh;
          innerRing?: THREE.Mesh;
          grains?: THREE.Mesh[];
        };
        if (outerRing) {
          outerRing.rotation.x += dt * (0.35 + boost * 2.4);
        }
        if (innerRing) {
          innerRing.rotation.y += dt * (0.65 + boost * 3.8);
          innerRing.rotation.z = Math.sin(elapsed * 0.9) * 0.14;
        }
        if (grains) {
          for (const g of grains) {
            const spd = Number(g.userData.speed || 0.75);
            g.position.y -= dt * spd * (1 + boost * 2.2);
            if (g.position.y < -0.46) g.position.y = 0.28;
          }
        }
      } else if (activeArtifact === 'lantern') {
        const { flame, flameHalo, runeRing } = artifactGroup.userData as {
          flame?: THREE.Mesh;
          flameHalo?: THREE.Mesh;
          runeRing?: THREE.Mesh;
        };
        if (flame) {
          const fl = 1 + Math.sin(elapsed * 9.5) * 0.08 + Math.cos(elapsed * 15) * 0.05 + boost * 0.35;
          flame.scale.set(0.75 * fl, 1.65 * fl, 0.75 * fl);
        }
        if (flameHalo) {
          const hs = 1 + Math.sin(elapsed * 6.5) * 0.12 + boost * 0.55;
          flameHalo.scale.set(hs, hs, hs);
        }
        if (runeRing) {
          runeRing.rotation.z += dt * (0.75 + boost * 3.2);
        }
      } else if (activeArtifact === 'potion') {
        const { bubbles } = artifactGroup.userData as { bubbles?: THREE.Mesh[] };
        if (bubbles) {
          for (const b of bubbles) {
            const spd = Number(b.userData.speed || 0.4);
            const phase = Number(b.userData.phase || 0);
            b.position.y += dt * spd * (1 + boost * 2.5);
            b.position.x = Number(b.userData.baseX || 0) + Math.sin(elapsed * 2 + phase) * 0.06;
            if (b.position.y > 0.36) b.position.y = -0.62;
          }
        }
      }

      // Orbit star dust
      stars.rotation.y -= dt * (0.14 + boost * 0.9);
      stars.rotation.x = Math.sin(elapsed * 0.3) * 0.08;
      starMat.size = 0.065 + boost * 0.045;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) afterDraw(tick);
      else frameId = window.requestAnimationFrame(tick);
    };

    tick();

    return () => {
      disposed = true;
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(timeoutId);
      ro.disconnect();
      controls.dispose();
      envTex.dispose();
      scene.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh || (obj as THREE.Points).isPoints) {
          const m = obj as THREE.Mesh;
          m.geometry?.dispose();
          if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
          else m.material?.dispose();
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
  }, [activeArtifact, houseId]);

  const castSpell = () => {
    spellBoostRef.current = 1.0;
    setSpellCount((c) => c + 1);
    playMagicSfx('reveal');
  };

  return (
    <section className="ft-surface rounded-3xl p-4 sm:p-6 border hp-accent-border overflow-hidden space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-mono hp-accent-text uppercase tracking-[0.12em]">
            <Sparkles className="w-3.5 h-3.5" />
            3D Interaktiv Artefaktlar
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1C1610] dark:text-[#F4EFE4] mt-0.5">
            Sehrli 3D Buyumlar Xonasi
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={castSpell}
            className="hp-shimmer-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl ft-btn-primary text-xs font-bold"
          >
            <Wand2 className="w-3.5 h-3.5" />
            {spec.spell}
          </button>
          <button
            type="button"
            onClick={() => resetCamRef.current?.()}
            className="w-9 h-9 rounded-xl bg-black/[0.06] dark:bg-white/[0.08] flex items-center justify-center text-[#5A4E3E] dark:text-[#E2BA50]"
            aria-label="Kamerani qaytarish"
            title="Kamerani qaytarish"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Artifact Selector Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {ARTIFACTS.map((item) => {
          const active = item.id === activeArtifact;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveArtifact(item.id);
                spellBoostRef.current = 0.55;
                playMagicSfx('open');
              }}
              className={`px-3 py-2.5 rounded-xl border text-left transition-all ${
                active
                  ? 'hp-accent-soft hp-accent-border'
                  : 'border-[var(--hp-border)] hover:bg-black/[0.04] dark:hover:bg-white/[0.05]'
              }`}
            >
              <div className="text-xs font-bold text-[#1C1610] dark:text-[#F4EFE4] flex items-center gap-1.5">
                <span>{item.emoji}</span>
                <span className="truncate">{item.title}</span>
              </div>
              <div className="text-[10px] text-[#7D705C] dark:text-[#ABA18D] truncate mt-0.5">
                {item.spell}
              </div>
            </button>
          );
        })}
      </div>

      {/* 3D Viewport */}
      <div className="relative rounded-2xl overflow-hidden border border-[#D4AF37]/30 bg-gradient-to-b from-[#090810] via-[#121022] to-[#08070E]">
        {webglError ? (
          <div className="h-[300px] sm:h-[360px] flex items-center justify-center p-6 text-center text-xs text-[#E5DEC9]">
            Qurilmangizda 3D WebGL qo‘llab-quvvatlanmadi.
          </div>
        ) : (
          <div
            ref={containerRef}
            className="w-full h-[300px] sm:h-[360px] cursor-grab active:cursor-grabbing"
          />
        )}

        {/* Overlay Info Badge */}
        <div className="pointer-events-none absolute left-3 bottom-3 right-3 flex flex-wrap items-end justify-between gap-2">
          <div className="rounded-xl bg-[#0D0B14]/92 border border-[#D4AF37]/30 px-3 py-2 max-w-md">
            <div className="font-display text-xs font-bold text-[#F6DF93]">
              {spec.emoji} {spec.title}
            </div>
            <div className="text-[11px] text-[#E5DEC9] leading-snug">{spec.subtitle}</div>
            <div className="text-[10px] font-mono text-[#D4AF37] mt-0.5">
              💡 {spec.botIdea}
            </div>
          </div>
          <div className="rounded-lg bg-[#0D0B14]/90 border border-[#D4AF37]/25 px-2.5 py-1 text-[10px] font-mono text-[#C8BC9E]">
            360° aylantiring{spellCount > 0 ? ` · ${spellCount}x sehr` : ''}
          </div>
        </div>
      </div>

      {onTryIdeas && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6A5D4B] dark:text-[#ABA18D]">
          <span>Bu artefaktga mos tayyor bot g‘oyalarini ko‘rib chiqing:</span>
          <button
            type="button"
            onClick={() => onTryIdeas(activeArtifact)}
            className="inline-flex items-center gap-1.5 font-semibold hp-accent-text hover:underline"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Mos shablonlarni ochish
          </button>
        </div>
      )}
    </section>
  );
}
