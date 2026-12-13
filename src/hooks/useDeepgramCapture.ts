import { useState, useRef, useCallback } from 'react'

interface DeepgramResult {
  text: string
  confidence: number
  isFinal: boolean
}

export function useDeepgramCapture() {
  const [isRecording, setIsRecording] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const mediaRecorderRef = useRef<MediaRecorder | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const analyserRef = useRef<AnalyserNode | null>(null)
  const animationRef = useRef<number | null>(null)
  const onResultRef = useRef<((result: DeepgramResult) => void) | null>(null)
  const onErrorRef = useRef<((error: string) => void) | null>(null)
  const chunksRef = useRef<Blob[]>([])
  const mimeTypeRef = useRef<string>('audio/webm')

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
      const source = audioContext.createMediaStreamSource(stream)
      const analyser = audioContext.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)
      analyserRef.current = analyser

      const updateLevel = () => {
        const dataArray = new Uint8Array(analyser.frequencyBinCount)
        analyser.getByteFrequencyData(dataArray)
        const average = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
        setAudioLevel(Math.min(average / 128, 1))
        animationRef.current = requestAnimationFrame(updateLevel)
      }
      updateLevel()

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'
      mimeTypeRef.current = mimeType
      chunksRef.current = []

      const mediaRecorder = new MediaRecorder(stream, { mimeType })

      mediaRecorder.ondataavailable = async (e) => {
        if (e.data.size > 0) {
          chunksRef.current.push(e.data)
          const fullBlob = new Blob(chunksRef.current, { type: mimeType })
          try {
            const formData = new FormData()
            formData.append('audio', fullBlob, `audio-${Date.now()}.webm`)

            const res = await fetch('/api/stt', {
              method: 'POST',
              body: formData,
            })

            if (res.ok) {
              const data = await res.json()
              if (data.text?.trim()) {
                onResultRef.current?.({
                  text: data.text.trim(),
                  confidence: data.confidence || 0,
                  isFinal: true,
                })
              }
            } else {
              const errData = await res.json().catch(() => ({ error: 'STT error' }))
              const msg = errData.error || `STT error (${res.status})`
              console.error('[deepgram]', msg)
              onErrorRef.current?.(msg)
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'STT request failed'
            console.error('[deepgram]', msg)
            onErrorRef.current?.(msg)
          }
        }
      }

      mediaRecorder.start(2000)
      mediaRecorderRef.current = mediaRecorder
      setIsRecording(true)
    } catch (err) {
      throw new Error(`Microphone error: ${err}`)
    }
  }, [])

  const stop = useCallback(() => {
    mediaRecorderRef.current?.stop()
    streamRef.current?.getTracks().forEach((t) => t.stop())
    if (animationRef.current) cancelAnimationFrame(animationRef.current)
    mediaRecorderRef.current = null
    streamRef.current = null
    analyserRef.current = null
    setAudioLevel(0)
    setIsRecording(false)
  }, [])

  return { isRecording, audioLevel, start, stop }
}
