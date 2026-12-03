/**
 * Conteúdo inicial do site.
 * Tudo aqui pode ser alterado depois pelo painel /admin.
 */

export const DEFAULT_CONTENT = {
  brand: {
    name: "Ana Lash",
    suffix: "Studio",
    tagline: "Seu olhar, sua assinatura.",
    logoUrl: "",
    primaryColor: "#2b211d",
    accentColor: "#b08d57",
    whatsapp: "5511999999999",
    instagram: "ana.lashstudio",
    email: "contato@analashstudio.com.br",
  },
  hero: {
    eyebrow: "Extensão de cílios · São Paulo",
    title: "Um olhar que",
    highlight: "fala por você",
    subtitle:
      "Extensão de cílios fio a fio com desenho personalizado, materiais premium e um atendimento que respeita o seu tempo.",
    imageUrl: "/images/hero.jpg",
    ctaPrimary: "Agendar meu horário",
    ctaSecondary: "Conhecer os serviços",
    badges: ["Desenho personalizado", "Técnica fio a fio", "Ambiente acolhedor"],
  },
  about: {
    eyebrow: "O studio",
    title: "Beleza nos detalhes, cuidado em cada fio",
    text:
      "O estúdio Ana Lash nasceu do encanto por olhares naturais e marcantes. Cada atendimento é feito com calma, técnica e atenção ao formato dos seus olhos — para um resultado que valoriza o que você já tem de mais bonito, sem exageros. Um espaço reservado, produtos de alta qualidade e um café para deixar o seu momento ainda mais leve.",
    imageUrl: "/images/about.jpg",
    signature: "— Ana Clara, lash artist",
    stats: [
      { value: "+500", label: "olhares transformados" },
      { value: "5,0", label: "avaliação das clientes" },
      { value: "3h", label: "de cuidado e conforto" },
    ],
  },
  contact: {
    address: "Rua das Flores, 123 — Jardins, São Paulo/SP",
    mapsUrl:
      "https://www.google.com/maps/search/?api=1&query=Rua+das+Flores+123+Jardins+Sao+Paulo",
    hoursNote: "",
    whatsappMessage:
      "Olá! Vim pelo site e gostaria de saber mais sobre os agendamentos da Ana Lash.",
  },
  booking: {
    eyebrow: "Agende seu horário",
    title: "Reserve o seu momento",
    subtitle:
      "Escolha o serviço, a data e o horário que combinam com você. Seu pedido fica pendente até a confirmação do studio pelo WhatsApp.",
    notice:
      "O horário é reservado após a confirmação do studio. Chegue com 10 minutos de antecedência e evite maquiagem nos olhos. Cancelamentos com menos de 24 horas podem ser cobrados.",
  },
  sections: {
    services: {
      eyebrow: "Nossos serviços",
      title: "Cuidado sob medida",
      subtitle:
        "Do clássico ao volumoso, cada técnica é escolhida a partir do formato dos seus olhos e do efeito que você deseja.",
    },
    gallery: {
      eyebrow: "Portfólio",
      title: "Olhares que falam",
      subtitle: "Um pouco do resultado real de clientes do studio.",
    },
    testimonials: {
      eyebrow: "Depoimentos",
      title: "Quem já passou por aqui",
      subtitle: "Histórias de quem encontrou o seu olhar favorito.",
    },
    contact: {
      eyebrow: "Onde estamos",
      title: "Venha viver a experiência Ana Lash",
      subtitle:
        "Atendimento com hora marcada para você ter toda a atenção que merece.",
    },
  },
  footer: {
    text: "Feito com carinho para realçar o seu olhar.",
  },
  seo: {
    title: "Ana Lash Studio — Extensão de cílios em São Paulo",
    description:
      "Extensão de cílios fio a fio, volume brasileiro e manutenção com atendimento exclusivo. Agende seu horário online no Ana Lash Studio.",
  },
};

export const DEFAULT_SCHEDULE = {
  timezone: "America/Sao_Paulo",
  slot_interval: 30,
  buffer_min: 15,
  min_notice_hours: 4,
  max_advance_days: 60,
  days: {
    mon: { closed: false, open: "09:00", close: "19:00" },
    tue: { closed: false, open: "09:00", close: "19:00" },
    wed: { closed: false, open: "09:00", close: "19:00" },
    thu: { closed: false, open: "09:00", close: "19:00" },
    fri: { closed: false, open: "09:00", close: "19:00" },
    sat: { closed: false, open: "09:00", close: "17:00" },
    sun: { closed: true, open: "09:00", close: "18:00" },
  },
};

export const SEED_SERVICES = [
  {
    id: 1,
    name: "Extensão fio a fio",
    description:
      "Um fio por cílio natural. Resultado leve, alongado e natural para o dia a dia.",
    duration_min: 180,
    price_cents: 25000,
    sort_order: 1,
  },
  {
    id: 2,
    name: "Volume brasileiro",
    description:
      "Leques de 3 a 5 fios para um olhar mais preenchido e marcante.",
    duration_min: 210,
    price_cents: 30000,
    sort_order: 2,
  },
  {
    id: 3,
    name: "Volume híbrido",
    description:
      "O equilíbrio entre o clássico e o volumoso, com desenho personalizado.",
    duration_min: 195,
    price_cents: 28000,
    sort_order: 3,
  },
  {
    id: 4,
    name: "Manutenção",
    description:
      "Retoque recomendado a cada 21 dias para manter o efeito impecável.",
    duration_min: 90,
    price_cents: 15000,
    sort_order: 4,
  },
  {
    id: 5,
    name: "Remoção",
    description:
      "Remoção cuidadosa das extensões, preservando seus cílios naturais.",
    duration_min: 45,
    price_cents: 8000,
    sort_order: 5,
  },
];

export const SEED_GALLERY = [
  { id: 1, image: "/images/gallery-1.jpg", caption: "Fio a fio natural" },
  { id: 2, image: "/images/gallery-2.jpg", caption: "Detalhe do alongamento" },
  { id: 3, image: "/images/gallery-3.jpg", caption: "Olhar marcante" },
  { id: 4, image: "/images/gallery-4.jpg", caption: "Volume brasileiro" },
  { id: 5, image: "/images/gallery-5.jpg", caption: "Curvatura e definição" },
  { id: 6, image: "/images/gallery-6.jpg", caption: "Efeito leve e sofisticado" },
  { id: 7, image: "/images/gallery-7.jpg", caption: "Nosso processo, com cuidado" },
  { id: 8, image: "/images/gallery-8.jpg", caption: "Detalhes que fazem a diferença" },
];

export const SEED_TESTIMONIALS = [
  {
    id: 1,
    name: "Mariana S.",
    text:
      "O resultado ficou exatamente como eu queria: natural, leve e com aquele efeito de olhar descansado. Já virei cliente fiel!",
    service: "Extensão fio a fio",
    rating: 5,
    sort_order: 1,
  },
  {
    id: 2,
    name: "Camila R.",
    text:
      "Atendimento impecável, ambiente lindo e super confortável. Meus cílios duraram semanas e continuaram perfeitos.",
    service: "Volume brasileiro",
    rating: 5,
    sort_order: 2,
  },
  {
    id: 3,
    name: "Juliana M.",
    text:
      "Eu tinha receio de ficar com um efeito exagerado, mas a Ana entendeu o que eu queria. Ficou sofisticado e super natural.",
    service: "Volume híbrido",
    rating: 5,
    sort_order: 3,
  },
];
