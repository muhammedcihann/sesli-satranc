import { describe, expect, it } from 'vitest';
import { translateMoveText } from './moveText';

describe('translateMoveText', () => {
  it('translates spoken Turkish numbers and alphabet code words', () => {
    expect(translateMoveText('e dört')).toBe('e4');
    expect(translateMoveText('be 4')).toBe('b4');
    expect(translateMoveText('Ankara iki Edirne dört')).toBe('a2 → e4');
  });
  it('formats piece moves and castling', () => {
    expect(translateMoveText('at f3')).toBe('At f3');
    expect(translateMoveText('kısa rok')).toBe('Kısa rok (O-O)');
  });
});
