/**
 * Bake Three's specular mip chain once instead of compiling the sampling
 * shader and convolving the HDR on every visitor's first frame.
 */
import { writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'
import { DataUtils } from 'three'

// Radiance RGBE scanlines. The PMREM target is RGBA16F, bottom-up.
function encode(buffer, width, height) {
  const data = new Uint16Array(buffer.buffer,buffer.byteOffset,buffer.length/2)
  const bytes = []
  const line = new Uint8Array(width*4)
  const fromHalf = DataUtils.fromHalfFloat
  for(let y=height-1;y>=0;y--) {
    bytes.push(2,2,width>>8,width & 255)
    for(let x=0;x<width;x++) {
      const offset = 4*(y*width+x)
      const rgb = [0,1,2].map(c=>Math.max(0,fromHalf(data[offset+c])))
      const peak = Math.max(...rgb)
      const e = peak ? Math.ceil(Math.log2(peak)) : -128
      for(let c=0;c<3;c++) line[x+c*width] = Math.round(rgb[c]*255/(2**e))
      line[x+3*width] = 128+e
    }
    for(let c=0;c<4;c++) {
      const end = (c+1)*width
      const run = i => {
        let n=1
        while(i+n<end && n<127 && line[i]===line[i+n]) n++
        return n
      }
      for(let i=c*width;i<end;) {
        let n = run(i)
        if(n>3) {
          bytes.push(128+n,line[i])
        } else {
          n = 1
          while(i+n<end && n<128 && run(i+n)<=3) n++
          bytes.push(n,...line.subarray(i,i+n))
        }
        i+=n
      }
    }
  }
  return Buffer.concat([
    Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`),Buffer.from(bytes),
  ])
}

const server = await createServer({configFile:false, server:{host:'127.0.0.1',port:0},logLevel:'error'})
let browser
try {
  await server.listen()
  browser = await chromium.launch({channel:process.env.PW_CHANNEL || 'chrome'})
  const page = await browser.newPage()
  await page.route('**/bake.html',route=>route.fulfill({body:'<html lang="pt-BR"><body></body></html>',contentType:'text/html'}))
  await page.goto(server.resolvedUrls.local[0] + 'bake.html')
  const { raw, width, height } = await page.evaluate(async () => {
    const { PMREMGenerator, WebGLRenderer } = await import('/node_modules/three/build/three.module.js')
    const { HDRLoader } = await import('/node_modules/three/examples/jsm/loaders/HDRLoader.js')
    const renderer = new WebGLRenderer()
    const image = await new HDRLoader().loadAsync('/art/blender/softboxes.hdr')
    const generator = new PMREMGenerator(renderer)
    const target = generator.fromEquirectangular(image)
    const {width, height} = target
    const pixels = new Uint16Array(width*height*4)
    renderer.readRenderTargetPixels(target,0,0,width,height,pixels)
    const array = new Uint8Array(pixels.buffer)
    let content=''
    for(let i=0;i<array.length;i+=4096) content+=String.fromCharCode(...array.subarray(i,i+4096))
    generator.dispose()
    renderer.dispose()
    return {raw:btoa(content),width,height}
  })
  const file = encode(Buffer.from(raw,'base64'), width, height)
  if(file.length<12000) throw new Error('O renderizador não gerou um mapa de luz válido.')
  await writeFile('public/assets/3d/sumi-light.hdr',file)
  console.log('CubeUV:',width,'×',height,file.length,'bytes')
} finally {
  await browser?.close()
  await server.close()
}
