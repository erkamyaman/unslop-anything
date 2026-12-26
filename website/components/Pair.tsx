interface Picture {
  src: string
  alt: string
  width: number
  height: number
}

export function Shot({ label, phone, ...picture }: Picture & { label: string; phone?: Picture }) {
  return (
    <figure className="min-w-0">
      <figcaption className="mb-3 font-semibold">{label}</figcaption>
      <img {...picture} loading="lazy" decoding="async" className={phone ? 'shot max-md:hidden' : 'shot'} />
      {phone && (
        <div data-agent="skip" className="max-w-[26rem] md:hidden">
          <img {...phone} loading="lazy" decoding="async" className="shot" />
          <p><a href={picture.src} className="link tap">On a wide screen, {label.toLowerCase()}</a></p>
        </div>
      )}
    </figure>
  )
}
