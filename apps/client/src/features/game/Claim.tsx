import { useEffect, useRef } from 'react';
import { REGION_BY_ID, type GameView } from '@zomj/game-core';
import { PawnImg } from '../../components/Pawn';
import { FxCanvas, type FxHandle } from '../../components/Particles';
import { LiveArt } from '../../components/LiveArt';
import { assetUrl } from '../../components/ui';
import { ElIcon, UiIcon, regionArt } from '../../assets/registry';
import { play } from '../../audio/sound';
import { fxMs } from './fxSpeed';

/** Phải khớp PACE.claimMs (game-core) và thời lượng trong round22.css. */
const CLAIM_MS = 4200;
const reduced = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/**
 * Đợt 22 — màn "lãnh địa có chủ mới" khi mua / tiếp quản: cuộn tranh vùng đất mở ra, cờ màu phe cắm xuống,
 * dấu triện đóng lên, rồi cuộn tranh thu về đúng vùng đó trên bàn cờ. Bấm để bỏ qua.
 */
export function ClaimScene({ game, claim, onDone }: { game: GameView; claim: NonNullable<GameView['claim']>; onDone: () => void }) {
  const fx = useRef<FxHandle>(null);
  const seal = useRef<HTMLDivElement>(null);
  const flag = useRef<HTMLDivElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const cb = useRef(onDone);
  cb.current = onDone;
  const terr = game.territories.find((t) => t.regionSlot === claim.regionSlot);
  const region = terr ? REGION_BY_ID.get(terr.regionId) : undefined;
  const p = game.players.find((x) => x.id === claim.playerId);
  const ok = !!region && !!p;
  useEffect(() => {
    if (!ok) return cb.current();
    const zone = document.querySelector(`[data-zone="${claim.regionSlot}"] .zone-label`)?.getBoundingClientRect();
    if (zone && root.current) {
      root.current.style.setProperty('--zx', `${zone.left + zone.width / 2 - window.innerWidth / 2}px`);
      root.current.style.setProperty('--zy', `${zone.top + zone.height / 2 - window.innerHeight / 2}px`);
    }
    const timers: number[] = [];
    const at = (ms: number, f: () => void) => timers.push(window.setTimeout(f, fxMs(ms)));
    if (!reduced()) {
      play('flip');
      at(1050, () => { play('slotLose'); fx.current?.burst(flag.current, p.color, 40); });
      at(1500, () => { play('win'); fx.current?.burst(seal.current, '#ffcf4a', 90); });
      at(1650, () => fx.current?.burst(seal.current, '#ffc2d6', 60, 'petal'));
    } else play('win');
    at(CLAIM_MS, () => cb.current());
    return () => timers.forEach(clearTimeout);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!ok) return null;
  return (
    <div ref={root} className="claim" role="status" aria-label={`${p.name} làm chủ ${region.name}`} style={{ ['--seat' as string]: p.color, ['--region' as string]: region.color, ['--k' as string]: fxMs(1000) / 1000 }} onClick={onDone}>
      <div className="claim-rays" aria-hidden />
      <div className="claim-scroll">
        <div className="claim-roll">
          <span className="claim-rod l" aria-hidden />
          <div className="claim-paper"><div className="claim-pic">
            <img src={assetUrl(regionArt(region.id))} alt="" draggable={false} />
            <LiveArt src={assetUrl(regionArt(region.id, 'md'))} element={region.element} kind="scene" className="claim-live" />
            <div className="claim-text">
              <small>{claim.kind === 'capture' ? 'Tiếp quản' : 'Lãnh địa mới'}</small>
              <h2>{region.name}</h2>
              <span className="claim-meta">
                <ElIcon element={region.element} /> {region.element} · −{claim.price} <UiIcon name="currency" label="linh thạch" />
              </span>
            </div>
          </div></div>
          <span className="claim-rod r" aria-hidden />
        </div>
        <div className="claim-flag" ref={flag}>
          <span className="claim-pole" aria-hidden />
          <span className="claim-cloth">
            <PawnImg characterId={p.characterId} color={p.color} />
            <strong>{p.name}</strong>
          </span>
        </div>
        <div className="claim-seal" ref={seal}>
          <span>Chủ</span>
          <span>nhân</span>
        </div>
      </div>
      <FxCanvas handle={fx} className="top" />
    </div>
  );
}
