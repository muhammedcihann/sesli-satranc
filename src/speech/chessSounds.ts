let context: AudioContext | null = null;

/** Short, quiet board sounds built from Web Audio so no remote assets are needed. */
export function playChessSound(capture: boolean) {
  if (typeof window === 'undefined') return;
  const AudioContextType = window.AudioContext;
  if (!AudioContextType) return;
  try {
    context ??= new AudioContextType();
    if (context.state === 'suspended') void context.resume();
    const now = context.currentTime;
    const master = context.createGain();
    master.gain.setValueAtTime(capture ? 0.12 : 0.07, now);
    master.connect(context.destination);

    const oscillator = context.createOscillator();
    const tone = context.createGain();
    oscillator.type = capture ? 'triangle' : 'sine';
    oscillator.frequency.setValueAtTime(capture ? 155 : 245, now);
    oscillator.frequency.exponentialRampToValueAtTime(capture ? 74 : 132, now + (capture ? 0.12 : 0.075));
    tone.gain.setValueAtTime(0.0001, now);
    tone.gain.exponentialRampToValueAtTime(capture ? 0.55 : 0.38, now + 0.008);
    tone.gain.exponentialRampToValueAtTime(0.0001, now + (capture ? 0.16 : 0.1));
    oscillator.connect(tone).connect(master);
    oscillator.start(now);
    oscillator.stop(now + (capture ? 0.17 : 0.11));

    const length = Math.floor(context.sampleRate * 0.035);
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const channel = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) channel[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();
    noise.buffer = buffer;
    filter.type = 'lowpass'; filter.frequency.value = capture ? 1100 : 1700;
    noiseGain.gain.setValueAtTime(capture ? 0.27 : 0.17, now);
    noiseGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.035);
    noise.connect(filter).connect(noiseGain).connect(master);
    noise.start(now); noise.stop(now + 0.04);
    window.setTimeout(() => { master.disconnect(); }, 250);
  } catch {
    // Sound is optional; a blocked audio context never blocks a chess move.
  }
}
