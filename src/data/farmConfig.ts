import type { GlobalSettings, MessageTemplate, PublicStats, TankExample } from '@/src/types';
import { FIREBASE_PROJECT_ID } from '@/src/services/firebase/config';

export const MAX_QUOTAS_PER_TANK = 100;
export const PAGOPAR_WEBHOOK_URL = `https://southamerica-east1-${FIREBASE_PROJECT_ID}.cloudfunctions.net/pagoparWebhook`;

export const FARM_CONFIG = {
  brandName: 'Ykuá Pirá',
  companyName: 'Nexora Acuicultura',
  country: 'Paraguay',
  regionPt: 'Alto Paraná, Paraguai',
  regionEs: 'Alto Paraná, Paraguay',
  coordinates: {
    lat: -25.4328,
    lng: -54.6458,
    zoom: 13,
  },
  contact: {
    whatsappNumber: '595981000000',
    whatsappDisplay: '+595 981 000 000',
    email: 'contato@ykuapira.com',
    instagram: 'https://instagram.com',
    youtube: 'https://youtube.com',
  },
  images: {
    hero: '/src/assets/images/hero_farm_panorama_1796340700613.jpg',
    spring: '/src/assets/images/farm_spring_source_1796340700607.jpg',
    aerators: '/src/assets/images/farm_aerators_ponds_1796340701839.jpg',
  },
};

export const DEFAULT_PUBLIC_STATS: PublicStats = {
  hectares: 15,
  activeTanks: 0,
  kgProduced: 0,
  visitsCompleted: 0,
};

export const DEFAULT_GLOBAL_SETTINGS: Omit<GlobalSettings, 'ratesUpdatedAt' | 'updatedAt'> = {
  defaultQuotaPriceUsd: 200,
  usdToPyg: 7800,
  usdToBrl: 5.85,
  reservationHours: 48,
  defaultCompanyShare: 0.6,
  bankInstructions:
    'Banco Continental (Paraguay) · Cuenta USD Nº 40-189234-0 · Titular: Nexora Acuicultura S.A. · RUC: 80123456-7\nPIX (Brasil / equivalente USD): financeiro@ykuapira.com\nEnvíe el comprobante dentro del plazo de reserva.',
  whatsapp: '+595 981 000 000',
  pagoparMode: 'sandbox',
  programClosed: false,
  programClosedAt: null,
};

export const DEFAULT_CYCLE_TERMS_TEXT = `TERMO DE PARTICIPAÇÃO POR COTAS E CIÊNCIA DE RISCOS — YKUÁ PIRÁ

1. OBJETO: A participação refere-se exclusivamente ao ciclo produtivo específico do(s) tanque(s) selecionado(s), mediante contrato individual após aprovação cadastral.
2. NATUREZA DO MODELO: Não se trata de oferta pública de valores mobiliários nem de renda fixa. O resultado financeiro depende de variáveis biológicas, climáticas, custo de ração, conversão alimentar e preço de comercialização dos peixes na despesca.
3. CONTA SEPARADA E TRANSPARÊNCIA: Os aportes do ciclo são controlados de forma isolada, com revisão contábil externa ao encerramento.
4. RISCOS: Em cenários adversos (mortalidade elevada, eventos climáticos ou queda de preço de mercado), é possível receber valor inferior ao aportado ou perder parte ou todo o capital alocado no ciclo.
5. PRAZO E LIQUIDEZ: Os recursos são convertidos em alevinos e ração viva; o resgate natural ocorre somente após a despesca e venda da produção.
6. AUSÊNCIA DE INDICAÇÃO: Não há bônus, comissão ou remuneração por indicação de terceiros.`;

export const STARTER_MESSAGE_TEMPLATES: Array<Omit<MessageTemplate, 'updatedAt'>> = [
  {
    id: 'tpl-pt-1',
    name: '1º Contato · Lead do Site (PT)',
    language: 'pt',
    body: 'Olá {nome}! Aqui é da Fazenda Ykuá Pirá (Nexora Acuicultura). Recebemos seu contato e queremos te mostrar como funciona a participação transparente por cotas nos nossos tanques. Posso te enviar o resumo do {ciclo}?',
  },
  {
    id: 'tpl-pt-2',
    name: 'Pós-Visita à Fazenda (PT)',
    language: 'pt',
    body: 'Olá {nome}, foi um prazer receber você na Fazenda Ykuá Pirá em {data}! Como você viu de perto nossos tanques e água da nascente, separamos os detalhes das cotas disponíveis no {ciclo} ({tanque}). Qualquer dúvida estamos à disposição!',
  },
  {
    id: 'tpl-pt-3',
    name: 'Cadastro Aprovado · Convite às Cotas (PT)',
    language: 'pt',
    body: 'Parabéns {nome}! Seu cadastro na plataforma Ykuá Pirá foi aprovado. Você já pode acessar a área do investidor e reservar cotas no {ciclo} a partir de {valor}.',
  },
  {
    id: 'tpl-pt-4',
    name: 'Aviso de Pagamento / Repasse (PT)',
    language: 'pt',
    body: 'Olá {nome}, confirmamos um novo repasse de {valor} referente ao {ciclo} ({tanque}) em {data}. O comprovante já está disponível no seu Extrato dentro da plataforma!',
  },
  {
    id: 'tpl-es-1',
    name: '1er Contacto · Lead de la Web (ES)',
    language: 'es',
    body: '¡Hola {nome}! Te escribimos de Hacienda Ykuá Pirá (Nexora Acuicultura). Recibimos tu consulta y nos encantaría explicarte cómo funciona la participación por cuotas en el {ciclo}. ¿Te comparto el resumen?',
  },
  {
    id: 'tpl-es-2',
    name: 'Recordatorio de Reserva Pendiente (ES)',
    language: 'es',
    body: 'Hola {nome}, te recordamos que tu reserva en {ciclo} ({tanque}) por {valor} vence el {data}. Podés subir el comprobante directamente en tu área de inversor para confirmar tus cuotas.',
  },
  {
    id: 'tpl-es-3',
    name: 'Nueva Biometría Disponible (ES)',
    language: 'es',
    body: '¡Hola {nome}! Ya publicamos la nueva biometría del {tanque} en el {ciclo} con fecha {data}. Ingresá a tu panel para ver fotos y evolución de peso.',
  },
  {
    id: 'tpl-es-4',
    name: 'Pedido Comercial Confirmado · Compradores (ES)',
    language: 'es',
    body: 'Hola {nome}, confirmamos tu pedido del {tanque} ({ciclo}) por un total de {valor}, programado para entrega el {data}. ¡Gracias por elegir pescado fresco de agua de naciente!',
  },
];

export const EXAMPLE_TANKS: TankExample[] = [
  {
    id: 'tanque-nascente-01',
    namePt: 'Tanque Nascente 01',
    nameEs: 'Estanque Manantial 01',
    speciesPt: 'Tilápia do Nilo',
    speciesEs: 'Tilapia del Nilo',
    scientificName: 'Oreochromis niloticus',
    statusPt: 'Captação aberta (exemplo)',
    statusEs: 'Captación abierta (ejemplo)',
    statusTone: 'open',
    quotasSold: 38,
    quotasLimit: 60,
    quotaValueUsd: 200,
    cycleMonths: 7,
    image: '/src/assets/images/tank_tilapia_1796340701888.jpg',
    springFedNotePt: 'Água direta da nascente · 26°C estável',
    springFedNoteEs: 'Agua directa del manantial · 26°C estable',
  },
  {
    id: 'tanque-arroio-02',
    namePt: 'Tanque Arroio 02',
    nameEs: 'Estanque Arroyo 02',
    speciesPt: 'Pacu Nativo',
    speciesEs: 'Pacú Nativo',
    scientificName: 'Piaractus mesopotamicus',
    statusPt: 'Últimas cotas (exemplo)',
    statusEs: 'Últimas cuotas (ejemplo)',
    statusTone: 'almost_full',
    quotasSold: 52,
    quotasLimit: 60,
    quotaValueUsd: 200,
    cycleMonths: 9,
    image: '/src/assets/images/tank_pacu_1796340702040.jpg',
    springFedNotePt: 'Aeração contínua · Tanque escavado 2.400 m²',
    springFedNoteEs: 'Aireación continua · Estanque excavado 2.400 m²',
  },
  {
    id: 'tanque-sul-03',
    namePt: 'Tanque Sul 03',
    nameEs: 'Estanque Sur 03',
    speciesPt: 'Surubim Pintado',
    speciesEs: 'Surubí Pintado',
    scientificName: 'Pseudoplatystoma corruscans',
    statusPt: 'Em cultivo (exemplo)',
    statusEs: 'En cultivo (ejemplo)',
    statusTone: 'growing',
    quotasSold: 50,
    quotasLimit: 50,
    quotaValueUsd: 200,
    cycleMonths: 11,
    image: '/src/assets/images/tank_surubim_1796340702778.jpg',
    springFedNotePt: 'Ciclo em andamento · Despesca prevista em breve',
    springFedNoteEs: 'Ciclo en curso · Cosecha prevista pronto',
  },
];
