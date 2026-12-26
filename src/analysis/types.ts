export type GameEvaluation = {
  ply: number;
  bestMoveUci: string;
  scoreBeforeCp: number;
  scoreAfterCp: number;
  principalVariationSan: string[];
};

export type AnalysisStep = {
  ply: number;
  fullMove: number;
  color: 'w' | 'b';
  playedSan: string;
  bestMoveSan: string;
  bestMoveUci: string;
  playedFrom: string;
  playedTo: string;
  bestFrom: string;
  bestTo: string;
  fenBefore: string;
  fenAfter: string;
  scoreBeforeCp: number;
  scoreAfterCp: number;
  lossCp: number;
  classification: 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder';
  principalVariationSan: string;
  title: string;
  explanation: string;
};

export type GameAnalysisResponse = {
  steps: AnalysisStep[];
  finalFen: string;
  model: string;
};

export type AnalysisHealth = {
  ok: boolean;
  configured: boolean;
  model: string;
};
