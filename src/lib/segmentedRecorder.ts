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
