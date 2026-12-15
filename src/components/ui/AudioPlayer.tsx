import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Headphones, Pause, Play } from 'lucide-react'
import { formatDuration } from '@/lib/format'
import { cn } from './cn'

/** Lecteur audio : gros bouton rond rouge, barre de progression, durée. */
export function AudioPlayer({
  src,
  title,
  durationSec,
  className,
}: {
  src?: string
  title: string
  durationSec: number
  className?: string
}) {
  const { t } = useTranslation()
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(durationSec)
  const [failed, setFailed] = useState(false)

  const toggle = () => {
    const a = audio.current
    if (!a) return
    if (a.paused) a.play().catch(() => setFailed(true))
    else a.pause()
  }

  return (
    <div className={cn('flex items-center gap-4', className)}>
      <button
        type="button"
        onClick={toggle}
        disabled={!src}
        aria-label={playing ? t('common.pause') : t('common.listen')}
        className="grid size-16 shrink-0 place-items-center rounded-full bg-primary text-white transition-colors duration-200 hover:bg-primary-dark disabled:bg-ink-soft/40"
      >
        {playing ? <Pause className="size-7" aria-hidden /> : <Play className="ml-1 size-7" aria-hidden />}
      </button>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p className="truncate font-semibold">{title}</p>
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={1}
          value={time}
          disabled={!src}
          onChange={(e) => {
            if (audio.current) audio.current.currentTime = Number(e.target.value)
          }}
          aria-label={t('common.audioProgress')}
          aria-valuetext={`${formatDuration(time)} / ${formatDuration(duration)}`}
          className="h-2 w-full cursor-pointer accent-primary disabled:cursor-not-allowed"
        />
        <p className="caption">
          {failed ? t('common.audioFailed') : src ? `${formatDuration(time)} / ${formatDuration(duration)}` : t('common.audioSoon')}
        </p>
      </div>
      {src && (
        <audio
          ref={audio}
          src={src}
          preload="none"
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onEnded={() => setPlaying(false)}
          onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setDuration(e.currentTarget.duration)}
        />
      )}
    </div>
  )
}

/** Bouton « Écouter » des pages clés. Lit l'audio wolof enregistré quand la mairie l'a fourni. */
export function ListenButton({ src }: { src?: string }) {
  const { t } = useTranslation()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [note, setNote] = useState<'' | 'soon' | 'failed'>('')

  useEffect(() => () => audio.current?.pause(), [])

  const onClick = () => {
    if (!src) {
      setNote('soon')
      return
    }
    audio.current ??= Object.assign(new Audio(src), { onended: () => setPlaying(false) })
    if (playing) {
      audio.current.pause()
      setPlaying(false)
    } else {
      setPlaying(true)
      audio.current.play().catch(() => {
        setPlaying(false)
        setNote('failed')
      })
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={onClick}
        className="inline-flex min-h-12 items-center gap-2 rounded-control border border-line bg-surface px-4 font-medium text-ink hover:bg-surface-alt"
      >
        {playing ? <Pause className="size-5 text-primary" aria-hidden /> : <Headphones className="size-5 text-primary" aria-hidden />}
        {playing ? t('common.pause') : t('common.listen')}
      </button>
      {note && (
        <p className="caption" role="status">
          {t(note === 'failed' ? 'common.audioFailed' : 'common.audioSoon')}
        </p>
      )}
    </div>
  )
}

/** Ligne « journal de la semaine en wolof » : bouton lecture, titre, durée. */
export function VoicePill({ src, label, title, meta }: { src?: string; label: string; title: string; meta?: string }) {
  const { t } = useTranslation()
  const audio = useRef<HTMLAudioElement | null>(null)
  const [playing, setPlaying] = useState(false)
  const [note, setNote] = useState<'' | 'soon' | 'failed'>('')
  useEffect(() => () => audio.current?.pause(), [])

  const toggle = () => {
    if (!src) return setNote('soon')
    audio.current ??= Object.assign(new Audio(src), { onended: () => setPlaying(false) })
    if (playing) {
      audio.current.pause()
      setPlaying(false)
      return
    }
    setPlaying(true)
    audio.current.play().catch(() => {
      setPlaying(false)
      setNote('failed')
    })
  }

  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={toggle}
        className="flex min-h-16 w-full items-center gap-4 rounded-card border border-line p-4 text-left transition-colors duration-150 hover:bg-surface-alt active:bg-surface-alt"
        aria-label={`${playing ? t('common.pause') : t('common.listen')} — ${title}`}
      >
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-primary text-white" aria-hidden>
          {playing ? <Pause className="size-5" /> : <Play className="ml-0.5 size-5" />}
        </span>
        <span className="flex flex-1 flex-col">
          <span className="font-medium leading-snug">{label}</span>
          {meta && <span className="caption">{meta}</span>}
        </span>
      </button>
      {note && (
        <p className="caption" role="status">
          {t(note === 'failed' ? 'common.audioFailed' : 'common.audioSoon')}
        </p>
      )}
    </div>
  )
}
