import React, { useLayoutEffect, useRef } from 'react'
import { prepare, paintPoly } from './poly-paint'
import { faces, core, radius, pose, projectPoint, rollDelay, rollDuration } from './die-geometry'

// Paint in units of one die. A canvas per die keeps the tray responsive without
// allocating a separate WebGL context for each of up to twenty dice.
function shadow(ctx, x, y, width, depth, opacity) {
  ctx.save()
  ctx.translate(x, y)
  ctx.scale(width, depth)
  const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1)
  fade.addColorStop(0, 'rgba(0,16,12,' + opacity + ')')
  fade.addColorStop(0.58, 'rgba(0,15,11,' + opacity * 0.65 + ')')
  fade.addColorStop(1, 'rgba(0,16,12,0)')
  ctx.fillStyle = fade
  ctx.fillRect(-1, -1, 2, 2)
  ctx.restore()
}

function pip(ctx, dot, light, single) {
  const x = (((dot - 1) % 3) - 1) * 0.278,
    y = (Math.floor((dot - 1) / 3) - 1) * 0.278
  const r = single ? 0.123 : 0.093
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(255,254,219,' + light * 0.72 + ')'
  ctx.lineWidth = 0.019
  ctx.stroke()
  const well = ctx.createRadialGradient(x + 0.25 * r, y + 0.4 * r, 0, x, y, r)
  well.addColorStop(0, 'hsl(20,38%,' + (12 + light * 8) + '%)')
  well.addColorStop(1, '#201714')
  ctx.fillStyle = well
  ctx.fill()
}

function facePlane(ctx, face, normal, projected, hue) {
  // Each face is a real plane, so its pips foreshorten with the same projection.
  const [x, y, z] = normal
  const [nx, ny, nz] = projectPoint(normal)
  if (nz < 0.005) return
  const u = projected[face.axis === 0 ? 2 : 0],
    v = projected[face.axis === 1 ? 2 : 1]
  const light = Math.max(0, 0.89 * y - 0.38 * x + 0.22 * z)
  const paint = (level) => 'hsl(' + hue + ', ' + (hue < 50 ? 95 : 75) + '%, ' + level + '%)'
  const base = 34 + light * 38
  function plane(distance) {
    ctx.save()
    ctx.transform(u[0], u[1], v[0], v[1], nx * distance, ny * distance)
  }
  // Draw rounded edges in cross-sections from the bevel to the flat face.
  for (let j = 0; j <= 5; j++) {
    const angle = (j * Math.PI) / 10
    const edge = radius * Math.cos(angle),
      offset = radius * (1 - Math.sin(angle))
    const half = core + edge
    plane(0.5 - offset)
    ctx.beginPath()
    const r = Math.max(edge, 0.012)
    const h = half - r
    ctx.moveTo(-h, -h)
    ctx.lineTo(h, -h)
    ctx.lineTo(h, h)
    ctx.lineTo(-h, h)
    ctx.closePath()
    ctx.lineJoin = 'round'
    ctx.lineWidth = 2 * r
    const tone = paint(base - 8 + 2 * j)
    ctx.fillStyle = ctx.strokeStyle = tone
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  plane(0.5)
  const finish = ctx.createLinearGradient(-0.35, -0.53, 0.38, 0.52)
  finish.addColorStop(0, paint(base + 10))
  finish.addColorStop(0.55, paint(base + 1))
  finish.addColorStop(1, paint(base - 4))
  ctx.fillStyle = finish
  ctx.beginPath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 0.2
  ctx.rect(-0.34, -0.34, 0.68, 0.68)
  ctx.strokeStyle = finish
  ctx.stroke()
  ctx.fill()
  for (const dot of face.dots) pip(ctx, dot, light, face.value === 1)
  ctx.restore()
}

function drawCube(ctx, value, index, hue, t) {
  const { axes, center, height, x, z } = pose(value, index, t)
  const projected = axes.map(projectPoint)
  shadow(ctx, x + 0.14 + height * 0.16, z + 0.27, 0.91 + height * 0.18, 0.69, 0.48 - height * 0.34)
  shadow(ctx, x + 0.035, z + 0.25, 0.7, 0.62, 0.64 * Math.max(0, 1 - height * 3))
  ctx.translate(center[0], center[1])
  // The silhouette is the projected inner cube dilated by the edge radius.
  const edges = projected.flatMap(([a, b]) => [
    [a, b],
    [-a, -b],
  ])
  edges.sort(([a, b], [c, d]) => Math.atan2(b, a) - Math.atan2(d, c))
  let px = 0,
    py = 0
  for (const [a, b] of edges.slice(0, 3)) {
    px -= a * core
    py -= b * core
  }
  ctx.beginPath()
  ctx.moveTo(px, py)
  for (const [a, b] of edges) {
    px += 2 * a * core
    py += 2 * b * core
    ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 2 * radius
  ctx.fillStyle = ctx.strokeStyle = 'hsl(' + hue + ',85%,40%)'
  ctx.stroke()
  ctx.fill()
  for (const face of [...faces].sort(
    (a, b) => projected[a.axis][2] * a.sign - projected[b.axis][2] * b.sign,
  )) {
    const normal = axes[face.axis].map((n) => n * face.sign)
    facePlane(ctx, face, normal, projected, hue)
  }
}

export function DieCanvas({ sides, value, digits, symbol, index, hue, rolling }) {
  const ref = useRef(null)
  useLayoutEffect(() => {
    const canvas = ref.current
    const context = canvas.getContext('2d')
    const model = sides === 6 && !symbol ? null : prepare({ sides, value, digits, symbol })
    const start = performance.now() + rollDelay(index)
    let frame, size
    function render() {
      const t = rolling ? Math.min(1, Math.max(0, (performance.now() - start) / rollDuration)) : 1
      context.setTransform(size, 0, 0, size, size * 1.25, size * 1.75)
      context.clearRect(-1.25, -1.75, 2.5, 3)
      if (model) paintPoly(context, model, index, hue, t, shadow)
      else drawCube(context, value, index, hue, t)
      if (t < 1) frame = requestAnimationFrame(render)
    }
    function resize() {
      cancelAnimationFrame(frame)
      size = Math.max(
        48,
        Math.min(480, 2 * Math.ceil((canvas.clientWidth / 5) * Math.max(2, window.devicePixelRatio))),
      )
      canvas.width = size * 2.5
      canvas.height = size * 3
      render()
    }
    resize()
    const observer = window.ResizeObserver && new ResizeObserver(resize)
    observer?.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      observer?.disconnect()
    }
  }, [value, sides, digits, symbol, index, hue, rolling])
  return <canvas className="table-cube" ref={ref} />
}
