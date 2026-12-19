import { useEffect, useState } from 'react';

const PIPS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
// Xoay cube để mặt n hướng ra trước.
const ROT: Record<number, string> = {
  1: 'rotateX(0deg) rotateY(0deg)',
  2: 'rotateX(0deg) rotateY(-90deg)',
  3: 'rotateX(-90deg) rotateY(0deg)',
  4: 'rotateX(90deg) rotateY(0deg)',
  5: 'rotateX(0deg) rotateY(90deg)',
  6: 'rotateX(0deg) rotateY(180deg)',
};

function Face({ n, cls }: { n: number; cls: string }) {
  return (
    <div className={`die-face ${cls}`}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={PIPS[n].includes(i) ? 'pip' : ''} />
      ))}
    </div>
  );
}

/** Xúc xắc cube CSS; giá trị luôn từ server. */
export function Dice({ value, rollId }: { value: number | null; rollId: number }) {
  const [spin, setSpin] = useState(false);
  useEffect(() => {
    if (!rollId) return;
    setSpin(true);
    const t = setTimeout(() => setSpin(false), 700);
    return () => clearTimeout(t);
  }, [rollId]);
  const v = value ?? 1;
  return (
    <div className="die-wrap" aria-label={value ? `Xúc xắc: ${value}` : 'Xúc xắc'} role="img">
      <div className={`die ${spin ? 'spinning' : ''}`} style={{ transform: spin ? undefined : ROT[v] }}>
        <Face n={1} cls="f1" />
        <Face n={2} cls="f2" />
        <Face n={3} cls="f3" />
        <Face n={4} cls="f4" />
        <Face n={5} cls="f5" />
        <Face n={6} cls="f6" />
      </div>
    </div>
  );
}
