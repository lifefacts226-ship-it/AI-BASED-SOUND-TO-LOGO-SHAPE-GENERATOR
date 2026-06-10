const http = require('http')
const fs = require('fs')
const path = require('path')
const os = require('os')
const { URL } = require('url')
const { spawn } = require('child_process')
const tunnel = require('./tunnel')
const logoGen = require('./logo-generator')

const PORT = Number(process.env.PORT) || 3001
const BIND_HOST = process.env.HOST || '0.0.0.0'
const ENABLE_TUNNEL = process.env.ENABLE_TUNNEL === '1' || process.env.ENABLE_TUNNEL === 'true'
const URL_FILE = path.join(__dirname, 'OPEN-THIS-URL.txt')
const UPLOADS_DIR = path.join(__dirname, 'uploads')
const FRONTEND_DIR = path.join(__dirname, '..', '..', 'frontend', 'rontend')
const FRONTEND_OK = fs.existsSync(path.join(FRONTEND_DIR, 'index.html'))

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json'
}

const BATCH_SIZE = 6
const MAX_BATCH = 12

function normalizeCount(value) {
  const n = Number(value)
  if (!Number.isFinite(n)) return BATCH_SIZE
  return Math.min(MAX_BATCH, Math.max(3, Math.floor(n)))
}

function logosPayload(items, fileName, fingerprint, extra) {
  const images = items.map(function (i) { return i.url })
  const styles = items.map(function (i) { return i.style })
  return Object.assign({
    success: true,
    images: images,
    styles: styles,
    image: images[0],
    count: images.length,
    fileName: fileName,
    fingerprint: fingerprint
  }, extra || {})
}

function parseJsonBody(buffer) {
  try {
    return JSON.parse(buffer.toString('utf8'))
  } catch (e) {
    return null
  }
}

if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}
cleanupOldUploads()

function sendJson(res, statusCode, data) {
  const body = JSON.stringify(data)
  res.writeHead(statusCode, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Content-Length': Buffer.byteLength(body)
  })
  res.end(body)
}

function readBody(req) {
  return new Promise(function (resolve, reject) {
    const chunks = []
    req.on('data', function (chunk) {
      chunks.push(chunk)
    })
    req.on('end', function () {
      resolve(Buffer.concat(chunks))
    })
    req.on('error', reject)
  })
}

function parseMultipart(buffer, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '')
  if (!match) return null

  const boundary = Buffer.from('--' + (match[1] || match[2]))
  const parts = []
  let start = buffer.indexOf(boundary) + boundary.length + 2

  while (start < buffer.length) {
    const end = buffer.indexOf(boundary, start)
    const part = buffer.subarray(start, end === -1 ? buffer.length : end - 2)
    const headerEnd = part.indexOf('\r\n\r\n')
    if (headerEnd === -1) break

    const headers = part.subarray(0, headerEnd).toString('utf8')
    const body = part.subarray(headerEnd + 4)
    const nameMatch = /name="([^"]+)"/i.exec(headers)
    const fileMatch = /filename="([^"]*)"/i.exec(headers)

    parts.push({
      name: nameMatch ? nameMatch[1] : '',
      filename: fileMatch ? fileMatch[1] : '',
      data: body
    })

    if (end === -1) break
    start = end + boundary.length + 2
  }

  return parts
}

function isAudioFile(filename, buffer) {
  const ext = path.extname(filename).toLowerCase()
  const allowed = ['.mp3', '.wav', '.ogg', '.m4a', '.aac', '.flac', '.webm']
  return allowed.includes(ext) || buffer.length > 0
}

function serveStatic(filePath, res) {
  fs.readFile(filePath, function (err, data) {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found')
      return
    }
    const ext = path.extname(filePath).toLowerCase()
    const headers = {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400'
    }
    res.writeHead(200, headers)
    res.end(data)
  })
}

function cleanupOldUploads() {
  const maxAgeMs = 7 * 24 * 60 * 60 * 1000
  const now = Date.now()
  try {
    const files = fs.readdirSync(UPLOADS_DIR)
    files.forEach(function (name) {
      const full = path.join(UPLOADS_DIR, name)
      const stat = fs.statSync(full)
      if (stat.isFile() && now - stat.mtimeMs > maxAgeMs) {
        fs.unlinkSync(full)
      }
    })
  } catch (e) { /* uploads folder optional */ }
}

async function handleGenerateLogo(req, res) {
  const contentType = req.headers['content-type'] || ''
  if (!contentType.includes('multipart/form-data')) {
    return sendJson(res, 400, { success: false, message: 'Expected audio file upload.' })
  }

  let buffer
  try {
    buffer = await readBody(req)
  } catch (err) {
    return sendJson(res, 500, { success: false, message: 'Failed to read upload.' })
  }

  if (buffer.length > 25 * 1024 * 1024) {
    return sendJson(res, 400, { success: false, message: 'File is too large. Max 25 MB.' })
  }

  const parts = parseMultipart(buffer, contentType)
  const audioPart = parts && parts.find(function (p) {
    return p.name === 'audio' && p.filename
  })

  if (!audioPart || !audioPart.data.length) {
    return sendJson(res, 400, { success: false, message: 'Please upload an audio file.' })
  }

  if (!isAudioFile(audioPart.filename, audioPart.data)) {
    return sendJson(res, 400, { success: false, message: 'Only audio files are allowed.' })
  }

  const safeName = audioPart.filename.replace(/[^a-zA-Z0-9._-]/g, '_')
  const savePath = path.join(UPLOADS_DIR, Date.now() + '-' + safeName)
  fs.writeFileSync(savePath, audioPart.data)

  const result = logoGen.createLogosFromAudio(audioPart.data, audioPart.filename, null, BATCH_SIZE, 0)

  sendJson(res, 200, logosPayload(result.logos, audioPart.filename, result.fingerprint, {
    message: result.logos.length + ' unique logos generated from your audio.',
    source: 'upload'
  }))
}

async function handleGenerateDemo(req, res) {
  let buffer
  try {
    buffer = await readBody(req)
  } catch (err) {
    return sendJson(res, 500, { success: false, message: 'Failed to read request.' })
  }

  const body = parseJsonBody(buffer) || {}
  const demo = body.demo === 'pulse' ? 'pulse' : 'calm'
  const count = normalizeCount(body.count)
  const names = { calm: 'Calm Wave (demo)', pulse: 'Pulse Beat (demo)' }
  const result = logoGen.createLogosFromAudio(Buffer.alloc(0), names[demo], demo, count, 0)

  sendJson(res, 200, logosPayload(result.logos, names[demo], result.fingerprint, {
    message: result.logos.length + ' logos shaped by this demo sound.',
    source: 'demo',
    demo: demo
  }))
}

async function handleGenerateMore(req, res) {
  let buffer
  try {
    buffer = await readBody(req)
  } catch (err) {
    return sendJson(res, 500, { success: false, message: 'Failed to read request.' })
  }

  const body = parseJsonBody(buffer) || {}
  const demo = body.demo === 'pulse' ? 'pulse' : body.demo === 'calm' ? 'calm' : null
  const count = normalizeCount(body.count)
  const batchIndex = Number(body.batchIndex) || 1
  const label = body.fileName || 'Your audio'
  const result = logoGen.createMoreLogos(body.fingerprint, demo, count, batchIndex)

  sendJson(res, 200, logosPayload(result.logos, label, result.fingerprint, {
    message: result.logos.length + ' more unique logos from your sound.',
    source: body.source || 'more',
    demo: demo
  }))
}

const server = http.createServer(async function (req, res) {
  try {
    await handleRequest(req, res)
  } catch (err) {
    console.error('Request error:', err)
    if (!res.headersSent) {
      sendJson(res, 500, { success: false, message: 'Server error. Please try again.' })
    }
  }
})

function getLanAddresses() {
  const addrs = []
  const nets = os.networkInterfaces()
  for (const name of Object.keys(nets)) {
    for (const net of nets[name]) {
      if (net.family === 'IPv4' && !net.internal) {
        addrs.push(net.address)
      }
    }
  }
  return addrs
}

async function handleRequest(req, res) {
  const base = 'http://' + (req.headers.host || '127.0.0.1:' + activePort)
  const url = new URL(req.url, base)
  const pathname = url.pathname

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    })
    res.end()
    return
  }

  if (pathname === '/health' && req.method === 'GET') {
    return sendJson(res, 200, { success: true, message: 'Server is running.' })
  }

  if (pathname === '/app-urls' && req.method === 'GET') {
    return sendJson(res, 200, buildAppUrls())
  }

  if (pathname === '/generate-logo' && req.method === 'POST') {
    return handleGenerateLogo(req, res)
  }

  if (pathname === '/generate-demo' && req.method === 'POST') {
    return handleGenerateDemo(req, res)
  }

  if (pathname === '/generate-more' && req.method === 'POST') {
    return handleGenerateMore(req, res)
  }

  if (pathname.startsWith('/generated/') && req.method === 'GET') {
    const name = pathname.replace(/^\/generated\//, '')
    if (!name || name.includes('..') || name.includes('/') || name.includes('\\')) {
      res.writeHead(400, { 'Content-Type': 'text/plain' })
      res.end('Bad request')
      return
    }
    const filePath = path.join(logoGen.GENERATED_DIR, name)
    const genRoot = path.resolve(logoGen.GENERATED_DIR)
    const resolved = path.resolve(filePath)
    if (resolved.startsWith(genRoot) && fs.existsSync(resolved)) {
      return serveStatic(resolved, res)
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found')
    return
  }

  if (req.method === 'GET' && FRONTEND_OK) {
    let filePath
    if (pathname === '/' || pathname === '') {
      filePath = path.join(FRONTEND_DIR, 'index.html')
    } else {
      filePath = path.join(FRONTEND_DIR, pathname.replace(/^\//, ''))
    }

    const resolved = path.resolve(filePath)
    const frontendResolved = path.resolve(FRONTEND_DIR)
    if (!resolved.startsWith(frontendResolved) || !fs.existsSync(resolved)) {
      res.writeHead(404, { 'Content-Type': 'text/plain' })
      res.end('Not found')
      return
    }

    if (fs.statSync(resolved).isDirectory()) {
      return serveStatic(path.join(resolved, 'index.html'), res)
    }

    return serveStatic(resolved, res)
  }

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' })
  res.end('Not found')
}

let activePort = PORT
let browserOpened = false

function openInBrowser(url) {
  if (browserOpened || process.platform !== 'win32') return
  browserOpened = true
  spawn('cmd.exe', ['/c', 'start', url], {
    detached: true,
    stdio: 'ignore',
    windowsHide: true
  }).unref()
}

function buildAppUrls() {
  const localUrl = 'http://127.0.0.1:' + activePort
  const network = getLanAddresses().map(function (ip) {
    return 'http://' + ip + ':' + activePort
  })
  const publicUrl = tunnel.getPublicUrl()
  const recommended = publicUrl || network[0] || localUrl

  return {
    success: true,
    local: localUrl,
    network: network,
    public: publicUrl,
    recommended: recommended,
    tunnelPending: ENABLE_TUNNEL && !publicUrl
  }
}

function writeUrlFile(urls) {
  const lines = [
    'SOUND TO LOGO SHAPE GENERATOR — open in Chrome (desktop or phone)',
    '==================================================================',
    '',
    'BEST LINK (use this on PC and phone):',
    urls.recommended,
    '',
    'PC only:',
    urls.local
  ]

  if (urls.network.length) {
    lines.push('', 'Same WiFi only:')
    urls.network.forEach(function (u) { lines.push('  ' + u) })
  }

  if (urls.public) {
    lines.push('', 'Public web link (any network):', urls.public)
  }

  lines.push(
    '',
    'Keep the server window open while using the app.',
    'Full guide: SETUP.txt in the project folder.'
  )

  try {
    fs.writeFileSync(URL_FILE, lines.join('\r\n'), 'utf8')
  } catch (e) {
    console.error('  Could not write OPEN-THIS-URL.txt:', e.message)
  }
}

function printUrls(urls) {
  console.log('')
  console.log('  Server is RUNNING')
  console.log('')
  console.log('  >>> OPEN IN CHROME (desktop or phone):')
  console.log('  ' + urls.recommended)
  console.log('')
  console.log('  PC only:     ' + urls.local)
  if (urls.network.length) {
    console.log('  Same WiFi:   ' + urls.network[0])
  }
  if (urls.public) {
    console.log('  Public web:  ' + urls.public)
  }
  console.log('')
  console.log('  Saved to: OPEN-THIS-URL.txt')
  console.log('')
}

function onServerReady() {
  const urls = buildAppUrls()
  printUrls(urls)
  writeUrlFile(urls)

  if (!FRONTEND_OK) {
    console.error('  WARNING: Frontend folder not found at:')
    console.error('  ' + FRONTEND_DIR)
    console.error('')
  } else {
    console.log('  Frontend: OK — use the link above (not index.html as a file).')
    if (ENABLE_TUNNEL && !urls.public) {
      console.log('  Creating public web link (wait 10–30 sec)...')
    }
    console.log('')
  }

  if (!ENABLE_TUNNEL) {
    openInBrowser(urls.recommended)
  }

  if (ENABLE_TUNNEL && !tunnel.getPublicUrl()) {
    tunnel.startPublicTunnel(activePort, function (publicUrl) {
      if (!publicUrl) {
        console.log('  Public https link not ready yet.')
        console.log('  Use the Same WiFi link above on your phone.')
        console.log('  Or install Node.js from https://nodejs.org and run START-WEB.bat again.')
        console.log('')
        openInBrowser(urls.recommended)
        return
      }
      const updated = buildAppUrls()
      console.log('')
      console.log('  ============================================')
      console.log('  PUBLIC WEB LINK (desktop + mobile, any WiFi)')
      console.log('  ' + publicUrl)
      console.log('  ============================================')
      console.log('')
      writeUrlFile(updated)
      openInBrowser(publicUrl)
    })
  } else if (ENABLE_TUNNEL && urls.public) {
    openInBrowser(urls.public)
  }
}

function shutdown() {
  tunnel.stopTunnel()
  server.close(function () {
    process.exit(0)
  })
  setTimeout(function () { process.exit(0) }, 2000)
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)

function tryListen(port) {
  activePort = port

  function onListenError(err) {
    if (err.code === 'EADDRINUSE' && port < PORT + 5) {
      console.log('Port ' + port + ' busy, trying ' + (port + 1) + '...')
      tryListen(port + 1)
      return
    }
    console.error('')
    console.error('ERROR: Could not start server on port ' + port)
    console.error(err.message)
    console.error('Close other server windows and run START.bat again.')
    console.error('')
    process.exit(1)
  }

  server.once('error', onListenError)
  server.listen(port, BIND_HOST, function () {
    server.removeListener('error', onListenError)
    onServerReady()
  })
}

tryListen(PORT)
