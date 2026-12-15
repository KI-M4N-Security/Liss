import { useState, useRef, useCallback } from 'react'
import { getTranscriptionPrompt, inOrder, startSpeechRecorder, type SegmentedRecorder } from '@/lib/segmentedRecorder'

interface DeepgramResult {
  text: string
  confidence: number
  isFinal: boolean
}

/** Posts one self-contained audio segment to /api/stt and returns its text. */
export async function transcribeSegment(blob: Blob, name: string, prompt = ''): Promise<{ text: string; confidence: number } | { error: string }> {
  const formData = new FormData()
  formData.append('audio', blob, `${name}-${Date.now()}.webm`)
  if (prompt) formData.append('prompt', prompt)
  const res = await fetch('/api/stt', { method: 'POST', body: formData })
  if (!res.ok) {
    const errData = await res.json().catch(() => ({ error: 'STT error' }))
    return { error: errData.error || `STT error (${res.status})` }
  }
  const data = await res.json()
  return { text: (data.text || '').trim(), confidence: data.confidence || 0 }
}

export function useDeepgramCapture() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const recorderRef = useRef<SegmentedRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const animationRef = useRef<number | null>(null)
  const peakRef = useRef(0)
  const onResultRef = useRef<((result: DeepgramResult) => void) | null>(null)
  const onErrorRef = useRef<((error: string) => void) | null>(null)

  const start = useCallback(async (
    onResult?: (result: DeepgramResult) => void,
    onError?: (error: string) => void,
  ) => {
    onResultRef.current = onResult || null
    onErrorRef.current = onError || null

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream

      const audioContext = new AudioContext()
      audioContextRef.current = audioContext
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      const updateLevel = () => {
        analyser.getByteFrequencyData(dataArray)
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
        const level = Math.min(average / 128, 1)
        if (level > peakRef.current) peakRef.current = level
        setAudioLevel(level)
        animationRef.current = requestAnimationFrame(updateLevel)
      }
      updateLevel()

      peakRef.current = 0
      // Results go out in the order things were said, even if a short sentence transcribes first.
      const order = inOrder<DeepgramResult>((r) => onResultRef.current?.(r))
      const send = async (blob: Blob) => {
        const release = order.take()
        try {
          const result = await transcribeSegment(blob, 'mic', getTranscriptionPrompt())
          if ('error' in result) {
            release(null)
            console.error('[stt]', result.error)
            onErrorRef.current?.(result.error)
            return
          }
          release(result.text ? { text: result.text, confidence: result.confidence, isFinal: true } : null)
        } catch (err) {
          release(null)
          const msg = err instanceof Error ? err.message : 'STT request failed'
          console.error('[stt]', msg)
          onErrorRef.current?.(msg)
        }
      }
      // One sentence per segment (ends on a ~0.6 s pause); fixed 6 s windows if AudioWorklet is missing.
      recorderRef.current = await startSpeechRecorder(stream, {
        onSegment: (blob) => void send(blob),
        onError: (msg) => onErrorRef.current?.(msg),
        fallback: {
          segmentMs: 6000,
          takePeakLevel: () => {
            const p = peakRef.current
            peakRef.current = 0
            return p
          },
          onSegment: (blob) => void send(blob),
          onError: (msg) => onErrorRef.current?.(msg),
        },
      })
      setIsRecording(true)
    } catch (err) {
      throw new Error(`Microphone error: ${err}`)
    }
  }, [])

  const stop = useCallback(() => {
    recorderRef.current?.stop()
    recorderRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (animationRef.current) cancelAnimationFrame(animationRef.current)
    animationRef.current = null
    void audioContextRef.current?.close().catch(() => {})
    audioContextRef.current = null
    setAudioLevel(0)
    setIsRecording(false)
  }, [])

  return { isRecording, audioLevel, start, stop }
}
