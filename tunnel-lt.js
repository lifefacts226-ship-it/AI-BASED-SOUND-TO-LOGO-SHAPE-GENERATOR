const localtunnel = require('localtunnel')
const port = Number(process.argv[2]) || 3001

localtunnel({ port: port })
  .then(function (tunnel) {
    process.stdout.write(tunnel.url + '\n')
    tunnel.on('close', function () {
      process.exit(0)
    })
  })
  .catch(function (err) {
    process.stderr.write((err && err.message ? err.message : 'tunnel failed') + '\n')
    process.exit(1)
  })
