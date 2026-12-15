import { useMemo } from 'react';
import { todayISO } from '../../lib/format';
import { useStore } from '../../lib/store';
import { usePrep } from '../../lib/prep/store';
import { chaptersOf, coverage, coverageLine, type ChapterCover, type CoverInput } from '../../lib/prep/coverage';
import { guessBoard } from '../../lib/prep/pacing';
import type { Bank } from '../../lib/prep/bank';

/** The student's chapter coverage for the loaded questions, worked out again when their answers or settings change. */
export function useCoverage(bank: Bank | null): { cover: Map<string, ChapterCover>; input: CoverInput; line: string } | null {
  const profile = useStore((x) => x.profile);
  const pacing = usePrep((s) => s.pacing);
  const attempts = usePrep((s) => s.attempts);
  const today = todayISO();
  return useMemo(() => {
    if (!bank) return null;
    const input: CoverInput = {
      classLevel: profile?.classLevel, homeState: profile?.homeState, boardGuess: guessBoard(profile?.homeState),
      pacing: pacing ?? {}, questions: bank.questions, attempts: attempts.filter((a) => bank.byId.has(a.q)), today,
    };
    const cover = coverage(chaptersOf(bank.questions), input);
    return { cover, input, line: coverageLine(cover, input, bank.chapters) };
  }, [bank, profile?.classLevel, profile?.homeState, pacing, attempts, today]);
}

/** The Daily 10's options from the coverage, so Prep home and the Daily 10 pick the same questions. */
export const dailyOpts = (cov: ReturnType<typeof useCoverage>) =>
  cov ? { cover: cov.cover, ahead: !!cov.input.pacing.ahead, classLevel: cov.input.classLevel } : {};
