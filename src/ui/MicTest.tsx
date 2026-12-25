import { useEffect, useRef, useState } from 'react';
import { createVoskClient, type KaldiRecognizer, type VoskClient } from '@lichess-org/vosk-browser';
import { chessGrammarJson } from '../speech/voskGrammar';
import './mic-test.css';

export default function MicTest() {
  const [status, setStatus] = useState('Model yükleniyor…');
  const [heard, setHeard] = useState('');
  const [level, setLevel] = useState(0);
  const [running, setRunning] = useState(false);
  const model = useRef<VoskClient | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const processor = useRef<ScriptProcessorNode | null>(null);
  const recognizer = useRef<KaldiRecognizer | null>(null);
  const raf = useRef<number>(0);

  useEffect(() => {
    let active = true;
    void createVoskClient({ modelUrl: '/vosk/model.tar.gz', wasmUrl: '/vosk/vosk.wasm', workerUrl: '/vosk/vosk.worker.js' })
      .then((client) => {
        if (!active) { client.terminate(); return; }
        model.current = client;
        setStatus('Model hazır · mikrofonu aç');
      })
      .catch((error: unknown) => setStatus(`Model yüklenemedi: ${error instanceof Error ? error.message : String(error)}`));
    return () => {
      active = false;
      cancelAnimationFrame(raf.current);
      processor.current?.disconnect();
      stream.current?.getTracks().forEach((track) => track.stop());
      void context.current?.close();
      recognizer.current?.remove();
      model.current?.terminate();
    };
  }, []);

  const start = async () => {
    if (!model.current || running) return;
    setStatus('Mikrofon izni bekleniyor…');
    try {
      const input = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
      const audio = new AudioContext({ sampleRate: 16000 });
      await audio.resume();
      const source = audio.createMediaStreamSource(input);
      const node = audio.createScriptProcessor(4096, 1, 1);
      const meter = audio.createAnalyser();
      meter.fftSize = 256;
      const decode = new model.current.KaldiRecognizer(16000, chessGrammarJson);
      decode.on('partialresult', (message) => {
        if (message.event === 'partialresult' && message.result.partial) setHeard(message.result.partial);
      });
      decode.on('result', (message) => {
        if (message.event === 'result') setHeard(message.result.text || '(boş sonuç)');
      });
      node.onaudioprocess = (event) => decode.acceptWaveform(event.inputBuffer);
      source.connect(meter);
      source.connect(node);
      node.connect(audio.destination);
      const samples = new Uint8Array(meter.fftSize);
      const updateLevel = () => {
        meter.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) { const centered = sample - 128; sum += centered * centered; }
        setLevel(Math.min(100, Math.round(Math.sqrt(sum / samples.length) * 1.6)));
        raf.current = requestAnimationFrame(updateLevel);
      };
      updateLevel();
      stream.current = input;
      context.current = audio;
      processor.current = node;
      recognizer.current = decode;
      setRunning(true);
      setStatus('Dinliyor · “e iki e dört” deyin');
    } catch (error) {
      setStatus(`Mikrofon açılamadı: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  const stop = () => {
    cancelAnimationFrame(raf.current);
    processor.current?.disconnect();
    stream.current?.getTracks().forEach((track) => track.stop());
    void context.current?.close();
    recognizer.current?.remove();
    processor.current = null; stream.current = null; context.current = null; recognizer.current = null;
    setRunning(false); setLevel(0); setStatus('Durduruldu · mikrofonu aç');
  };

  return <main className="mic-test"><div className="mic-test-card"><p className="mic-test-kicker">SESLİ SATRANÇ · MİKROFON TESTİ</p><h1>Türkçe tanımayı doğrulayalım.</h1><p className="mic-test-copy">Bu test Vosk’u yerel modelle çalıştırır. Henüz satranç oyununa bağlı değil.</p><div className="mic-test-status">{status}</div><div className="mic-meter"><div style={{ width: `${level}%` }} /></div><small>MİKROFON SEVİYESİ · {level}%</small><div className="mic-raw"><span>HAM TANIMA ÇIKTISI</span><strong>{heard || 'Henüz metin yok'}</strong></div><button onClick={running ? stop : start} disabled={!model.current}>{running ? 'Dinlemeyi durdur' : 'Mikrofonu aç'}</button></div></main>;
}
