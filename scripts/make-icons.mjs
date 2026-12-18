import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'

const table = new Uint32Array(256)
for (let n = 0; n < 256; n++) {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  table[n] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const name = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([name, data])))
  return Buffer.concat([length, name, data, crc])
}

function png(size, rgba) {
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const raw = Buffer.alloc((size * 4 + 1) * size)
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4)
  }
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function set(data, size, x, y, color) {
  if (x < 0 || y < 0 || x >= size || y >= size) return
  const i = (y * size + x) * 4
  data[i] = color[0]
  data[i + 1] = color[1]
  data[i + 2] = color[2]
  data[i + 3] = 255
}

function fill(data, size, color) {
  for (let i = 0; i < size * size; i++) {
    data[i * 4] = color[0]
    data[i * 4 + 1] = color[1]
    data[i * 4 + 2] = color[2]
    data[i * 4 + 3] = 255
  }
}

function circle(data, size, cx, cy, r, color) {
  const r2 = r * r
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) {
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      if (dx * dx + dy * dy <= r2) set(data, size, x, y, color)
    }
  }
}

function stalk(data, size, x0, y0, x1, y1, color) {
  const steps = Math.hypot(x1 - x0, y1 - y0)
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    circle(data, size, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size * 0.018, color)
  }
}

function draw(size) {
  const data = Buffer.alloc(size * size * 4)
  const grass = [63, 143, 58, 255]
  const grassDark = [47, 109, 44, 255]
  const gold = [240, 180, 41, 255]
  const wheat = [242, 213, 107, 255]
  const shine = [255, 231, 168, 255]
  fill(data, size, grass)
  const u = size / 64
  circle(data, size, 32 * u, 46 * u, 20 * u, grassDark)
  stalk(data, size, 22 * u, 48 * u, 24 * u, 18 * u, gold)
  stalk(data, size, 32 * u, 50 * u, 36 * u, 14 * u, wheat)
  stalk(data, size, 42 * u, 48 * u, 40 * u, 20 * u, [201, 132, 22, 255])
  circle(data, size, 48 * u, 18 * u, 8 * u, gold)
  circle(data, size, 45.5 * u, 15.5 * u, 2.4 * u, shine)
  return png(size, data)
}

mkdirSync(new URL('../public/icons/', import.meta.url), { recursive: true })
writeFileSync(new URL('../public/icons/icon-192.png', import.meta.url), draw(192))
writeFileSync(new URL('../public/icons/icon-512.png', import.meta.url), draw(512))
writeFileSync(new URL('../public/icons/apple-touch-icon.png', import.meta.url), draw(180))
console.log('Wrote icons')
