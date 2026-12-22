import { CMD, WIRED_REPORT_ID, wiredCommand } from '@/lib/hid/protocol';

const BLOCKS = [
  [CMD.setMatrix, 'keys'],
  [CMD.setKeyColors, 'key colours'],
  [CMD.setMacros, 'macros'],
  [CMD.setConfig, 'settings'],
  [CMD.setPalette, 'palette'],
] as const;

const WIRELESS = new Map<number, string>([
  ...BLOCKS.flatMap(([cmd, what]): [number, string][] => [
    [cmd, `Write ${what}`],
    [cmd | 0x40, `Read ${what}`],
  ]),
  [CMD.identify, 'Identify'],
  [CMD.ping, 'Online?'],
  [CMD.notify, 'Status'],
  [CMD.getBattery, 'Read battery'],
]);
const WIRED = new Map<number, string>(
  BLOCKS.flatMap(([cmd, what]): [number, string][] => [
    [wiredCommand(cmd), `Write ${what}`],
    [wiredCommand(cmd | 0x40), `Read ${what}`],
  ]),
);

/** What a logged packet is, in words. */
export function readable(hex: string): string {
  const [id, cmd, count, index] = hex.split(' ').map((b) => parseInt(b, 16));
  if (id === WIRED_REPORT_ID) return WIRED.get(cmd) ?? 'Other';
  const name = WIRELESS.get(cmd) ?? 'Other';
  const total = count & 0x7f;
  return total > 1 ? `${name} ${index + 1}/${total}` : name;
}
