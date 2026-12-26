"use client";

import { useEffect, useRef } from "react";
import landRows from "@/lib/land-runs.json";

type Location = { latitude?: number | null; longitude?: number | null };
type Point = { x: number; y: number; depth: number };

const DEG = Math.PI / 180;
const TAU = 2 * Math.PI;
const R = 166;
const SIZE = 384;

function drawGlobe(ctx: CanvasRenderingContext2D, location: Location) {
  const { latitude, longitude } = location;
  const located = typeof latitude === "number" && Math.abs(latitude) <= 90 &&
    typeof longitude === "number" && Math.abs(longitude) <= 180;
  const lat = located ? latitude : 31.2;
  const lon = located ? longitude : 121.5;
  // Leave room for the surrounding continent and keep the IP marker in view.
  const centerLon = lon + (lon < -110 ? 21 : -17);
  const tilt = (lat * 0.58 + 7) * DEG;
  const sinT = Math.sin(tilt);
  const cosT = Math.cos(tilt);
  function project(phi: number, lambda: number): Point {
    const horizontal = Math.cos(phi * DEG);
    const north = Math.sin(phi * DEG);
    const angle = (lambda - centerLon) * DEG;
    const front = horizontal * Math.cos(angle);
    return {
      x: R * horizontal * Math.sin(angle),
      y: R * (front * sinT - north * cosT),
      depth: front * cosT + north * sinT,
    };
  }

  function circle(x: number, y: number, radius: number) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
  }

  ctx.save();
  ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.scale(ctx.canvas.width / SIZE, ctx.canvas.height / SIZE);
  ctx.translate(SIZE / 2, SIZE / 2);
  ctx.rotate(-0.17);
  const atmosphere = ctx.createRadialGradient(0, 0, 0, 0, 0, SIZE / 2);
  atmosphere.addColorStop(0, "#16325235");
  atmosphere.addColorStop(0.78, "#2a65aa20");
  atmosphere.addColorStop(R / (SIZE / 2), "#4a96ec30");
  atmosphere.addColorStop(1, "#276ed200");
  ctx.fillStyle = atmosphere;
  ctx.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
  circle(0, 0, R);
  const rim = ctx.createLinearGradient(0, -R, 0, R);
  rim.addColorStop(0, "#90d5ff99");
  rim.addColorStop(1, "#71aeff21");
  ctx.strokeStyle = rim;
  ctx.lineWidth = 0.85;
  ctx.stroke();

  function graticule(path: (step: number) => Point) {
    let visible = false;
    for (let n = -180; n <= 180; n += 2) {
      const p = path(n);
      if (p.depth >= 0) {
        if (visible) ctx.lineTo(p.x, p.y);
        else ctx.moveTo(p.x, p.y);
      }
      visible = p.depth >= 0;
    }
  }

  ctx.beginPath();
  for (let a = -180; a < 180; a += 20) graticule(n => project(n / 2, a));
  for (let a = -80; a <= 80; a += 20) graticule(n => project(a, n));
  ctx.lineWidth = 0.65;
  ctx.strokeStyle = "#83bfff2c";
  ctx.stroke();

  // Natural Earth 1:110m land, public domain. Each latitude row contains pairs
  // of [first, end) indices in a staggered, equal-spacing longitude grid.
  // https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/
  const origin = project(lat, lon);
  const side = origin.x >= 0 ? 1 : -1;
  const endpoints: Array<{ x: number; y: number; distance: number; point?: Point }> =
    [[-119 * side, -47], [-63 * side, 105], [138 * side, 45]]
      .map(([x, y]) => ({ x, y, distance: Infinity }));
  const ice = ctx.createLinearGradient(-55, -R, 60, R);
  ice.addColorStop(0, "#c5ecff");
  ice.addColorStop(0.55, "#80baff");
  ice.addColorStop(1, "#4b83d0");
  ctx.fillStyle = ice;
  landRows.forEach((runs, row) => {
    const phi = 90 - (row + 0.5) * 180 / landRows.length;
    const columns = Math.round(2 * landRows.length * Math.cos(phi * DEG));
    for (let i = 0; i < runs.length; i += 2) {
      for (let col = runs[i]; col < runs[i + 1]; col++) {
        const p = project(phi, (col + (row % 2 ? 0.75 : 0.25)) * 360 / columns - 180);
        if (p.depth <= 0) continue;
        ctx.globalAlpha = 0.13 + 0.77 * p.depth;
        circle(p.x, p.y, 0.56 + 0.67 * p.depth);
        ctx.fill();
        for (const end of endpoints) {
          const d = (p.x - end.x) ** 2 + (p.y - end.y) ** 2;
          if (d < end.distance) {
            end.distance = d;
            end.point = p;
          }
        }
      }
    }
  });
  ctx.globalAlpha = 1;

  // The arcs are decorative. Only the highlighted point uses IP metadata.
  for (const [i, { point }] of endpoints.entries()) {
    if (!point) continue;
    const { x, y } = point;
    const arc = ctx.createLinearGradient(origin.x, origin.y, x, y);
    arc.addColorStop(0, "#acdeffcc");
    arc.addColorStop(1, "#7cc3ff80");
    ctx.strokeStyle = arc;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(origin.x, origin.y);
    ctx.quadraticCurveTo(
      (x + origin.x) / 2 + [0, -58, 46][i] * side,
      (y + origin.y) / 2 - [118, 50, 64][i],
      x, y
    );
    ctx.stroke();
    circle(x, y, 5.5);
    ctx.fillStyle = "#6bb1ff40";
    ctx.fill();
    circle(x, y, 2.15);
    ctx.fillStyle = "#d3f4ff";
    ctx.fill();
  }
  if (!located) {
    circle(origin.x, origin.y, 2.15);
    ctx.fillStyle = "#d3f4ff";
    ctx.fill();
  } else {
    const { x, y } = origin;
    const glow = ctx.createRadialGradient(x, y, 2, x, y, 25);
    glow.addColorStop(0, "#39d9ffe0");
    glow.addColorStop(1, "#36b8ff00");
    circle(x, y, 25);
    ctx.fillStyle = glow;
    ctx.fill();
    circle(x, y, 10);
    ctx.strokeStyle = "#74eaff";
    ctx.stroke();
    circle(x, y, 5.4);
    ctx.fillStyle = "#42dcff";
    ctx.fill();
    ctx.strokeStyle = "#f2feff";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

export default function NetworkGlobe({ latitude, longitude }: Location) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (context) drawGlobe(context, { latitude, longitude });
  }, [latitude, longitude]);

  return (
    <canvas
      ref={canvas}
      width={SIZE * 3}
      height={SIZE * 3}
      aria-hidden="true"
      style={{ display: "block", width: "100%", height: "auto", aspectRatio: "1" }}
    />
  );
}
