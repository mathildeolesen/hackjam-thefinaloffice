// Receives frames, audio clips and logs from the trailer pages (served by Vite) and writes them to disk.
//   node server.mjs <outDir>
// Exits when a page posts /done.
import { createServer } from 'node:http';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const outDir = process.argv[2] || 'out';
mkdirSync(join(outDir, 'frames'), { recursive: true });
let frames = 0;
let bytes = 0;

const server = createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', '*');
  if (req.method === 'OPTIONS') {
    res.writeHead(204).end();
    return;
  }
  const chunks = [];
  req.on('data', (c) => chunks.push(c));
  req.on('end', () => {
    const body = Buffer.concat(chunks);
    const url = req.url || '/';
    try {
      let m;
      if ((m = url.match(/^\/frame\/(\d+)$/))) {
        writeFileSync(join(outDir, 'frames', `f_${m[1].padStart(5, '0')}.png`), body);
        frames++;
        bytes += body.length;
      } else if ((m = url.match(/^\/file\/([A-Za-z0-9_.-]+)$/))) {
        writeFileSync(join(outDir, m[1]), body);
        console.log(`fil: ${m[1]} (${body.length} byte)`);
      } else if (url === '/log') {
        console.log(body.toString('utf8'));
      } else if (url === '/done') {
        console.log(`ferdig: ${frames} bilder, ${(bytes / 1e6).toFixed(1)} MB`);
        res.writeHead(200).end('ok');
        writeFileSync(join(outDir, 'DONE'), body);
        setTimeout(() => process.exit(0), 200);
        return;
      }
      res.writeHead(200).end('ok');
    } catch (e) {
      console.log('serverfeil: ' + e.message);
      res.writeHead(500).end(String(e.message));
    }
  });
});
server.listen(5299, '127.0.0.1', () => console.log('lytter på 5299, skriver til ' + outDir));

// Give up if the page goes quiet (crashed tab, wrong URL), so nothing hangs forever.
let lastSeen = Date.now();
server.on('request', () => (lastSeen = Date.now()));
setInterval(() => {
  if (Date.now() - lastSeen > 90000) {
    console.log('ingen trafikk på 90 s, gir opp');
    process.exit(2);
  }
}, 5000);
