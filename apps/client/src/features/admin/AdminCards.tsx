import { useCallback, useEffect, useMemo, useState } from 'react';
import { PLACEHOLDER_SHIKIGAMI_IMAGE, type CardDefinition } from '@zomj/game-core';
import { assetUrl } from '../../components/ui';

type AdminCard = CardDefinition & { alt?: string; hasCustomImage: boolean; effectStatus: string };
interface Diff { rows: { id: string; changes: { field: string; from: string; to: string }[] }[]; errors: { line: number; id: string | null; message: string }[]; warnings: string[]; locked: boolean }

const H = { 'x-requested-with': 'zomj-admin' };
/** Mã quản trị (ADMIN_TOKEN) — bắt buộc khi chạy online (Cloudflare); lưu theo tab. */
const TOKEN_KEY = 'zomj.adminToken';
const authHeaders = (): Record<string, string> => {
  const t = sessionStorage.getItem(TOKEN_KEY);
  return t ? { ...H, 'x-admin-token': t } : H;
};
async function api<T = unknown>(path: string, init: RequestInit = {}): Promise<T & { ok?: boolean; message?: string }> {
  const r = await fetch(`/api${path}`, { ...init, headers: { ...authHeaders(), ...(init.headers ?? {}) } });
  const j = await r.json().catch(() => ({ message: `Lỗi ${r.status}` }));
  if (!r.ok) throw new Error(j.message ?? `Lỗi ${r.status}`);
  return j;
}

async function download(format: 'json' | 'csv') {
  const r = await fetch(`/api/admin/export?format=${format}`, { headers: authHeaders() });
  if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? `Lỗi ${r.status}`);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(await r.blob());
  a.download = `cards.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Trang quản lý thẻ (host local, hoặc online với ADMIN_TOKEN): /admin */
export function AdminCards() {
  const [cards, setCards] = useState<AdminCard[]>([]);
  const [locked, setLocked] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [rarity, setRarity] = useState('');
  const [element, setElement] = useState('');
  const [role, setRole] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const j = await api<{ cards: AdminCard[]; locked: boolean }>('/admin/cards');
      setCards(j.cards);
      setLocked(j.locked);
    } catch (e) {
      setMsg((e as Error).message);
    }
  }, []);
  useEffect(() => void load(), [load]);

  const roles = useMemo(() => [...new Set(cards.flatMap((c) => c.roles))].sort(), [cards]);
  const elements = useMemo(() => [...new Set(cards.flatMap((c) => c.elements))].sort(), [cards]);
  const shown = cards.filter((c) => (!q || `${c.id} ${c.displayName}`.toLowerCase().includes(q.toLowerCase())) && (!rarity || c.rarity === rarity) && (!element || c.elements.includes(element as never)) && (!role || c.roles.includes(role)));
  const cur = cards.find((c) => c.id === sel) ?? null;

  /** Upload hàng loạt: tên file (không đuôi) = id thẻ; file không khớp được báo lại để chọn tay. */
  const bulk = async (files: FileList | null) => {
    if (!files) return;
    const log: string[] = [];
    for (const f of Array.from(files)) {
      const id = f.name.replace(/\.[^.]+$/, '').toLowerCase();
      if (!cards.some((c) => c.id === id)) { log.push(`${f.name}: không khớp id thẻ — chọn thẻ rồi dùng "Tải ảnh" để map thủ công`); continue; }
      try {
        await api(`/admin/cards/${id}/image`, { method: 'PUT', body: f, headers: { 'content-type': f.type || 'application/octet-stream' } });
        log.push(`${f.name}: OK`);
      } catch (e) {
        log.push(`${f.name}: ${(e as Error).message}`);
      }
    }
    setMsg(log.join('\n'));
    void load();
  };

  return (
    <main className="admin">
      <h1>Quản lý thẻ thức thần</h1>
      <form className="admin-bar" onSubmit={(e) => { e.preventDefault(); const v = new FormData(e.currentTarget).get('token'); if (v) sessionStorage.setItem(TOKEN_KEY, String(v)); else sessionStorage.removeItem(TOKEN_KEY); setMsg(null); void load(); }}>
        <input name="token" type="password" aria-label="Mã quản trị" placeholder="Mã quản trị (ADMIN_TOKEN, chỉ cần khi chạy online)" defaultValue={sessionStorage.getItem(TOKEN_KEY) ?? ''} autoComplete="off" />
        <button className="btn" type="submit">Dùng mã</button>
      </form>
      <p className="hint">Chỉ host (localhost) hoặc người có mã quản trị dùng được. Chiến lực, độ hiếm, hệ và kỹ năng bị khóa; chỉ sửa tên, mô tả, vai trò, alt và ảnh.</p>
      {locked && <p className="tag warn" role="alert">Đang có trận chạy — khóa chỉnh sửa metadata và import.</p>}
      {msg && <pre className="admin-msg" role="status" onClick={() => setMsg(null)}>{msg}</pre>}
      <div className="admin-bar">
        <input aria-label="Tìm tên hoặc id" placeholder="Tìm tên / id" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Độ hiếm" value={rarity} onChange={(e) => setRarity(e.target.value)}><option value="">Mọi hạng</option>{['R', 'SR', 'SSR', 'SP'].map((r) => <option key={r}>{r}</option>)}</select>
        <select aria-label="Hệ" value={element} onChange={(e) => setElement(e.target.value)}><option value="">Mọi hệ</option>{elements.map((r) => <option key={r}>{r}</option>)}</select>
        <select aria-label="Vai trò" value={role} onChange={(e) => setRole(e.target.value)}><option value="">Mọi vai trò</option>{roles.map((r) => <option key={r}>{r}</option>)}</select>
        <label className="btn">Tải nhiều ảnh (tên file = id)<input type="file" multiple accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => void bulk(e.target.files)} /></label>
        <button className="btn" onClick={() => download('json').catch((e) => setMsg((e as Error).message))}>Xuất JSON</button>
        <button className="btn" onClick={() => download('csv').catch((e) => setMsg((e as Error).message))}>Xuất CSV</button>
      </div>
      <div className="admin-grid">
        <ul className="admin-list" aria-label="Danh sách thẻ">
          {shown.map((c) => (
            <li key={c.id}>
              <button className={`admin-row ${sel === c.id ? 'on' : ''}`} onClick={() => setSel(c.id)}>
                <img src={assetUrl(c.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE)} alt={c.alt || ''} width={36} height={48} onError={(e) => { (e.currentTarget as HTMLImageElement).src = assetUrl(PLACEHOLDER_SHIKIGAMI_IMAGE); }} />
                <span><strong>{c.displayName}</strong> <small>{c.rarity} · {c.elements.join('/')} · {c.basePower}</small><br /><small>{c.id}{c.hasCustomImage ? ' · có ảnh' : ''}{c.effectStatus !== 'implemented' ? ` · ${c.effectStatus}` : ''}</small></span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <li className="hint">Không có thẻ khớp.</li>}
        </ul>
        {cur ? <Editor key={cur.id + (cur.imageUrl ?? '')} card={cur} locked={locked} onSaved={(m) => { setMsg(m); void load(); }} /> : <p className="hint">Chọn một thẻ để xem và sửa.</p>}
      </div>
      <Pawns onMsg={setMsg} />
      <Importer locked={locked} onDone={(m) => { setMsg(m); void load(); }} />
    </main>
  );
}

function Editor({ card, locked, onSaved }: { card: AdminCard; locked: boolean; onSaved: (m: string) => void }) {
  const [name, setName] = useState(card.displayName);
  const [text, setText] = useState(card.effectText);
  const [roles, setRoles] = useState(card.roles.join(', '));
  const [alt, setAlt] = useState(card.alt ?? '');
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); onSaved(ok); } catch (e) { onSaved((e as Error).message); }
  };
  const art = assetUrl(card.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE);
  return (
    <section className="panel admin-edit" aria-label={`Sửa ${card.displayName}`}>
      <div className="admin-preview">
        <div className="art34"><img src={art} alt={alt || card.displayName} style={{ objectFit: 'cover', width: '100%', height: '100%' }} /></div>
        <div className="art-portrait"><img src={art} alt="" style={{ objectFit: 'cover', width: 64, height: 64, borderRadius: '50%' }} /></div>
      </div>
      <p className="hint">{card.id} · {card.rarity} · chiến lực {card.basePower} · {card.effectKey} (khóa)</p>
      <label>Tên<input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} disabled={locked} /></label>
      <label>Mô tả hiệu ứng<textarea value={text} maxLength={400} rows={3} onChange={(e) => setText(e.target.value)} disabled={locked} /></label>
      <label>Vai trò (cách nhau dấu phẩy)<input value={roles} onChange={(e) => setRoles(e.target.value)} disabled={locked} /></label>
      <label>Alt ảnh<input value={alt} maxLength={120} onChange={(e) => setAlt(e.target.value)} disabled={locked} /></label>
      <div className="modal-actions">
        <button className="btn primary" disabled={locked} onClick={() => void run(() => api(`/admin/cards/${card.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ displayName: name, effectText: text, roles: roles.split(',').map((x) => x.trim()).filter(Boolean), alt }) }), 'Đã lưu metadata')}>Lưu</button>
        <label className="btn">Tải ảnh (PNG/JPEG/WebP ≤5MB, ≤2048px)
          <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(() => api(`/admin/cards/${card.id}/image`, { method: 'PUT', body: f, headers: { 'content-type': f.type || 'application/octet-stream' } }), 'Đã tải ảnh'); }} />
        </label>
        <button className="btn" disabled={!card.hasCustomImage} onClick={() => void run(() => api(`/admin/cards/${card.id}/image`, { method: 'DELETE' }), 'Đã khôi phục placeholder')}>Khôi phục placeholder</button>
      </div>
    </section>
  );
}

function Importer({ locked, onDone }: { locked: boolean; onDone: (m: string) => void }) {
  const [format, setFormat] = useState<'json' | 'csv'>('json');
  const [text, setText] = useState('');
  const [diff, setDiff] = useState<Diff | null>(null);
  const body = () => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ format, text }) });
  return (
    <section className="panel admin-import" aria-label="Import thẻ">
      <h2>Import JSON / CSV</h2>
      <p className="hint">Chỉ cập nhật thẻ đã có (tên, mô tả, vai trò, alt). Id trùng/lạ, độ hiếm hoặc hệ sai bị từ chối; trường khóa bị bỏ qua. Xem diff rồi mới xác nhận.</p>
      <select aria-label="Định dạng" value={format} onChange={(e) => { setFormat(e.target.value as 'json' | 'csv'); setDiff(null); }}><option value="json">JSON</option><option value="csv">CSV</option></select>
      <input type="file" aria-label="Chọn file import" accept=".json,.csv,text/csv,application/json" onChange={async (e) => { const f = e.target.files?.[0]; if (f && f.size <= 1_000_000) { setText(await f.text()); setDiff(null); } }} />
      <textarea aria-label="Nội dung import" rows={5} value={text} onChange={(e) => { setText(e.target.value); setDiff(null); }} />
      <div className="modal-actions">
        <button className="btn" disabled={!text} onClick={async () => { try { setDiff(await api<Diff>('/admin/import/preview', body())); } catch (e) { onDone((e as Error).message); } }}>Xem diff</button>
        <button className="btn primary" disabled={locked || !diff || diff.rows.length === 0} onClick={async () => { try { const r = await api<{ applied: number }>('/admin/import/commit', body()); setDiff(null); onDone(`Đã áp dụng ${r.applied} thẻ`); } catch (e) { onDone((e as Error).message); } }}>Xác nhận áp dụng</button>
      </div>
      {diff && (
        <div>
          {diff.rows.map((r) => <div key={r.id}><strong>{r.id}</strong>{r.changes.map((c) => <div key={c.field} className="diff"><code>{c.field}</code>: <del>{c.from}</del> → <ins>{c.to}</ins></div>)}</div>)}
          {diff.rows.length === 0 && <p className="hint">Không có thay đổi hợp lệ.</p>}
          {diff.errors.map((e, i) => <p key={i} className="tag warn">Dòng {e.line}{e.id ? ` (${e.id})` : ''}: {e.message}</p>)}
          {diff.warnings.map((w, i) => <p key={i} className="hint">{w}</p>)}
        </div>
      )}
    </section>
  );
}

interface AdminPawn { id: string; name: string; color: string; colorName: string; extra?: boolean; imageUrl: string | null; hasCustomImage: boolean }
/** Quân cờ nhân vật: thay/khôi phục ảnh (PNG/JPEG/WebP, nền trong suốt khuyến nghị, ≤2048px). */
function Pawns({ onMsg }: { onMsg: (m: string) => void }) {
  const [list, setList] = useState<AdminPawn[]>([]);
  const load = useCallback(async () => {
    try { setList((await api<{ pawns: AdminPawn[] }>('/admin/pawns')).pawns); } catch (e) { onMsg((e as Error).message); }
  }, [onMsg]);
  useEffect(() => void load(), [load]);
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); onMsg(ok); await load(); } catch (e) { onMsg((e as Error).message); }
  };
  return (
    <section className="panel admin-import" aria-label="Quân cờ nhân vật">
      <h2>Quân cờ nhân vật</h2>
      <p className="hint">Màu viền gắn với nhân vật (quân cờ, token trấn thủ, lãnh địa). Ô dự phòng dành cho người chơi thứ 7–8 cho tới khi có nhân vật thật.</p>
      <ul className="admin-list" style={{ maxHeight: 'none' }}>
        {list.map((p) => (
          <li key={p.id} className="admin-row" style={{ borderColor: p.color }}>
            <img src={assetUrl(p.imageUrl ?? PLACEHOLDER_SHIKIGAMI_IMAGE)} alt="" width={48} height={48} style={{ objectFit: 'contain' }} />
            <span><strong>{p.name}</strong> <small>{p.colorName} {p.color}{p.extra ? ' · dự phòng' : ''}{p.hasCustomImage ? ' · ảnh đã thay' : ''}</small></span>
            <label className="btn">Tải ảnh
              <input type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={(e) => { const f = e.target.files?.[0]; if (f) void run(() => api(`/admin/pawns/${p.id}/image`, { method: 'PUT', body: f, headers: { 'content-type': f.type || 'application/octet-stream' } }), `Đã đổi ảnh ${p.name}`); }} />
            </label>
            <button className="btn" disabled={!p.hasCustomImage} onClick={() => void run(() => api(`/admin/pawns/${p.id}/image`, { method: 'DELETE' }), `Đã khôi phục ảnh gốc ${p.name}`)}>Khôi phục</button>
          </li>
        ))}
      </ul>
    </section>
  );
}
