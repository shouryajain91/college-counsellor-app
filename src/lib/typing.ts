/** Splits a reply into the pieces it is revealed in, word by word, keeping every space and line break. */
export function typingPieces(text: string): string[] {
  const parts = text.match(/\S+\s*/g) ?? [];
  const lead = text.match(/^\s+/)?.[0];
  return lead ? [lead, ...parts] : parts;
}

/** How many words to add per tick, so even a long answer finishes typing in about four seconds. */
export function typingStep(pieces: number, maxTicks = 110): number {
  return Math.max(1, Math.ceil(pieces / maxTicks));
}

export const TYPING_TICK_MS = 34;
