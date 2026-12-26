import { Chess } from 'chess.js';

const MAX_GAME_PLIES = 180;
const SAN_MOVE_PATTERN = /^(?:O-O(?:-O)?|(?:[KQRBN])?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?[+#]?)$/;

function invalid(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function normalizeCentipawns(value) {
  if (!Number.isInteger(value) || Math.abs(value) > 100_000) return null;
  return Math.max(-20_000, Math.min(20_000, value));
}

function classifyMove(lossCp, playedSan, bestMoveSan) {
  if (playedSan === bestMoveSan) return 'best';
  if (lossCp >= 250) return 'blunder';
  if (lossCp >= 120) return 'mistake';
  if (lossCp >= 55) return 'inaccuracy';
  return 'good';
}

function uciToSan(game, uci) {
  if (typeof uci !== 'string' || !/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(uci)) return null;
  try {
    const move = new Chess(game.fen()).move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
    return move ? { san: move.san, from: move.from, to: move.to } : null;
  } catch { return null; }
}

export function prepareGameAnalysis(payload) {
  if (!payload || typeof payload.pgn !== 'string' || payload.pgn.length > 20_000) throw invalid('Geçerli bir oyun kaydı gönderin.');
  if (!Array.isArray(payload.evaluations)) throw invalid('Motor değerlendirmeleri eksik.');
  const game = new Chess();
  try { game.loadPgn(payload.pgn); }
  catch { throw invalid('Oyun kaydı çözümlenemedi.'); }
  const playedMoves = game.history({ verbose: true });
  if (playedMoves.length < 2 || playedMoves.length > MAX_GAME_PLIES) throw invalid('Analiz için oyun 2 ile 180 hamle arasında olmalı.');
  if (payload.evaluations.length !== playedMoves.length) throw invalid('Motor değerlendirmeleri ile oyun hamleleri uyuşmuyor.');

  const replay = new Chess();
  const steps = playedMoves.map((playedMove, index) => {
    const evaluation = payload.evaluations[index];
    if (!evaluation || evaluation.ply !== index + 1) throw invalid('Hamle değerlendirme sırası geçersiz.');
    const scoreBeforeCp = normalizeCentipawns(evaluation.scoreBeforeCp);
    const scoreAfterCp = normalizeCentipawns(evaluation.scoreAfterCp);
    const bestMove = uciToSan(replay, evaluation.bestMoveUci);
    if (scoreBeforeCp === null || scoreAfterCp === null || !bestMove) throw invalid('Motor değerlendirme verisi geçersiz.');
    const fenBefore = replay.fen();
    const played = replay.move(playedMove);
    const fenAfter = replay.fen();
    const lossCp = played.color === 'w' ? scoreBeforeCp - scoreAfterCp : scoreAfterCp - scoreBeforeCp;
    const clampedLossCp = Math.max(0, Math.min(20_000, Math.round(lossCp)));
    const classification = classifyMove(clampedLossCp, played.san, bestMove.san);
    const principalVariationSan = Array.isArray(evaluation.principalVariationSan)
      ? evaluation.principalVariationSan.slice(0, 5).filter((item) => typeof item === 'string' && item.length <= 12 && SAN_MOVE_PATTERN.test(item)).join(' ')
      : '';
    return {
      ply: index + 1,
      fullMove: Math.ceil((index + 1) / 2),
      color: played.color,
      playedSan: played.san,
      bestMoveSan: bestMove.san,
      bestMoveUci: evaluation.bestMoveUci,
      playedFrom: played.from,
      playedTo: played.to,
      bestFrom: bestMove.from,
      bestTo: bestMove.to,
      fenBefore,
      fenAfter,
      scoreBeforeCp,
      scoreAfterCp,
      lossCp: clampedLossCp,
      classification,
      principalVariationSan,
    };
  });
  return { steps, finalFen: replay.fen() };
}
