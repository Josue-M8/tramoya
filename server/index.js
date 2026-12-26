// Servidor Tramoya: API + archivos de la página web + tiempo real.
import express from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as dbModule from './db.js';
import { requireAuth } from './auth.js';
import { seed } from './seed.js';
import authRoutes from './routes/auth.js';
import stateRoutes from './routes/state.js';
import userRoutes from './routes/users.js';
import stageRoutes from './routes/stage.js';
import propRoutes from './routes/props.js';
import micRoutes from './routes/mics.js';
import crewRoutes from './routes/crew.js';
import showRoutes from './routes/show.js';

if (seed(dbModule)) console.log('Primera ejecución: se cargaron datos de ejemplo.');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const DIST = path.resolve(import.meta.dirname, '..', 'dist');

app.disable('x-powered-by');
app.set('trust proxy', 'loopback');
app.use(express.json({ limit: '200kb' }));
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('Referrer-Policy', 'same-origin');
  res.set('X-Frame-Options', 'DENY');
  next();
});

const api = express.Router();
// Las peticiones que modifican datos deben ser JSON (protección básica contra CSRF).
api.use((req, _res, next) => {
  if (!['GET', 'HEAD'].includes(req.method) && !req.is('application/json')) {
    const e = new Error('Formato de petición no válido.');
    e.status = 415;
    throw e;
  }
  next();
});
api.use(authRoutes);
api.use(stateRoutes);
api.use(requireAuth);
for (const r of [userRoutes, stageRoutes, propRoutes, micRoutes, crewRoutes, showRoutes]) api.use(r);
api.use((_req, _res, next) => {
  const e = new Error('Ruta de API desconocida.');
  e.status = 404;
  next(e);
});
app.use('/api', api);

if (fs.existsSync(DIST)) {
  app.use(express.static(DIST, { index: false, maxAge: '1h' }));
  app.get(/^(?!\/api).*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.type('text').send('Tramoya API activa. En desarrollo abre la web en http://localhost:5173'));
}

// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Error interno.';
  if (String(err.code || '').startsWith('ERR_SQLITE') || /SQLITE|constraint/i.test(message)) {
    status = 400;
    message = /UNIQUE/i.test(message) ? 'Ese registro ya existe.' : 'La operación no es válida para los datos actuales.';
    console.error(err);
  } else if (status >= 500) console.error(err);
  res.status(status).json({ error: message });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Tramoya lista en  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  Desde celulares:   http://${a.address}:${PORT}`);
  console.log('');
});
