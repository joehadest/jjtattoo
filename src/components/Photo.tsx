import type { Photo as Portrait } from '../data/studio'
import sizes from '../data/photo-sizes.json' with { type: 'json' }

type Size = { width: number; height: number; variants: { label: string; size: number }[] }
const dimensions: Record<string, Size> = sizes

export const media = (file: string) => '/assets/processed/' + file

type Props = Omit<Portrait, 'width' | 'height'> & {
  width?: number
  height?: number
  eager?: boolean
  className?: string
  displaySize?: string
  onLoad?: () => void
}

export function Photo({ file, alt, width, height, eager, className, displaySize, onLoad }: Props) {
  const size = dimensions[file]
  const variants = size?.variants ?? []
  const sources = variants.length
    ? [...variants.map(v => media(file+'-'+v.label+'.webp')+' '+v.size+'w'), media(file+'.webp')+' '+size.width+'w'].join(', ')
    : media(file+'.webp')
  return (
    <picture className={className}>
      <source type="image/webp" srcSet={sources} sizes={variants.length ? displaySize : undefined}/>
      <img src={media(file + '.jpg')} alt={alt} width={width ?? size?.width} height={height ?? size?.height}
        decoding="async" loading={eager ? 'eager' : 'lazy'} onLoad={onLoad} />
    </picture>
  )
}
