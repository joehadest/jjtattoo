/**
 * Pipeline local. A entrada sempre vem dos JPEGs originais. Somente derivados
 * em public/assets/processed são gravados. Os cortes usam proporções da fonte.
 */
import { access, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

sharp.cache(false)

const root = fileURLToPath(new URL('../', import.meta.url))
const out = join(root, 'public/assets/processed')
const artists = join(root, 'public/tatuadores')
const tattooFolders = {
  jeiel: join(root, 'public/tatuagens jeiel'),
  jhonatas: join(root, 'public/tatuagens jhonatas'),
}
const plate = (name) => join(root, 'art/blender', name + '.png')
const output = (name) => join(out, name)
const matte = '#0c0b0a'
await mkdir(out, { recursive: true })
const exists = (file) => access(file).then(() => true, () => false)
const byte = n => Math.round(Math.max(0, Math.min(255, n)))
const smooth = (a,b,x) => {
  const t = Math.max(0, Math.min(1, (x-a)/(b-a)))
  return t*t*(3-2*t)
}
const curve = (value, stops) => {
  for (let i=1; i<stops.length; i++) {
    const [last, a] = stops[i-1]
    const [next, b] = stops[i]
    if (value <= next) return a+(b-a)*(value-last)/(next-last)
  }
  return stops.at(-1)[1]
}
const pair = async (img, name, q=86, background=matte) => {
  await Promise.all([
    img.clone().webp({ quality:q, alphaQuality:95, effort:5, smartSubsample:true }).toFile(output(name+'.webp')),
    img.clone().flatten({ background }).jpeg({ quality:q, mozjpeg:true }).toFile(output(name+'.jpg')),
  ])
}
const inputPath = (folder, file) => join(tattooFolders[folder], file)
const wa = (time) => 'WhatsApp Image 2026-12-22 at ' + time + '.jpeg'

// id, pasta, arquivo, [x,y,w,h], ponto preto, correção dos meios-tons, saturação, ponto branco
const catalogue = [
  ['arcanjo',     'jeiel',    wa('15.06.17 (3)'), [0.235,0.204,0.495,0.743], 4, 1.03,0.91, 255],
  ['metamorfose', 'jeiel',    '3.jpeg',           [0.252,0.172,0.51,0.759],  2, 1.21,0.88, 255],
  ['sombra',      'jeiel',    wa('15.08.28'),     [0.202,0.122,0.554,0.699], 2, 1.10,0.89, 255],
  ['vigilia',     'jeiel',    wa('15.06.18'),     [0.24,0,0.49,0.822],       15,1.01,0.83, 255],
  ['dueto',       'jeiel',    wa('15.06.17 (1)'), [0.029,0.167,0.942,0.70],  1, 1.00,0.93, 255],
  ['heisenberg',  'jeiel',    wa('15.06.17 (2)'), [0.113,0.018,0.731,0.954], 5, 0.99,0.91, 255],
  ['fe',          'jeiel',    wa('15.06.17'),     [0.252,0.115,0.448,0.752], 4, 1.04,0.84, 255],
  ['manto',       'jeiel',    wa('15.08.29'),     [0.293,0.232,0.472,0.649], 6, 1.02,0.90, 255],
  ['teia',        'jeiel',    wa('15.06.18 (1)'), [0.221,0.108,0.575,0.753], 4, 1.04,0.93, 255],
  ['soberano',    'jhonatas', wa('18.52.25'),     [0.32,0.24,0.56,0.64],     3, 1.15,0.85, 240],
  ['hannya',      'jhonatas', wa('18.52.253'),    [0.25,0.14,0.52,0.69],     2, 1.10,0.78, 122],
  ['sigilo',      'jhonatas', wa('18.52.254'),    [0.42,0.25,0.46,0.57],     10,1.03,0.82, 242],
  ['asas',        'jhonatas', wa('18.53.103'),    [0.09,0.06,0.88,0.82],     7, 1.08,0.86, 198],
]

async function tattoo([id, folder, file, box, black, lift, chroma, white = 255]) {
  const { data, info } = await sharp(inputPath(folder, file)).rotate().toColourspace('srgb')
    .resize({height: 2400, withoutEnlargement:true}).removeAlpha().raw().toBuffer({resolveWithObject:true})
  const {width, height, channels} = info
  const raw = {width, height, channels}
  const blur = await sharp(data,{raw}).blur(3.8).raw().toBuffer()
  for(let i=0;i<data.length;i+=3) {
    const r=data[i], g=data[i+1], b=data[i+2]
    const luma = 0.26*r+0.64*g+0.10*b
    const local = luma-(0.26*blur[i]+0.64*blur[i+1]+0.10*blur[i+2])
    const x = Math.max(0, Math.min(1, (luma-black)/(white-black)))
    // Subtle, bounded midtone contrast. Do not sharpen compression artifacts.
    const micro = Math.max(-3,Math.min(3,local*0.12))*smooth(12,68,luma)*(1-smooth(200,250,luma))
    const light = 4+246*(x+(lift-1)*x*(1-x)*1.78)+micro
    const saturation = chroma * (1-0.56*smooth(73,150,Math.max(r,g,b)-Math.min(r,g,b)))
    const gain = saturation*Math.min(1.12,(light+8)/(luma+8))
    data[i] = byte(light+(r-luma)*gain+0.7)
    data[i+1] = byte(light+(g-luma)*gain)
    data[i+2] = byte(light+(b-luma)*gain-0.5)
  }
  const img = sharp(data,{raw})
  const [x,y,w,h] = box
  const crop = {
    left: Math.floor(width*x), top: Math.floor(height*y),
    width: Math.floor(width*w), height: Math.floor(height*h),
  }
  const thumb = img.clone().extract(crop).resize({width:900,withoutEnlargement:true})
    .sharpen({sigma:0.62,m1:0.24,m2:0.48})
  await pair(thumb, id, 86)
  await pair(img.clone().resize({height:2048,withoutEnlargement:true}), id+'-hd', 90)
  console.log('Obra',id, crop.width+'x'+crop.height, 'HD', width+'x'+height)
}

async function alphaPath(path, width, height, blur) {
  const svg = Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg"><path fill="white" d="${path}"/></svg>`)
  return sharp(svg).extractChannel(3).blur(blur).raw().toBuffer()
}

async function jeiel() {
  const original = join(artists,'jeiel.jpeg')
  const {data,info} = await sharp(original).rotate().removeAlpha().toColourspace('srgb')
    .sharpen({sigma:0.8,m1:0.32,m2:0.7}).raw().toBuffer({resolveWithObject:true})
  const {width,height} = info
  if(width!==940 || height!==1600) throw new Error('Ajuste a máscara para a nova foto de Jeiel.')
  // Duas aberturas entre a testa, a máquina e a mão esquerda.
  const gaps = await alphaPath(`M0 374 L67 432 Q99 465 166 451 L176 457
    Q211 491 273 540 Q323 578 376 560 Q412 597 473 601 Q515 655 550 619
    Q623 650 691 612 Q729 579 750 495 L940 346 L940 798 Q860 755 711 778 L575 771
    Q543 774 507 809 L477 833 L428 786 Q428 744 435 726 Q430 667 347 653 L328 653
    L247 582 L100 454 L0 377Z M0 538 L137 664 Q63 658 34 726 L0 779Z
    M0 980 L114 1019 L0 1092Z`,width,height,2)
  const alpha = Buffer.alloc(width*height)
  const stops = [[0,5],[24,10],[60,21],[105,55],[144,92],[181,140],[215,192],[242,233],[255,250]]
  for (let y=0;y<height;y++) for(let x=0;x<width;x++) {
    const p = y*width+x
    const i = p*3
    const r=data[i],g=data[i+1],b=data[i+2]
    const glove = smooth(15,110,b-r)
    const light = 0.37*r+0.52*g+0.11*b - glove*43
    const lamp = Math.exp(-((x-407)**2/71000+(y-655)**2/50000))
    const shade = (0.70+0.30*smooth(0,320,x)) * (1-0.84*smooth(633,857,x)*(1-smooth(610,828,y)))
    const fade = (1-smooth(1050,1374,y))*(1-smooth(776,940,x))
    const left = smooth(0,110+100*(1-smooth(234,416,y)),x)
    const top = smooth(0,150,y)
    // Keep the light source and separation at the tip of the needle.
    const cut = 1-gaps[p]/255*(1-0.63*lamp)
    alpha[p] = byte(255*left*top*cut*fade)
    const v = curve(light,stops)*(1.00 - 0.18*lamp)*shade
    const rim = smooth(560,825,x)*(1-smooth(655,788,y))+0.22*lamp
    data[i] = byte(v*(1.033+0.20*rim)+2)
    data[i+1] = byte(v*1.006+1)
    data[i+2] = byte(v*0.964+1)
  }
  const silver = sharp(data,{raw:{width,height,channels:3}})
  await pair(silver.clone().extract({left:20,top:48,width:900,height:1125}), 'jeiel-retrato',88)
  // Recorta cor e transparência juntas, sem esticar a foto no plano da capa.
  const rows = 1374
  const cut = sharp(data.subarray(0, width * rows * 3), {raw:{width,height:rows,channels:3}})
    .joinChannel(alpha.subarray(0, width * rows), {raw:{width,height:rows,channels:1}})
  await cut.webp({quality:90,alphaQuality:96,effort:5}).toFile(output('jeiel-layer.webp'))
  await poster('jeiel')
}

async function poster(id) {
  if (!await exists(plate('verso')) || !await exists(plate('frente'))) {
    console.log('Para recompor o pôster, renderize as camadas com art/blender/plates.py.')
    return
  }
  const image = sharp({create:{width:1600,height:1600,channels:4,background:{r:12,g:11,b:10,alpha:0}}})
    .composite([
      {input:plate('verso')},
      {input:output(id+'-layer.webp'),left:330,top:226},
      {input:plate('frente')},
    ])
  const buffer = await image.png().toBuffer()
  await pair(sharp(buffer), id+'-capa',88)
  await sharp(buffer).resize(1080).webp({quality:85,alphaQuality:90,effort:5}).toFile(output(id+'-capa-sm.webp'))
  await sharp(buffer).resize(1024).avif({quality:57,effort:5}).toFile(output(id+'-capa-sm.avif'))
  await sharp(buffer).avif({quality:60,effort:5}).toFile(output(id+'-capa.avif'))
}

// A portrait can be supplied alone. A session photograph (including the calibrated
// jhonatas.jpeg or an explicit jhonatas-sessao/tatuando file) also joins the cover.
async function jhonatasSession(original) {
  const { data, info } = await sharp(original).rotate().removeAlpha().toColourspace('srgb')
    .sharpen({ sigma: 0.72, m1: 0.28, m2: 0.62 }).raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  if (width !== 1179 || height !== 1270) return false
  // Parede canelada à esquerda e vão entre a máquina rotativa, as mãos e o rosto.
  const wall = await alphaPath(`M0 0 L900 0 L868 122 Q794 152 728 216 Q670 280 620 356
    Q580 418 574 472 Q582 516 620 528 Q670 534 712 565 L722 622 L711 686
    L742 712 L768 748 Q792 786 792 820 Q784 846 752 848 L654 844
    Q644 786 602 744 Q556 720 518 734 L496 708 L428 538 Q402 532 365 552 L422 726
    Q386 762 376 838 L388 886 Q340 886 286 908 Q180 912 0 916 Z`, width, height, 2.5)
  const stops = [[0, 4], [14, 12], [32, 34], [58, 78], [88, 134], [118, 186], [146, 226], [176, 245], [255, 252]]
  const portraitData = Buffer.alloc(data.length)
  const layerRgba = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = y * width + x
    const i = p * 3
    const o = p * 4
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const pink = smooth(24, 96, r - g) * (1 - smooth(150, 210, g))
    const light = 0.34 * r + 0.54 * g + 0.12 * b - pink * 24
    const baseV = curve(light, stops)
    // Retrato editorial: vinheta suave e orgânica sem máscara rígida na parede.
    const portraitShade = (0.64 + 0.36 * smooth(160, 660, x)) * (0.78 + 0.22 * smooth(0, 340, y))
    const pv = baseV * portraitShade
    portraitData[i] = byte(pv * 1.033 + 2)
    portraitData[i + 1] = byte(pv * 1.006 + 1)
    portraitData[i + 2] = byte(pv * 0.964 + 1)
    // Camada da capa 3D: recorta a parede e funde as bordas ao sumi #0C0B0A.
    const wallFactor = wall[p] / 255
    const rim = smooth(640, 1020, x) * (1 - smooth(680, 960, y))
    const lv = baseV * (0.88 + 0.14 * smooth(240, 520, x))
    const left = smooth(200, 345, x)
    const right = 1 - smooth(1055, 1179, x)
    const top = smooth(45, 175, y)
    const wrapLift = 1 - smooth(420, 620, x)
    const bottom = 1 - smooth(1115 - 65 * wrapLift, 1255 - 85 * wrapLift, y)
    layerRgba[o] = byte(lv * (1.033 + 0.14 * rim) + 2)
    layerRgba[o + 1] = byte(lv * 1.006 + 1)
    layerRgba[o + 2] = byte(lv * 0.964 + 1)
    layerRgba[o + 3] = byte(255 * left * right * top * bottom * (1 - wallFactor))
  }
  const portraitImg = sharp(portraitData, { raw: { width, height, channels: 3 } })
    .extract({ left: 163, top: 0, width: 1016, height: 1270 }).resize(900, 1125)
  await pair(portraitImg, 'jhonatas-retrato', 88)
  const cut = await sharp(layerRgba, { raw: { width, height, channels: 4 } })
    .extract({ left: 200, top: 45, width: 979, height: 1225 })
    .resize(940, 1176)
    .png()
    .toBuffer()
  await sharp({ create: { width: 940, height: 1374, channels: 4, background: { r: 12, g: 11, b: 10, alpha: 0 } } })
    .composite([{ input: cut, left: 0, top: 55 }])
    .webp({ quality: 90, alphaQuality: 96, effort: 5 }).toFile(output('jhonatas-layer.webp'))
  await poster('jhonatas')
  return true
}

const mtime = (file) => stat(file).then(s => s.mtimeMs, () => 0)
const scriptPath = fileURLToPath(import.meta.url)
const jhonatasStudioFile = join(root, 'art/jhonatas-studio.jpg')

async function jhonatasStudio(source) {
  const { data, info } = await sharp(source).rotate().removeAlpha().toColourspace('srgb')
    .sharpen({ sigma: 0.55, m1: 0.22, m2: 0.50 }).raw().toBuffer({ resolveWithObject: true })
  const { width, height } = info
  if (width !== 864 || height !== 1152) return false
  // Fundo de estúdio escuro à esquerda e vão entre a máquina, as mãos e o perfil.
  const wall = await alphaPath(`M0 0 L695 0 L666 116 Q582 142 500 194 Q428 262 384 344
    Q368 418 408 460 Q452 474 476 520 Q492 568 486 622 Q512 652 538 676
    Q576 714 584 748 Q576 774 544 776 L466 774 Q450 718 404 678 Q364 666 336 672
    L326 648 L286 508 Q256 498 226 518 L268 666 Q236 696 226 756 L238 796
    Q184 798 142 814 L0 812 Z`, width, height, 3)
  const stops = [[0, 4], [12, 11], [28, 28], [52, 68], [82, 122], [116, 178], [150, 224], [185, 245], [255, 253]]
  const portraitData = Buffer.alloc(data.length)
  const layerRgba = Buffer.alloc(width * height * 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const p = y * width + x
    const i = p * 3
    const o = p * 4
    const r = data[i], g = data[i + 1], b = data[i + 2]
    const light = 0.34 * r + 0.54 * g + 0.12 * b
    const baseV = curve(light, stops)
    // Retrato editorial: preserva a textura sutil do estúdio escuro com vinheta leve.
    const portraitShade = (0.78 + 0.22 * smooth(40, 420, x)) * (0.82 + 0.18 * smooth(0, 240, y))
    const pv = baseV * portraitShade
    portraitData[i] = byte(pv * 1.033 + 2)
    portraitData[i + 1] = byte(pv * 1.006 + 1)
    portraitData[i + 2] = byte(pv * 0.964 + 1)
    // Camada da capa 3D: recorta o fundo para o aço e a tinta envolverem a silhueta.
    const wallFactor = wall[p] / 255
    const rim = smooth(460, 780, x) * (1 - smooth(620, 880, y))
    const lv = baseV * (0.90 + 0.12 * smooth(120, 380, x))
    const left = smooth(44, 185, x)
    const right = 1 - smooth(778, 864, x)
    const top = smooth(55, 165, y)
    const armrestLift = 1 - smooth(380, 560, x)
    const bottom = 1 - smooth(995 - 55 * armrestLift, 1138 - 65 * armrestLift, y)
    layerRgba[o] = byte(lv * (1.033 + 0.14 * rim) + 2)
    layerRgba[o + 1] = byte(lv * 1.006 + 1)
    layerRgba[o + 2] = byte(lv * 0.964 + 1)
    layerRgba[o + 3] = byte(255 * left * right * top * bottom * (1 - wallFactor))
  }
  const portraitImg = sharp(portraitData, { raw: { width, height, channels: 3 } })
    .extract({ left: 0, top: 60, width: 864, height: 1080 }).resize(900, 1125)
  await pair(portraitImg, 'jhonatas-retrato', 88)
  const cut = await sharp(layerRgba, { raw: { width, height, channels: 4 } })
    .extract({ left: 44, top: 55, width: 820, height: 1097 })
    .resize(940, 1257)
    .png()
    .toBuffer()
  await sharp({ create: { width: 940, height: 1374, channels: 4, background: { r: 12, g: 11, b: 10, alpha: 0 } } })
    .composite([{ input: cut, left: 0, top: 35 }])
    .webp({ quality: 90, alphaQuality: 96, effort: 5 }).toFile(output('jhonatas-layer.webp'))
  await poster('jhonatas')
  return true
}

async function prepareJhonatas(force = false) {
  const list = await readdir(artists).catch(() => [])
  const portrait = list.find(f => /^jhonatas\.(jpe?g|webp|png|avif)$/i.test(f))
  const session = list.find(f => /^jhonatas[-_ ](sess[aã]o|tatuando)\.(jpe?g|webp|png|avif)$/i.test(f))
  const primary = portrait || session
  if (!primary) return false
  const studioTime = await mtime(jhonatasStudioFile)
  const primaryTime = await mtime(join(artists, primary))
  const useStudio = !session && studioTime > 0 && studioTime >= primaryTime
  const inventory = join(root, 'src/data/portraits.json')
  if (!force) {
    const srcTime = Math.max(primaryTime, studioTime, session ? await mtime(join(artists, session)) : 0, await mtime(scriptPath))
    const outTime = Math.min(
      await mtime(output('jhonatas-retrato.webp')),
      await mtime(output('jhonatas-layer.webp')),
      await mtime(output('jhonatas-capa.avif')),
    )
    const inv = await readFile(inventory, 'utf8').catch(() => '')
    if (outTime >= srcTime && inv.includes('"jhonatas": true')) return false
  }
  let hasSession = !!session
  if (useStudio && await jhonatasStudio(jhonatasStudioFile)) {
    hasSession = true
  } else if (!session && portrait && await jhonatasSession(join(artists, portrait))) {
    hasSession = true
  } else {
    const photo = file => sharp(join(artists, file)).rotate().toColourspace('srgb')
      .modulate({ saturation: 0.10 }).linear([1.07, 1.04, 1], [-6, -7, -7])
      .sharpen({ sigma: 0.68, m1: 0.2, m2: 0.52 })
    await pair(photo(primary).resize(900, 1125, { position: sharp.strategy.attention }), 'jhonatas-retrato', 88)
    if (session) {
      const width = 940, height = 1374
      const mask = Buffer.alloc(width * height)
      for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
        const sides = smooth(0, 185, x) * smooth(0, 150, width - x)
        mask[y * width + x] = byte(255 * sides * smooth(0, 172, y) * smooth(0, 305, height - y))
      }
      const data = await photo(session).resize(width, height, { position: sharp.strategy.attention }).removeAlpha().raw().toBuffer()
      await sharp(data, { raw: { width, height, channels: 3 } }).joinChannel(mask, { raw: { width, height, channels: 1 } })
        .webp({ quality: 90, alphaQuality: 96, effort: 5 }).toFile(output('jhonatas-layer.webp'))
      await poster('jhonatas')
    }
  }
  const json = JSON.stringify({ jhonatas: true, jhonatasSession: hasSession }, null, 2) + '\n'
  if (await readFile(inventory, 'utf8').catch(() => '') !== json) await writeFile(inventory, json)
  console.log('Jhonatas', useStudio ? 'art/jhonatas-studio.jpg' : primary, hasSession ? 'com foto em sessão' : 'retrato')
  return true
}

async function grain() {
  let seed = 46623
  const pixels = Buffer.alloc(180*180)
  for (let i=0; i<pixels.length; i++) {
    seed = (seed*16807)%2147483647
    pixels[i] = Math.floor(256*seed/2147483647)
  }
  await sharp(pixels,{raw:{width:180,height:180,channels:1}}).resize(128).greyscale().png({palette:true,colours:16}).toFile(output('grain.png'))
}

async function makeSizes() {
  const dimensions = {}
  const list = await readdir(out)
  for (const filename of list.sort()) {
    if (!filename.endsWith('.webp') || /-(capa|layer|sm|md)/.test(filename)) continue
    const name = filename.slice(0,-5)
    const image = sharp(output(filename))
    const {width,height} = await image.metadata()
    const variants = []
    if (!name.endsWith('-hd')) {
      for (const [label,size] of [['sm',384],['md',610]]) {
        if (size*1.15 >= width) continue
        await image.clone().resize(size).webp({quality:84,effort:5}).toFile(output(name+'-'+label+'.webp'))
        variants.push({label, size})
      }
    }
    dimensions[name] = {width,height,variants}
  }
  const path = join(root,'src/data/photo-sizes.json')
  const json = JSON.stringify(dimensions,null,2)+'\n'
  if (await readFile(path,'utf8').catch(()=>'') !== json) await writeFile(path,json)
}

const task = process.argv[2] ?? 'all'
const force = process.argv.includes('--force') || task === 'all'
let jhonatasUpdated = false
if (['all','gallery'].includes(task)) for (const entry of catalogue) await tattoo(entry)
if (['all','jeiel'].includes(task)) await jeiel()
if (['all','jhonatas'].includes(task)) jhonatasUpdated = await prepareJhonatas(force)
// A moldura se move independentemente do retrato nas telas sem WebGL.
if (['all','jhonatas','jeiel','sumi'].includes(task)) {
  for (const side of ['frente', 'verso']) {
    const dest = output('sumi-layer-' + side + '.webp')
    if (force || await mtime(plate(side)) > await mtime(dest)) {
      await sharp(plate(side)).resize(1280).webp({quality: 88, alphaQuality: 90}).toFile(dest)
    }
  }
  for (const id of ['jhonatas', 'jeiel']) {
    const source = output(id + '-layer.webp')
    const dest = output(id + '-layer-sm.avif')
    if (await exists(source) && (force || await mtime(source) > await mtime(dest))) {
      await sharp(source).resize(760).avif({quality: 57, effort: 5}).toFile(dest)
    }
  }
}
if (['all','ritual'].includes(task)) await pair(sharp(plate('ritual')).resize(1120), 'ritual', 91, '#eae3d6')
if (task==='all') await grain()
if (task!=='jhonatas' || jhonatasUpdated) await makeSizes()
if (task==='all') console.log('Retratos disponíveis', await readdir(artists))
