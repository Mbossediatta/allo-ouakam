import { useEffect, useRef, useState } from 'react'

/**
 * Format d'enregistrement : MP4 (AAC) quand le navigateur sait le faire, car tous les téléphones le lisent,
 * iPhone compris. Le WebM que Chrome choisit par défaut ne se lit pas sur les iPhone plus anciens.
 */
const PREFERRED = ['audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/webm;codecs=opus']
const pickMime = () => PREFERRED.find((m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m))

/** Enregistrement d'un message vocal (MediaRecorder). */
export function useRecorder() {
  const [recording, setRecording] = useState(false)
  const [blob, setBlob] = useState<Blob | null>(null)
  const [url, setUrl] = useState('')
  const [error, setError] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const rec = useRef<MediaRecorder | null>(null)
  const timer = useRef<number>(0)

  useEffect(() => () => {
    window.clearInterval(timer.current)
    rec.current?.stream.getTracks().forEach((tr) => tr.stop())
  }, [])
  useEffect(() => () => { if (url) URL.revokeObjectURL(url) }, [url])

  const start = async () => {
    setError(false)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      const chunks: Blob[] = []
      const mimeType = pickMime()
      const r = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      r.ondataavailable = (e) => chunks.push(e.data)
      r.onstop = () => {
        const b = new Blob(chunks, { type: (r.mimeType || mimeType || 'audio/webm').split(';')[0] })
        setBlob(b)
        setUrl(URL.createObjectURL(b))
        stream.getTracks().forEach((tr) => tr.stop())
      }
      r.start()
      rec.current = r
      setSeconds(0)
      timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000)
      setRecording(true)
    } catch {
      setError(true)
    }
  }

  const stop = () => {
    rec.current?.stop()
    window.clearInterval(timer.current)
    setRecording(false)
  }

  const clear = () => {
    setBlob(null)
    setUrl('')
  }

  const supported = typeof window !== 'undefined' && 'MediaRecorder' in window
  return { recording, blob, url, error, seconds, start, stop, clear, supported }
}
