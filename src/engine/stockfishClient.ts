import type { Difficulty } from './difficulty';

export type PositionAnalysis = { bestMoveUci: string; scoreCp: number; principalVariationUci: string[] };

export class StockfishClient {
  private worker: Worker;
  private lines = new Set<(line: string) => void>();
  private ready: Promise<void>;
  private rejectReady: (reason: Error) => void = () => undefined;

  constructor() {
    this.worker = new Worker('/stockfish/stockfish-19-lite-single.js');
    this.ready = new Promise<void>((resolve, reject) => {
      this.rejectReady = reject;
      const onLine = (line: string) => {
        if (line === 'uciok') {
          this.lines.delete(onLine);
          resolve();
        }
      };
      this.lines.add(onLine);
    });
    this.worker.onmessage = (event: MessageEvent<unknown>) => {
      if (typeof event.data !== 'string') return;
      for (const line of event.data.split(/\r?\n/)) {
        if (line) for (const listener of this.lines) listener(line);
      }
    };
    this.worker.onerror = () => this.rejectReady(new Error('Stockfish Web Worker failed to load'));
    this.worker.postMessage('uci');
  }

  async bestMove(fen: string, difficulty: Difficulty): Promise<string> {
    await this.ready;
    return new Promise<string>((resolve, reject) => {
      let timeout = 0;
      const onLine = (line: string) => {
        const match = line.match(/^bestmove\s+(\S+)/);
        if (!match) return;
        window.clearTimeout(timeout);
        this.lines.delete(onLine);
        if (match[1] === '(none)' || match[1] === '0000') reject(new Error('Stockfish returned no legal move'));
        else resolve(match[1]);
      };
      this.lines.add(onLine);
      timeout = window.setTimeout(() => {
        this.lines.delete(onLine);
        this.worker.postMessage('stop');
        reject(new Error('Stockfish move timed out'));
      }, 20_000);
      this.worker.postMessage('ucinewgame');
      this.worker.postMessage(`setoption name Skill Level value ${difficulty.skill}`);
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${difficulty.depth}`);
    });
  }

  async analyzePosition(fen: string, depth = 10, signal?: AbortSignal): Promise<PositionAnalysis> {
    await this.ready;
    return new Promise<PositionAnalysis>((resolve, reject) => {
      let timeout = 0;
      let scoreCp = 0;
      let principalVariationUci: string[] = [];
      let deepestInfo = -1;
      let settled = false;
      const cleanup = () => {
        window.clearTimeout(timeout);
        this.lines.delete(onLine);
        signal?.removeEventListener('abort', onAbort);
      };
      const onAbort = () => {
        if (settled) return;
        settled = true;
        cleanup();
        this.worker.postMessage('stop');
        reject(new DOMException('Analysis aborted', 'AbortError'));
      };
      const onLine = (line: string) => {
        const info = line.match(/^info .*?\bdepth (\d+)\b.*?\bscore (cp|mate) (-?\d+)\b.*?\bpv (.+)$/);
        if (info) {
          const infoDepth = Number(info[1]);
          if (infoDepth >= deepestInfo && infoDepth <= depth) {
            deepestInfo = infoDepth;
            scoreCp = info[2] === 'mate' ? Math.sign(Number(info[3]) || 1) * 10_000 : Number(info[3]);
            principalVariationUci = info[4].trim().split(/\s+/);
          }
          return;
        }
        const best = line.match(/^bestmove\s+(\S+)/);
        if (!best) return;
        if (settled) return;
        settled = true;
        cleanup();
        if (best[1] === '(none)' || best[1] === '0000') {
          reject(new Error('Stockfish could not find a legal move to analyze'));
          return;
        }
        if (!principalVariationUci.length) principalVariationUci = [best[1]];
        resolve({ bestMoveUci: best[1], scoreCp, principalVariationUci });
      };
      if (signal?.aborted) { onAbort(); return; }
      this.lines.add(onLine);
      timeout = window.setTimeout(() => {
        this.lines.delete(onLine);
        this.worker.postMessage('stop');
        reject(new Error('Stockfish analysis timed out'));
      }, 30_000);
      signal?.addEventListener('abort', onAbort, { once: true });
      this.worker.postMessage('stop');
      this.worker.postMessage('ucinewgame');
      this.worker.postMessage(`position fen ${fen}`);
      this.worker.postMessage(`go depth ${depth}`);
    });
  }

  stop(): void {
    this.worker.postMessage('stop');
  }

  terminate(): void {
    this.worker.terminate();
  }
}
