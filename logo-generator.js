const fs = require('fs')
const path = require('path')
const crypto = require('crypto')

const GENERATED_DIR = path.join(__dirname, 'generated')

if (!fs.existsSync(GENERATED_DIR)) {
  fs.mkdirSync(GENERATED_DIR, { recursive: true })
}

function hashString(str) {
  let h = 5381
  const s = String(str)
  for (let i = 0; i < s.length; i++) {
    h = ((h << 5) + h) ^ s.charCodeAt(i)
  }
  return h >>> 0
}

function hashBuffer(buf) {
  return parseInt(crypto.createHash('sha256').update(buf).digest('hex').slice(0, 8), 16)
}

function createRng(seed) {
  let s = seed >>> 0
  return function next() {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function synthesizeDemoBuffer(demo) {
  const buf = Buffer.alloc(8192)
  for (let i = 0; i < buf.length; i++) {
    if (demo === 'pulse') {
      buf[i] = 128 + Math.floor(Math.sin(i / 6) * 70 + Math.sin(i / 17) * 25)
    } else {
      buf[i] = 128 + Math.floor(Math.sin(i / 48) * 28 + Math.cos(i / 90) * 12)
    }
  }
  return buf
}

function analyzeAudioBuffer(buffer, filename, demo) {
  if (demo === 'pulse' || demo === 'calm') {
    const demoBuf = synthesizeDemoBuffer(demo)
    const base = analyzeAudioBuffer(demoBuf, filename || demo, null)
    base.demo = demo
    base.mood = demo === 'pulse' ? 'energetic' : 'peaceful'
    return base
  }

  const len = buffer.length || 1
  let sum = 0
  let sumSq = 0
  let peaks = 0
  let prev = 128
  const step = Math.max(1, Math.floor(len / 12000))
  let samples = 0

  for (let i = 0; i < len; i += step) {
    const v = buffer[i]
    const a = Math.abs(v - 128)
    sum += a
    sumSq += a * a
    if ((v - 128) * (prev - 128) < 0) peaks++
    prev = v
    samples++
  }

  const mean = sum / samples
  const variance = Math.max(0, sumSq / samples - mean * mean)
  const energy = Math.min(1, mean / 72)
  const rhythm = Math.min(1, (peaks / samples) * 10)
  const texture = Math.min(1, Math.sqrt(variance) / 48)
  const seed = (hashBuffer(buffer) ^ hashString(filename || '')) >>> 0
  const hue = seed % 360

  return {
    seed: seed,
    energy: energy,
    rhythm: rhythm,
    texture: texture,
    hue: hue,
    calm: Math.max(0, 1 - energy * 0.75 - rhythm * 0.2),
    demo: null,
    mood: energy > 0.55 ? 'energetic' : rhythm > 0.45 ? 'dynamic' : 'peaceful'
  }
}

function hsl(h, s, l, a) {
  return 'hsla(' + Math.round(h) + ',' + s + '%,' + l + '%,' + (a == null ? 1 : a) + ')'
}

function describeStyle(fp, variant) {
  const shapes = [
    'Radial wave mark',
    'Harmonic ring logo',
    'Frequency arc badge',
    'Pulse orbit symbol',
    'Sonic bloom emblem',
    'Resonance loop seal',
    'Spectrum fold icon',
    'Tone field glyph'
  ]
  const tone = fp.energy > 0.6 ? 'Bold audio profile' : fp.rhythm > 0.5 ? 'Rhythmic profile' : 'Soft audio profile'
  return shapes[variant % shapes.length] + ' · ' + tone
}

function buildLogoSvg(fp, variant) {
  const rng = createRng((fp.seed + variant * 7919) >>> 0)
  const size = 512
  const cx = size / 2
  const cy = size / 2
  const hue = (fp.hue + variant * 37) % 360
  const hue2 = (hue + 40 + fp.energy * 80) % 360
  const layers = 3 + Math.floor(rng() * 4)
  const baseR = 80 + fp.energy * 90 + rng() * 40
  const points = 5 + Math.floor(rng() * 8)
  let paths = ''

  const bg = '<rect width="' + size + '" height="' + size + '" fill="' + hsl(hue, 22, 8 + fp.calm * 8) + '"/>'

  for (let L = 0; L < layers; L++) {
    const r = baseR - L * (18 + fp.texture * 12)
    const opacity = 0.35 + (layers - L) * 0.12
    const col = L % 2 === 0 ? hsl(hue2, 70, 52 + fp.energy * 18, opacity) : hsl(hue, 65, 48 + fp.calm * 20, opacity)
    const type = Math.floor(rng() * 4)

    if (type === 0) {
      paths += '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="' + (4 + fp.rhythm * 8) + '"/>'
    } else if (type === 1) {
      let d = 'M'
      for (let i = 0; i < points; i++) {
        const a = (i / points) * Math.PI * 2 + rng() * 0.4
        const wobble = 1 + Math.sin(i * 2 + fp.seed) * (0.15 + fp.texture * 0.2)
        const x = cx + Math.cos(a) * r * wobble
        const y = cy + Math.sin(a) * r * wobble
        d += (i === 0 ? '' : ' L') + x.toFixed(1) + ',' + y.toFixed(1)
      }
      d += ' Z'
      paths += '<path d="' + d + '" fill="' + col + '" fill-opacity="0.35" stroke="' + col + '" stroke-width="2"/>'
    } else if (type === 2) {
      const waveAmp = 12 + fp.energy * 40
      let d = 'M' + (cx - r)
      for (let x = cx - r; x <= cx + r; x += 8) {
        const t = (x - cx) / r
        const y = cy + Math.sin(t * 8 + variant + fp.rhythm * 6) * waveAmp * (1 - Math.abs(t) * 0.3)
        d += ' L' + x.toFixed(1) + ',' + y.toFixed(1)
      }
      paths += '<path d="' + d + '" fill="none" stroke="' + col + '" stroke-width="' + (3 + fp.energy * 4) + '" stroke-linecap="round"/>'
    } else {
      for (let i = 0; i < 3 + Math.floor(rng() * 3); i++) {
        const a = rng() * Math.PI * 2
        const x1 = cx + Math.cos(a) * (r * 0.3)
        const y1 = cy + Math.sin(a) * (r * 0.3)
        const x2 = cx + Math.cos(a) * r
        const y2 = cy + Math.sin(a) * r
        paths += '<line x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '" stroke="' + col + '" stroke-width="3" stroke-linecap="round"/>'
      }
    }
  }

  const core = '<circle cx="' + cx + '" cy="' + cy + '" r="' + (18 + fp.texture * 20) + '" fill="' + hsl(hue, 80, 65) + '"/>'

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size + ' ' + size + '" role="img">' +
    bg + paths + core + '</svg>'
  )
}

function serializeFingerprint(fp) {
  return {
    seed: fp.seed,
    energy: fp.energy,
    rhythm: fp.rhythm,
    texture: fp.texture,
    hue: fp.hue,
    calm: fp.calm,
    mood: fp.mood,
    demo: fp.demo || null
  }
}

function deserializeFingerprint(data) {
  if (!data || typeof data.seed !== 'number') return null
  return {
    seed: data.seed >>> 0,
    energy: Number(data.energy) || 0.5,
    rhythm: Number(data.rhythm) || 0.3,
    texture: Number(data.texture) || 0.3,
    hue: Number(data.hue) || 200,
    calm: Number(data.calm) || 0.5,
    mood: data.mood || 'dynamic',
    demo: data.demo || null
  }
}

function createLogosFromFingerprint(fp, count, batchIndex) {
  const items = []
  const batch = Number(batchIndex) || 0

  for (let i = 0; i < count; i++) {
    const variant = batch * 50 + i
    const svg = buildLogoSvg(fp, variant)
    const id = Date.now().toString(36) + '-' + fp.seed.toString(36) + '-' + variant
    const filePath = path.join(GENERATED_DIR, id + '.svg')
    fs.writeFileSync(filePath, svg, 'utf8')
    items.push({
      url: '/generated/' + id + '.svg',
      style: describeStyle(fp, variant)
    })
  }

  return items
}

function createLogosFromAudio(buffer, filename, demo, count, batchIndex) {
  const fp = analyzeAudioBuffer(buffer, filename, demo)
  const logos = createLogosFromFingerprint(fp, count, batchIndex)
  return { logos: logos, fingerprint: serializeFingerprint(fp) }
}

function createMoreLogos(fingerprint, demo, count, batchIndex) {
  let fp = deserializeFingerprint(fingerprint)
  if (!fp && demo) {
    fp = analyzeAudioBuffer(synthesizeDemoBuffer(demo), demo, demo)
  }
  if (!fp) {
    fp = analyzeAudioBuffer(Buffer.alloc(256), 'fallback', null)
  }
  const logos = createLogosFromFingerprint(fp, count, batchIndex)
  return { logos: logos, fingerprint: serializeFingerprint(fp) }
}

function cleanupOldGenerated() {
  const maxAgeMs = 2 * 24 * 60 * 60 * 1000
  const now = Date.now()
  try {
    fs.readdirSync(GENERATED_DIR).forEach(function (name) {
      const full = path.join(GENERATED_DIR, name)
      const stat = fs.statSync(full)
      if (stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(full)
      }
    })
  } catch (e) { /* ignore */ }
}

cleanupOldGenerated()

module.exports = {
  analyzeAudioBuffer: analyzeAudioBuffer,
  createLogosFromAudio: createLogosFromAudio,
  createMoreLogos: createMoreLogos,
  GENERATED_DIR: GENERATED_DIR
}
