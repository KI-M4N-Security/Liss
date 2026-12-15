import { useRef, useState, useCallback } from 'react'
import { getTranscriptionPrompt, inOrder, startSpeechRecorder, type SegmentedRecorder } from '@/lib/segmentedRecorder'
import { transcribeSegment } from '@/hooks/useDeepgramCapture'

export function useDualAudioCapture() {
  const [isCapturingTab, setIsCapturingTab] = useState(false)
  const [tabAudioLevel, setTabAudioLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<SegmentedRecorder | null>(null)
  const displayStreamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number>(0)
  const peakRef = useRef(0)

  const startTabCapture = useCallback(async (
    onTranscribed: (text: string) => void,
  ) => {
    try {
      setError(null)

      const displayStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      })

      const videoTrack = displayStream.getVideoTracks()[0]
      if (videoTrack) {
        videoTrack.stop()
      }

      const audioTrack = displayStream.getAudioTracks()[0]
      if (!audioTrack) {
        setError('No audio track from tab. Make sure the tab has audio.')
        displayStream.getTracks().forEach(t => t.stop())
        return
      }

      displayStreamRef.current = displayStream

      const audioStream = new MediaStream([audioTrack])

      const ctx = new AudioContext()
      audioContextRef.current = ctx
      const source = ctx.createMediaStreamSource(audioStream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      peakRef.current = 0
      function updateLevel() {
        analyser.getByteFrequencyData(dataArray)
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
        const level = avg / 255
        if (level > peakRef.current) peakRef.current = level
        setTabAudioLevel(level)
        rafRef.current = requestAnimationFrame(updateLevel)
      }
      updateLevel()

      // One sentence per segment, transcribed once, handed out in the order it was said.
      const order = inOrder<string>(onTranscribed)
      const send = async (blob: Blob) => {
        const release = order.take()
        try {
          const result = await transcribeSegment(blob, 'tab', getTranscriptionPrompt())
          release('error' in result || !result.text ? null : result.text)
        } catch {
          release(null)
        }
      }
      recorderRef.current = await startSpeechRecorder(audioStream, {
        onSegment: (blob) => void send(blob),
        onError: () => setError('MediaRecorder error'),
        fallback: {
          segmentMs: 6000,
          silenceThreshold: 0.02,
          takePeakLevel: () => {
            const p = peakRef.current
            peakRef.current = 0
            return p
          },
          onSegment: (blob) => void send(blob),
          onError: () => setError('MediaRecorder error'),
        },
      })
      setIsCapturingTab(true)
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setError('Tab sharing was cancelled')
      } else {
        setError(err instanceof Error ? err.message : 'Tab capture failed')
      }
    }
  }, [])

  const stopTabCapture = useCallback(() => {
    cancelAnimationFrame(rafRef.current)
    recorderRef.current?.stop()
    recorderRef.current = null
    if (displayStreamRef.current) {
      displayStreamRef.current.getTracks().forEach(t => t.stop())
      displayStreamRef.current = null
    }
    if (audioContextRef.current) {
      audioContextRef.current.close()
      audioContextRef.current = null
    }
    setIsCapturingTab(false)
    setTabAudioLevel(0)
  }, [])

  return {
    isCapturingTab,
    tabAudioLevel,
    error,
    startTabCapture,
    stopTabCapture,
  }
}
