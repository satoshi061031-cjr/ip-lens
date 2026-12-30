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
  const dark = document.documentElement.dataset.appearance === "dark";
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
  circle(0, 0, R);
  ctx.strokeStyle = dark ? "#41454d" : "#c8ccd3";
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
  ctx.strokeStyle = dark ? "#88909944" : "#85909f4d";
  ctx.stroke();

  // Natural Earth 1:110m land, public domain. Each latitude row contains pairs
  // of [first, end) indices in a staggered, equal-spacing longitude grid.
  // https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/
  const origin = project(lat, lon);
  const side = origin.x >= 0 ? 1 : -1;
  const endpoints: Array<{ x: number; y: number; distance: number; point?: Point }> =
    [[-119 * side, -47], [-63 * side, 105], [138 * side, 45]]
      .map(([x, y]) => ({ x, y, distance: Infinity }));
  ctx.fillStyle = dark ? "#b4bcc9" : "#606a79";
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
    ctx.strokeStyle = dark ? "#a3a7aecc" : "#626770bb";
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
    ctx.fillStyle = dark ? "#a3a7ae20" : "#6267701f";
    ctx.fill();
    circle(x, y, 2.15);
    ctx.fillStyle = dark ? "#a3a7ae" : "#626770";
    ctx.fill();
  }
  if (!located) {
    circle(origin.x, origin.y, 2.15);
    ctx.fillStyle = dark ? "#aaaefa" : "#5053be";
    ctx.fill();
  } else {
    const { x, y } = origin;
    circle(x, y, 10);
    ctx.fillStyle = dark ? "#aaaefa24" : "#5053be1d";
    ctx.fill();
    circle(x, y, 10);
    ctx.strokeStyle = dark ? "#aaaefa" : "#5053be";
    ctx.stroke();
    circle(x, y, 5.4);
    ctx.fillStyle = dark ? "#aaaefa" : "#5053be";
    ctx.fill();
    ctx.strokeStyle = dark ? "#0d0e10" : "#f7f8f9";
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  ctx.restore();
}

export default function NetworkGlobe({ latitude, longitude }: Location) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    const repaint = () => { if(context) drawGlobe(context, { latitude, longitude }); };
    repaint();
    window.addEventListener("ip-lens-appearance",repaint);
    return ()=>window.removeEventListener("ip-lens-appearance",repaint);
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
