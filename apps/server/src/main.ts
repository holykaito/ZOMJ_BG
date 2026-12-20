import { resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { DEFAULT_ROOT, createApp } from './app';

const port = Number(process.env.PORT ?? 3001);
const host = process.env.HOST ?? '0.0.0.0';
const dbPath = resolve(DEFAULT_ROOT, process.env.DB_PATH ?? 'var/zomj.sqlite');
const lobbyGraceMs = Number(process.env.LOBBY_RECONNECT_GRACE_SECONDS ?? 60) * 1000;

const app = createApp({ dbPath, lobbyGraceMs, adminToken: process.env.ADMIN_TOKEN || undefined, forfeitMs: process.env.FORFEIT_SECONDS ? Number(process.env.FORFEIT_SECONDS) * 1000 : undefined, pickMs: process.env.PICK_SECONDS !== undefined ? Number(process.env.PICK_SECONDS) * 1000 : undefined, pacing: process.env.PACING !== '0' });
app.http.listen(port, host, () => {
  console.log(`[zomj] Server chạy tại http://localhost:${port}`);
  for (const list of Object.values(networkInterfaces()))
    for (const n of list ?? []) if (n.family === 'IPv4' && !n.internal) console.log(`[zomj] LAN: http://${n.address}:${port}`);
});

const shutdown = () => void app.close().then(() => process.exit(0));
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
