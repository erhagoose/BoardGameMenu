// World coordinates: Y is up, Z points towards the near edge of the table.
// Opposite faces add to seven. Rotate the rolled face onto +Y before tumbling.
export const faces = [
  { value: 1, axis: 1, sign: 1, dots: [5] },
  { value: 6, axis: 1, sign: -1, dots: [1, 3, 4, 6, 7, 9] },
  { value: 2, axis: 2, sign: 1, dots: [1, 9] },
  { value: 5, axis: 2, sign: -1, dots: [1, 3, 5, 7, 9] },
  { value: 3, axis: 0, sign: 1, dots: [1, 5, 9] },
  { value: 4, axis: 0, sign: -1, dots: [1, 3, 7, 9] },
]
export const rollDuration = 1540
export const rollDelay = (index) => (index % 5) * 32
export const rollTime = rollDuration + rollDelay(4)
const rad = Math.PI / 180
const tilt = 24 * rad
const cos = Math.cos(tilt),
  sin = Math.sin(tilt)
export const radius = 0.115
export const core = 0.5 - radius

// Orthographic camera looking down at 66° above the table.
export function projectPoint([x, y, z]) {
  return [x, z * cos - y * sin, y * cos + z * sin]
}

// Free flight and two successively smaller parabolic bounces.
function flight(t) {
  if (t < 0.46) {
    const u = t / 0.46
    return (1 - u) * (0.63 + 1.44 * u)
  }
  if (t < 0.74) {
    const u = (t - 0.46) / 0.28
    return 0.84 * u * (1 - u)
  }
  if (t < 0.9) {
    const u = (t - 0.74) / 0.16
    return 0.26 * u * (1 - u)
  }
  return 0
}

export function pose(value, index, t, heading) {
  const dir = index % 2 ? 1 : -1
  const yaw = (heading ?? dir * (14 + ((value * 5 + index * 7) % 13)) * rad) + dir * 2.3 * (1 - t) ** 2
  const spin = (1 - t) ** 2
  const rock = t < 0.74 ? 0 : Math.sin(((t - 0.74) * Math.PI * 3) / 0.26) * (1 - t) * 0.9
  const pitch = [0, 0, -90, 0, 0, 90, 180][value] * rad + 11.5 * spin + rock
  const roll = [0, 0, 0, 90, -90, 0, 0][value] * rad + dir * (5.6 * spin - rock * 0.8)
  const cx = Math.cos(pitch),
    sx = Math.sin(pitch)
  const cz = Math.cos(roll),
    sz = Math.sin(roll)
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw)
  // Rotated basis vectors, shared by the face planes, pips and contact shadow.
  const axes = [
    [cz, sz, 0],
    [-cx * sz, cx * cz, sx],
    [sx * sz, -sx * cz, cx],
  ].map(([x, y, z]) => [cy * x + sy * z, y, cy * z - sy * x])
  const height = flight(t)
  const support = core * axes.reduce((sum, a) => sum + Math.abs(a[1]), 0) + radius
  const x = dir * 0.11 * Math.sin(t * Math.PI * 2) * (1 - t)
  const z = -0.15 * spin
  const center = projectPoint([x, support - 0.5 + height, z])
  return { axes, center, height, x, z, support }
}
