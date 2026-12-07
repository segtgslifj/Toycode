// Kleiner Server ohne Zusatzpakete.
// Er merkt sich, wie oft jedes Feld der Karte überfahren wurde und in welcher Farbe,
// und schickt jede Änderung sofort an alle offenen Browser (per "Server-Sent Events").
const http = require('http');
const fs = require('fs');

const felder = {};          // z. B. { "1203": { c: "#ff0055", n: 3 } }
const zuhoerer = new Set(); // alle gerade verbundenen Browser

const server = http.createServer((req, res) => {
  // 1) Die Seite selbst ausliefern
  if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    return fs.createReadStream(__dirname + '/index.html').pipe(res);
  }

  // 2) Live-Verbindung: Browser bekommt erst alles bisher Gemalte, dann jede neue Änderung
  if (req.url === '/live') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive' });
    res.write('data: ' + JSON.stringify(felder) + '\n\n');
    zuhoerer.add(res);
    req.on('close', () => zuhoerer.delete(res));
    return;
  }

  // 3) Ein Browser meldet: "Ich bin über diese Felder gefahren, in dieser Farbe"
  if (req.method === 'POST' && req.url === '/spur') {
    let text = '';
    req.on('data', (stueck) => (text += stueck));
    req.on('end', () => {
      try {
        const { c, felder: liste } = JSON.parse(text);
        if (!/^#[0-9a-f]{6}$/i.test(c)) throw 0;
        const neu = {};
        for (const i of liste.slice(0, 200)) {
          const f = felder[i] || { c, n: 0 };
          f.c = c;
          f.n += 1;
          felder[i] = neu[i] = f;
        }
        for (const z of zuhoerer) z.write('data: ' + JSON.stringify(neu) + '\n\n');
      } catch (e) {}
      res.end();
    });
    return;
  }

  // 4) Reset: alles löschen und allen Browsern Bescheid geben
  if (req.method === 'POST' && req.url === '/reset') {
    for (const i in felder) delete felder[i];
    for (const z of zuhoerer) z.write('data: "reset"\n\n');
    return res.end();
  }

  res.writeHead(404);
  res.end();
});

// Render gibt den Port über PORT vor; lokal nehmen wir 3000
server.listen(process.env.PORT || 3000, () => console.log('läuft'));
