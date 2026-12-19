/** Short synthesized cues. The context is created on the first gesture. */
export class Sfx {
  muted = false
  private armed = false
  private ctx: AudioContext | null = null
  private coinCombo = 0
  private coinAt = 0
  private last: Record<string, number> = {}

  unlock(): void {
    this.armed = true
    const ctx = this.context()
    if (ctx && ctx.state === 'suspended') void ctx.resume()
  }

  harvest(): void {
    if (!this.allow('harvest', 0.05)) return
    this.tone(720, 0.07, 'triangle', 0.04)
    this.tone(980, 0.05, 'sine', 0.02, 0.02)
  }

  stock(): void {
    if (!this.allow('stock', 0.06)) return
    this.tone(280, 0.06, 'sine', 0.035)
  }

  feed(): void {
    if (!this.allow('feed', 0.08)) return
    this.tone(210, 0.08, 'triangle', 0.04)
  }

  coin(): void {
    if (this.muted) return
    const ctx = this.context()
    if (!ctx) return
    const now = ctx.currentTime
    if (now - this.coinAt > 0.35) this.coinCombo = 0
    this.coinAt = now
    this.coinCombo = Math.min(8, this.coinCombo + 1)
    if (this.coinCombo > 1 && now - (this.last.coin ?? 0) < 0.045) return
    this.last.coin = now
    const freq = 760 + this.coinCombo * 55
    this.tone(freq, 0.07, 'sine', 0.03)
  }

  ready(): void {
    this.tone(520, 0.06, 'square', 0.02)
    this.tone(740, 0.08, 'triangle', 0.03, 0.05)
  }

  buy(): void {
    if (!this.allow('buy', 0.12)) return
    this.tone(640, 0.08, 'triangle', 0.035)
  }

  unlockPlot(): void {
    ;[523, 659, 784, 1046].forEach((freq, index) => this.tone(freq, 0.16, 'triangle', 0.04, index * 0.07))
  }

  upgrade(): void {
    this.tone(494, 0.08, 'triangle', 0.035)
    this.tone(740, 0.1, 'sine', 0.03, 0.06)
  }

  bake(): void {
    if (!this.allow('bake', 0.1)) return
    this.tone(330, 0.08, 'triangle', 0.03)
    this.tone(494, 0.1, 'sine', 0.025, 0.05)
  }

  truck(): void {
    if (!this.allow('truck', 0.2)) return
    this.tone(180, 0.12, 'square', 0.02)
    this.tone(240, 0.1, 'triangle', 0.025, 0.08)
  }

  truckDone(): void {
    if (!this.allow('truckDone', 0.2)) return
    this.tone(392, 0.1, 'triangle', 0.035)
    this.tone(523, 0.12, 'sine', 0.03, 0.08)
    this.tone(659, 0.16, 'triangle', 0.03, 0.16)
  }

  victory(): void {
    if (this.muted) return
    const notes: { freq: number; delay: number; dur: number }[] = [
      { freq: 523, delay: 0, dur: 0.16 },
      { freq: 659, delay: 0.12, dur: 0.16 },
      { freq: 784, delay: 0.24, dur: 0.16 },
      { freq: 1046, delay: 0.38, dur: 0.28 },
      { freq: 784, delay: 0.62, dur: 0.14 },
      { freq: 880, delay: 0.76, dur: 0.14 },
      { freq: 988, delay: 0.9, dur: 0.14 },
      { freq: 1175, delay: 1.06, dur: 0.42 },
    ]
    for (const note of notes) {
      this.tone(note.freq, note.dur, 'triangle', 0.045, note.delay)
      this.tone(note.freq * 2, note.dur * 0.7, 'sine', 0.018, note.delay)
    }
  }

  private allow(name: string, gap: number): boolean {
    if (this.muted) return false
    const ctx = this.context()
    if (!ctx) return false
    const now = ctx.currentTime
    if (now - (this.last[name] ?? 0) < gap) return false
    this.last[name] = now
    return true
  }

  private context(): AudioContext | null {
    if (!this.armed) return null
    if (this.ctx) return this.ctx
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return null
    try {
      this.ctx = new Ctx()
    } catch {
      return null
    }
    return this.ctx
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, delay = 0): void {
    if (this.muted) return
    const ctx = this.context()
    if (!ctx) return
    const start = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const amp = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(freq, start)
    amp.gain.setValueAtTime(gain, start)
    amp.gain.exponentialRampToValueAtTime(0.0001, start + dur)
    osc.connect(amp)
    amp.connect(ctx.destination)
    osc.start(start)
    osc.stop(start + dur + 0.02)
  }
}
