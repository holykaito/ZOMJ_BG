import { Children, cloneElement, isValidElement, type ReactElement, type ReactNode } from 'react';
import { UiIcon } from '../assets/registry';

/** Đợt 23: chữ "linh thạch" / "VP" trong câu được thay bằng icon UI (icon có alt nên trình đọc màn hình vẫn đọc được). */
const TOKEN = /(linh thạch|💎|(?<![\p{L}\p{N}])VP(?![\p{L}\p{N}]))/iu;

export function rich(text: string): ReactNode {
  const parts = text.split(TOKEN);
  if (parts.length === 1) return text;
  return parts.map((s, i) => (i % 2 === 0 ? s : /^vp$/i.test(s) ? <UiIcon key={i} name="victory-point" label="VP" className="in-text" /> : <UiIcon key={i} name="currency" label="linh thạch" className="in-text" />));
}

const walk = (node: ReactNode): ReactNode =>
  Children.map(node, (n) => {
    if (typeof n === 'string') return <>{rich(n)}</>;
    if (isValidElement(n) && (n.props as { children?: ReactNode }).children !== undefined) return cloneElement(n as ReactElement<{ children?: ReactNode }>, undefined, walk((n.props as { children?: ReactNode }).children));
    return n;
  });

/**
 * Đợt 26: chỉ dùng cho con số ngắn (thưởng, giá, kết quả, nhật ký). Câu giải thích luật, mô tả ô/sự kiện/kỹ năng để nguyên chữ cho người mới.
 * Bọc nội dung (kể cả thẻ con như <strong>) để thay mọi chữ linh thạch / VP bằng icon. Không dùng bọc <option>.
 */
export function Rich({ children }: { children: ReactNode }) {
  return <>{walk(children)}</>;
}
