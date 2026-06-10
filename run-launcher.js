const { spawn } = require('child_process')
const path = require('path')
const fs = require('fs')

const dir = __dirname
const serverPath = path.join(dir, 'server.js')

if (!fs.existsSync(serverPath)) {
  console.error('')
  console.error('ERROR: server.js not found at:')
  console.error(serverPath)
  console.error('')
  process.exit(1)
}

const env = Object.assign({}, process.env)
if (process.argv.includes('--web')) {
  env.ENABLE_TUNNEL = '1'
}

const child = spawn(process.execPath, [serverPath], {
  cwd: dir,
  env: env,
  stdio: 'inherit',
  windowsHide: false
})

child.on('exit', function (code) {
  process.exit(code || 0)
})
