import { useCallback, useRef, useState } from 'react'

interface SpeechRecognitionResult {
  transcript: string
  isFinal: boolean
}

type BrowserSpeechRecognition = {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type BrowserSpeechRecognitionConstructor = new () => BrowserSpeechRecognition

interface SpeechRecognitionAlternative {
  transcript: string
}

interface SpeechRecognitionResultItem {
  isFinal: boolean
  0: SpeechRecognitionAlternative
}

interface SpeechRecognitionEvent {
  resultIndex: number
  results: {
    length: number
    [index: number]: SpeechRecognitionResultItem
  }
}

interface SpeechRecognitionWindow extends Window {
  SpeechRecognition?: BrowserSpeechRecognitionConstructor
  webkitSpeechRecognition?: BrowserSpeechRecognitionConstructor
}

const SILENCE_TIMEOUT_MS = 1500

export function useSpeechRecognition() {
  const [isListening, setIsListening] = useState(false)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const onResultRef = useRef<((result: SpeechRecognitionResult) => void) | null>(null)
  const onCompletePhraseRef = useRef<((phrase: string) => void) | null>(null)
  const lastProcessedRef = useRef(0)
  const phraseBufferRef = useRef('')
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const flushPhrase = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    const phrase = phraseBufferRef.current.trim()
    if (phrase && onCompletePhraseRef.current) {
      onCompletePhraseRef.current(phrase)
    }
    phraseBufferRef.current = ''
  }, [])

  const start = useCallback((
    onResult?: (result: SpeechRecognitionResult) => void,
    onCompletePhrase?: (phrase: string) => void,
  ) => {
    const speechWindow = window as SpeechRecognitionWindow
    const SpeechRecognitionCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition

    if (!SpeechRecognitionCtor) {
      throw new Error('Speech recognition not supported')
    }
    const Recognition: BrowserSpeechRecognitionConstructor = SpeechRecognitionCtor

    onResultRef.current = onResult || null
    onCompletePhraseRef.current = onCompletePhrase || null
    lastProcessedRef.current = 0
    phraseBufferRef.current = ''
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }

    function startRecognition() {
      const recognition = new Recognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = process.env.NEXT_PUBLIC_SPEECH_LANG || 'es-ES'

      recognition.onresult = (event: SpeechRecognitionEvent) => {
        let finalTranscript = ''
        let interimTranscript = ''

        const start = Math.max(event.resultIndex, lastProcessedRef.current)
        for (let i = start; i < event.results.length; i++) {
          const result = event.results[i]
          if (result.isFinal) {
            finalTranscript += result[0].transcript
          } else {
            interimTranscript += result[0].transcript
          }
        }
        lastProcessedRef.current = event.results.length

        if (finalTranscript) {
          phraseBufferRef.current += ' ' + finalTranscript

          if (silenceTimerRef.current) {
            clearTimeout(silenceTimerRef.current)
          }
          silenceTimerRef.current = setTimeout(() => {
            flushPhrase()
          }, SILENCE_TIMEOUT_MS)

          onResultRef.current?.({ transcript: finalTranscript, isFinal: true })
        }

        if (interimTranscript) {
          onResultRef.current?.({ transcript: interimTranscript, isFinal: false })
        }
      }

      recognition.onerror = () => {
        setIsListening(false)
      }

      recognition.onend = () => {
        flushPhrase()
        if (recognitionRef.current) {
          startRecognition()
        } else {
          setIsListening(false)
        }
      }

      recognition.start()
      recognitionRef.current = recognition
      setIsListening(true)
    }

    startRecognition()
  }, [flushPhrase])

  const stop = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current)
      silenceTimerRef.current = null
    }
    flushPhrase()
    const rec = recognitionRef.current
    recognitionRef.current = null
    rec?.stop()
    setIsListening(false)
  }, [flushPhrase])

  return { isListening, start, stop }
}
