import type { Difficulty } from './difficulty';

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

  stop(): void {
    this.worker.postMessage('stop');
  }

  terminate(): void {
    this.worker.terminate();
  }
}
