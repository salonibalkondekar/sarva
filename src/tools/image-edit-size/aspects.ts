// Crop shapes shared by the cropper and batch tools.
export const ASPECTS: { value: string; label: string; r: number | null }[] = [
  { value: 'free', label: 'Free', r: null },
  { value: '1:1', label: '1:1', r: 1 },
  { value: '4:3', label: '4:3', r: 4 / 3 },
  { value: '3:2', label: '3:2', r: 3 / 2 },
  { value: '16:9', label: '16:9', r: 16 / 9 },
  { value: '4:5', label: '4:5', r: 4 / 5 },
  { value: '9:16', label: '9:16', r: 9 / 16 },
  { value: 'custom', label: 'Custom', r: null },
];

export const ratioOf = (s: { aspect: string; cw: number; ch: number }) => (s.aspect === 'custom' ? (s.cw > 0 && s.ch > 0 ? s.cw / s.ch : null) : (ASPECTS.find((a) => a.value === s.aspect)?.r ?? null));
