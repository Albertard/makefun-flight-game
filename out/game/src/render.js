// Ember Sky — the renderer: every pixel of the game.
// One clear job: take the world's state and paint a chase-view flight
// over a canyon at sunset — sky, ridges, ground, rings, the jet, the
// instruments — plus every screen the player ever sees.
import { FLIGHT, MISSIONS, PALETTE, SCORE, VIEW } from './config.js';
import { SCREEN_BRIEFING, SCREEN_CAMPAIGN_DONE, SCREEN_CRASHED, SCREEN_MISSION_DONE, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, groundHeightAt, ridgeHeightAt, riverXAt } from './world.js';
import { clamp, lerp } from './random.js';

const TAU = Math.PI * 2;

function hexToRgb(hex) {
  const value = Number.parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mix(colorA, colorB, t) {
  const a = hexToRgb(colorA);
  const b = hexToRgb(colorB);
  const mixed = a.map((channel, index) => Math.round(lerp(channel, b[index], t)));
  return `rgb(${mixed[0]},${mixed[1]},${mixed[2]})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.focal = 560;
    this.cx = VIEW.width / 2;
    this.horizonY = 305;
    this.particles = [];
    this.time = 0;
    this.best = 0;
  }

  resize() {
    const scale = Math.min(window.innerWidth / VIEW.width, window.innerHeight / VIEW.height);
    this.canvas.width = VIEW.width;
    this.canvas.height = VIEW.height;
    this.canvas.style.width = `${Math.floor(VIEW.width * scale)}px`;
    this.canvas.style.height = `${Math.floor(VIEW.height * scale)}px`;
  }

  /** Project a world point into screen space, or null behind the camera. */
  project(world, x, y, z) {
    const plane = world.state;
    const heading = (plane.heading * Math.PI) / 180;
    const sinH = Math.sin(heading);
    const cosH = Math.cos(heading);
    const dx = x - plane.x;
    const dy = y - plane.y;
    const dz = z - plane.z;
    const depth = dx * sinH + dz * cosH;
    if (depth < 12) return null;
    const right = dx * cosH - dz * sinH;
    const scale = this.focal / depth;
    return { x: this.cx + right * scale, y: this.horizonY - dy * scale, scale, depth };
  }

  burst(screenX, screenY, color, count = 26) {
    for (let index = 0; index < count; index += 1) {
      const angle = Math.random() * TAU;
      const speed = 60 + Math.random() * 260;
      this.particles.push({ x: screenX, y: screenY, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 0.7 + Math.random() * 0.5, color, size: 2 + Math.random() * 4 });
    }
  }

  render(world, ui) {
    const ctx = this.ctx;
    const plane = world.state;
    this.time += 1 / 60;
    this.horizonY = 305 - plane.pitch * 5 - (plane.y - 95) * 0.12;
    ctx.save();
    if (world.shake > 0) {
      const amount = world.shake * 9;
      ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
    }
    this.drawSky(world);
    this.drawRidges(world);
    this.drawSun(world);
    this.drawPeaks(world);
    this.drawGround(world);
    this.drawRunway(world);
    this.drawWorldObjects(world);
    this.drawClouds(world);
    this.drawSpeedLines(world);
    if (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSED) this.drawPlane(world);
    this.drawParticles();
    this.drawHud(world, ui);
    ctx.restore();
    this.drawOverlay(world, ui);
  }

  drawSky(world) {
    const ctx = this.ctx;
    const night = world.mission.night;
    // The gradient is anchored to the horizon line, so the sunset band
    // always sits where the sky meets the canyon.
    const gradient = ctx.createLinearGradient(0, 0, 0, this.horizonY + 130);
    gradient.addColorStop(0, night ? PALETTE.skyNightTop : PALETTE.skyTop);
    gradient.addColorStop(0.45, night ? PALETTE.skyNightMid : PALETTE.skyMid);
    gradient.addColorStop(0.8, night ? PALETTE.skyNightHorizon : PALETTE.skyHorizon);
    gradient.addColorStop(1, night ? '#0a0d24' : '#e0703a');
    ctx.fillStyle = gradient;
    ctx.fillRect(-20, -20, VIEW.width + 40, VIEW.height + 40);
    if (night) {
      ctx.fillStyle = 'rgba(200,212,255,0.9)';
      for (let index = 0; index < 90; index += 1) {
        const sx = (index * 173.3) % VIEW.width;
        const sy = (index * 97.7) % 240;
        const size = index % 5 === 0 ? 2.4 : 1.3;
        ctx.globalAlpha = 0.35 + ((index * 37) % 60) / 100;
        ctx.fillRect(sx, sy, size, size);
      }
      ctx.globalAlpha = 1;
    }
  }

  drawSun(world) {
    const ctx = this.ctx;
    const night = world.mission.night;
    // The sun (or moon) hangs above the ridges so it is never hidden.
    const sunX = VIEW.width * 0.68;
    const sunY = this.horizonY - 168;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 210);
    glow.addColorStop(0, night ? 'rgba(220,230,255,0.9)' : 'rgba(255,214,150,0.95)');
    glow.addColorStop(0.25, night ? 'rgba(190,205,255,0.35)' : 'rgba(255,150,80,0.45)');
    glow.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 220, sunY - 220, 440, 440);
    ctx.fillStyle = night ? '#e8eeff' : PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, night ? 34 : 48, 0, TAU);
    ctx.fill();
  }

  drawRidges(world) {
    const ctx = this.ctx;
    const plane = world.state;
    for (let layer = 0; layer < 2; layer += 1) {
      const depth = layer === 0 ? 0.55 : 0.9;
      const base = this.horizonY + 4 - layer * 16;
      const color = layer === 0 ? mix(PALETTE.skyMid, '#241a3d', 0.35) : mix(PALETTE.rockDark, '#2c1740', 0.4);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(-20, base + 10);
      for (let sx = -20; sx <= VIEW.width + 20; sx += 16) {
        const worldX = (sx - this.cx) / 7 + plane.x * depth * 0.12 + layer * 311;
        const height = ridgeHeightAt(worldX, world.seed + layer * 5) * (0.55 + layer * 0.5);
        ctx.lineTo(sx, base - height);
      }
      ctx.lineTo(VIEW.width + 20, base + 10);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawPeaks(world) {
    const ctx = this.ctx;
    const peaks = [...world.layout.peaks].sort((a, b) => b.z - a.z);
    for (const peak of peaks) {
      const base = this.project(world, peak.x, 0, peak.z);
      const apex = this.project(world, peak.x, peak.height, peak.z);
      if (!base || !apex) continue;
      const halfWidth = (peak.width * base.scale) / 2;
      if (halfWidth < 2) continue;
      const haze = clamp(1 - base.depth / 6000, 0, 1);
      ctx.fillStyle = mix(PALETTE.rockDark, PALETTE.skyHorizon, 0.55 * (1 - haze));
      ctx.beginPath();
      ctx.moveTo(base.x - halfWidth, base.y);
      ctx.lineTo(apex.x, apex.y);
      ctx.lineTo(base.x + halfWidth, base.y);
      ctx.closePath();
      ctx.fill();
      // Snow cap, small and soft so the peak reads as a mountain.
      const capY = lerp(apex.y, base.y, 0.18);
      const capHalf = halfWidth * 0.18;
      ctx.fillStyle = mix('#f4e8ff', PALETTE.skyHorizon, 0.35 * (1 - haze));
      ctx.beginPath();
      ctx.moveTo(apex.x - capHalf, capY);
      ctx.lineTo(apex.x, apex.y);
      ctx.lineTo(apex.x + capHalf, capY);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawGround(world) {
    const ctx = this.ctx;
    const plane = world.state;
    const slices = 42;
    const near = 40;
    const far = 5200;
    const depths = [];
    for (let index = 0; index <= slices; index += 1) {
      depths.push(near * Math.pow(far / near, index / slices));
    }
    const groundY = (depth) => this.horizonY + (plane.y * this.focal) / depth;
    // Floor bands, far to near, with softened contrast so the canyon
    // reads as ground, not corduroy.
    for (let index = slices; index >= 1; index -= 1) {
      const yFar = groundY(depths[index]);
      const yNear = groundY(depths[index - 1]);
      if (yFar >= VIEW.height + 4) continue;
      const haze = clamp(1 - depths[index] / 5200, 0, 1);
      const band = index % 2 === 0 ? PALETTE.groundFar : PALETTE.groundNear;
      ctx.fillStyle = mix(band, PALETTE.skyHorizon, (1 - haze) * 0.45);
      ctx.fillRect(-20, Math.min(yFar, VIEW.height), VIEW.width + 40, Math.max(0, Math.min(yNear, VIEW.height + 2) - yFar));
      // Deterministic rock speckles break the banding up.
      if (index % 2 === 0 && yNear - yFar > 3) {
        const rockCount = 3 + (index % 4);
        for (let rock = 0; rock < rockCount; rock += 1) {
          const seedValue = (index * 31 + rock * 17) % 100;
          const rx = ((seedValue * 137) % VIEW.width) - 10;
          const ry = yFar + ((seedValue * 53) % Math.max(1, Math.floor(yNear - yFar)));
          const size = 2 + (seedValue % 5);
          ctx.fillStyle = 'rgba(70,32,20,0.35)';
          ctx.beginPath();
          ctx.ellipse(rx, ry, size * 1.8, size, 0, 0, TAU);
          ctx.fill();
        }
      }
    }
    // River ribbon down the canyon floor.
    const leftPoints = [];
    const rightPoints = [];
    for (let index = 0; index <= slices; index += 1) {
      const depth = depths[index];
      const z = plane.z + depth;
      const centre = this.project(world, riverXAt(z), 1, z);
      if (!centre) continue;
      const half = (7 * this.focal) / depth;
      leftPoints.push([centre.x - half, centre.y]);
      rightPoints.push([centre.x + half, centre.y]);
    }
    if (leftPoints.length > 2) {
      ctx.fillStyle = world.mission.night ? PALETTE.riverNight : PALETTE.river;
      ctx.beginPath();
      ctx.moveTo(leftPoints[0][0], leftPoints[0][1]);
      for (const point of leftPoints) ctx.lineTo(point[0], point[1]);
      for (let index = rightPoints.length - 1; index >= 0; index -= 1) ctx.lineTo(rightPoints[index][0], rightPoints[index][1]);
      ctx.closePath();
      ctx.fill();
    }
    // Canyon walls: one smooth ribbon per side (a vertical rock gradient),
    // with faint strata lines along it and a lit rim. Per-slice alternating
    // colours looked like hazard stripes, so the wall is one surface now.
    const rimAt = (z, side) => 70 + 14 * Math.sin(z * 0.004 + (side > 0 ? 2.1 : 0.6)) + 6 * Math.sin(z * 0.011 + side);
    const wallHeightAt = (z, side) => FLIGHT.wallHeight * (0.9 + 0.2 * Math.sin(z * 0.003 + side * 1.7));
    for (const side of [-1, 1]) {
      const basePoints = [];
      const topPoints = [];
      for (let index = 0; index <= slices; index += 1) {
        const z = plane.z + depths[index];
        const base = this.project(world, side * FLIGHT.canyonHalfWidth, 0, z);
        const top = this.project(world, side * (FLIGHT.canyonHalfWidth + rimAt(z, side)), wallHeightAt(z, side), z);
        if (!base || !top) continue;
        basePoints.push([base.x, base.y]);
        topPoints.push([top.x, top.y]);
      }
      if (basePoints.length > 2) {
        const gradient = ctx.createLinearGradient(0, this.horizonY - 40, 0, VIEW.height);
        gradient.addColorStop(0, '#a85a38');
        gradient.addColorStop(0.55, '#7a3f28');
        gradient.addColorStop(1, '#4e2418');
        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.moveTo(basePoints[0][0], basePoints[0][1]);
        for (const point of basePoints) ctx.lineTo(point[0], point[1]);
        for (let index = topPoints.length - 1; index >= 0; index -= 1) ctx.lineTo(topPoints[index][0], topPoints[index][1]);
        ctx.closePath();
        ctx.fill();
        // Strata: faint lines running along the wall at two heights.
        for (const fraction of [0.35, 0.68]) {
          ctx.strokeStyle = 'rgba(40,16,10,0.35)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          let started = false;
          for (let index = 0; index <= slices; index += 1) {
            const z = plane.z + depths[index];
            const baseX = side * FLIGHT.canyonHalfWidth;
            const topX = side * (FLIGHT.canyonHalfWidth + rimAt(z, side));
            const point = this.project(world, baseX + (topX - baseX) * fraction, wallHeightAt(z, side) * fraction, z);
            if (!point) continue;
            if (!started) { ctx.moveTo(point.x, point.y); started = true; }
            else ctx.lineTo(point.x, point.y);
          }
          ctx.stroke();
        }
        // Lit rim along the top edge.
        ctx.strokeStyle = 'rgba(255,176,90,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(topPoints[0][0], topPoints[0][1]);
        for (const point of topPoints) ctx.lineTo(point[0], point[1]);
        ctx.stroke();
      }
    }
    // Soft shadow where the floor meets the walls.
    for (const side of [-1, 1]) {
      const edgePoints = [];
      const innerPoints = [];
      for (let index = 0; index <= slices; index += 2) {
        const z = plane.z + depths[index];
        const edge = this.project(world, side * FLIGHT.canyonHalfWidth, 0.5, z);
        const inner = this.project(world, side * (FLIGHT.canyonHalfWidth - 30), 0.5, z);
        if (!edge || !inner) continue;
        edgePoints.push([edge.x, edge.y]);
        innerPoints.push([inner.x, inner.y]);
      }
      if (edgePoints.length > 2) {
        ctx.fillStyle = 'rgba(40,16,10,0.22)';
        ctx.beginPath();
        ctx.moveTo(edgePoints[0][0], edgePoints[0][1]);
        for (const point of edgePoints) ctx.lineTo(point[0], point[1]);
        for (let index = innerPoints.length - 1; index >= 0; index -= 1) ctx.lineTo(innerPoints[index][0], innerPoints[index][1]);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  drawRunway(world) {
    const ctx = this.ctx;
    const runwayZ = world.layout.runwayZ;
    if (!runwayZ) return;
    const plane = world.state;
    if (plane.z > runwayZ + 460 || plane.z < runwayZ - 5200) return;
    const corners = [
      this.project(world, -13, 0.5, runwayZ),
      this.project(world, 13, 0.5, runwayZ),
      this.project(world, 13, 0.5, runwayZ + 420),
      this.project(world, -13, 0.5, runwayZ + 420),
    ];
    if (corners.some((corner) => corner === null)) return;
    ctx.fillStyle = '#23232e';
    ctx.beginPath();
    ctx.moveTo(corners[0].x, corners[0].y);
    for (const corner of corners.slice(1)) ctx.lineTo(corner.x, corner.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Centreline dashes.
    ctx.strokeStyle = '#ffd76a';
    ctx.lineWidth = 3;
    for (let z = runwayZ + 20; z < runwayZ + 410; z += 40) {
      const a = this.project(world, 0, 0.6, z);
      const b = this.project(world, 0, 0.6, z + 20);
      if (!a || !b) continue;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    // Runway number at the near threshold.
    const label = this.project(world, 0, 1, runwayZ + 30);
    if (label && label.scale > 0.4) {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold ${Math.max(14, Math.round(label.scale * 22))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText('27', label.x, label.y);
    }
  }

  drawWorldObjects(world) {
    const items = [];
    for (const ring of world.layout.rings) {
      if (!ring.passed) items.push({ kind: 'ring', x: ring.x, y: ring.y, z: ring.z, radius: ring.radius, ring });
    }
    for (const crate of world.layout.crates) {
      if (!crate.taken) items.push({ kind: 'crate', x: crate.x, y: crate.y, z: crate.z, radius: crate.radius, crate });
    }
    for (const balloon of world.layout.balloons) {
      if (!balloon.hit) {
        const bobY = balloon.y + Math.sin(world.time * 0.7 + balloon.phase) * balloon.bob;
        items.push({ kind: 'balloon', x: balloon.x, y: bobY, z: balloon.z, radius: balloon.radius, balloon });
      }
    }
    items.sort((a, b) => b.z - a.z);
    for (const item of items) {
      const point = this.project(world, item.x, item.y, item.z);
      if (!point) continue;
      if (item.kind === 'ring') this.drawRing(world, point, item.ring);
      if (item.kind === 'crate') this.drawCrate(point, item.crate);
      if (item.kind === 'balloon') this.drawBalloon(point, item.balloon);
    }
  }

  drawRing(world, point, ring) {
    const ctx = this.ctx;
    const radius = Math.max(2, ring.radius * point.scale);
    if (radius < 2) return;
    const isNext = world.nextRing === ring;
    const color = ring.kind === 'fuel' ? PALETTE.ringFuel : PALETTE.ring;
    const pulse = isNext ? 1 + Math.sin(this.time * 5) * 0.12 : 1;
    const r = radius * pulse;
    // A faint guide line from the ring down to the canyon floor, so the
    // gate reads in depth at a glance.
    const floor = this.project(world, ring.x, 0, ring.z);
    if (floor) {
      ctx.strokeStyle = 'rgba(255,233,196,0.35)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(point.x, point.y + r);
      ctx.lineTo(floor.x, floor.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.save();
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.shadowColor = color;
    ctx.shadowBlur = 22;
    ctx.beginPath();
    ctx.arc(point.x, point.y, r, 0, TAU);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#fff3d6';
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.arc(point.x, point.y, r * 0.8, 0, TAU);
    ctx.stroke();
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = Math.max(1, r * 0.05);
    ctx.beginPath();
    ctx.arc(point.x, point.y, r * 0.55, 0, TAU);
    ctx.stroke();
    ctx.restore();
    // Distance + direction cue for the next ring, only while flying.
    if (isNext && (world.screen === SCREEN_PLAY || world.screen === SCREEN_PAUSED)) {
      const distance = Math.max(0, Math.round(ring.z - world.state.z));
      ctx.fillStyle = PALETTE.hud;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${distance} ft`, point.x, point.y - r - 12);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(point.x, point.y - r - 34);
      ctx.lineTo(point.x - 8, point.y - r - 46);
      ctx.lineTo(point.x + 8, point.y - r - 46);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawCrate(point, crate) {
    const ctx = this.ctx;
    const size = Math.max(3, crate.radius * point.scale * 2);
    if (size < 3) return;
    const half = size / 2;
    ctx.save();
    ctx.translate(point.x, point.y);
    ctx.rotate(Math.sin(this.time * 2 + crate.phase) * 0.12);
    ctx.shadowColor = '#ffd76a';
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#c98a2e';
    ctx.fillRect(-half, -half, size, size);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = Math.max(1.5, size * 0.08);
    ctx.strokeRect(-half, -half, size, size);
    ctx.beginPath();
    ctx.moveTo(-half, -half);
    ctx.lineTo(half, half);
    ctx.moveTo(half, -half);
    ctx.lineTo(-half, half);
    ctx.stroke();
    ctx.restore();
  }

  drawBalloon(point, balloon) {
    const ctx = this.ctx;
    const radius = Math.max(2, balloon.radius * point.scale);
    if (radius < 2) return;
    ctx.save();
    ctx.fillStyle = '#e83e6b';
    ctx.beginPath();
    ctx.ellipse(point.x, point.y, radius, radius * 1.15, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.ellipse(point.x - radius * 0.35, point.y - radius * 0.45, radius * 0.28, radius * 0.4, -0.4, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = Math.max(1, radius * 0.08);
    ctx.beginPath();
    ctx.moveTo(point.x - radius * 0.4, point.y + radius * 0.9);
    ctx.lineTo(point.x - radius * 0.3, point.y + radius * 1.55);
    ctx.moveTo(point.x + radius * 0.4, point.y + radius * 0.9);
    ctx.lineTo(point.x + radius * 0.3, point.y + radius * 1.55);
    ctx.stroke();
    ctx.fillStyle = '#7a4a21';
    ctx.fillRect(point.x - radius * 0.32, point.y + radius * 1.5, radius * 0.64, radius * 0.5);
    ctx.restore();
  }

  drawClouds(world) {
    const ctx = this.ctx;
    for (const cloud of world.layout.clouds) {
      const point = this.project(world, cloud.x, cloud.y, cloud.z);
      if (!point) continue;
      const size = Math.max(3, cloud.size * 0.6 * point.scale);
      ctx.fillStyle = world.mission.night ? 'rgba(200,205,240,0.14)' : 'rgba(255,200,170,0.3)';
      ctx.beginPath();
      ctx.ellipse(point.x, point.y, size, size * 0.42, 0, 0, TAU);
      ctx.ellipse(point.x + size * 0.5, point.y + size * 0.08, size * 0.7, size * 0.32, 0, 0, TAU);
      ctx.fill();
    }
  }

  drawSpeedLines(world) {
    const ctx = this.ctx;
    const plane = world.state;
    if (plane.speed < 150) return;
    const intensity = (plane.speed - 150) / 90;
    ctx.strokeStyle = `rgba(255,240,220,${0.25 * intensity})`;
    ctx.lineWidth = 2;
    for (let index = 0; index < 12; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const x = this.cx + side * (300 + ((index * 137) % 320));
      const y = 120 + ((index * 211 + Math.floor(this.time * 900)) % 560);
      const length = 40 + intensity * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + length);
      ctx.stroke();
    }
  }

  drawPlane(world) {
    const ctx = this.ctx;
    const plane = world.state;
    const px = this.cx + plane.roll * 0.9;
    const py = 588 - plane.pitch * 1.6 + Math.sin(this.time * 2.2) * 2;
    const rollRad = (plane.roll * Math.PI) / 180;
    // Wingtip contrails.
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(rollRad);
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-168, 26);
    ctx.lineTo(-260, 78);
    ctx.moveTo(168, 26);
    ctx.lineTo(260, 78);
    ctx.stroke();
    // Engine flames.
    const flicker = 0.75 + Math.random() * 0.5;
    const flameLength = (26 + plane.throttle * 42 + (plane.boosting ? 30 : 0)) * flicker;
    for (const side of [-1, 1]) {
      const gradient = ctx.createLinearGradient(0, 62, 0, 62 + flameLength);
      gradient.addColorStop(0, 'rgba(255,220,120,0.95)');
      gradient.addColorStop(0.5, 'rgba(255,120,40,0.8)');
      gradient.addColorStop(1, 'rgba(255,60,20,0)');
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.moveTo(side * 26 - 9, 58);
      ctx.lineTo(side * 26 + 9, 58);
      ctx.lineTo(side * 26, 62 + flameLength);
      ctx.closePath();
      ctx.fill();
    }
    // Main wings, swept back.
    ctx.fillStyle = '#c8452c';
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.lineTo(-178, 34);
    ctx.lineTo(-168, 52);
    ctx.lineTo(-10, 34);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, -8);
    ctx.lineTo(178, 34);
    ctx.lineTo(168, 52);
    ctx.lineTo(10, 34);
    ctx.closePath();
    ctx.fill();
    // Wing underside shade.
    ctx.fillStyle = '#8f2c1a';
    ctx.beginPath();
    ctx.moveTo(-14, 30);
    ctx.lineTo(-168, 52);
    ctx.lineTo(-160, 58);
    ctx.lineTo(-10, 38);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(14, 30);
    ctx.lineTo(168, 52);
    ctx.lineTo(160, 58);
    ctx.lineTo(10, 38);
    ctx.closePath();
    ctx.fill();
    // Tailplane.
    ctx.fillStyle = '#a83a24';
    ctx.beginPath();
    ctx.moveTo(-8, -58);
    ctx.lineTo(-72, -30);
    ctx.lineTo(-66, -20);
    ctx.lineTo(-6, -44);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(8, -58);
    ctx.lineTo(72, -30);
    ctx.lineTo(66, -20);
    ctx.lineTo(6, -44);
    ctx.closePath();
    ctx.fill();
    // Vertical fin.
    ctx.fillStyle = '#d95b33';
    ctx.beginPath();
    ctx.moveTo(-4, -52);
    ctx.lineTo(0, -96);
    ctx.lineTo(10, -52);
    ctx.closePath();
    ctx.fill();
    // Fuselage.
    const body = ctx.createLinearGradient(-26, 0, 26, 0);
    body.addColorStop(0, '#e8703f');
    body.addColorStop(0.5, '#f48a4a');
    body.addColorStop(1, '#d95b33');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(0, -72);
    ctx.bezierCurveTo(24, -40, 26, 10, 18, 62);
    ctx.lineTo(-18, 62);
    ctx.bezierCurveTo(-26, 10, -24, -40, 0, -72);
    ctx.fill();
    // Canopy.
    const canopy = ctx.createLinearGradient(0, -58, 0, -18);
    canopy.addColorStop(0, '#bfe9ff');
    canopy.addColorStop(1, '#2f7fb8');
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(0, -38, 11, 20, 0, 0, TAU);
    ctx.fill();
    // Number and nose light.
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('07', 0, 30);
    // Navigation lights.
    ctx.fillStyle = '#ff3b30';
    ctx.beginPath();
    ctx.arc(-176, 42, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#35e07a';
    ctx.beginPath();
    ctx.arc(176, 42, 5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, -94, 4, 0, TAU);
    ctx.fill();
    ctx.restore();
    // Damage smoke when hurt.
    if (plane.damage > 0) {
      ctx.fillStyle = `rgba(60,60,60,${0.25 * plane.damage})`;
      for (let index = 0; index < plane.damage * 3; index += 1) {
        const sx = px + Math.sin(this.time * 3 + index * 2.1) * 26;
        const sy = py - 70 - ((this.time * 120 + index * 47) % 130);
        ctx.beginPath();
        ctx.arc(sx, sy, 9 + ((this.time * 40 + index * 30) % 26), 0, TAU);
        ctx.fill();
      }
    }
  }

  drawParticles() {
    const ctx = this.ctx;
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const particle of this.particles) {
      particle.x += particle.vx / 60;
      particle.y += particle.vy / 60;
      particle.vy += 60 / 60;
      particle.life -= 1 / 60;
      ctx.globalAlpha = Math.max(0, particle.life);
      ctx.fillStyle = particle.color;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawHud(world, ui) {
    const ctx = this.ctx;
    const plane = world.state;
    if (world.screen !== SCREEN_PLAY && world.screen !== SCREEN_PAUSED) return;
    // Top bar.
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, 0, VIEW.width, 64);
    ctx.fillStyle = PALETTE.hud;
    ctx.textAlign = 'left';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`SCORE ${plane.score}`, 18, 30);
    ctx.font = '14px sans-serif';
    ctx.fillStyle = PALETTE.hudDim;
    const ringsText = world.mission.crates > 0
      ? `CARGO ${plane.cratesGot}/${world.mission.crates}`
      : `RINGS ${plane.ringsHit}/${world.mission.rings}`;
    ctx.fillText(`${world.mission.name}  •  ${ringsText}  •  BEST ${Math.max(this.best, plane.score)}`, 18, 52);
    // Compass strip, top centre: a solid bar so the ticks read against sky.
    const compassY = 30;
    ctx.save();
    ctx.beginPath();
    ctx.rect(this.cx - 220, 4, 440, 56);
    ctx.clip();
    ctx.fillStyle = 'rgba(10,8,20,0.8)';
    ctx.fillRect(this.cx - 220, 4, 440, 56);
    ctx.strokeStyle = PALETTE.hudDim;
    ctx.lineWidth = 2;
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 16px sans-serif';
    ctx.textAlign = 'center';
    // Tick every 15 degrees of absolute heading, so N/E/S/W and the
    // degree numbers always land on the strip whatever the heading is.
    const centreHeading = plane.heading;
    const startHeading = Math.floor((centreHeading - 180) / 15) * 15;
    for (let h = startHeading; h <= centreHeading + 180; h += 15) {
      const heading = ((h % 360) + 360) % 360;
      const x = this.cx + (h - centreHeading) * 2.4;
      const major = heading % 45 === 0;
      ctx.beginPath();
      ctx.moveTo(x, compassY + 10);
      ctx.lineTo(x, compassY + (major ? -4 : 4));
      ctx.stroke();
      if (major) {
        const label = heading === 0 ? 'N' : heading === 90 ? 'E' : heading === 180 ? 'S' : heading === 270 ? 'W' : String(heading);
        ctx.fillText(label, x, compassY + 24);
      }
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.ring;
    ctx.beginPath();
    ctx.moveTo(this.cx, 12);
    ctx.lineTo(this.cx - 7, 2);
    ctx.lineTo(this.cx + 7, 2);
    ctx.closePath();
    ctx.fill();
    // Right readouts: altitude, speed, heading.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(`ALT ${Math.max(0, Math.round(plane.y * 10))} ft`, VIEW.width - 18, 26);
    ctx.fillText(`SPD ${Math.round(plane.speed)} kt`, VIEW.width - 18, 52);
    // Time remaining, when the sortie is timed.
    if (world.mission.timeLimit > 0) {
      const left = Math.max(0, world.mission.timeLimit - plane.missionTime);
      ctx.fillStyle = left < 20 ? PALETTE.danger : PALETTE.hud;
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`TIME ${Math.ceil(left)}s`, this.cx, 92);
    }
    // Instrument panel along the bottom.
    this.drawPanel(world, ui);
    // Transient message, centre screen.
    if (world.messageTimer > 0 && world.message) {
      ctx.globalAlpha = Math.min(1, world.messageTimer);
      ctx.fillStyle = PALETTE.hud;
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(world.message, this.cx, 150);
      ctx.globalAlpha = 1;
    }
    // Warnings.
    const warnings = [];
    if (plane.stalled) warnings.push('STALL — THROTTLE UP');
    if (plane.fuel < 20) warnings.push('LOW FUEL');
    if (plane.y < 26 && plane.pitch < 0) warnings.push('PULL UP');
    if (plane.damage > 0) warnings.push(`DAMAGE ${plane.damage}/${FLIGHT.maxDamage}`);
    if (warnings.length > 0 && Math.floor(this.time * 3) % 2 === 0) {
      ctx.fillStyle = PALETTE.danger;
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(warnings.join('  •  '), this.cx, 196);
    }
    // Ring flash on a hit.
    if (plane.flashTimer > 0) {
      ctx.strokeStyle = `rgba(255,176,58,${plane.flashTimer * 2})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(6, 6, VIEW.width - 12, VIEW.height - 12);
    }
  }

  drawPanel(world, ui) {
    const ctx = this.ctx;
    const plane = world.state;
    const panelY = VIEW.height - 108;
    ctx.fillStyle = 'rgba(12,9,22,0.82)';
    ctx.fillRect(0, panelY, VIEW.width, 108);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, panelY, VIEW.width, 3);
    const gauge = (x, y, radius, label, drawFace) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      drawFace(radius);
      ctx.fillStyle = PALETTE.hudDim;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(label, 0, radius + 14);
      ctx.restore();
    };
    // Artificial horizon.
    gauge(90, panelY + 46, 38, 'ATTITUDE', (radius) => {
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, radius - 3, 0, TAU);
      ctx.clip();
      ctx.rotate((-plane.roll * Math.PI) / 180);
      const pitchOffset = clamp(plane.pitch, -20, 20) * 1.4;
      ctx.fillStyle = '#7ec8f0';
      ctx.fillRect(-radius, -radius + pitchOffset, radius * 2, radius);
      ctx.fillStyle = '#8a5a2e';
      ctx.fillRect(-radius, pitchOffset, radius * 2, radius);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-radius, pitchOffset);
      ctx.lineTo(radius, pitchOffset);
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = '#ffd76a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-4, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
    });
    // Altimeter dial.
    gauge(190, panelY + 46, 38, 'ALTITUDE', (radius) => {
      const fraction = plane.y / FLIGHT.maxAltitude;
      const angle = -Math.PI * 0.75 + fraction * Math.PI * 1.5;
      ctx.strokeStyle = PALETTE.hud;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * (radius - 8), Math.sin(angle) * (radius - 8));
      ctx.stroke();
      ctx.fillStyle = PALETTE.hud;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(plane.y * 10)), 0, 6);
    });
    // Speed dial.
    gauge(290, panelY + 46, 38, 'AIRSPEED', (radius) => {
      const fraction = (plane.speed - FLIGHT.minSpeed) / (FLIGHT.maxSpeed - FLIGHT.minSpeed);
      const angle = -Math.PI * 0.75 + clamp(fraction, 0, 1) * Math.PI * 1.5;
      ctx.strokeStyle = plane.stalled ? PALETTE.danger : PALETTE.hud;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(angle) * (radius - 8), Math.sin(angle) * (radius - 8));
      ctx.stroke();
      ctx.fillStyle = PALETTE.hud;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.round(plane.speed)), 0, 6);
    });
    // Fuel bar.
    const fuelX = 360;
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('FUEL', fuelX, panelY + 18);
    ctx.fillStyle = '#241a30';
    ctx.fillRect(fuelX, panelY + 26, 120, 16);
    ctx.fillStyle = plane.fuel < 20 ? PALETTE.danger : PALETTE.ringFuel;
    ctx.fillRect(fuelX, panelY + 26, 120 * (plane.fuel / FLIGHT.fuelCapacity), 16);
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(`${Math.round(plane.fuel)}%`, fuelX + 126, panelY + 39);
    // Throttle bar.
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('THROTTLE', fuelX, panelY + 62);
    ctx.fillStyle = '#241a30';
    ctx.fillRect(fuelX, panelY + 70, 120, 16);
    ctx.fillStyle = PALETTE.ring;
    ctx.fillRect(fuelX, panelY + 70, 120 * plane.throttle, 16);
    ctx.fillStyle = PALETTE.hud;
    ctx.fillText(`${Math.round(plane.throttle * 100)}%`, fuelX + 126, panelY + 83);
    // Damage pips.
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText('HULL', fuelX + 190, panelY + 18);
    for (let index = 0; index < FLIGHT.maxDamage; index += 1) {
      ctx.fillStyle = index < plane.damage ? PALETTE.danger : PALETTE.ringFuel;
      ctx.beginPath();
      ctx.arc(fuelX + 200 + index * 22, panelY + 34, 7, 0, TAU);
      ctx.fill();
    }
    // Mission goal, right side of the panel.
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hud;
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText(world.mission.goal, VIEW.width - 20, panelY + 34);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '13px sans-serif';
    ctx.fillText('SHIFT throttle up  •  CTRL throttle down  •  SPACE boost  •  P pause  •  M mute', VIEW.width - 20, panelY + 58);
    ctx.fillText('Arrows / WASD fly  •  mouse steers  •  R restart sortie', VIEW.width - 20, panelY + 80);
  }

  drawOverlay(world, ui) {
    const ctx = this.ctx;
    const plane = world.state;
    if (world.screen === SCREEN_PLAY) return;
    const dim = (alpha) => {
      ctx.fillStyle = `rgba(8,6,18,${alpha})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    };
    const card = (x, y, width, height) => {
      ctx.fillStyle = 'rgba(14,10,26,0.92)';
      ctx.fillRect(x, y, width, height);
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, y, width, height);
    };
    const title = (text, y, size = 54) => {
      ctx.fillStyle = PALETTE.hud;
      ctx.font = `bold ${size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(text, this.cx, y);
    };
    const line = (text, y, size = 19, color = PALETTE.hudDim) => {
      ctx.fillStyle = color;
      ctx.font = `${size}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(text, this.cx, y);
    };
    if (world.screen === SCREEN_TITLE) {
      dim(0.45);
      title('EMBER SKY', 150, 84);
      ctx.fillStyle = PALETTE.ring;
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('— CANYON COURIER —', this.cx, 196);
      line('Three sorties down Ember Canyon. Rings, storms, night cargo — and one runway.', 236, 19, PALETTE.hud);
      card(this.cx - 330, 268, 660, 250);
      MISSIONS.forEach((mission, index) => {
        const y = 306 + index * 62;
        ctx.textAlign = 'left';
        ctx.fillStyle = PALETTE.hud;
        ctx.font = 'bold 19px sans-serif';
        ctx.fillText(`${index + 1}. ${mission.name}`, this.cx - 306, y);
        ctx.fillStyle = PALETTE.hudDim;
        ctx.font = '15px sans-serif';
        ctx.fillText(mission.briefing, this.cx - 306, y + 22);
      });
      line('ENTER — take off   •   Arrows / WASD — fly   •   SHIFT / CTRL — throttle   •   SPACE — boost', 566, 18, PALETTE.hud);
      line('Mouse steers, touch drags. Fly the rings. Mind the balloons. Land it like you mean it.', 594, 16);
      if (this.best > 0) line(`BEST CAMPAIGN SCORE  ${this.best}`, 632, 18, PALETTE.ring);
      line('An original game — no borrowed planes, no borrowed skies.', 668, 14);
      return;
    }
    if (world.screen === SCREEN_BRIEFING) {
      dim(0.55);
      card(this.cx - 330, 210, 660, 300);
      title(world.mission.name, 268, 30);
      ctx.fillStyle = PALETTE.hud;
      ctx.font = '18px sans-serif';
      ctx.textAlign = 'center';
      const words = world.mission.briefing.split(' ');
      let row = '';
      let y = 316;
      for (const word of words) {
        if ((row + word).length > 52) {
          ctx.fillText(row, this.cx, y);
          row = '';
          y += 26;
        }
        row += `${word} `;
      }
      ctx.fillText(row, this.cx, y);
      line(`GOAL: ${world.mission.goal}`, y + 52, 19, PALETTE.ring);
      line('ENTER — fly this sortie', y + 96, 20, PALETTE.hud);
      return;
    }
    if (world.screen === SCREEN_PAUSED) {
      dim(0.6);
      title('PAUSED', 330, 54);
      line('P — resume    •    R — restart sortie    •    M — mute', 390, 19, PALETTE.hud);
      return;
    }
    if (world.screen === SCREEN_MISSION_DONE) {
      dim(0.55);
      card(this.cx - 300, 220, 600, 290);
      title('SORTIE COMPLETE', 286, 40);
      line(world.mission.name, 330, 19, PALETTE.hud);
      line(`Sortie score  ${plane.score}     •     Campaign so far  ${world.totalScore}`, 378, 20, PALETTE.ring);
      line(world.message || '', 420, 18);
      line('ENTER — next sortie', 470, 20, PALETTE.hud);
      return;
    }
    if (world.screen === SCREEN_CRASHED) {
      dim(0.6);
      title('DOWN IN THE CANYON', 300, 46);
      line(world.message || 'CRASHED', 352, 26, PALETTE.danger);
      line(`Sortie score  ${plane.score}     •     Rings ${plane.ringsHit}/${world.mission.rings}`, 398, 19, PALETTE.hud);
      line('R — fly it again    •    ENTER — retry', 452, 20, PALETTE.hud);
      return;
    }
    if (world.screen === SCREEN_CAMPAIGN_DONE) {
      dim(0.55);
      card(this.cx - 330, 180, 660, 360);
      title('COURIER OF EMBER CANYON', 248, 38);
      line('All three sorties flown. The canyon remembers.', 292, 19, PALETTE.hud);
      line(`FINAL SCORE  ${world.totalScore}`, 352, 30, PALETTE.ring);
      line(`Best ring combo  x${world.bestCombo}     •     Rings ${plane.ringsHit}/${world.mission.rings}`, 398, 18);
      line('ENTER — fly the campaign again', 492, 20, PALETTE.hud);
      return;
    }
  }
}
