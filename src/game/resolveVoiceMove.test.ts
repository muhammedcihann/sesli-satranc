import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { resolveVoiceMove } from './resolveVoiceMove';

describe('resolveVoiceMove', () => {
  it('matches coordinate and Turkish square speech against legal moves', () => {
    const chess = new Chess();
    expect(resolveVoiceMove(['e2 e4'], chess.moves({ verbose: true })).kind).toBe('matched');
    expect(resolveVoiceMove(['at f3'], chess.moves({ verbose: true }))).toMatchObject({ kind: 'matched', move: { from: 'g1', to: 'f3' } });
  });
  it('considers every recognition alternative and rejects illegal requests', () => {
    const chess = new Chess();
    expect(resolveVoiceMove(['d4', 'e4'], chess.moves({ verbose: true }))).toMatchObject({ kind: 'ambiguous' });
    expect(resolveVoiceMove(['e5'], chess.moves({ verbose: true })).kind).toBe('none');
  });
  it('matches a queen capturing a pawn when that legal move is unique', () => {
    const chess = new Chess('7k/p7/8/8/8/8/8/Q3K3 w - - 0 1');
    expect(resolveVoiceMove(['veziri piyonu alır'], chess.moves({ verbose: true })))
      .toMatchObject({ kind: 'matched', move: { from: 'a1', to: 'a7', piece: 'q', captured: 'p' } });
  });
});
