# JJ Tattoo

Site e painel dos tatuadores Jhonatas e Jeiel em React, TypeScript, Vite, Tailwind CSS e Supabase. A capa usa React Three Fiber e uma escultura feita no Blender; GSAP, ScrollTrigger e Lenis coordenam o movimento; o painel gerencia pedidos, agenda e formulários responsivos.

[Site em produção](https://jjtattoo.webpulseservicos.com/) · [Prévia desktop](docs/desktop.webp) · [Prévia celular](docs/mobile.webp) · [Inventário fotográfico](docs/fotografia.md)

## Execução local

Use Node.js 22.13 ou mais recente da série 22, ou Node.js 24+. Os arquivos 3D, as fotos processadas e as fontes já estão prontos. Na primeira instalação, execute os comandos a partir da raiz.

```sh
npm ci
npm run dev
```

Abra o endereço indicado pelo Vite, em geral [localhost:5173](http://localhost:5173/). Se as dependências já estiverem instaladas, basta executar `npm run dev`.

### Variáveis de ambiente

Para conectar o painel dos tatuadores e os formulários ao Supabase, copie `.env.example` para `.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY`.

## O que editar antes de publicar

Os dados editoriais estão em [src/data/studio.ts](src/data/studio.ts).

| Campo | Como usar |
| --- | --- |
| `artists.jhonatas`, `artists.jeiel` | Revise as propostas de biografia e estilos em `bio` e `styles`. Cada artista pode ter seu próprio `contact`. |
| `contact.whatsapp`, `contact.instagram` | Informe o telefone com país e DDD, só dígitos, e o nome de usuário do Instagram. Sem telefone, a pessoa escolhe o destinatário no WhatsApp ou copia a mensagem. O link do Instagram aparece quando configurado. |
| `artworks[].artist` | Autoria confirmada por pasta (`public/tatuagens jeiel/` e `public/tatuagens jhonatas/`). Novos trabalhos entram em `scripts/photos.mjs` e `src/data/studio.ts`. |
| `studio`, `steps` | Edite os textos da capa, do manifesto, dos capítulos e do agendamento. |
| `location` | Preencha `address`, `coordinates.lat`, `coordinates.lng`, `googleMapsUrl` e `studio3DPhotos`. Cada foto recebe `src`, `alt` e `type` igual a `'panorama'` ou `'photo'`. Use caminhos públicos como `/assets/estudio/sala.webp`. |
| `features.enableLocationAnd3DTour` | Mantenha `false` até validar os dados. Com endereço ou GPS válido, `true` exibe o mapa e a galeria do espaço. Os panoramas têm rolagem horizontal. A visita imersiva fica para uma próxima versão. |

### Fotos dos tatuadores

Os originais ficam preservados em `public/tatuadores/` (`jeiel.jpeg` e `jhonatas.jpeg`). Ambos são registros em sessão, alimentando tanto os dossiês quanto a troca `01 Jhonatas / 02 Jeiel` na capa 3D e nos pôsteres estáticos. O script também aceita `jhonatas-sessao` ou `jhonatas-tatuando` em JPG, JPEG, PNG, WebP ou AVIF caso o estúdio queira separar retrato e pose de trabalho.

Se trocar alguma foto, rode `npm run photos` e revise o recorte de rosto, mãos e máquina em `jeiel()` ou `jhonatasSession()`, em [scripts/photos.mjs](scripts/photos.mjs).

## Build e testes

```sh
npm run build
npm test
npm run preview
```

O build verifica os tipos, pré-renderiza a página e grava a versão estática em `dist/`. Só essa pasta deve ser publicada. Os originais de `public/tatuadores/`, `public/tatuagens jeiel/` e `public/tatuagens jhonatas/` ficam de fora. O Playwright usa Chrome e precisa da porta 4173 livre para sua própria prévia. Rode o último comando depois que os testes terminarem.

O conjunto de testes cobre a capa interativa, a troca 01 Jhonatas / 02 Jeiel e suas alternativas, navegação, filtros, HD, zoom, gestos, teclado, formulário, painel dos tatuadores e acessibilidade (`@axe-core/playwright`) em 1440 × 900 e 390 × 844. Veja [tests/studio.spec.ts](tests/studio.spec.ts) e [tests/panel.spec.ts](tests/panel.spec.ts).

## Regenerar imagens e modelos

`npm run photos` lê os originais e as camadas do Blender. Gera as versões otimizadas em `public/assets/processed/` e atualiza os inventários em `src/data/`. Use `npm run photos -- gallery` para refazer somente as treze obras e os tamanhos responsivos.

As cenas editáveis estão em [sumi.blend](art/blender/sumi.blend) e [ritual.blend](art/blender/ritual.blend). A escultura tem malhas à frente e atrás do plano de Jeiel. A caneta rotativa do capítulo *O ritual* foi modelada em uma segunda cena.

Se quiser recriar as cenas a partir dos scripts, salve em outro arquivo as alterações manuais que quiser preservar. Os comandos a seguir substituem as cenas e os renders gerados. Ajuste o caminho para a instalação local do Blender. A etapa de iluminação usa o Chrome.

```powershell
$blender = 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'
& $blender -b --factory-startup -P art/blender/sumi.py
& $blender -b --factory-startup -P art/blender/plates.py
& $blender -b --factory-startup -P art/blender/needle.py
& $blender -b --factory-startup -P art/blender/plates.py -- ritual
npm run lighting
npm run photos
npm run build
```
