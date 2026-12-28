import portraits from './portraits.json' with { type: 'json' }

/** Conteúdo do site. Os caminhos são relativos a public/assets/processed. */
export type ArtistId = 'jhonatas' | 'jeiel'
export type ArtistFilter = ArtistId | 'todos'

export type Contact = {
  /** Código do país, DDD e telefone. Use apenas dígitos. */
  whatsapp: string | null
  /** Nome de usuário, com ou sem @. */
  instagram: string | null
}

export type Photo = {
  file: string
  alt: string
  width: number
  height: number
}

export type Artist = {
  id: ArtistId
  name: string
  bio: string
  styles: readonly string[]
  portrait: Photo | null
  /** Base de arquivo da composição e do recorte, apenas para fotos em sessão. */
  session: string | null
  contact: Contact
}

export type Artwork = {
  id: string
  title: string
  technique: string
  alt: string
  /** Crédito verificado. null mantém o crédito coletivo do estúdio. */
  artist: ArtistId | null
  /** Filtro por afinidade de estilo enquanto não houver crédito individual. */
  selection: ArtistId
}

export type StudioLocation = {
  address: string | null
  coordinates: { lat: number | null; lng: number | null }
  googleMapsUrl: string | null
  rating: { score: string; count: number } | null
  studio3DPhotos: Array<{ src: string; alt: string; type: 'panorama' | 'photo' }>
}

// Contatos gerais ficam nulos para evitar que um tatuador absorva os redirecionamentos do outro.
// Cada tatuador gerencia seu próprio WhatsApp e Instagram individualmente abaixo e no Painel.
export const contact: Contact = { whatsapp: null, instagram: null }

export const features = {
  enableLocationAnd3DTour: false,
}

export const location: StudioLocation = {
  coordinates: { lat: -5.2878969, lng: -36.7616724 },
  address: 'R. José dos Santos, Alto do Rodrigues - RN, 59507-000',
  googleMapsUrl: 'https://maps.app.goo.gl/iVi8zCVtsiHno45q8',
  rating: { score: '4,9', count: 13 },
  // Panoramas equiretangulares 2:1 ou fotos comuns. Use URLs locais a partir de /assets/.
  studio3DPhotos: [],
}

export const artists: Record<ArtistId, Artist> = {
  jhonatas: {
    id: 'jhonatas',
    name: 'Jhonatas',
    bio: 'Luz e sombra dão volume às figuras. O desenho acompanha o músculo, com áreas de pele livre entre os blocos de preto.',
    styles: ['Preto e cinza', 'Realismo', 'Blackwork'],
    // Na ausência de retrato, o dossiê exibe um estudo de detalhe, sem simular uma pessoa.
    portrait: portraits.jhonatas ? {
      file: 'jhonatas-retrato', alt: 'Jhonatas concentra o olhar na agulha enquanto tatua um antebraço.',
      width: 900, height: 1125,
    } : null,
    session: portraits.jhonatasSession ? 'jhonatas' : null,
    contact: { whatsapp: null, instagram: null },
  },
  jeiel: {
    id: 'jeiel',
    name: 'Jeiel',
    bio: 'Um ramo acompanha o antebraço. Uma asa se abre perto do pulso. Jeiel trabalha o ritmo do traço fino e a leveza da sombra.',
    styles: ['Fine line', 'Preto e cinza', 'Ilustração'],
    portrait: {
      file: 'jeiel-retrato',
      alt: 'Jeiel concentra o olhar na agulha enquanto tatua um antebraço.',
      width: 900, height: 1125,
    },
    session: 'jeiel',
    contact: { whatsapp: '5584999540402', instagram: 'jeieltattoo' },
  },
}

export const residents = [artists.jhonatas, artists.jeiel]
export const sessions = residents.filter((artist): artist is Artist & { session: string } => !!artist.session)

// Os títulos são curatoriais e a autoria segue as pastas public/tatuagens jeiel e
// public/tatuagens jhonatas. O id corresponde ao prefixo gerado por scripts/photos.mjs.
export const artworks: readonly Artwork[] = [
  {
    id: 'arcanjo', title: 'Arcanjo', technique: 'Preto e cinza',
    alt: 'Arcanjo empunhando uma espada, com asas e manto sombreados ao longo do antebraço.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'soberano', title: 'Soberano', technique: 'Realismo',
    alt: 'Rosto de leão sombreado no antebraço, combinado com uma cruz e ondas de fumaça até o pulso.',
    artist: 'jhonatas', selection: 'jhonatas',
  },
  {
    id: 'metamorfose', title: 'Metamorfose', technique: 'Fine line',
    alt: 'Borboleta entre lírios e ramos de folhas finas no antebraço.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'asas', title: 'Asas da cruz', technique: 'Preto e cinza',
    alt: 'Par de asas sombreadas abertas sobre o peito, com uma cruz ao centro e raios de luz.',
    artist: 'jhonatas', selection: 'jhonatas',
  },
  {
    id: 'dueto', title: 'Dueto', technique: 'Fine line',
    alt: 'Dois personagens de Hollow Knight tatuados em antebraços lado a lado.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'hannya', title: 'Hannya', technique: 'Preto e cinza',
    alt: 'Máscara hannya sombreada em alto contraste ao longo do antebraço.',
    artist: 'jhonatas', selection: 'jhonatas',
  },
  {
    id: 'vigilia', title: 'Vigília', technique: 'Realismo',
    alt: 'Perfil de uma águia, com o olhar em destaque e as penas apontando para o pulso.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'sigilo', title: 'Sigilo', technique: 'Blackwork',
    alt: 'Desenho orgânico de traços finos e pontiagudos em preto sólido no ombro.',
    artist: 'jhonatas', selection: 'jhonatas',
  },
  {
    id: 'sombra', title: 'Técnica das sombras', technique: 'Mangá',
    alt: 'Retrato de personagem de mangá cercado por manchas de tinta preta.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'heisenberg', title: 'Heisenberg', technique: 'Ilustração',
    alt: 'Retrato de Heisenberg de óculos e chapéu em preto, com linhas de construção visíveis.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'fe', title: 'Fé', technique: 'Lettering',
    alt: 'A palavra fé em letra gótica sobre uma cruz de traço fino.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'manto', title: 'Manto', technique: 'Preto e cinza',
    alt: 'Águia de frente sobre o escudo do Corinthians e uma inscrição em letras góticas.',
    artist: 'jeiel', selection: 'jeiel',
  },
  {
    id: 'teia', title: 'Teia', technique: 'Blackwork',
    alt: 'Duas versões da máscara do Homem-Aranha dentro de uma teia em forma de escudo.',
    artist: 'jeiel', selection: 'jeiel',
  },
]

export const steps = [
  {
    title: 'Ideia & referência',
    description: 'Conte o que quer tatuar, onde e em qual tamanho. Fotos e referências ajudam a entender o que te atrai em cada desenho.',
  },
  {
    title: 'Desenho autoral',
    description: 'O artista transforma a conversa em desenho. Juntos, vocês ajustam a escala, os contrastes e o encaixe no corpo.',
  },
  {
    title: 'Sessão no estúdio',
    description: 'Com o decalque aplicado, você vê o desenho na pele e aprova a posição antes do primeiro traço.',
  },
  {
    title: 'Cicatrização & acompanhamento',
    description: 'Você sai com as orientações do artista e mantém contato com ele para acompanhar a cicatrização e avaliar o resultado.',
  },
]

export const studio = {
  name: 'JJ Tattoo',
  navigation: [
    { id: 'artistas', label: 'Artistas' },
    { id: 'obras', label: 'Obras' },
    { id: 'processo', label: 'Processo' },
    { id: 'estudio', label: 'Estúdio' },
  ],
  manifesto: {
    title: 'Nosso ofício',
    start: 'Cada corpo pede um desenho.',
    middle: 'Cada traço,',
    emphasis: 'uma intenção.',
    detail: 'Partimos de uma conversa e desenhamos sobre as curvas do corpo. A precisão da agulha dá forma a uma peça que só existe em você.',
  },
  artistsTitle: 'Os artistas',
  worksTitle: { start: 'Obras', emphasis: 'selecionadas' },
  processTitle: 'O ritual',
  space: {
    title: 'O espaço & localização',
    detail: 'Atendemos com hora marcada em Alto do Rodrigues — RN. Escolha seu horário online ou trace sua rota até o estúdio.',
    next: 'R. José dos Santos · Alto do Rodrigues, RN · 59507-000',
  },
  closing: { title: 'Vamos criar', emphasis: 'sua tattoo?', action: 'Iniciar meu projeto' },
  booking: {
    title: 'Seu projeto',
    intro: 'Escolha um artista e conte um pouco da sua ideia.',
    placeholder: 'Desenho, parte do corpo e tamanho aproximado…',
    greeting: 'Olá, JJ Tattoo! Quero conversar sobre uma tatuagem.',
  },
}
