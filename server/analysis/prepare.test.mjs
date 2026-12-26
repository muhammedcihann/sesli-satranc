import { describe, expect, it } from 'vitest';
import { prepareGameAnalysis } from './prepare.mjs';

describe('prepareGameAnalysis', () => {
  it('replays legal moves and builds exact board positions for the stepper', () => {
    const result = prepareGameAnalysis({
      pgn: '1. e4 e5',
      evaluations: [
        { ply: 1, bestMoveUci: 'e2e4', scoreBeforeCp: 20, scoreAfterCp: 18, principalVariationSan: ['e4', 'e5'] },
        { ply: 2, bestMoveUci: 'e7e5', scoreBeforeCp: -18, scoreAfterCp: -14, principalVariationSan: ['e5'] },
      ],
    });
    expect(result.steps.map(({ playedSan, bestMoveSan, classification }) => ({ playedSan, bestMoveSan, classification }))).toEqual([
      { playedSan: 'e4', bestMoveSan: 'e4', classification: 'best' },
      { playedSan: 'e5', bestMoveSan: 'e5', classification: 'best' },
    ]);
    expect(result.steps[0].fenAfter).toContain('4P3');
  });

  it('classifies a large evaluation drop as a blunder without trusting client SAN', () => {
    const result = prepareGameAnalysis({
      pgn: '1. e4 e5',
      evaluations: [
        { ply: 1, bestMoveUci: 'd2d4', scoreBeforeCp: 20, scoreAfterCp: -300, principalVariationSan: ['d4', 'd5'] },
        { ply: 2, bestMoveUci: 'e7e5', scoreBeforeCp: -300, scoreAfterCp: -290, principalVariationSan: ['e5'] },
      ],
    });
    expect(result.steps[0]).toMatchObject({ playedSan: 'e4', bestMoveSan: 'd4', classification: 'blunder', lossCp: 320 });
  });

  it('rejects an illegal engine move and mismatched move counts', () => {
    expect(() => prepareGameAnalysis({
      pgn: '1. e4 e5',
      evaluations: [
        { ply: 1, bestMoveUci: 'a1a8', scoreBeforeCp: 0, scoreAfterCp: 0 },
        { ply: 2, bestMoveUci: 'e7e5', scoreBeforeCp: 0, scoreAfterCp: 0 },
      ],
    })).toThrow('Motor değerlendirme verisi geçersiz.');
    expect(() => prepareGameAnalysis({ pgn: '1. e4 e5', evaluations: [] })).toThrow('Motor değerlendirmeleri ile oyun hamleleri uyuşmuyor.');
  });
});
