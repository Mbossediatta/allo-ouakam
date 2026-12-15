import { useState } from 'react'
import { CATEGORY_PHOTOS, type PhotoInfo } from '@/data/photos'
import type { Realisation } from '@/data/types'
import { cn } from './cn'

/**
 * Photo d'une réalisation. Tant que la mairie n'a pas fourni la vraie photo (`src`),
 * on montre une photo d'illustration du même domaine (voirie, école…), marquée comme telle.
 * Photos attendues : WebP, 16:9, 1280 px de large.
 */
export function Photo({
  category,
  src,
  variant = 'after',
  alt,
  className,
}: {
  category: Realisation['category']
  src?: string
  variant?: 'before' | 'after'
  alt: string
  className?: string
}) {
  if (src)
    return <img src={src} alt={alt} loading="lazy" decoding="async" className={cn('aspect-video w-full object-cover', className)} />
  return (
    <PlacePhoto
      photo={CATEGORY_PHOTOS[category]}
      illustration
      className={cn('aspect-video w-full', variant === 'before' && '[&_img]:grayscale', className)}
    />
  )
}

/**
 * Photo de lieu (Ouakam) avec son crédit, obligatoire pour les photos sous licence libre.
 * Fond beige pendant le chargement, apparition en fondu de 150 ms, et texte de
 * remplacement si la photo ne charge pas (réseau coupé) : la page ne « saute » jamais.
 */
export function PlacePhoto({
  photo,
  className,
  eager,
  creditTop,
  illustration,
}: {
  photo: PhotoInfo
  className?: string
  eager?: boolean
  /** Crédit en haut à droite (quand le bas de la photo porte du texte). */
  creditTop?: boolean
  /** Photo d'illustration (pas la photo réelle du sujet) : on le dit. */
  illustration?: boolean
}) {
  const [state, setState] = useState<'loading' | 'ok' | 'error'>('loading')
  return (
    <figure className={cn('relative overflow-hidden bg-[#E7E2DA]', className)}>
      {state !== 'error' ? (
        <img
          src={photo.src}
          alt={photo.alt}
          loading={eager ? 'eager' : 'lazy'}
          fetchPriority={eager ? 'high' : undefined}
          decoding="async"
          onLoad={() => setState('ok')}
          onError={() => setState('error')}
          className={cn('size-full object-cover transition-opacity duration-150', state === 'ok' ? 'opacity-100' : 'opacity-0')}
        />
      ) : (
        <p className="flex size-full items-end p-4 text-xs text-[#6B6257]">{photo.alt}</p>
      )}
      <figcaption className={cn('absolute right-0 z-20 max-w-full truncate bg-black/55 px-2 py-0.5 text-[0.6875rem] leading-4 text-white/90', creditTop ? 'top-0' : 'bottom-0')}>
        <a href={photo.page} target="_blank" rel="noopener noreferrer" className="hover:underline">
          {illustration && 'Illustration · '}
          {photo.credit} · {photo.license}
        </a>
      </figcaption>
    </figure>
  )
}
