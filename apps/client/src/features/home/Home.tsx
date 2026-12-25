import { useState, type FormEvent } from 'react';
import type { GameClient } from '../../net/useGameClient';
import { CodexButton } from '../codex/Codex';
import { LOGO, sceneStyle } from '../../assets/registry';
import { assetUrl } from '../../components/ui';

export function Home({ client }: { client: GameClient }) {
  const params = new URLSearchParams(location.search);
  const [name, setName] = useState(() => localStorage.getItem('zomj.name') ?? '');
  const [code, setCode] = useState(params.get('room') ?? '');
  const [busy, setBusy] = useState(false);
  const [bots, setBots] = useState(3);

  const run = async (e: FormEvent, fn: () => Promise<boolean>) => {
    e.preventDefault();
    if (!name.trim()) return;
    localStorage.setItem('zomj.name', name.trim());
    setBusy(true);
    await fn();
    setBusy(false);
  };

  return (
    <main className="home scene-bg" style={sceneStyle('lobby')}>
      <h1 className="home-logo"><img src={assetUrl(LOGO)} alt="Bách Quỷ Kỳ Trận" width={1100} height={556} draggable={false} /></h1>
      <div className="home-card panel">
        <p className="subtitle">Board game trực tuyến theo lượt · 2–8 người</p>
        <label className="field">
          <span>Tên của bạn</span>
          <input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Âm Dương Sư" autoFocus aria-label="Tên người chơi" />
        </label>
        <div className="home-actions">
          <form onSubmit={(e) => run(e, () => client.createRoom(name))}>
            <button className="btn primary" disabled={busy || !name.trim()}>
              Tạo phòng mới
            </button>
          </form>
          <form className="join-row" onSubmit={(e) => run(e, () => client.playDemo(name, bots))} aria-label="Chơi demo với bot">
            <select value={bots} onChange={(e) => setBots(Number(e.target.value))} aria-label="Số bot">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} bot</option>)}
            </select>
            <button className="btn" disabled={busy || !name.trim()}>
              Chơi demo với bot
            </button>
          </form>
          <div className="divider">hoặc</div>
          <form className="join-row" onSubmit={(e) => run(e, () => client.joinRoom(code, name))}>
            <input value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="MÃ PHÒNG" aria-label="Mã phòng" className="code-input" />
            <button className="btn" disabled={busy || !name.trim() || code.trim().length !== 6}>
              Vào phòng
            </button>
          </form>
          <CodexButton className="btn ghost" />
        </div>
      </div>
    </main>
  );
}
