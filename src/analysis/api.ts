import type { AnalysisHealth, GameAnalysisResponse, GameEvaluation } from './types';

async function readJson<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({})) as T & { error?: string };
  if (!response.ok) throw new Error(payload.error || 'İstek tamamlanamadı.');
  return payload;
}

export async function getAnalysisHealth(signal?: AbortSignal): Promise<AnalysisHealth> {
  const response = await fetch('/api/health', { signal, cache: 'no-store' });
  return readJson<AnalysisHealth>(response);
}

export async function requestGameAnalysis(pgn: string, evaluations: GameEvaluation[], signal?: AbortSignal): Promise<GameAnalysisResponse> {
  const response = await fetch('/api/game-analysis', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ pgn, evaluations }),
    signal,
  });
  return readJson<GameAnalysisResponse>(response);
}
