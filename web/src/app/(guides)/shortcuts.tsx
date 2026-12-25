import type { KeyCode } from '@/lib/hid/protocol';
import type { Key } from '@/lib/layout';
import { MODELS, type Model } from '@/lib/models';

const ARROWS: Record<string, string> = { ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
export const label = (k: Key) => ARROWS[k.code] ?? (k.legend.length === 1 ? k.legend : k.name);

/** The key that does this with Fn held, from the factory. The arrows come after the F keys that do the same. */
export function keyFor(model: Model, action: KeyCode): string | undefined {
  const key = model.keys.findLast((k) => model.factory[1].get(k.index) === action);
  return key && label(key);
}

/** The F87 Pro stands for the F87 too: they have the same shortcuts. */
const COLUMNS = [
  { name: 'F75', model: MODELS.f75 },
  { name: 'F87, F87 Pro', model: MODELS.f87pro },
  { name: 'F99', model: MODELS.f99 },
];

/** The same jobs side by side on every keyboard. A job can have another code on another keyboard. */
export function FnTable({ rows }: { rows: [does: string, ...actions: KeyCode[]][] }) {
  return (
    <table className="fn">
      <thead>
        <tr>
          <td />
          {COLUMNS.map(({ name }) => (
            <th key={name} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([does, ...actions]) => (
          <tr key={does}>
            <th scope="row">{does}</th>
            {COLUMNS.map(({ name, model }) => {
              const key = actions.map((a) => keyFor(model, a)).find(Boolean);
              return <td key={name}>{key ? `Fn + ${key}` : 'None'}</td>;
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
