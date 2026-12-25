const WIDTH = 1080
const HEIGHT = 1350
const MARGIN = 96

function lines(ctx: CanvasRenderingContext2D, text: string, width: number): string[] {
  const out: string[] = []
  let line = ''
  for (const word of text.split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word
    if (line && ctx.measureText(longer).width > width) {
      out.push(line)
      line = word
    } else line = longer
  }
  return [...out, line]
}

// loadPicture answers null when the picture cannot be used in a canvas, which happens
// when its server does not let other sites read it.
export async function loadPicture(url: string): Promise<HTMLImageElement | null> {
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.src = url
  try {
    await image.decode()
    return image
  } catch {
    return null
  }
}

// drawCard paints a text and its reference, over a picture when there is one.
export function drawCard(
  canvas: HTMLCanvasElement,
  { text, reference, picture }: { text: string; reference: string; picture: HTMLImageElement | null },
) {
  const ctx = canvas.getContext('2d')!
  const style = getComputedStyle(document.body)
  const serif = style.getPropertyValue('--serif')
  const sans = style.getPropertyValue('--sans')
  canvas.width = WIDTH
  canvas.height = HEIGHT

  ctx.fillStyle = '#0e0f12'
  ctx.fillRect(0, 0, WIDTH, HEIGHT)
  if (picture) {
    const scale = Math.max(WIDTH / picture.naturalWidth, HEIGHT / picture.naturalHeight)
    const [w, h] = [picture.naturalWidth * scale, picture.naturalHeight * scale]
    ctx.drawImage(picture, (WIDTH - w) / 2, (HEIGHT - h) / 2, w, h)
    const shade = ctx.createLinearGradient(0, 0, 0, HEIGHT)
    shade.addColorStop(0, 'rgba(14,15,18,0.35)')
    shade.addColorStop(1, 'rgba(14,15,18,0.92)')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
  }

  let size = 76
  let rows: string[]
  do {
    size -= 4
    ctx.font = `400 ${size}px ${serif}`
    rows = lines(ctx, text, WIDTH - MARGIN * 2)
  } while (size > 26 && rows.length * size * 1.36 > HEIGHT - 420)

  const bottom = HEIGHT - 250
  ctx.fillStyle = '#ffffff'
  rows.forEach((row, i) => ctx.fillText(row, MARGIN, bottom - (rows.length - 1 - i) * size * 1.36))
  ctx.fillStyle = '#f0b445'
  ctx.font = `700 40px ${sans}`
  ctx.fillText(reference, MARGIN, HEIGHT - 150)
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.font = `800 32px ${sans}`
  ctx.fillText('Saecula', MARGIN, HEIGHT - 90)
}
