import { useState, useRef, useCallback } from 'react'
import { startSegmentedRecorder, type SegmentedRecorder } from '@/lib/segmentedRecorder'

interface DeepgramResult {
  text: string
  confidence: number
  isFinal: boolean
}

/** Posts one self-contained audio segment to /api/stt and returns its text. */
export async function transcribeSegment(blob: Blob, name: string): Promise<{ text: string; confidence: number } | { error: string }> {
  const formData = new FormData()
  formData.append('audio', blob, `${name}-${Date.now()}.webm`)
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
      recorderRef.current = startSegmentedRecorder(stream, {
        segmentMs: 6000,
        takePeakLevel: () => {
          const p = peakRef.current
          peakRef.current = 0
          return p
        },
        onSegment: async (blob) => {
          try {
            const result = await transcribeSegment(blob, 'mic')
            if ('error' in result) {
              console.error('[deepgram]', result.error)
              onErrorRef.current?.(result.error)
              return
            }
            if (result.text) {
              onResultRef.current?.({ text: result.text, confidence: result.confidence, isFinal: true })
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'STT request failed'
            console.error('[deepgram]', msg)
            onErrorRef.current?.(msg)
          }
        },
        onError: (msg) => onErrorRef.current?.(msg),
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
