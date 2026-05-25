export class AudioCapture {
  private mediaRecorder: MediaRecorder | null = null
  private stream: MediaStream | null = null
  private chunks: Blob[] = []
  private onData: ((blob: Blob) => void) | null = null

  async start(onData: (blob: Blob) => void): Promise<void> {
    this.onData = onData
    this.chunks = []

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
          ? 'audio/webm;codecs=opus'
          : 'audio/webm',
      })

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          this.chunks.push(e.data)
          this.onData?.(e.data)
        }
      }

      this.mediaRecorder.start(1000)
    } catch (err) {
      throw new Error(`Microphone access denied: ${err}`)
    }
  }

  stop(): Blob | null {
    this.mediaRecorder?.stop()
    this.stream?.getTracks().forEach((t) => t.stop())

    if (this.chunks.length === 0) return null

    const blob = new Blob(this.chunks, { type: 'audio/webm' })
    this.chunks = []
    this.onData = null
    return blob
  }

  get isRecording(): boolean {
    return this.mediaRecorder?.state === 'recording'
  }
}
