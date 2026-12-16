export const TONES = [
  { id: "cordial", label: "Cordial", hint: "educado e acolhedor, sem exageros" },
  { id: "formal", label: "Formal", hint: "profissional e respeitoso" },
  { id: "breve", label: "Direto e curto", hint: "objetivo, poucas frases" },
  { id: "amigavel", label: "Amigável", hint: "leve e próximo, como entre conhecidos" },
] as const;

export type ToneId = (typeof TONES)[number]["id"];

export const TONE_IDS = TONES.map((t) => t.id) as [ToneId, ...ToneId[]];

export function toneLabel(id: string): string {
  return TONES.find((t) => t.id === id)?.label ?? "Cordial";
}

export function toneHint(id: string): string {
  return TONES.find((t) => t.id === id)?.hint ?? "educado e acolhedor";
}
