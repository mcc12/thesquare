/**
 * Sound made on the spot with WebAudio, so the game ships no audio files. Nothing plays until
 * the player first touches or types, which browsers require.
 */
export interface Sound {
  /** Plays the effect for a sound event; names with no effect are ignored. */
  play(name: string): void;
  /** `volume` is 0 to 100. Rain is muffled when `outdoors` is false. */
  update(volume: number, outdoors: boolean): void;
}

interface Burst {
  readonly at?: number;
  readonly seconds: number;
  readonly gain: number;
  readonly filter: number;
  /** A pitched tone sliding between these, or noise if left out. */
  readonly tone?: { readonly type: OscillatorType; readonly from: number; readonly to: number };
}

const range = (count: number): number[] => Array.from({ length: count }, (_, i) => i);

const bark = (at: number): Burst => ({ at, seconds: 0.14, gain: 0.5, filter: 1400, tone: { type: 'sawtooth', from: 520, to: 240 } });

const effects: Readonly<Record<string, readonly Burst[]>> = {
  bark: [bark(0), bark(0.22)],
  explosion: [
    { seconds: 2.2, gain: 1, filter: 500 },
    { seconds: 1.4, gain: 0.8, filter: 200, tone: { type: 'sine', from: 90, to: 28 } },
  ],
  fire: [
    { seconds: 3, gain: 0.18, filter: 350 },
    ...range(28).map((i) => ({ at: i * 0.1 + ((i * 7) % 5) * 0.015, seconds: 0.03, gain: 0.12 + (i % 4) * 0.08, filter: 4500 })),
  ],
  truck: [
    { seconds: 2.5, gain: 0.35, filter: 220, tone: { type: 'sawtooth', from: 48, to: 70 } },
    { seconds: 2.5, gain: 0.12, filter: 300 },
  ],
  phone: range(7).map((i) => ({ at: i * 0.09, seconds: 0.025, gain: 0.25, filter: 3000 })),
};

export function createSound(): Sound {
  let context: AudioContext | null = null;
  let master: GainNode;
  let rain: GainNode;
  let noise: AudioBuffer;

  const noiseSource = (): AudioBufferSourceNode => {
    const source = context!.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    return source;
  };
  const lowpass = (frequency: number): BiquadFilterNode => {
    const filter = context!.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = frequency;
    return filter;
  };

  const start = (): void => {
    if (context) {
      if (context.state === 'suspended') void context.resume();
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    context = new AudioContext();
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    master = context.createGain();
    master.gain.value = 0;
    master.connect(context.destination);
    rain = context.createGain();
    rain.gain.value = 0;
    const source = noiseSource();
    source.connect(lowpass(2200)).connect(rain).connect(master);
    source.start();
  };
  for (const gesture of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(gesture, start);
  document.addEventListener('visibilitychange', () => {
    if (context) void (document.hidden ? context.suspend() : context.resume());
  });

  const burst = ({ at = 0, seconds, gain, filter, tone }: Burst): void => {
    const begin = context!.currentTime + at;
    let source: AudioScheduledSourceNode;
    if (tone) {
      const oscillator = context!.createOscillator();
      oscillator.type = tone.type;
      oscillator.frequency.setValueAtTime(tone.from, begin);
      oscillator.frequency.exponentialRampToValueAtTime(tone.to, begin + seconds);
      source = oscillator;
    } else {
      source = noiseSource();
    }
    const level = context!.createGain();
    level.gain.setValueAtTime(0.001, begin);
    level.gain.exponentialRampToValueAtTime(gain, begin + 0.01);
    level.gain.exponentialRampToValueAtTime(0.001, begin + seconds);
    source.connect(lowpass(filter)).connect(level).connect(master);
    source.start(begin);
    source.stop(begin + seconds);
  };

  return {
    play(name) {
      if (context?.state !== 'running') return;
      for (const part of effects[name] ?? []) burst(part);
    },
    update(volume, outdoors) {
      if (!context) return;
      master.gain.value = volume / 100;
      rain.gain.setTargetAtTime(outdoors ? 0.07 : 0.015, context.currentTime, 0.4);
    },
  };
}
