/** A net nobody has named yet (N$1, N$2 …). */
export const AUTO_NET = /^N\$\d+$/;

/** Stable colour for a net: red for supplies, grey for ground, a hashed hue for signals. */
export function netColor(name: string): string {
  const n = name.toUpperCase();
  if (n === 'GND' || n.startsWith('GND_') || n === 'AGND') return 'var(--net-ground)';
  if (/^\d+V\d*(_\d+)?$/.test(n) || /^(VCC|VDD|VIN|VBAT|VMOT|VM|VBUS)/.test(n)) return 'var(--net-power)';
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return `hsl(${150 + (h % 150)}, 72%, 64%)`;
}
