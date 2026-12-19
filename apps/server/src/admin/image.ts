/** Kiểm tra ảnh upload bằng magic bytes + kích thước (không tin Content-Type/đuôi file). SVG và mọi định dạng khác bị từ chối. */
export type ImageKind = 'png' | 'jpeg' | 'webp';
export interface ImageInfo { kind: ImageKind; width: number; height: number; ext: string }

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 2048;

export class ImageError extends Error {}

export function inspectImage(buf: Buffer): ImageInfo {
  if (buf.length < 16) throw new ImageError('File quá nhỏ hoặc không phải ảnh');
  if (buf.length > MAX_IMAGE_BYTES) throw new ImageError('Ảnh vượt quá 5 MB');
  let info: ImageInfo;
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    if (buf.length < 24 || buf.toString('latin1', 12, 16) !== 'IHDR') throw new ImageError('PNG hỏng');
    info = { kind: 'png', width: buf.readUInt32BE(16), height: buf.readUInt32BE(20), ext: 'png' };
  } else if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    info = { kind: 'jpeg', ...jpegSize(buf), ext: 'jpg' };
  } else if (buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP') {
    info = { kind: 'webp', ...webpSize(buf), ext: 'webp' };
  } else throw new ImageError('Chỉ chấp nhận PNG, JPEG hoặc WebP (SVG và định dạng khác bị chặn)');
  if (!info.width || !info.height) throw new ImageError('Không đọc được kích thước ảnh');
  if (info.width > MAX_IMAGE_SIDE || info.height > MAX_IMAGE_SIDE) throw new ImageError(`Cạnh dài nhất tối đa ${MAX_IMAGE_SIDE}px (ảnh ${info.width}×${info.height})`);
  return info;
}

function jpegSize(b: Buffer) {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) { i++; continue; }
    const m = b[i + 1];
    if (m === 0xff) { i++; continue; }
    if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    if (m === 0xd8 || (m >= 0xd0 && m <= 0xd7) || m === 0x01) { i += 2; continue; }
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new ImageError('JPEG hỏng');
}

function webpSize(b: Buffer) {
  const tag = b.toString('latin1', 12, 16);
  if (tag === 'VP8X' && b.length >= 30) return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (tag === 'VP8 ' && b.length >= 30) return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (tag === 'VP8L' && b.length >= 25) {
    const v = b.readUInt32LE(21);
    return { width: (v & 0x3fff) + 1, height: ((v >> 14) & 0x3fff) + 1 };
  }
  throw new ImageError('WebP hỏng');
}
