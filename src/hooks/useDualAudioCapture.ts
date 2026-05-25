import { useRef, useState, useCallback } from 'react'

interface AudioChunk {
  blob: Blob
  timestamp: number
}

export function useDualAudioCapture() {
  const [isCapturingTab, setIsCapturingTab] = useState(false)
  const [tabAudioLevel, setTabAudioLevel] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const recorderRef = useRef<MediaRecorder | null>(null)
  const displayStreamRef = useRef<MediaStream | null>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const rafRef = useRef<number>(0)

  const startTabCapture = useCallback(async (
    apiKey: string,
    onTranscribed: (text: string) => void,
    authToken?: string,
    userId?: string,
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

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : 'audio/webm'

      const recorder = new MediaRecorder(audioStream, { mimeType })

      recorder.ondataavailable = async (e) => {
        if (e.data.size > 0) {
          const chunk: AudioChunk = { blob: e.data, timestamp: Date.now() }

          try {
            const formData = new FormData()
            formData.append('audio', chunk.blob, `chunk-${chunk.timestamp}.webm`)

            const headers_: Record<string, string> = {}
            if (apiKey) headers_['x-api-key'] = apiKey
            if (authToken) headers_['authorization'] = `Bearer ${authToken}`
            if (userId) headers_['x-user-id'] = userId
            const res = await fetch('/api/transcribe', {
              method: 'POST',
              headers: headers_,
              body: formData,
            })

            if (res.ok) {
              const data = await res.json()
              if (data.text?.trim()) {
                onTranscribed(data.text.trim())
              }
            }
          } catch {}
        }
      }

      recorder.onerror = () => {
        setError('MediaRecorder error')
      }

      recorder.start(5000)
      recorderRef.current = recorder
      setIsCapturingTab(true)

      const ctx = new AudioContext()
      audioContextRef.current = ctx
      const source = ctx.createMediaStreamSource(audioStream)
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      source.connect(analyser)

      const dataArray = new Uint8Array(analyser.frequencyBinCount)
      function updateLevel() {
        analyser.getByteFrequencyData(dataArray)
        const avg = dataArray.reduce((a, b) => a + b, 0) / dataArray.length
        setTabAudioLevel(avg / 255)
        rafRef.current = requestAnimationFrame(updateLevel)
      }
      updateLevel()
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
