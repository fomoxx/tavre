// A stereo noise bed feeds two independent filters. Slow modulation shapes the
// swell of the lake. No samples, network requests or audio before a gesture.
export function createSoundscape() {
  const audio = new AudioContext();
  const noise = audio.createBuffer(2, audio.sampleRate * 6, audio.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const samples = noise.getChannelData(channel);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  function gain(destination, value = 0) {
    const node = audio.createGain();
    node.gain.value = value;
    node.connect(destination);
    return node;
  }
  const master = gain(audio.destination, 0.65);
  const layers = [gain(master), gain(master), gain(master)];
  function sine(frequency, depth, destination) {
    const wave = audio.createOscillator();
    wave.frequency.value = frequency;
    wave.connect(gain(destination, depth));
    wave.start();
  }
  function filtered(layer, type, frequency, level, speed) {
    const source = audio.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    source.playbackRate.value = speed;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = 0.45;
    const out = gain(layers[layer], level);
    source.connect(filter).connect(out);
    source.start();
    return { filter, out };
  }
  const shore = filtered(0, 'lowpass', 540, 0.64, 0.82);
  sine(0.108, 0.28, shore.out.gain);
  sine(0.067, 170, shore.filter.frequency);
  sine(0.108, 245, shore.filter.frequency);
  const mist = filtered(0, 'bandpass', 1480, 0.088, 1.09);
  sine(0.108, 0.065, mist.out.gain);
  const rain = filtered(1, 'bandpass', 2800, 0.25, 1.47);
  sine(0.044, 0.03, rain.out.gain);
  filtered(1, 'lowpass', 1000, 0.22, 0.67);
  // Soft, detuned open fifths and ninths drift in and out independently.
  for (const [index, hz] of [146.83, 220, 293.66, 329.63, 440, 554.37].entries()) {
    const pan = audio.createStereoPanner();
    pan.pan.value = index % 2 ? 0.45 : -0.45;
    pan.connect(layers[2]);
    const voice = gain(pan, 0.042 / (index + 1));
    sine(0.013 + index * 0.009, 0.034 / (index + 1), voice.gain);
    sine(hz, 1, voice);
    sine(hz * 1.0015, 0.52, voice);
  }
  return {
    mix(levels) {
      if (audio.state === 'suspended') void audio.resume();
      levels.forEach((value, i) => layers[i].gain.setTargetAtTime((value / 100) ** 1.5, audio.currentTime, 0.075));
    },
    close() {
      return audio.close();
    },
  };
}
