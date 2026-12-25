# Inventário fotográfico

Auditoria local em 22/12/2026. As medidas estão em pixels, sem rotação EXIF. A última coluna numérica traz percentis 1, 50 e 99 da luminância de 8 bits. Os JPEGs de origem ficam preservados em `public/tatuadores`, `public/tatuagens jeiel` e `public/tatuagens jhonatas`. Nos diretórios de obras, **WA** expande para `WhatsApp Image 2026-12-22 at `, incluindo o espaço final.

| Arquivo | Dimensões | Proporção | Luz | Leitura e tratamento aplicado |
| --- | --- | --- | --- | --- |
| tatuadores/jeiel.jpeg | 940 × 1600 | 47∶80 | 12 / 123 / 242 | Jeiel em sessão. Luz de trabalho forte de baixo e da esquerda. Granulação em meia-luz, luvas azuis e clarão perto do nariz. Máscara da máquina, do rosto e das luvas. Prata quente com altas luzes comprimidas na abertura. |
| tatuadores/jhonatas.jpeg | 1179 × 1270 | 1179∶1270 | 7 / 47 / 147 | Original preservado de Jhonatas em sessão. Serviu de base para a edição de estúdio [art/jhonatas-studio.jpg](../art/jhonatas-studio.jpg) (864 × 1152, luma 3 / 22 / 163), que substitui o fundo por estúdio escuro em cimento queimado, luvas nitrílicas pretas, camiseta preta e luz direcional na agulha, preservando rosto, postura, máquina e tatuagem do antebraço. |
| tatuagens jeiel/3.jpeg | 3024 × 4032 | 3∶4 | 1 / 57 / 183 | Borboleta e flores. Subexposta, detalhe bom. Abrir meios-tons, preservar a sombra entre folhas. |
| tatuagens jeiel/WA15.06.17 (1).jpeg | 1200 × 1600 | 3∶4 | 0 / 50 / 223 | Dupla nos antebraços. Fundo muito escuro e pele clara. Evitar recorte lateral e manter os dois personagens. |
| tatuagens jeiel/WA15.06.17 (2).jpeg | 840 × 840 | 1∶1 | 7 / 137 / 198 | Retrato com chapéu. Luz frontal, dimensão menor, preservar textura do traço. |
| tatuagens jeiel/WA15.06.17 (3).jpeg | 1086 × 1448 | 3∶4 | 1 / 106 / 197 | Arcanjo com espada. Luz lateral quente, alto nível de detalhe. Corte vertical sem perder a ponta da asa. |
| tatuagens jeiel/WA15.06.17.jpeg | 1200 × 1600 | 3∶4 | 5 / 63 / 217 | Cruz e lettering. Roupa vermelha muito presente, reduzir cor no fundo, preservar pele. |
| tatuagens jeiel/WA15.06.18 (1).jpeg | 1316 × 1600 | 329∶400 | 4 / 128 / 193 | Teia e máscara. Luz frontal difusa. Reforçar levemente o preto. |
| tatuagens jeiel/WA15.06.18.jpeg | 1500 × 1500 | 1∶1 | 24 / 118 / 204 | Águia em perfil. Preto levantado, braço quente. Reequilibrar ponto preto sem apagar as penas. |
| tatuagens jeiel/WA15.08.28.jpeg | 1200 × 1600 | 3∶4 | 4 / 20 / 184 | Mangá. Muito fundo preto, rosto pequeno. Clarear os meios-tons e recortar o excesso de camiseta. |
| tatuagens jeiel/WA15.08.29.jpeg | 1200 × 1600 | 3∶4 | 7 / 82 / 234 | Águia frontal, emblema e texto. Luz lateral dura, camisa clara. Conter brancos e aproximar o trabalho. |
| tatuagens jhonatas/WA18.52.25.jpeg | 1200 × 1600 | 3∶4 | 2 / 57 / 181 | Leão e cruz no antebraço. Subexposição moderada. Abrir meios-tons, equilibrar o vermelho da pele/bermuda e enquadrar abaixo do tribal prévio. |
| tatuagens jhonatas/WA18.52.253.jpeg | 1200 × 1600 | 3∶4 | 0 / 17 / 82 | Máscara hannya no antebraço. Muito subexposta. Reescalonamento do ponto branco (`white=122`) com controle de saturação para recuperar volume sem ruído. |
| tatuagens jhonatas/WA18.52.254.jpeg | 1200 × 1600 | 3∶4 | 9 / 80 / 192 | Blackwork orgânico no ombro. Recém-finalizada com leve vermelhidão na pele; aprofundar preto e conter croma sem desbotar a pele. |
| tatuagens jhonatas/WA18.53.103.jpeg | 1600 × 1346 | 800∶673 | 7 / 73 / 149 | Asas abertas com cruz e raios no peito. Composição horizontal; abrir altas luzes (`white=198`) e manter as duas pontas de asa no recorte. |

A autoria das treze obras foi confirmada pela separação nas pastas `public/tatuagens jeiel` (9 obras) e `public/tatuagens jhonatas` (4 obras). Ambos os artistas contam com registro fotográfico real em sessão em `public/tatuadores`.

## Produção

- Windows com Node, npm, Python e Pillow, FFmpeg, Chrome e Edge. Sharp foi instalado como dependência de desenvolvimento. ImageMagick não estava no PATH.
- Blender 5.3.0 conectado via MCP, com exportador glTF e opções Draco disponíveis. Escultura em cena própria, câmera ortográfica e separação entre frente e verso pelo plano da fotografia.
- Processamento local, sem reconstruir rostos, tatuagens ou partes do corpo. As cópias para a galeria mantêm a cor da pele. O trabalho em alta é separado da miniatura para evitar reenquadrar ao ampliar.

## Entrega do acervo

Os quinze arquivos de origem permanecem intactos nas pastas de trabalho. O script `scripts/photos.mjs` aplica uma curva de luminância individual, controla o microcontraste nos meios-tons e reduz a influência de cores muito saturadas. As miniaturas têm cortes próprios. A visualização HD preserva o quadro inteiro, com altura de até 2.048 px e sem ampliar o original.

| ID do catálogo | Título editorial | Artista | Original |
| --- | --- | --- | --- |
| `arcanjo` | Arcanjo | Jeiel | tatuagens jeiel/WA15.06.17 (3).jpeg |
| `soberano` | Soberano | Jhonatas | tatuagens jhonatas/WA18.52.25.jpeg |
| `metamorfose` | Metamorfose | Jeiel | tatuagens jeiel/3.jpeg |
| `asas` | Asas da cruz | Jhonatas | tatuagens jhonatas/WA18.53.103.jpeg |
| `dueto` | Dueto | Jeiel | tatuagens jeiel/WA15.06.17 (1).jpeg |
| `hannya` | Hannya | Jhonatas | tatuagens jhonatas/WA18.52.253.jpeg |
| `vigilia` | Vigília | Jeiel | tatuagens jeiel/WA15.06.18.jpeg |
| `sigilo` | Sigilo | Jhonatas | tatuagens jhonatas/WA18.52.254.jpeg |
| `sombra` | Técnica das sombras | Jeiel | tatuagens jeiel/WA15.08.28.jpeg |
| `heisenberg` | Heisenberg | Jeiel | tatuagens jeiel/WA15.06.17 (2).jpeg |
| `fe` | Fé | Jeiel | tatuagens jeiel/WA15.06.17.jpeg |
| `manto` | Manto | Jeiel | tatuagens jeiel/WA15.08.29.jpeg |
| `teia` | Teia | Jeiel | tatuagens jeiel/WA15.06.18 (1).jpeg |

Em `public/assets/processed/` há 95 arquivos derivados. As treze obras têm versões WebP, JPEG e HD. Imagens de larguras intermediárias são geradas conforme a resolução disponível. As dimensões e variantes estão em `src/data/photo-sizes.json`.

As máscaras de Jeiel (`jeiel()`, 940 × 1600 px) e Jhonatas (`jhonatasSession()`, 1179 × 1270 px) foram calibradas para os respectivos originais. Retrato, plano com transparência e composição de capa são arquivos separados. A versão estática reúne os renders `verso.png` e `frente.png` do Blender ao redor do plano fotográfico, em AVIF, WebP e JPEG. Trocar o enquadramento de qualquer foto de sessão exige revisar a máscara correspondente e a posição em relação à escultura.

No desktop com WebGL, o modelo comprimido `sumi.glb` ocupa 148.268 bytes e o mapa de iluminação `sumi-light.hdr` ocupa 86.604 bytes. A caneta do capítulo de processo foi renderizada separadamente a partir de `ritual.blend`. Consulte o [guia de execução e produção](../README.md) para recriar os arquivos.
