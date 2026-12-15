// Records a MediaStream as a series of SELF-CONTAINED audio segments.
//
// Why: MediaRecorder.start(timeslice) emits fragments where only the first one carries the
// WebM header, so each fragment alone can't be transcribed. The previous workaround re-sent the
// WHOLE accumulated recording every 2s, which duplicated the transcript on every tick and made
// STT cost grow quadratically with call length. Here every segment is its own recorder
// start/stop cycle, so each blob is a valid file and is transcribed exactly once.

export interface SegmentedRecorder {
  stop: () => void
}

export interface SegmentedRecorderOptions {
  /** segment length in ms (default 6000) */
  segmentMs?: number
  /**
   * Returns the peak input level (0..1) seen during the segment that just closed, then resets.
   * Segments under `silenceThreshold` are skipped (saves STT calls on silence).
   */
  takePeakLevel?: () => number
  silenceThreshold?: number
  onSegment: (blob: Blob) => void
  onError?: (message: string) => void
}

export function pickAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm'
  return MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : 'audio/webm'
}

export function startSegmentedRecorder(stream: MediaStream, opts: SegmentedRecorderOptions): SegmentedRecorder {
  const segmentMs = opts.segmentMs ?? 6000
  const threshold = opts.silenceThreshold ?? 0.04
  const mimeType = pickAudioMimeType()
  let running = true
  let current: MediaRecorder | null = null
  let timer: ReturnType<typeof setTimeout> | null = null

  const cycle = () => {
    if (!running) return
    let recorder: MediaRecorder
    try {
      recorder = new MediaRecorder(stream, { mimeType })
    } catch (err) {
      opts.onError?.(err instanceof Error ? err.message : 'MediaRecorder failed')
      return
    }
    const parts: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) parts.push(e.data)
    }
    recorder.onerror = () => opts.onError?.('MediaRecorder error')
    recorder.onstop = () => {
      const peak = opts.takePeakLevel ? opts.takePeakLevel() : 1
      if (parts.length && peak >= threshold) {
        opts.onSegment(new Blob(parts, { type: mimeType }))
      }
      // start the next segment right away (gap is a few ms)
      if (running) cycle()
    }
    current = recorder
    recorder.start()
    timer = setTimeout(() => {
      if (recorder.state !== 'inactive') recorder.stop()
    }, segmentMs)
  }

  cycle()

  return {
    stop: () => {
      running = false
      if (timer) clearTimeout(timer)
      // flush the last partial segment
      if (current && current.state !== 'inactive') current.stop()
      current = null
    },
  }
}

// ---------------------------------------------------------------------------
// Sentence-by-sentence capture (endpointing)
// ---------------------------------------------------------------------------
// Instead of a fixed 6 s window (avg 3 s of extra wait + words cut in half), each segment ends
// when the speaker pauses (~0.6 s). The level is measured in an AudioWorklet, which runs on the
// audio thread: it keeps working when Liss is a background tab behind Zoom/Meet, unlike
// requestAnimationFrame or timers.

export interface UtteranceRecorderOptions {
  onSegment: (blob: Blob, info: { speechMs: number; endedAt: number }) => void
  onError?: (message: string) => void
  /** speech must stop this long to close the sentence (default 600 ms) */
  endSilenceMs?: number
  /** hard cap on one segment (default 15 s) */
  maxMs?: number
  /** ignore blips shorter than this (default 300 ms) */
  minSpeechMs?: number
}

const VAD_WORKLET = `
class LissVad extends AudioWorkletProcessor {
  constructor() { super(); this.sum = 0; this.n = 0 }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0]
    if (ch) {
      for (let i = 0; i < ch.length; i++) this.sum += ch[i] * ch[i]
      this.n += ch.length
      if (this.n >= 960) { this.port.postMessage(Math.sqrt(this.sum / this.n)); this.sum = 0; this.n = 0 }
    }
    return true
  }
}
registerProcessor('liss-vad', LissVad)
`

export async function startUtteranceRecorder(stream: MediaStream, opts: UtteranceRecorderOptions): Promise<SegmentedRecorder> {
  const endSilence = opts.endSilenceMs ?? 600
  const maxMs = opts.maxMs ?? 15000
  const minSpeech = opts.minSpeechMs ?? 300
  const mimeType = pickAudioMimeType()

  const ctx = new AudioContext()
  const url = URL.createObjectURL(new Blob([VAD_WORKLET], { type: 'application/javascript' }))
  await ctx.audioWorklet.addModule(url)
  URL.revokeObjectURL(url)
  const source = ctx.createMediaStreamSource(stream)
  const node = new AudioWorkletNode(ctx, 'liss-vad')
  source.connect(node)
  // keep the graph pulling audio without playing it back
  const mute = ctx.createGain()
  mute.gain.value = 0
  node.connect(mute).connect(ctx.destination)

  let running = true
  let recorder: MediaRecorder | null = null
  let parts: Blob[] = []
  let segStart = 0
  let speaking = false
  let speechMs = 0
  let lastVoice = 0
  let noise = 0.004 // adaptive noise floor
  let lastFrame = performance.now()

  const arm = () => {
    if (!running) return
    try {
      recorder = new MediaRecorder(stream, { mimeType })
    } catch (err) {
      opts.onError?.(err instanceof Error ? err.message : 'MediaRecorder failed')
      return
    }
    parts = []
    const mine = parts
    recorder.ondataavailable = (e) => { if (e.data.size > 0) mine.push(e.data) }
    recorder.onerror = () => opts.onError?.('MediaRecorder error')
    recorder.start()
    segStart = performance.now()
    speaking = false
    speechMs = 0
  }

  /** Close the current segment; emit it if it held real speech; re-arm at once (gap of a few ms). */
  const cut = (emit: boolean) => {
    const r = recorder
    if (!r || r.state === 'inactive') return
    const mine = parts
    const spoke = speechMs
    r.onstop = () => {
      if (emit && spoke >= minSpeech && mine.length) opts.onSegment(new Blob(mine, { type: mimeType }), { speechMs: spoke, endedAt: Date.now() })
    }
    r.stop()
    arm()
  }

  node.port.onmessage = (e: MessageEvent<number>) => {
    if (!running) return
    const rms = e.data
    const now = performance.now()
    const dt = now - lastFrame
    lastFrame = now
    const on = Math.max(noise * 3, 0.012)
    if (rms > on) {
      speaking = true
      speechMs += dt
      lastVoice = now
    } else {
      // learn the room's noise only while nobody talks
      if (!speaking) noise = noise * 0.98 + Math.min(rms, 0.05) * 0.02
    }
    const segAge = now - segStart
    if (speaking && now - lastVoice >= endSilence) cut(true)
    else if (speaking && segAge >= maxMs) cut(true)
    // long silence: restart so a segment never carries more than ~3 s of dead air
    else if (!speaking && segAge >= 3000) cut(false)
  }

  arm()

  return {
    stop: () => {
      running = false
      node.port.onmessage = null
      if (recorder && recorder.state !== 'inactive') {
        const mine = parts
        const spoke = speechMs
        recorder.onstop = () => {
          if (spoke >= minSpeech && mine.length) opts.onSegment(new Blob(mine, { type: mimeType }), { speechMs: spoke, endedAt: Date.now() })
        }
        recorder.stop()
      }
      try { source.disconnect(); node.disconnect() } catch {}
      void ctx.close().catch(() => {})
    },
  }
}

/**
 * Sentences are transcribed in parallel, so a short one can come back before a longer one
 * said earlier. This hands results out in the order they were spoken (a failed or empty
 * transcription just releases its slot).
 */
export function inOrder<T>(emit: (value: T) => void) {
  let next = 0
  let issued = 0
  const done = new Map<number, T | null>()
  const flush = () => {
    while (done.has(next)) {
      const v = done.get(next)
      done.delete(next)
      next++
      if (v !== null && v !== undefined) emit(v)
    }
  }
  return {
    /** reserve a slot when the sentence ends; resolve it when its text is ready */
    take(): (value: T | null) => void {
      const slot = issued++
      return (value) => {
        done.set(slot, value)
        flush()
      }
    },
  }
}

/** Sentence capture when the browser supports AudioWorklet, the fixed-window recorder otherwise. */
export async function startSpeechRecorder(
  stream: MediaStream,
  opts: { onSegment: (blob: Blob) => void; onError?: (m: string) => void; fallback: SegmentedRecorderOptions },
): Promise<SegmentedRecorder & { mode: 'sentence' | 'window' }> {
  try {
    if (typeof AudioWorkletNode === 'undefined') throw new Error('no worklet')
    const r = await startUtteranceRecorder(stream, { onSegment: (b) => opts.onSegment(b), onError: opts.onError })
    return { ...r, mode: 'sentence' }
  } catch {
    return { ...startSegmentedRecorder(stream, opts.fallback), mode: 'window' }
  }
}

/** Names Whisper would otherwise misspell (business, client, catalog): set per call. */
let transcriptionPrompt = ''
export function setTranscriptionPrompt(prompt: string) {
  transcriptionPrompt = prompt.slice(0, 300)
}
export function getTranscriptionPrompt() {
  return transcriptionPrompt
}
