import { useEffect, useRef, useState } from 'react';
import { Chess, type Move, type Square } from 'chess.js';
import { Chessboard, type ChessboardOptions } from 'react-chessboard';
import { createVoskClient, type KaldiRecognizer, type VoskClient } from '@lichess-org/vosk-browser';
import { getSpokenPiece, resolveVoiceMove } from '../game/resolveVoiceMove';
import { difficulties, getDifficulty, type DifficultyId } from '../engine/difficulty';
import { StockfishClient } from '../engine/stockfishClient';
import { translateMoveText } from '../parser/moveText';
import { chessGrammarJson } from '../speech/voskGrammar';
import { playChessSound } from '../speech/chessSounds';
import { getAnalysisHealth, requestGameAnalysis } from '../analysis/api';
import type { AnalysisStep, GameEvaluation } from '../analysis/types';
import './analysis.css';

export default function App() {
  const gameRef = useRef(new Chess());
  const [fen, setFen] = useState(gameRef.current.fen());
  const [moves, setMoves] = useState<Move[]>([]);
  const [listening, setListening] = useState(false);
  const [preparingSpeech, setPreparingSpeech] = useState(false);
  const [heard, setHeard] = useState('');
  const [speechStage, setSpeechStage] = useState('Mikrofon kapalı');
  const [error, setError] = useState('');
  const [gameMode, setGameMode] = useState<'computer' | 'local'>('computer');
  const [difficulty, setDifficulty] = useState<DifficultyId>('beginner');
  const [computerThinking, setComputerThinking] = useState(false);
  const [engineLoading, setEngineLoading] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [hintMoves, setHintMoves] = useState<Move[]>([]);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [analysisSteps, setAnalysisSteps] = useState<AnalysisStep[] | null>(null);
  const [analysisIndex, setAnalysisIndex] = useState(0);
  const [analysisVisible, setAnalysisVisible] = useState(false);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState('');
  const analysisAbort = useRef<AbortController | null>(null);
  const [supported] = useState(() => typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia);
  const voskModel = useRef<VoskClient | null>(null);
  const voskRecognizer = useRef<KaldiRecognizer | null>(null);
  const audioStream = useRef<MediaStream | null>(null);
  const audioContext = useRef<AudioContext | null>(null);
  const audioProcessor = useRef<ScriptProcessorNode | null>(null);
  const shouldListen = useRef(false);
  const engineRef = useRef<StockfishClient | null>(null);
  const gameModeRef = useRef<'computer' | 'local'>('computer');
  const difficultyRef = useRef<DifficultyId>('beginner');
  const computerThinkingRef = useRef(false);
  const turnTokenRef = useRef(0);

  const refresh = () => {
    setFen(gameRef.current.fen());
    setMoves(gameRef.current.history({ verbose: true }));
  };
  const requestComputerMove = async () => {
    if (gameModeRef.current !== 'computer' || gameRef.current.turn() !== 'b' || gameRef.current.isGameOver() || computerThinkingRef.current) return;
    const token = turnTokenRef.current;
    computerThinkingRef.current = true;
    setComputerThinking(true);
    setEngineLoading(!engineRef.current);
    try {
      const engine = engineRef.current ?? (engineRef.current = new StockfishClient());
      const best = await engine.bestMove(gameRef.current.fen(), getDifficulty(difficultyRef.current));
      if (token !== turnTokenRef.current || gameModeRef.current !== 'computer' || gameRef.current.turn() !== 'b') return;
      const result = gameRef.current.move({ from: best.slice(0, 2), to: best.slice(2, 4), promotion: best[4] });
      if (result) { if (soundEnabled) playChessSound(result.isCapture()); refresh(); }
    } catch {
      if (token === turnTokenRef.current) setError('Bilgisayar hamlesi üretilemedi. Yeni oyun başlatıp tekrar deneyin.');
    } finally {
      if (token === turnTokenRef.current) {
        computerThinkingRef.current = false;
        setComputerThinking(false);
        setEngineLoading(false);
      }
    }
  };
  const play = (move: Pick<Move, 'from' | 'to'> & { promotion?: string }) => {
    if (computerThinkingRef.current || (gameModeRef.current === 'computer' && gameRef.current.turn() !== 'w')) return false;
    try {
      const result = gameRef.current.move({ from: move.from, to: move.to, promotion: move.promotion ?? 'q' });
      if (soundEnabled) playChessSound(result.isCapture());
      setHintMoves([]);
      setSelectedSquare(null);
      turnTokenRef.current += 1;
      refresh();
      setError('');
      if (gameModeRef.current === 'computer' && gameRef.current.turn() === 'b') void requestComputerMove();
      return true;
    } catch {
      return false;
    }
  };
  const applyVoice = (alternatives: string[]) => {
    if (computerThinkingRef.current || (gameModeRef.current === 'computer' && gameRef.current.turn() !== 'w')) {
      setError('Sıra bilgisayarda. Bilgisayar hamlesini bitirince devam edebilirsin.');
      return;
    }
    const spokenPieces = [...new Set(alternatives.map(getSpokenPiece).filter((piece): piece is NonNullable<typeof piece> => piece !== null))];
    if (spokenPieces.length) {
      const legalPieceMoves = gameRef.current.moves({ verbose: true }).filter((move) => spokenPieces.includes(move.piece));
      if (legalPieceMoves.length) {
        setSelectedSquare(null);
        setHintMoves(legalPieceMoves);
        setError('');
      } else setError('Bu taştan yapılabilecek yasal hamle yok.');
      return;
    }
    const resolved = resolveVoiceMove(alternatives, gameRef.current.moves({ verbose: true }));
    if (resolved.kind === 'matched') {
      play(resolved.move);
      return;
    }
    if (resolved.kind === 'ambiguous') {
      setError(`Birden fazla yasal hamle var: ${resolved.moves.map((move) => move.san).join(' mü, ')} mü?`);
      return;
    }
    setError('Bu sözle eşleşen yasal hamle bulunamadı. Hamleyi tekrar söyleyin veya taşla oynayın.');
  };

  const analyzeGame = async () => {
    if (!gameRef.current.isGameOver() || !moves.length || analysisLoading) return;
    setError('');
    setAnalysisLoading(true);
    setAnalysisProgress('Bağlantı kontrol ediliyor');
    const controller = new AbortController();
    analysisAbort.current = controller;
    try {
      const health = await getAnalysisHealth(controller.signal);
      if (!health.configured) throw new Error('Gemini anahtarı backend ortamında ayarlı değil. README’deki API kurulumu adımlarını tamamlayın.');
      const history = gameRef.current.history({ verbose: true });
      const engine = engineRef.current ?? (engineRef.current = new StockfishClient());
      const board = new Chess();
      const positions: Array<{ fen: string; scoreWhiteCp: number; bestMoveUci: string; pvSan: string[] }> = [];
      for (let index = 0; index < history.length; index += 1) {
        if (controller.signal.aborted) throw new Error('Analiz iptal edildi.');
        const fen = board.fen();
        setAnalysisProgress(`Tahta ${index + 1}/${history.length} motorla inceleniyor`);
        const result = await engine.analyzePosition(fen, 10, controller.signal);
        const scoreWhiteCp = fen.split(' ')[1] === 'w' ? result.scoreCp : -result.scoreCp;
        const pvBoard = new Chess(fen);
        const pvSan = result.principalVariationUci.slice(0, 5).flatMap((uci) => {
          try {
            const move = pvBoard.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), ...(uci[4] ? { promotion: uci[4] } : {}) });
            return move ? [move.san] : [];
          } catch { return []; }
        });
        positions.push({ fen, scoreWhiteCp, bestMoveUci: result.bestMoveUci, pvSan });
        board.move(history[index]);
      }
      const finalScoreWhiteCp = board.isCheckmate() ? (board.turn() === 'w' ? -10_000 : 10_000) : 0;
      const evaluations: GameEvaluation[] = history.map((_, index) => ({
        ply: index + 1,
        bestMoveUci: positions[index].bestMoveUci,
        scoreBeforeCp: positions[index].scoreWhiteCp,
        scoreAfterCp: positions[index + 1]?.scoreWhiteCp ?? finalScoreWhiteCp,
        principalVariationSan: positions[index].pvSan,
      }));
      setAnalysisProgress('Hamle açıklamaları hazırlanıyor');
      const response = await requestGameAnalysis(gameRef.current.pgn(), evaluations, controller.signal);
      setAnalysisSteps(response.steps);
      setAnalysisIndex(0);
      setAnalysisVisible(true);
      setError('');
    } catch (caught) {
      if (!controller.signal.aborted) setError(caught instanceof Error ? caught.message : 'Maç analizi tamamlanamadı.');
    } finally {
      if (analysisAbort.current === controller) analysisAbort.current = null;
      setAnalysisLoading(false);
      setAnalysisProgress('');
    }
  };

  useEffect(() => {
    let active = true;
    void createVoskClient({ modelUrl: '/vosk/model.tar.gz', wasmUrl: '/vosk/vosk.wasm', workerUrl: '/vosk/vosk.worker.js' })
      .then((client) => { if (active) voskModel.current = client; else client.terminate(); })
      .catch(() => setError('Türkçe ses modeli yüklenemedi. Sayfayı yenileyip tekrar deneyin.'));
    return () => {
      active = false;
      shouldListen.current = false;
      audioProcessor.current?.disconnect();
      audioStream.current?.getTracks().forEach((track) => track.stop());
      void audioContext.current?.close();
      voskRecognizer.current?.remove();
      voskModel.current?.terminate();
    };
  }, []);

  const toggleListening = async () => {
    setError('');
    if (shouldListen.current) {
      shouldListen.current = false;
      audioProcessor.current?.disconnect();
      audioStream.current?.getTracks().forEach((track) => track.stop());
      void audioContext.current?.close();
      voskRecognizer.current?.remove();
      audioProcessor.current = null; audioStream.current = null; audioContext.current = null; voskRecognizer.current = null;
      setListening(false);
      setSpeechStage('Mikrofon kapalı');
    } else {
      const model = voskModel.current;
      if (!model) { setError('Türkçe ses modeli henüz yükleniyor. Birazdan tekrar deneyin.'); return; }
      shouldListen.current = true;
      setPreparingSpeech(true);
      setSpeechStage('Mikrofon açılıyor');
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
        const context = new AudioContext({ sampleRate: 16000 });
        await context.resume();
        const source = context.createMediaStreamSource(stream);
        const processor = context.createScriptProcessor(4096, 1, 1);
        const recognizer = new model.KaldiRecognizer(16000, chessGrammarJson);
        recognizer.on('partialresult', (message) => {
          if (message.event === 'partialresult' && message.result.partial) setHeard(message.result.partial);
        });
        recognizer.on('result', (message) => {
          if (message.event !== 'result') return;
          const transcript = message.result.text.trim();
          if (!transcript) return;
          setHeard(transcript);
          setSpeechStage('Metin geldi; yasal hamle kontrol ediliyor');
          applyVoice([transcript]);
        });
        processor.onaudioprocess = (event) => recognizer.acceptWaveform(event.inputBuffer);
        source.connect(processor);
        processor.connect(context.destination);
        audioStream.current = stream; audioContext.current = context; audioProcessor.current = processor; voskRecognizer.current = recognizer;
        setListening(true); setPreparingSpeech(false); setSpeechStage('Türkçe Vosk hazır · hamleni söyle');
      }
      catch (error) { shouldListen.current = false; setPreparingSpeech(false); setListening(false); setSpeechStage('Mikrofon açılamadı'); setError(error instanceof Error ? error.message : 'Ses tanıma başlatılamadı.'); }
    }
  };
  const newGame = () => {
    analysisAbort.current?.abort();
    setAnalysisSteps(null);
    setAnalysisVisible(false);
    setAnalysisIndex(0);
    turnTokenRef.current += 1;
    engineRef.current?.stop();
    computerThinkingRef.current = false;
    setComputerThinking(false);
    setEngineLoading(false);
    gameRef.current = new Chess();
    setFen(gameRef.current.fen());
    setMoves([]);
    setHintMoves([]);
    setSelectedSquare(null);
    setHeard('');
    setError('');
  };
  const undo = () => {
    if (!moves.length) return;
    turnTokenRef.current += 1;
    engineRef.current?.stop();
    computerThinkingRef.current = false;
    setComputerThinking(false);
    setEngineLoading(false);
    const count = gameModeRef.current === 'computer' && moves[moves.length - 1].color === 'b' ? 2 : 1;
    for (let i = 0; i < count && gameRef.current.history().length; i += 1) gameRef.current.undo();
    refresh();
    analysisAbort.current?.abort();
    setAnalysisSteps(null);
    setAnalysisVisible(false);
    setHintMoves([]);
    setSelectedSquare(null);
    setError('');
  };

  const changeMode = (value: 'computer' | 'local') => {
    gameModeRef.current = value;
    setGameMode(value);
    newGame();
  };
  const changeDifficulty = (value: DifficultyId) => {
    difficultyRef.current = value;
    setDifficulty(value);
    newGame();
  };

  useEffect(() => () => engineRef.current?.terminate(), []);

  const lastMove = moves[moves.length - 1];
  const activeAnalysisStep = analysisVisible ? analysisSteps?.[analysisIndex] : undefined;
  const squareStyles: NonNullable<ChessboardOptions['squareStyles']> = activeAnalysisStep ? {
    [activeAnalysisStep.playedFrom]: { background: 'rgba(227, 154, 98, .2)' },
    [activeAnalysisStep.playedTo]: { background: 'rgba(227, 154, 98, .34)' },
  } : lastMove ? {
    [lastMove.from]: { background: 'rgba(208, 240, 113, .22)' },
    [lastMove.to]: { background: 'rgba(208, 240, 113, .36)' },
  } : {};
  for (const move of hintMoves) {
    squareStyles[move.from] = { ...squareStyles[move.from], boxShadow: 'inset 0 0 0 3px rgba(208, 240, 113, .48)' };
    squareStyles[move.to] = {
      ...squareStyles[move.to],
      backgroundImage: gameRef.current.get(move.to) ? 'radial-gradient(circle, transparent 56%, rgba(208, 240, 113, .8) 58%, rgba(208, 240, 113, .8) 66%, transparent 68%)' : 'radial-gradient(circle, rgba(208, 240, 113, .78) 0 18%, transparent 20%)',
    };
  }
  if (selectedSquare) squareStyles[selectedSquare] = { ...squareStyles[selectedSquare], boxShadow: 'inset 0 0 0 3px rgba(208, 240, 113, .9)' };
  const selectOrMoveSquare = ({ square }: { square: string }) => {
    if (analysisVisible) return;
    const clickedSquare = square as Square;
    const pieceAtSquare = gameRef.current.get(clickedSquare);
    const isOwnPiece = pieceAtSquare?.color === gameRef.current.turn() && !(gameModeRef.current === 'computer' && pieceAtSquare.color === 'b');
    if (selectedSquare) {
      const move = hintMoves.find((candidate) => candidate.from === selectedSquare && candidate.to === clickedSquare);
      if (move) { play(move); return; }
    }
    if (isOwnPiece) {
      const fromMoves = gameRef.current.moves({ square: clickedSquare, verbose: true });
      setSelectedSquare(clickedSquare);
      setHintMoves(fromMoves);
    } else {
      setSelectedSquare(null);
      setHintMoves([]);
    }
  };
  const boardOptions: ChessboardOptions = {
    id: 'sesli-satranc-main',
    position: activeAnalysisStep?.fenAfter ?? fen,
    boardOrientation: 'white',
    showAnimations: true,
    animationDurationInMs: 180,
    showNotation: true,
    boardStyle: { borderRadius: '9px', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,.28)' },
    lightSquareStyle: { backgroundColor: '#d6d0bd' },
    darkSquareStyle: { backgroundColor: '#6c7965' },
    squareStyles,
    arrows: activeAnalysisStep ? [
      { startSquare: activeAnalysisStep.playedFrom, endSquare: activeAnalysisStep.playedTo, color: '#e39a62' },
      ...(activeAnalysisStep.bestMoveSan !== activeAnalysisStep.playedSan ? [{ startSquare: activeAnalysisStep.bestFrom, endSquare: activeAnalysisStep.bestTo, color: '#d0f071' }] : []),
    ] : [],
    allowDragging: !computerThinking && !analysisVisible,
    canDragPiece: ({ piece }) => {
      const color = piece.pieceType.startsWith('w') ? 'w' : 'b';
      return !analysisVisible && !computerThinkingRef.current && color === gameRef.current.turn() && !(gameModeRef.current === 'computer' && color === 'b');
    },
    onPieceDrop: ({ sourceSquare, targetSquare }) => targetSquare ? play({ from: sourceSquare as Square, to: targetSquare as Square }) : false,
    onSquareClick: selectOrMoveSquare,
  };

  const status = gameRef.current.isCheckmate()
    ? `ŞAH MAT · ${gameRef.current.turn() === 'w' ? 'Siyah' : 'Beyaz'} kazandı`
    : gameRef.current.isStalemate() ? 'PAT · Berabere'
      : gameRef.current.isDraw() ? 'BERABERE'
        : gameRef.current.isCheck() ? `${gameRef.current.turn() === 'w' ? 'Beyaz' : 'Siyah'} şah altında`
          : computerThinking ? (engineLoading ? 'Bilgisayar hazırlanıyor' : 'Bilgisayar düşünüyor')
            : `${gameRef.current.turn() === 'w' ? 'Beyaz' : gameMode === 'computer' ? 'Bilgisayar' : 'Siyah'} oynuyor`;

  return <main className="page-shell game-page">
    <header className="topbar"><a className="brand" href="#"><span className="brand-mark">♞</span><span>SESLİ<span className="brand-light"> SATRANÇ</span></span></a><div className="top-actions"><button className="sound-toggle" onClick={() => setSoundEnabled((value) => !value)} aria-label={soundEnabled ? 'Sesleri kapat' : 'Sesleri aç'}>{soundEnabled ? '♫ SES AÇIK' : '♫ SES KAPALI'}</button><span className="stage-pill"><i /> {gameMode === 'computer' ? 'BİLGİSAYARA KARŞI' : 'İKİ KİŞİLİK OYUN'}</span></div></header>
    <div className="game-heading"><div><h1>Şah mat, <em>sesinle.</em></h1><p className="intro">Taşları sürükle ya da hamleni söyle.</p></div><button className="quiet-button" onClick={newGame}>＋ Yeni oyun</button></div>
    <section className="game-layout">
      <div className="board-column"><div className="player-bar"><span className="player-piece black-piece">♚</span><span><strong>{gameMode === 'computer' ? 'Stockfish' : 'Siyah'}</strong><small>{gameMode === 'computer' ? 'Bilgisayar' : 'Oyuncu 2'}</small></span><span className="player-turn">{computerThinking ? (engineLoading ? 'HAZIRLANIYOR' : 'DÜŞÜNÜYOR') : gameMode === 'local' && gameRef.current.turn() === 'b' && !gameRef.current.isGameOver() ? 'SIRADA' : ''}</span></div><div className="board-frame"><Chessboard options={boardOptions}/></div><div className="player-bar bottom-player"><span className="player-piece white-piece">♔</span><span><strong>Beyaz</strong><small>Sen</small></span><span className="player-turn">{gameRef.current.turn() === 'w' && !gameRef.current.isGameOver() ? 'SIRADA' : ''}</span></div></div>
      <aside className="game-sidebar">
        <div className="opponent-card"><label><span className="label">RAKİP</span><select value={gameMode} onChange={(event) => changeMode(event.target.value as 'computer' | 'local')}><option value="computer">Bilgisayar</option><option value="local">İki kişi</option></select></label>{gameMode === 'computer' && <label><span className="label">SEVİYE</span><select value={difficulty} disabled={computerThinking} onChange={(event) => changeDifficulty(event.target.value as DifficultyId)}>{difficulties.map((level) => <option key={level.id} value={level.id}>{level.label}</option>)}</select></label>}</div>
        <div className="turn-card"><div className="label">HAMLE SIRASI</div><div className="turn-status"><span className="turn-indicator"/>{status}</div></div>
        {gameRef.current.isGameOver() && <div className="analysis-card">
          <div className="analysis-heading"><div><div className="label">MAÇ SONU</div><div className="card-title">Hamle analizi</div></div></div>
          {!analysisVisible && !analysisLoading && <button className="analysis-open" onClick={analysisSteps ? () => setAnalysisVisible(true) : analyzeGame}>{analysisSteps ? 'Analize dön' : 'Maçı analiz et'}<span>↗</span></button>}
          {analysisLoading && <div className="analysis-loading"><span className="analysis-spinner"/><span>{analysisProgress}</span><button onClick={() => analysisAbort.current?.abort()}>İptal</button></div>}
          {analysisVisible && activeAnalysisStep && <div className="analysis-review">
            <div className={`analysis-grade grade-${activeAnalysisStep.classification}`}>{activeAnalysisStep.classification === 'blunder' ? 'BÜYÜK HATA' : activeAnalysisStep.classification === 'mistake' ? 'HATA' : activeAnalysisStep.classification === 'inaccuracy' ? 'DİKKATSİZLİK' : activeAnalysisStep.classification === 'best' ? 'EN İYİ HAMLE' : 'İYİ HAMLE'}<span>{activeAnalysisStep.fullMove}{activeAnalysisStep.color === 'w' ? '.' : '...'} {activeAnalysisStep.playedSan}</span></div>
            <h3>{activeAnalysisStep.title}</h3><p>{activeAnalysisStep.explanation}</p>
            {activeAnalysisStep.bestMoveSan !== activeAnalysisStep.playedSan && <div className="analysis-alternative"><span>Motorun önerisi</span><strong>{activeAnalysisStep.bestMoveSan}</strong></div>}
            <div className="analysis-arrows"><span><i className="played-arrow"/> Oynanan</span><span><i className="best-arrow"/> Öneri</span></div>
            <div className="analysis-controls"><button onClick={() => setAnalysisIndex((index) => Math.max(0, index - 1))} disabled={analysisIndex === 0}>← Önceki</button><span>{analysisIndex + 1} / {analysisSteps?.length}</span><button onClick={() => setAnalysisIndex((index) => Math.min((analysisSteps?.length ?? 1) - 1, index + 1))} disabled={analysisIndex >= (analysisSteps?.length ?? 1) - 1}>Sonraki →</button></div>
            <button className="analysis-close" onClick={() => setAnalysisVisible(false)}>Analizi kapat</button>
          </div>}
        </div>}
        <div className="voice-card"><div className="card-top"><div><div className="label">SESLE OYNA</div><div className="card-title">Hamleni söyle</div></div><div className={`status ${listening ? 'active' : 'inactive'}`}><span className="status-dot"/>{listening ? 'AÇIK' : 'KAPALI'}</div></div><button aria-label={speechStage} className={`listen-button ${listening ? 'is-listening' : ''}`} onClick={toggleListening} disabled={!supported || preparingSpeech}><span>{listening ? 'Mikrofonu kapat' : preparingSpeech ? 'Model yükleniyor…' : 'Mikrofonu aç'}</span><span className="button-arrow">{listening ? '■' : preparingSpeech ? '…' : '↗'}</span></button><div className="voice-heard"><strong>{heard || 'Bir hamle söyleyin…'}</strong></div><div className="voice-translation"><span>HAMLE ADAYI</span><strong>{heard ? translateMoveText(heard) : '— —'}</strong></div></div>
        {!supported && <div className="notice warning"><span>!</span><div>Bu tarayıcı ses tanımayı desteklemiyor. Taşları fareyle oynatabilirsiniz.</div></div>}
        {error && <div className="notice error"><span>!</span><div>{error}</div></div>}
        <div className="history-card"><div className="history-header"><div><div className="label">HAMLELER</div><div className="card-title">Oyun akışı</div></div><button className="undo-button" onClick={undo} disabled={!moves.length} aria-label="Son hamleyi geri al" title="Geri al">↶</button></div><div className="move-list">{moves.length ? Array.from({ length: Math.ceil(moves.length / 2) }, (_, index) => <div className="move-row" key={index}><span className="move-number">{index + 1}.</span><span>{moves[index * 2]?.san ?? ''}</span><span>{moves[index * 2 + 1]?.san ?? ''}</span></div>) : <div className="empty-history">İlk hamleni yaparak oyunu başlat.</div>}</div></div>
      </aside>
    </section>
    <div className="duel-strip" aria-label="Beyaz ve siyah taşlar karşı karşıya"><div className="duel-side duel-white"><span>♖</span><span>♘</span><span>♙</span></div><span className="duel-clash" aria-hidden="true">×</span><div className="duel-side duel-black"><span>♟</span><span>♞</span><span>♜</span></div></div>
  </main>;
}
