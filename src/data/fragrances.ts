import type { FragranceConfig, FragranceId, WorldId } from '../types';

/**
 * Editable product & memory archive configuration.
 * Note: This is an unofficial creative showcase concept inspired by the Replica fragrance universe.
 * Fragrance names, provenance periods, and editorial copy can be edited here directly.
 */

export const BRAND_META = {
  house: 'MAISON MARGIELA',
  line: 'REPLICA',
  campaignTitle: 'MEMORY IS A PLACE.',
  campaignSubtitle: 'Scents that bring moments back to life.',
  ctaEnter: 'ENTER THE MEMORY',
  disclaimer:
    'Interactive concept showcase inspired by the Replica collection. Not an official Maison Margiela store; prices and checkout are illustrative placeholders.',
};

export const MEMORY_ROOM_LABEL = {
  name: 'Memory Is A Place',
  place: 'Paris',
  year: 'Archive',
  description: 'Familiar scents and moments',
  style: 'Concept archive edition',
  juice: '#d7b887',
};

export const FRAGRANCES: FragranceConfig[] = [
  {
    id: 'fireplace',
    index: 0,
    number: '01',
    name: 'By the Fireplace',
    displayName: 'BY THE FIREPLACE',
    provenance: 'Chamonix',
    year: '1971',
    labelDescription: 'Burning wood and chestnut',
    styleDescription: 'Memory in a fragrance',
    tagline: 'A warm memory of winter evenings.',
    editorialTitle: 'Winter Hearth & Roasted Chestnut',
    storyLead: 'Frost collects along the timber mullions while cedar embers breathe warmth across the room.',
    storyBody:
      'Outside, the alpine dusk settles into silent snow. Inside, crackling birch logs, toasted chestnuts, and a soft veil of clove and vanilla turn cold stillness into shelter.',
    memoryLocation: 'Chamonix, 1971 — Alpine Timber Chalet',
    olfactoryFamily: 'Warm & Spicy Woody',
    mood: 'Intimate · Smoky · Enveloping',
    notes: {
      signature: ['Clove', 'Chestnut', 'Vanilla'],
      top: ['Clove Oil', 'Pink Pepper', 'Orange Flower'],
      heart: ['Chestnut Accord', 'Guaiac Wood', 'Juniper'],
      base: ['Vanilla Accord', 'Peru Balsam', 'Cashmeran'],
    },
    volumes: [
      { id: '30ml', label: '30 ML', ml: 30, priceEur: 74 },
      { id: '100ml', label: '100 ML', ml: 100, priceEur: 145 },
    ],
    theme: 'dark',
    palette: {
      accent: '#C97B42',
      juice: '#e8aa6b',
      attenuationDistance: 4.8,
      caustic: '#ff9b4a',
      fog: '#140c08',
      ambient: '#4a2f22',
      keyLight: '#ffad66',
      rimLight: '#7b9ab8',
      backdropGradient: ['#23130b', '#0b0705'],
    },
    transitionStyle: 'ember',
    conceptNotice: 'Concept presentation inspired by Replica — By the Fireplace.',
  },
  {
    id: 'sailing-day',
    index: 1,
    number: '02',
    name: 'Sailing Day',
    displayName: 'SAILING DAY',
    provenance: 'Paros',
    year: '2001',
    labelDescription: 'Aquatic and deep sea',
    styleDescription: 'Memory in a fragrance',
    tagline: 'The freedom of an endless summer.',
    editorialTitle: 'Aegean Light & Open Horizon',
    storyLead: 'Sun-bleached limestone meets luminous Mediterranean water where salt air carries endlessly.',
    storyBody:
      'A dive into cool deep blue water beneath a high Aegean noon. Crisp aquatic spray, crushed coriander seed, and mineral ambergris capture the weightless clarity of open sea.',
    memoryLocation: 'Paros, 2001 — Mediterranean Sea Pavilion',
    olfactoryFamily: 'Fresh Aquatic Mineral',
    mood: 'Luminous · Crisp · Boundless',
    notes: {
      signature: ['Aquatic Accord', 'Coriander', 'Ambergris Accord'],
      top: ['Aquatic Accord', 'Aldehydes', 'Juniper'],
      heart: ['Coriander', 'Iris Absolute', 'Rose'],
      base: ['Ambergris Accord', 'Red Seaweed', 'Cedarwood'],
    },
    volumes: [
      { id: '30ml', label: '30 ML', ml: 30, priceEur: 74 },
      { id: '100ml', label: '100 ML', ml: 100, priceEur: 145 },
    ],
    theme: 'light',
    palette: {
      accent: '#829BAA',
      juice: '#a8d9eb',
      attenuationDistance: 4.8,
      caustic: '#9ee2ff',
      fog: '#152938',
      ambient: '#7aa9c4',
      keyLight: '#fff8ec',
      rimLight: '#6cc5e8',
      backdropGradient: ['#1a3c52', '#0b1924'],
    },
    transitionStyle: 'water',
    conceptNotice: 'Concept presentation inspired by Replica — Sailing Day.',
  },
  {
    id: 'jazz-club',
    index: 2,
    number: '03',
    name: 'Jazz Club',
    displayName: 'JAZZ CLUB',
    provenance: 'Brooklyn',
    year: '2013',
    labelDescription: 'Heady cocktails and cigars',
    styleDescription: 'Memory in a fragrance',
    tagline: 'An evening that never truly ends.',
    editorialTitle: 'Low Brass, Amber Rum & Velvet Smoke',
    storyLead: 'Polished walnut, warm brass pendants, and the slow resonance of midnight chords.',
    storyBody:
      'Step down into a dimly lit Brooklyn room where leather armchairs soften the echo of double bass. Spiced pink pepper, dark rum absolute, and smooth vanilla linger in golden haze.',
    memoryLocation: 'Brooklyn, 2013 — Late-Night Jazz Bar',
    olfactoryFamily: 'Woody Ambery Cocktail',
    mood: 'Nocturnal · Velvety · Magnetic',
    notes: {
      signature: ['Pink Pepper', 'Rum', 'Vanilla'],
      top: ['Pink Pepper', 'Primofiore Lemon', 'Neroli Oil'],
      heart: ['Rum Absolute', 'Clary Sage', 'Java Vetiver'],
      base: ['Tobacco Leaf', 'Vanilla Bean', 'Styrax'],
    },
    volumes: [
      { id: '30ml', label: '30 ML', ml: 30, priceEur: 74 },
      { id: '100ml', label: '100 ML', ml: 100, priceEur: 145 },
    ],
    theme: 'dark',
    palette: {
      accent: '#B47A43',
      juice: '#e0a756',
      attenuationDistance: 4.5,
      caustic: '#e59f47',
      fog: '#0d0907',
      ambient: '#3d2817',
      keyLight: '#f3b771',
      rimLight: '#9e6833',
      backdropGradient: ['#21150c', '#080605'],
    },
    transitionStyle: 'smoke',
    conceptNotice: 'Concept presentation inspired by Replica — Jazz Club.',
  },
  {
    id: 'lazy-sunday',
    index: 3,
    number: '04',
    name: 'Lazy Sunday Morning',
    displayName: 'LAZY SUNDAY MORNING',
    provenance: 'Florence',
    year: '2003',
    labelDescription: 'Soft skin and bed linen',
    styleDescription: 'Memory in a fragrance',
    tagline: 'The feeling of waking up without a reason to leave.',
    editorialTitle: 'Sunlit Linen & Still Florentine Morning',
    storyLead: 'Sheer white curtains lift slowly in the morning air as pale sunlight glides across fresh cotton.',
    storyBody:
      'Time pauses in a luminous white architectural bedroom. Delicate pear accord, powdery Florentine iris, and clean white musk recreate the calm warmth of freshly pressed linen.',
    memoryLocation: 'Florence, 2003 — Sunlit Minimalist Loft',
    olfactoryFamily: 'Floral Powdery Musk',
    mood: 'Serene · Airy · Pure',
    notes: {
      signature: ['Pear Accord', 'Iris', 'White Musk'],
      top: ['Pear Accord', 'Lily of the Valley', 'Aldehydes'],
      heart: ['Iris Accord', 'Rose Absolute', 'Orange Flower'],
      base: ['White Musk', 'Indonesian Patchouli', 'Ambrette'],
    },
    volumes: [
      { id: '30ml', label: '30 ML', ml: 30, priceEur: 74 },
      { id: '100ml', label: '100 ML', ml: 100, priceEur: 145 },
    ],
    theme: 'light',
    palette: {
      accent: '#9C9488',
      juice: '#e7dac6',
      attenuationDistance: 4.8,
      caustic: '#fff9ef',
      fog: '#ebe8e1',
      ambient: '#f7f4ee',
      keyLight: '#fffaf0',
      rimLight: '#dcd6cb',
      backdropGradient: ['#f1f0eb', '#dcd8cf'],
    },
    transitionStyle: 'morning',
    conceptNotice: 'Concept presentation inspired by Replica — Lazy Sunday Morning.',
  },
];

export const FRAGRANCE_MAP: Record<FragranceId, FragranceConfig> = FRAGRANCES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<FragranceId, FragranceConfig>
);

export const WORLD_ORDER: WorldId[] = [
  'memory-room',
  'fireplace',
  'sailing-day',
  'jazz-club',
  'lazy-sunday',
];

export const FRAGRANCE_WORLD_ORDER: FragranceId[] = [
  'fireplace',
  'sailing-day',
  'jazz-club',
  'lazy-sunday',
];

export function getFragrance(id: FragranceId): FragranceConfig {
  return FRAGRANCE_MAP[id];
}
