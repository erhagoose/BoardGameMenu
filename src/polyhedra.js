// Y points up. A face has a local right/down frame for the engraved text.
import { pose, projectPoint } from './die-geometry.js'

const add = (a, b) => a.map((n, i) => n + b[i])
const sub = (a, b) => a.map((n, i) => n - b[i])
const mul = (a, k) => a.map((n) => n * k)
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = ([x, y, z], [a, b, c]) => [y * c - z * b, z * a - x * c, x * b - y * a]
const unit = (a) => mul(a, 1 / Math.hypot(...a))
const mean = (points) => mul(points.reduce(add), 1 / points.length)
const range = (n) => Array.from({ length: n }, (_, i) => i)
const signs = [-1, 1]
const cache = new Map()

// For the small solids (at most 20 vertices) a supporting plane through
// three vertices finds the whole polygon, including any coplanar corners.
function hull(vertices) {
  const polygons = new Map()
  vertices.forEach((a, i) => {
    for (let j = i + 1; j < vertices.length; j++) {
      for (let k = j + 1; k < vertices.length; k++) {
        const n = cross(sub(vertices[j], a), sub(vertices[k], a))
        if (Math.hypot(...n) < 1e-8) continue
        const offsets = vertices.map((p) => dot(n, sub(p, a)))
        if (Math.max(...offsets) > 1e-8 && Math.min(...offsets) < -1e-8) continue
        const ids = offsets.flatMap((d, id) => (Math.abs(d) < 1e-8 ? [id] : []))
        polygons.set(ids.join(','), ids)
      }
    }
  })
  return [...polygons.values()]
}

function solid(sides) {
  const phi = (1 + Math.sqrt(5)) / 2
  const vertices = []
  if (sides === 8) {
    for (const i of range(3))
      for (const s of signs) vertices.push(range(3).map((j) => (i === j ? s : 0)))
  } else if (sides === 10) {
    // Pentagonal trapezohedron, with the ring height chosen for planar kites.
    const c = Math.cos(Math.PI / 5)
    vertices.push([0, 1, 0], [0, -1, 0])
    for (const i of range(10)) {
      const a = (i * Math.PI) / 5
      vertices.push([0.86 * Math.cos(a), ((-1) ** i * (1 - c)) / (1 + c), 0.86 * Math.sin(a)])
    }
  } else {
    for (const a of signs)
      for (const b of signs) {
        if (sides === 4) vertices.push([a, b, a * b])
        if (sides === 12 || sides === 6) for (const c of signs) vertices.push([a, b, c])
        if (sides === 12 || sides === 20) {
          const u = sides === 12 ? a / phi : a,
            v = b * phi
          vertices.push([0, u, v], [v, 0, u], [u, v, 0])
        }
      }
  }
  const radius = { 4: 0.81, 6: 0.77, 8: 0.75, 10: 0.78, 12: 0.71, 20: 0.72 }[sides]
  const scale = radius / Math.max(...vertices.map((v) => Math.hypot(...v)))
  return vertices.map((p) => mul(p, scale))
}

function prism(count, radius, half, coin) {
  const vertices = signs.flatMap((s) =>
    range(count).map((i) => {
      const a = (2 * Math.PI * i) / count
      return [radius * Math.cos(a), s * half, radius * Math.sin(a)]
    }),
  )
  const walls = range(count).map((i) => {
    const next = (i + 1) % count
    return [i, next, next + count, i + count]
  })
  const caps = [range(count), range(count).map((i) => i + count)]
  return { vertices, polygons: coin ? [...caps, ...walls] : [...walls, ...caps] }
}

function frame(normal, up) {
  const v = unit(sub(mul(normal, dot(normal, up)), up))
  return { normal, u: cross(normal, v), v }
}

export function modelFor(sides) {
  if (cache.has(sides)) return cache.get(sides)
  let vertices, polygons
  if (sides === 2) ({ vertices, polygons } = prism(36, 0.6, 0.09, true))
  else if ([4, 6, 8, 10, 12, 20].includes(sides)) {
    vertices = solid(sides)
    polygons = hull(vertices)
  } else {
    // An even ring gives each custom barrel face a flat opposite support.
    const count = sides % 2 ? sides * 2 : sides
    ;({ vertices, polygons } = prism(count, 0.59, 0.47, false))
  }
  const faces = polygons.map((ids, i) => {
    const pts = ids.map((j) => vertices[j])
    const center = mean(pts)
    let n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0])))
    if (dot(n, center) < 0) n = mul(n, -1)
    const up = ids.length === 4 && sides !== 10 ? [0, 1, 0] : sub(pts[0], center)
    const axes = frame(n, Math.abs(dot(n, up)) > 0.9999 ? [0, 0, 1] : up)
    const angle = (p) => Math.atan2(dot(sub(p, center), axes.v), dot(sub(p, center), axes.u))
    ids.sort((a, b) => angle(vertices[a]) - angle(vertices[b]))
    const numbered = i < sides || (sides !== 2 && i < polygons.length - 2)
    return { ...axes, center, ids, value: numbered ? (i % sides) + 1 : 0 }
  })
  // Number opposite faces in complementary pairs on the regular solids.
  if ([8, 10, 12, 20].includes(sides)) {
    let next = 1
    for (const f of faces) f.value = 0
    for (const f of faces)
      if (!f.value) {
        f.value = next++
        faces.find((g) => dot(f.normal, g.normal) < -0.999999).value = sides + 1 - f.value
      }
  }
  const model = { vertices, faces, sides }
  cache.set(sides, model)
  return model
}

export function orient(model, value) {
  const { vertices, faces, sides } = model
  const target = faces.find((f) => f.value === value)
  const apex = vertices[value - 1]
  const { u, normal, v } = sides === 4 ? frame(unit(apex), vertices[value % 4]) : target
  const align = (p) => [dot(u, p), dot(normal, p), dot(v, p)]
  const aligned = vertices.map(align)
  const planes = faces.map((f) => {
    const normal = align(f.normal)
    const e = { ...f, normal, center: align(f.center), u: align(f.u), v: align(f.v) }
    if (sides === 4) {
      // A D4 rests on a face; read the vertex shared by the three upright faces.
      e.corners = f.ids.map((id) => {
        const tip = aligned[id]
        return {
          ...frame(normal, sub(tip, e.center)),
          center: add(mul(tip, 0.56), mul(e.center, 0.44)),
          value: id + 1,
        }
      })
    }
    return e
  })
  return { vertices: aligned, faces: planes, sides }
}

export function polyPose(model, index, t) {
  const yaw = model.sides === 4 || model.sides === 8 ? 0.28 : 0.095
  const { axes, height, x, z } = pose(1, index, t, (index % 2 ? 1 : -1) * yaw)
  const rotate = ([a, b, c]) => axes[0].map((v, i) => v * a + axes[1][i] * b + axes[2][i] * c)
  const world = model.vertices.map(rotate)
  const support = -Math.min(...world.map((p) => p[1]))
  const center = projectPoint([x, support - 0.5 + height, z])
  return { rotate, center, height, x, z, support, world }
}
