import type { Move } from 'chess.js';
import { translateMoveText } from '../parser/moveText';

const voicePieces: Array<[RegExp, Move['piece']]> = [
  [/\b(şah|sah)\b/, 'k'], [/\bvezir(i)?\b/, 'q'], [/\bkale(yi)?\b/, 'r'],
  [/\bfil(i)?\b/, 'b'], [/\bat(ı)?\b/, 'n'], [/\bpiyon(u)?\b/, 'p'],
];

/** Returns a piece only when the utterance is a standalone piece name. */
export function getSpokenPiece(utterance: string): Move['piece'] | null {
  const normalized = utterance.toLocaleLowerCase('tr-TR').trim().replace(/[.!?,]+$/g, '');
  return voicePieces.find(([pattern]) => pattern.test(normalized) && pattern.exec(normalized)?.[0] === normalized)?.[1] ?? null;
}

export type VoiceMoveMatch = { kind: 'none' } | { kind: 'matched'; move: Move } | { kind: 'ambiguous'; moves: Move[] };

/** Match every recognition alternative against the current position's legal moves. */
export function resolveVoiceMove(alternatives: string[], legalMoves: Move[]): VoiceMoveMatch {
  const found = new Map<string, Move>();
  for (const alternative of alternatives) {
    const normalized = translateMoveText(alternative);
    const lower = alternative.toLocaleLowerCase('tr-TR');
    let matches: Move[] = [];
    if (/kısa (rok|roket)|kisa (rok|roket)/.test(lower)) {
      matches = legalMoves.filter((move) => move.san === 'O-O');
    } else if (/uzun (rok|roket)/.test(lower)) {
      matches = legalMoves.filter((move) => move.san === 'O-O-O');
    } else if (/^(rok|roket)$/.test(lower.trim())) {
      matches = legalMoves.filter((move) => move.san === 'O-O' || move.san === 'O-O-O');
    } else {
      const coordinate = normalized.match(/([a-h][1-8])\s*→\s*([a-h][1-8])/);
      const target = normalized.match(/\b([a-h][1-8])\b/)?.[1];
      const piece = voicePieces.find(([pattern]) => pattern.test(lower))?.[1];
      const captureOnly = /\bal(ır|ir)\b/.test(lower);
      const pieceMentions = voicePieces.filter(([pattern]) => pattern.test(lower)).map(([, type]) => type);
      const capturedPiece = captureOnly && pieceMentions.length > 1 ? pieceMentions[1] : undefined;
      if (coordinate) {
        matches = legalMoves.filter((move) => move.from === coordinate[1] && move.to === coordinate[2]);
      } else if (target) {
        matches = legalMoves.filter((move) => move.to === target && (!piece || move.piece === piece) && (!captureOnly || move.isCapture()));
      } else if (piece && captureOnly && capturedPiece) {
        matches = legalMoves.filter((move) => move.piece === piece && move.isCapture() && legalMoves.some((candidate) => candidate.from === move.from && candidate.to === move.to && candidate.captured === capturedPiece));
      }
    }
    for (const move of matches) found.set(`${move.from}-${move.to}-${move.promotion ?? ''}`, move);
  }
  const moves = [...found.values()];
  if (moves.length === 1) return { kind: 'matched', move: moves[0] };
  if (moves.length > 1) return { kind: 'ambiguous', moves };
  return { kind: 'none' };
}
