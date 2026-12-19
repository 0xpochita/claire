"use client";

import { useEffect, useRef } from "react";
import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  DirectionalLight,
  Fog,
  Group,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
} from "three";

import styles from "./money-flow.module.css";

const FOG_COLOR = 0x0a0b10;
const GRID_HALF_WIDTH = 24;
const GRID_NEAR = 10;
const GRID_FAR = -46;
const GRID_SPEED = 0.9;
const LANES = [-7.5, -5, 5, 7.5];
const COINS_PER_LANE = 3;
const COIN_RADIUS = 0.34;
const COIN_DEPTH = 0.07;
const COIN_HEIGHT = 0.42;
const COIN_START = -10;
const COIN_END = 6;
const SHIELD_AT = -4.5;
const TEXTURE_SIZE = 256;

const PUBLIC_COINS = [
  { source: "/logos/usdc.png", edge: "#2775ca" },
  { source: "/logos/usdt.png", edge: "#26a17b" },
];

type Face = {
  group: Group;
  materials: MeshStandardMaterial[];
};

type Coin = {
  root: Group;
  publicFace: Face;
  shieldedFace: Face;
  phase: number;
  speed: number;
};

function smoothstep(edge0: number, edge1: number, value: number) {
  const t = Math.min(1, Math.max(0, (value - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function createCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = TEXTURE_SIZE;
  canvas.height = TEXTURE_SIZE;
  return canvas;
}

function toTexture(canvas: HTMLCanvasElement) {
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  texture.center.set(0.5, 0.5);
  texture.rotation = Math.PI / 2;
  return texture;
}

function drawLogo(image: HTMLImageElement) {
  const canvas = createCanvas();
  const context = canvas.getContext("2d");
  if (context) {
    context.drawImage(image, 0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
  }
  return toTexture(canvas);
}

function drawShielded() {
  const canvas = createCanvas();
  const context = canvas.getContext("2d");
  const half = TEXTURE_SIZE / 2;
  if (context) {
    context.fillStyle = "#2a2c36";
    context.fillRect(0, 0, TEXTURE_SIZE, TEXTURE_SIZE);
    context.strokeStyle = "rgba(255,255,255,0.14)";
    context.lineWidth = 6;
    context.beginPath();
    context.arc(half, half, half - 22, 0, Math.PI * 2);
    context.stroke();
    context.strokeStyle = "rgba(255,255,255,0.8)";
    context.lineWidth = 12;
    context.beginPath();
    context.arc(half, half - 14, 26, Math.PI, 0);
    context.stroke();
    context.fillStyle = "rgba(255,255,255,0.8)";
    context.beginPath();
    context.roundRect(half - 42, half - 12, 84, 64, 10);
    context.fill();
  }
  return toTexture(canvas);
}

function loadImage(source: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = source;
  });
}

function createFace(geometry: CylinderGeometry, face: CanvasTexture, edge: string): Face {
  const side = new MeshStandardMaterial({
    color: edge,
    metalness: 0.35,
    roughness: 0.4,
    transparent: true,
  });
  const cap = new MeshStandardMaterial({
    map: face,
    metalness: 0.15,
    roughness: 0.5,
    transparent: true,
  });
  const mesh = new Mesh(geometry, [side, cap, cap]);
  mesh.rotation.x = Math.PI / 2;
  const group = new Group();
  group.add(mesh);
  return { group, materials: [side, cap] };
}

function setOpacity(face: Face, opacity: number) {
  face.group.visible = opacity > 0.01;
  face.materials.forEach((material) => {
    material.opacity = opacity;
    material.depthWrite = opacity > 0.98;
  });
}

function createGrid() {
  const columns = GRID_HALF_WIDTH * 2 + 1;
  const rows = GRID_NEAR - GRID_FAR + 1;
  const positions = new Float32Array((columns + rows) * 6);
  for (let index = 0; index < columns; index += 1) {
    const x = index - GRID_HALF_WIDTH;
    positions.set([x, 0, GRID_FAR, x, 0, GRID_NEAR], index * 6);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  const material = new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.2 });
  return {
    lines: new LineSegments(geometry, material),
    positions,
    columns,
    rows,
    geometry,
    material,
  };
}

export function MoneyFlow() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    let disposed = false;
    let cleanup = () => {};

    Promise.all(PUBLIC_COINS.map((coin) => loadImage(coin.source)))
      .then((images) => {
        if (disposed) {
          return;
        }

        const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const renderer = new WebGLRenderer({ antialias: true, alpha: true });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        container.appendChild(renderer.domElement);

        const scene = new Scene();
        scene.fog = new Fog(FOG_COLOR, 6, 30);
        const camera = new PerspectiveCamera(42, 1, 0.1, 80);
        camera.position.set(0, 2.4, 9);
        camera.lookAt(0, 4.06, -10);

        scene.add(new AmbientLight(0xffffff, 1.6));
        const keyLight = new DirectionalLight(0xffffff, 2);
        keyLight.position.set(-3, 5, 6);
        scene.add(keyLight);

        const grid = createGrid();
        scene.add(grid.lines);

        const geometry = new CylinderGeometry(COIN_RADIUS, COIN_RADIUS, COIN_DEPTH, 64);
        const logoTextures = images.map(drawLogo);
        const shieldedTexture = drawShielded();
        const travel = COIN_END - COIN_START;

        const coins: Coin[] = [];
        LANES.forEach((x, laneIndex) => {
          for (let index = 0; index < COINS_PER_LANE; index += 1) {
            const variantIndex = (index + laneIndex) % PUBLIC_COINS.length;
            const edge = PUBLIC_COINS[variantIndex]?.edge ?? "#2775ca";
            const texture = logoTextures[variantIndex] ?? shieldedTexture;
            const publicFace = createFace(geometry, texture, edge);
            const shieldedFace = createFace(geometry, shieldedTexture, "#3a3c48");
            const root = new Group();
            root.add(publicFace.group, shieldedFace.group);
            const offset = (index + laneIndex * 0.37) / COINS_PER_LANE;
            root.position.set(x, COIN_HEIGHT, COIN_START + (offset % 1) * travel);
            scene.add(root);
            coins.push({
              root,
              publicFace,
              shieldedFace,
              phase: laneIndex * 1.3 + index * 2.1,
              speed: 1.5 + ((laneIndex + index) % 3) * 0.12,
            });
          }
        });

        const resize = () => {
          const width = container.clientWidth;
          const height = container.clientHeight;
          renderer.setSize(width, height, false);
          camera.aspect = width / Math.max(height, 1);
          camera.updateProjectionMatrix();
        };

        const step = (delta: number, time: number) => {
          const scroll = (time * GRID_SPEED) % 1;
          for (let index = 0; index < grid.rows; index += 1) {
            const z = GRID_FAR + index + scroll;
            grid.positions.set(
              [-GRID_HALF_WIDTH, 0, z, GRID_HALF_WIDTH, 0, z],
              (grid.columns + index) * 6,
            );
          }
          grid.geometry.attributes.position!.needsUpdate = true;

          coins.forEach((coin) => {
            const { root } = coin;
            root.position.z += delta * coin.speed;
            if (root.position.z > COIN_END) {
              root.position.z -= travel;
            }
            const t = time + coin.phase;
            root.position.y = COIN_HEIGHT + Math.sin(t * 1.1) * 0.06;
            root.rotation.y = Math.sin(t * 0.6) * 0.5;
            root.rotation.z = Math.sin(t * 0.4) * 0.12;

            const fade =
              smoothstep(COIN_START, COIN_START + 2.5, root.position.z) *
              smoothstep(COIN_END, COIN_END - 3, root.position.z);
            const shielded = smoothstep(SHIELD_AT - 1.5, SHIELD_AT + 1.5, root.position.z);
            setOpacity(coin.publicFace, fade * (1 - shielded));
            setOpacity(coin.shieldedFace, fade * shielded * 0.9);
          });
        };

        let frame = 0;
        let last = performance.now();
        let elapsed = 0;
        const loop = (now: number) => {
          const delta = Math.min((now - last) / 1000, 0.05);
          last = now;
          elapsed += delta;
          step(delta, elapsed);
          renderer.render(scene, camera);
          frame = requestAnimationFrame(loop);
        };

        const observer = new IntersectionObserver(([entry]) => {
          cancelAnimationFrame(frame);
          if (entry?.isIntersecting && !reducedMotion) {
            last = performance.now();
            frame = requestAnimationFrame(loop);
          }
        });

        const resizeObserver = new ResizeObserver(() => {
          resize();
          renderer.render(scene, camera);
        });

        resize();
        step(0, 0);
        renderer.render(scene, camera);
        observer.observe(container);
        resizeObserver.observe(container);

        cleanup = () => {
          cancelAnimationFrame(frame);
          observer.disconnect();
          resizeObserver.disconnect();
          coins.forEach((coin) => {
            [...coin.publicFace.materials, ...coin.shieldedFace.materials].forEach((material) =>
              material.dispose(),
            );
          });
          logoTextures.forEach((texture) => texture.dispose());
          shieldedTexture.dispose();
          geometry.dispose();
          grid.geometry.dispose();
          grid.material.dispose();
          renderer.dispose();
          renderer.domElement.remove();
        };
      })
      .catch(() => {});

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={containerRef} className={styles.flow} aria-hidden="true" />;
}
