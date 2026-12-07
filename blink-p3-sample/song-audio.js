/** Play a track and measure loudness directly from its decoded audio samples. */
export class SongAudio {
  constructor(url) {
    this.audio = new Audio(url);
    this.audio.preload = 'auto';
    this.windowRate = 20; // 50 ms RMS windows
    this.envelope = null;
    this.loadPromise = null;
  }

  /** Start playback synchronously from a user gesture, satisfying browser policy. */
  play() {
    if (this.audio.ended) this.audio.currentTime = 0;
    return this.audio.play();
  }

  pause() {
    this.audio.pause();
  }

  get isPlaying() {
    return !this.audio.paused && !this.audio.ended;
  }

  get currentTime() {
    return this.audio.currentTime;
  }

  loadEnvelope() {
    if (this.loadPromise) return this.loadPromise;
    this.loadPromise = this.decodeEnvelope();
    return this.loadPromise;
  }

  loudnessAt(timeSeconds) {
    if (!this.envelope?.length || timeSeconds < 0) return 0;
    const position = Math.min(timeSeconds * this.windowRate, this.envelope.length - 1);
    const left = Math.floor(position);
    const right = Math.min(left + 1, this.envelope.length - 1);
    const blend = position - left;
    return this.envelope[left] * (1 - blend) + this.envelope[right] * blend;
  }

  async decodeEnvelope() {
    const response = await fetch(this.audio.src);
    if (!response.ok) throw new Error(`Could not load Nyan Cat audio (${response.status}).`);

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) throw new Error('This browser cannot analyze the song audio.');
    const context = new AudioContextClass();
    try {
      const buffer = await context.decodeAudioData(await response.arrayBuffer());
      const channels = Array.from({ length: buffer.numberOfChannels }, (_, i) => buffer.getChannelData(i));
      const windowFrames = Math.max(1, Math.round(buffer.sampleRate / this.windowRate));
      const dbValues = [];

      for (let start = 0; start < buffer.length; start += windowFrames) {
        const end = Math.min(start + windowFrames, buffer.length);
        let sumSquares = 0;
        for (const channel of channels) {
          for (let i = start; i < end; i++) sumSquares += channel[i] * channel[i];
        }
        const sampleCount = (end - start) * channels.length;
        const rms = Math.sqrt(sumSquares / sampleCount);
        dbValues.push(20 * Math.log10(Math.max(rms, 1e-5)));
      }

      // Percentile bounds ignore a few unusually quiet or loud windows.
      const sorted = [...dbValues].sort((a, b) => a - b);
      const low = sorted[Math.floor((sorted.length - 1) * 0.1)];
      const high = Math.max(sorted[Math.floor((sorted.length - 1) * 0.95)], low + 1);
      this.envelope = dbValues.map((db) => Math.max(0, Math.min(1, (db - low) / (high - low))));
    } finally {
      await context.close();
    }
  }
}
