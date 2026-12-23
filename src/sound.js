import { rollDuration, rollDelay } from './die-geometry.js'

export function chime(ctx) {
  if (!ctx || ctx.state !== 'running') return
  for (const [i, hz] of [659, 880, 1046].entries()) {
    const tone = ctx.createOscillator(),
      gain = ctx.createGain()
    const t = ctx.currentTime + 0.17 * i
    tone.frequency.value = hz
    gain.gain.setValueAtTime(0, t)
    gain.gain.linearRampToValueAtTime(0.12, t + 0.012)
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.6)
    tone.connect(gain).connect(ctx.destination)
    tone.start(t)
    tone.stop(t + 0.62)
  }
}

// Sum a brief noisy attack, the tabletop resonance and a harder plastic click.
// The three contacts correspond to the end of each flight in die-geometry.
export function rollSamples(rate, dice, motion, random = Math.random) {
  const samples = new Float32Array(Math.ceil(rate * (motion ? 1.72 : 0.25)))
  const moving = dice.flatMap((d, i) => (d.held ? [] : [i]))
  const level = 0.29 / Math.sqrt(moving.length || 1)
  for (const index of moving) {
    const pitch = 0.85 + random() * 0.3
    for (const [impact, amp] of [
      [0.46, 1],
      [0.74, 0.55],
      [0.9, 0.28],
    ]) {
      const at = motion ? (rollDuration * impact + rollDelay(index)) / 1000 : (impact - 0.46) * 0.19
      const start = Math.floor((at + random() * 0.01) * rate)
      const freq = pitch * (1 + random() * 0.13) * Math.PI * 2
      for (let n = 0; n < rate * 0.092; n++) {
        const t = n / rate
        const knock = Math.sin(freq * 397 * t) * Math.exp(-68 * t)
        const click = (Math.sin(freq * 1342 * t) + Math.sin(freq * 2111 * t) * 0.65) * Math.exp(-125 * t)
        const attack = (random() * 2 - 1) * Math.exp(-235 * t)
        samples[start + n] +=
          level * amp * (knock + 0.57 * click + 0.82 * attack) * Math.min(1, t * 3600)
      }
    }
  }
  return samples.map((x) => Math.tanh(x))
}

export function clatter(ctx, dice, motion) {
  if (!ctx || ctx.state !== 'running') return
  const samples = rollSamples(ctx.sampleRate, dice, motion)
  const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate)
  buffer.getChannelData(0).set(samples)
  const source = ctx.createBufferSource()
  source.buffer = buffer
  source.connect(ctx.destination)
  source.start()
}
