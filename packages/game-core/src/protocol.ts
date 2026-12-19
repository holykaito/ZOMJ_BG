import { z } from 'zod';
import { GameActionSchema } from './engine';
import type { GameView, RoomMode, RoomSettings } from './types';

/** Tên người chơi: bỏ ký tự điều khiển/HTML, 1–20 ký tự. */
export function sanitizeName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .normalize('NFC')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export const ROOM_CODE_RE = /^[A-HJ-NP-Z2-9]{6}$/;

export const CreateRoomSchema = z.object({ name: z.string().max(60) });
export const JoinRoomSchema = z.object({ code: z.string().toUpperCase().regex(ROOM_CODE_RE), name: z.string().max(60) });
export const ResumeSchema = z.object({ code: z.string().toUpperCase().regex(ROOM_CODE_RE), playerId: z.string().max(40), token: z.string().min(16).max(128) });
export const ReadySchema = z.object({ ready: z.boolean() });
export const SettingsSchema = z.object({
  maxPlayers: z.number().int().min(2).max(8).optional(),
  mode: z.enum(['casual', 'challenge']).optional(),
  restEnabled: z.boolean().optional(),
  manualRegionIds: z.array(z.string().max(40)).length(4).nullable().optional(),
});
/** Envelope intent: idempotency (actionId) + optimistic concurrency (expectedVersion). */
export const ActionEnvelopeSchema = z.object({
  actionId: z.string().min(8).max(64),
  expectedVersion: z.number().int().nonnegative(),
  action: GameActionSchema,
});
export type ActionEnvelope = z.infer<typeof ActionEnvelopeSchema>;

export interface LobbySeat {
  playerId: string;
  name: string;
  seat: number;
  ready: boolean;
  online: boolean;
  isHost: boolean;
  isBot?: boolean;
  /** Nhân vật đã chọn/được chia (chỉ có khi đang chọn hoặc trong trận). */
  characterId?: string | null;
}

export interface RoomView {
  code: string;
  status: 'lobby' | 'picking' | 'playing' | 'finished';
  hostId: string;
  settings: RoomSettings;
  seats: LobbySeat[];
  game: GameView | null;
  /** Giai đoạn chọn nhân vật (status = 'picking'). */
  pick: PickView | null;
}

export interface PickView {
  deadline: number | null;
  /** characterId -> playerId đã giành (first come, first served). */
  taken: Record<string, string>;
  /** Nhân vật của mình (nếu đã chọn). */
  mine: string | null;
}

export interface SessionInfo {
  code: string;
  playerId: string;
  token: string;
}

export type Ack<T = unknown> = { ok: true; data: T } | { ok: false; code: string; message: string };

export type { RoomMode };
