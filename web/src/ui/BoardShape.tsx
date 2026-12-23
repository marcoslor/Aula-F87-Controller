import type { Colorway } from '@/lib/colorways';
import type { Model } from '@/lib/models';

/** Case around the keys, in key units. */
const RIM = 0.45;
/** The widest one, so that all of them are drawn to the same scale. */
const WIDEST = 19.45 + RIM * 2;

/** A keyboard from straight above, in one of its colours. */
export function BoardShape({ model, colorway }: { model: Model; colorway: Colorway }) {
  const { caps, fade, case: shell, knob } = colorway;
  const w = model.width + RIM * 2;
  const h = model.height + RIM * 2;
  return (
    <svg className="board-shape" viewBox={`${-RIM} ${-RIM} ${w} ${h}`} style={{ width: `${(w / WIDEST) * 100}%` }} aria-hidden>
      <rect x={-RIM} y={-RIM} width={w} height={h} rx="0.5" fill={shell.bottom} />
      <rect x={0.2 - RIM} y={0.2 - RIM} width={w - 0.4} height={h - 0.4} rx="0.35" fill={shell.top} />
      {model.keys.map((k) => (
        <rect key={k.index} x={k.x + 0.05} y={k.y + 0.05} width={k.w - 0.1} height={k.h - 0.1} rx="0.16" fill={fade?.[k.row] ?? caps[k.tone].cap} />
      ))}
      {model.knob && <circle cx={model.knob.x} cy={model.knob.y} r="0.5" fill={knob?.ring} />}
    </svg>
  );
}
