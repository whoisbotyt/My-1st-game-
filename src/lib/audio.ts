/**
 * Procedural Web Audio API sound synthesizer for tactile tabletop feedback.
 * Zero external audio assets required; respects user mute and volume settings.
 */

class ArenaAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private volume = 0.65;

  configure(enabled: boolean, volume: number): void {
    this.enabled = enabled;
    this.volume = Math.max(0, Math.min(1, volume));
  }

  private getCtx(): AudioContext | null {
    if (!this.enabled || this.volume <= 0.001) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private tone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0,
  ): void {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak * this.volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playSelect(): void {
    this.tone(420, 520, 0.075, 'triangle', 0.16);
  }

  playPlace(): void {
    // Warm wooden clack
    const jitter = 0.94 + Math.random() * 0.12;
    this.tone(240 * jitter, 110 * jitter, 0.09, 'triangle', 0.34);
    this.tone(540 * jitter, 280 * jitter, 0.045, 'sine', 0.14);
  }

  playMove(): void {
    const jitter = 0.95 + Math.random() * 0.1;
    this.tone(310 * jitter, 180 * jitter, 0.11, 'triangle', 0.28);
    this.tone(620 * jitter, 420 * jitter, 0.06, 'sine', 0.08, 0.02);
  }

  playLine(): void {
    // Brass chime chord signaling a completed line
    this.tone(523.25, 523.25, 0.36, 'sine', 0.22, 0);
    this.tone(659.25, 659.25, 0.42, 'sine', 0.19, 0.06);
    this.tone(783.99, 783.99, 0.52, 'triangle', 0.14, 0.12);
  }

  playCapture(): void {
    // Crisp descending snap
    this.tone(480, 140, 0.14, 'sawtooth', 0.11);
    this.tone(220, 95, 0.16, 'triangle', 0.26, 0.01);
  }

  playFlip(): void {
    this.tone(680, 980, 0.08, 'sine', 0.16, 0);
    this.tone(820, 1140, 0.08, 'sine', 0.16, 0.09);
    this.tone(940, 1280, 0.14, 'triangle', 0.18, 0.18);
  }

  playPass(): void {
    this.tone(290, 210, 0.18, 'sine', 0.18, 0);
    this.tone(210, 170, 0.2, 'sine', 0.14, 0.1);
  }

  playVictory(): void {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.tone(n, n, 0.48, 'triangle', 0.2, idx * 0.09);
    });
  }

  playDefeat(): void {
    const notes = [392.0, 349.23, 293.66];
    notes.forEach((n, idx) => {
      this.tone(n, n * 0.96, 0.42, 'sine', 0.18, idx * 0.13);
    });
  }

  playEvents(events?: Array<'select' | 'place' | 'move' | 'line' | 'capture' | 'pass' | 'victory' | 'defeat' | 'flip'>): void {
    if (!events || events.length === 0) return;
    for (const ev of events) {
      if (ev === 'select') this.playSelect();
      else if (ev === 'place') this.playPlace();
      else if (ev === 'move') this.playMove();
      else if (ev === 'line') this.playLine();
      else if (ev === 'capture') this.playCapture();
      else if (ev === 'flip') this.playFlip();
      else if (ev === 'pass') this.playPass();
      else if (ev === 'victory') this.playVictory();
      else if (ev === 'defeat') this.playDefeat();
    }
  }
}

export const arenaAudio = new ArenaAudio();
