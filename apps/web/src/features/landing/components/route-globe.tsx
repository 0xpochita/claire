"use client";

import { useEffect, useRef } from "react";
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Group,
  Line,
  LineBasicMaterial,
  PerspectiveCamera,
  Points,
  QuadraticBezierCurve3,
  Scene,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";

import styles from "./route-globe.module.css";

const DOT_COUNT = 1800;
const RADIUS = 1;
const ARC_POINTS = 48;

const NODES: [number, number][] = [
  [40, -74],
  [51, 0],
  [1, 104],
  [35, 139],
  [-23, -46],
  [25, 55],
  [37, -122],
  [-33, 151],
];

const ARCS: [number, number][] = [
  [0, 1],
  [1, 5],
  [5, 2],
  [2, 3],
  [6, 0],
  [4, 1],
  [3, 7],
  [6, 3],
];

const DOT_VERTEX = `
  attribute float size;
  uniform float pixelRatio;
  varying float vAlpha;
  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vec3 viewNormal = normalize(normalMatrix * normalize(position));
    vAlpha = smoothstep(-0.15, 0.55, viewNormal.z);
    gl_PointSize = size * pixelRatio;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const DOT_FRAGMENT = `
  uniform vec3 color;
  uniform float opacity;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    gl_FragColor = vec4(color, opacity * vAlpha * smoothstep(0.5, 0.3, d));
  }
`;

function toVector(lat: number, lon: number, radius: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return new Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
    radius * Math.cos(phi),
    radius * Math.sin(phi) * Math.sin(theta),
  );
}

function createDots(
  count: number,
  size: number,
  color: string,
  opacity: number,
  pixelRatio: number,
) {
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count).fill(size);
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("size", new BufferAttribute(sizes, 1));
  const material = new ShaderMaterial({
    uniforms: {
      color: { value: new Color(color) },
      opacity: { value: opacity },
      pixelRatio: { value: pixelRatio },
    },
    vertexShader: DOT_VERTEX,
    fragmentShader: DOT_FRAGMENT,
    transparent: true,
    depthWrite: false,
  });
  return { points: new Points(geometry, material), positions, geometry, material };
}

export function RouteGlobe() {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const renderer = new WebGLRenderer({ antialias: true, alpha: true });
    const pixelRatio = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(pixelRatio);
    container.appendChild(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(35, 1, 0.1, 20);
    camera.position.set(0, 0, 3.6);

    const globe = new Group();
    globe.rotation.x = 0.35;
    scene.add(globe);

    const surface = createDots(DOT_COUNT, 2.2, "#9ea1ab", 0.9, pixelRatio);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let index = 0; index < DOT_COUNT; index += 1) {
      const y = 1 - (index / (DOT_COUNT - 1)) * 2;
      const ring = Math.sqrt(1 - y * y);
      const angle = golden * index;
      surface.positions[index * 3] = Math.cos(angle) * ring * RADIUS;
      surface.positions[index * 3 + 1] = y * RADIUS;
      surface.positions[index * 3 + 2] = Math.sin(angle) * ring * RADIUS;
    }
    globe.add(surface.points);

    const nodeVectors = NODES.map(([lat, lon]) => toVector(lat, lon, RADIUS * 1.005));
    const nodes = createDots(NODES.length, 7, "#0e0f1c", 1, pixelRatio);
    nodeVectors.forEach((vector, index) => vector.toArray(nodes.positions, index * 3));
    globe.add(nodes.points);

    const curves = ARCS.map(([from, to]) => {
      const start = nodeVectors[from] ?? new Vector3();
      const end = nodeVectors[to] ?? new Vector3();
      const middle = start
        .clone()
        .add(end)
        .multiplyScalar(0.5)
        .normalize()
        .multiplyScalar(RADIUS * (1.2 + start.distanceTo(end) * 0.18));
      return new QuadraticBezierCurve3(start, middle, end);
    });

    const lineMaterial = new LineBasicMaterial({
      color: 0x0e0f1c,
      transparent: true,
      opacity: 0.22,
    });
    const lineGeometries = curves.map((curve) => {
      const geometry = new BufferGeometry().setFromPoints(curve.getPoints(ARC_POINTS));
      globe.add(new Line(geometry, lineMaterial));
      return geometry;
    });

    const packets = createDots(curves.length, 5, "#0e0f1c", 1, pixelRatio);
    globe.add(packets.points);
    const offsets = curves.map((_, index) => index / curves.length);
    const point = new Vector3();

    const resize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      renderer.setSize(width, height, false);
      camera.aspect = width / Math.max(height, 1);
      camera.updateProjectionMatrix();
    };

    const step = (time: number) => {
      globe.rotation.y = time * 0.08;
      curves.forEach((curve, index) => {
        const progress = (time * 0.18 + (offsets[index] ?? 0)) % 1;
        curve.getPoint(progress, point);
        point.toArray(packets.positions, index * 3);
      });
      packets.geometry.attributes.position!.needsUpdate = true;
    };

    let frame = 0;
    const start = performance.now();
    const loop = (now: number) => {
      step((now - start) / 1000);
      renderer.render(scene, camera);
      frame = requestAnimationFrame(loop);
    };

    const observer = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame);
      if (entry?.isIntersecting && !reducedMotion) {
        frame = requestAnimationFrame(loop);
      }
    });

    const resizeObserver = new ResizeObserver(() => {
      resize();
      renderer.render(scene, camera);
    });

    resize();
    step(2);
    renderer.render(scene, camera);
    observer.observe(container);
    resizeObserver.observe(container);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      resizeObserver.disconnect();
      [surface, nodes, packets].forEach((dots) => {
        dots.geometry.dispose();
        dots.material.dispose();
      });
      lineGeometries.forEach((geometry) => geometry.dispose());
      lineMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={containerRef} className={styles.globe} aria-hidden="true" />;
}
