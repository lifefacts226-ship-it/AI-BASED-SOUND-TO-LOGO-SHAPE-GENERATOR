const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

let tunnelProcess = null
let publicUrl = null
const LT_SCRIPT = path.join(__dirname, 'tunnel-lt.js')
const LT_MODULE = path.join(__dirname, 'node_modules', 'localtunnel')

function extractUrl(text, pattern) {
  const match = text.match(pattern)
  return match ? match[0] : null
}

function watchTunnelOutput(proc, pattern, onReady) {
  let done = false

  function handleChunk(data) {
    if (done) return
    const url = extractUrl(data.toString(), pattern)
    if (url) {
      done = true
      publicUrl = url
      tunnelProcess = proc
      onReady(url)
    }
  }

  proc.stdout.on('data', handleChunk)
  proc.stderr.on('data', handleChunk)
  proc.on('error', function () {
    if (!done) onReady(null)
  })
  proc.on('exit', function (code) {
    if (!done && code !== 0) onReady(null)
  })
}

function tryCloudflared(port, onReady) {
  let finished = false

  function finish(url) {
    if (finished) return
    finished = true
    onReady(url)
  }

  function useLocaltunnel() {
    if (publicUrl) return
    startLocaltunnel(port, finish)
  }

  const proc = spawn('cloudflared', ['tunnel', '--url', 'http://127.0.0.1:' + port], {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    windowsHide: true
  })

  watchTunnelOutput(proc, /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i, function (url) {
    if (url) finish(url)
    else {
      try { proc.kill() } catch (e) { /* ignore */ }
      useLocaltunnel()
    }
  })

  setTimeout(function () {
    if (!publicUrl) {
      try { proc.kill() } catch (e) { /* ignore */ }
      useLocaltunnel()
    }
  }, 12000)
}

function startLocaltunnel(port, onReady) {
  if (!fs.existsSync(LT_MODULE) || !fs.existsSync(LT_SCRIPT)) {
    onReady(null)
    return
  }

  const proc = spawn(process.execPath, [LT_SCRIPT, String(port)], {
    cwd: __dirname,
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
    windowsHide: true
  })

  watchTunnelOutput(proc, /https:\/\/[^\s]+/i, function (url) {
    onReady(url || null)
  })
}

function startPublicTunnel(port, onReady) {
  if (publicUrl) {
    onReady(publicUrl)
    return
  }
  tryCloudflared(port, onReady)
}

function getPublicUrl() {
  return publicUrl
}

function stopTunnel() {
  if (tunnelProcess) {
    try { tunnelProcess.kill() } catch (e) { /* ignore */ }
    tunnelProcess = null
  }
  publicUrl = null
}

module.exports = {
  startPublicTunnel: startPublicTunnel,
  getPublicUrl: getPublicUrl,
  stopTunnel: stopTunnel
}
