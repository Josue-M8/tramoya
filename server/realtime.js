// Tiempo real con Server-Sent Events: cada cambio se avisa a todos los navegadores conectados.
const clients = new Map(); // res -> { userId }
let version = Date.now();

export function subscribe(req, res, user) {
  res.writeHead(200, {
    // Exactamente "text/event-stream": algunos proxies (cloudflared) sólo transmiten al instante con este valor.
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  // Relleno inicial de 2 KB: empuja los primeros bytes a través de proxies con búfer.
  res.write(`:${' '.repeat(2048)}\n\nretry: 2000\n`);
  res.write(`event: hello\ndata: ${JSON.stringify({ version })}\n\n`);
  clients.set(res, { userId: user.id });
  presence();
  // Latido como evento real (los comentarios no llegan al navegador): permite detectar un canal mudo.
  const ping = setInterval(() => res.write(`event: ping\ndata: {}\n\n`), 15_000);
  req.on('close', () => {
    clearInterval(ping);
    clients.delete(res);
    presence();
  });
}

function presence() {
  const data = `event: presence\ndata: ${JSON.stringify({ online: onlineUserIds() })}\n\n`;
  for (const res of clients.keys()) res.write(data);
}

export function broadcast(payload) {
  version += 1;
  const data = `event: sync\ndata: ${JSON.stringify({ ...payload, version })}\n\n`;
  for (const res of clients.keys()) res.write(data);
}

/** Cierra las conexiones de un usuario (por ejemplo, al desactivarlo). */
export function kick(userId) {
  for (const [res, info] of clients) {
    if (info.userId === userId) {
      res.write(`event: logout\ndata: {}\n\n`);
      res.end();
      clients.delete(res);
    }
  }
}

export const onlineCount = () => new Set([...clients.values()].map((c) => c.userId)).size;
export const onlineUserIds = () => [...new Set([...clients.values()].map((c) => c.userId))];
