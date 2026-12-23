import { projectPoint } from './die-geometry.js'
import { modelFor, orient, polyPose } from './polyhedra.js'

// A percentile roll is one result represented by two independent place values.
export function diceParts(sides, value) {
  if (sides === 100)
    return [
      { sides: 10, value: Math.floor((value % 100) / 10) + 1, digits: 2 },
      { sides: 10, value: (value % 10) + 1, digits: 1 },
    ]
  if (!sides || sides > 24) return [{ sides: 6, value: 1, symbol: String(value) }]
  return [{ sides, value }]
}
export function prepare(part) {
  return { ...orient(modelFor(part.sides), part.value), ...part }
}

function path(ctx, points) {
  ctx.beginPath()
  for (const [x, y] of points) ctx.lineTo(x, y)
  ctx.closePath()
}

function print(ctx, frame, project, text, height, width, primary) {
  const [a, b] = project(frame.u),
    [c, d] = project(frame.v),
    [x, y] = project(frame.center)
  const scale = height / 100
  ctx.save()
  ctx.transform(a * scale, b * scale, c * scale, d * scale, x, y)
  ctx.font = '800 100px "Trebuchet MS", Arial, sans-serif'
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  const chars = Array.from(text)
  const rows = chars.length > 4 ? 3 : chars.length > 2 && !/^\d+$/.test(text) ? 2 : 1
  const column = Math.ceil(chars.length / rows)
  for (let j = 0; j < rows; j++) {
    const line = chars.slice(j * column, (j + 1) * column).join('')
    const offset = (j - (rows - 1) / 2) * 105 + 5
    ctx.fillStyle = 'rgba(255,255,232,.48)'
    ctx.fillText(line, 0, offset + 4, width / scale)
    ctx.fillStyle = primary ? '#221b17' : 'rgba(34,21,18,.65)'
    ctx.fillText(line, 0, offset, width / scale)
    if (line === '6' || line === '9') ctx.fillRect(-17, offset + 39, 34, 5)
  }
  ctx.restore()
}

export function paintPoly(ctx, model, index, hue, t, shadow) {
  const { sides, digits, symbol } = model
  const { rotate, center, height, x, z, world } = polyPose(model, index, t)
  const project = (p) => projectPoint(rotate(p))
  const points = world.map(projectPoint)
  shadow(ctx, x + 0.14 + height * 0.15, z + 0.27, 0.88 + height * 0.2, 0.63, 0.47 - height * 0.32)
  shadow(ctx, x + 0.03, z + 0.23, 0.7, 0.55, 0.7 * Math.max(0, 1 - height * 3))
  ctx.translate(center[0], center[1])
  ctx.lineJoin = 'round'
  const paint = (l) => 'hsl(' + hue + ',' + (hue < 50 ? 92 : 74) + '%,' + l + '%)'
  for (const f of model.faces) {
    const normal = rotate(f.normal)
    const depth = projectPoint(normal)[2]
    if (depth <= 0.001) continue
    const outline = f.ids.map((i) => points[i])
    const [cx, cy] = project(f.center)
    const top = normal[1] > 0.98
    const lit = Math.max(-0.45, normal[1] * 0.87 - normal[0] * 0.44 + normal[2] * 0.04)
    const base = 40 + lit * 34
    const bevel = sides === 2 && !f.value ? 0.02 : 0.065
    const inset = outline.map(([a, b]) => [a + (cx - a) * bevel, b + (cy - b) * bevel])
    path(ctx, outline)
    ctx.fillStyle = ctx.strokeStyle = paint(base - 14)
    ctx.lineWidth = 0.013
    ctx.stroke()
    ctx.fill()
    // Catch the light on the upper left lip of each facet.
    for (let i = 0; i < outline.length; i++) {
      const k = (i + 1) % outline.length
      const [a, b] = outline[i],
        [c, d] = outline[k]
      const shine = (cx - (a + c) / 2) * 0.65 + cy - (b + d) / 2
      path(ctx, [outline[i], outline[k], inset[k], inset[i]])
      ctx.fillStyle = paint(base + (shine > 0 ? 14 : -8))
      ctx.fill()
    }
    const finish = ctx.createLinearGradient(cx - 0.35, cy - 0.42, cx + 0.35, cy + 0.4)
    finish.addColorStop(0, paint(base + 13))
    finish.addColorStop(0.5, paint(base + 2))
    finish.addColorStop(1, paint(base - 5))
    path(ctx, inset)
    ctx.fillStyle = finish
    ctx.fill()
    if (depth < 0.12 || !f.value) continue
    if (sides === 2) {
      const [a, b] = project(f.u),
        [c, d] = project(f.v)
      ctx.save()
      ctx.transform(a, b, c, d, cx, cy)
      ctx.strokeStyle = paint(base - 21)
      ctx.lineWidth = 0.018
      ctx.beginPath()
      ctx.arc(0, 0, 0.49, 0, 2 * Math.PI)
      ctx.stroke()
      ctx.restore()
    }
    if (sides === 4) {
      for (const corner of f.corners) {
        const high = world[corner.value - 1][1] > 0.76
        print(ctx, corner, project, String(corner.value), high ? 0.42 : 0.245, 0.28, high)
      }
      continue
    }
    if (symbol) {
      const count = Array.from(symbol).length
      print(
        ctx,
        f,
        project,
        f.value === 1 ? symbol : '✦',
        f.value !== 1 ? 0.38 : count > 4 ? 0.205 : count > 2 ? 0.29 : 0.49,
        0.74,
        top,
      )
      continue
    }
    const label = digits ? String(f.value - 1) + (digits === 2 ? '0' : '') : String(f.value)
    const size = { 2: 0.68, 8: 0.5, 10: 0.41, 12: 0.43, 20: 0.32 }[sides] || Math.min(0.38, 2.25 / sides)
    const width = { 2: 0.7, 8: 0.51, 10: 0.46, 12: 0.54, 20: 0.31 }[sides] || 0.78
    const prominence = top ? 1 : 0.73
    print(ctx, f, project, label, size * prominence, width * prominence, top)
  }
}
