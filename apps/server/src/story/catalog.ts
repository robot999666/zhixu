import { editions } from './editions.js';
import type { ScriptSummary } from '@night/shared';
import { v3Scenario } from './v3-content.js';

export const scriptCatalog: ScriptSummary[] = [
  {
    id: v3Scenario.id,
    version: v3Scenario.version,
    title: v3Scenario.title,
    genre: '悬疑推理 · 进阶',
    duration: '30 分钟',
    defaultSubtitle: '随机两字',
    description: v3Scenario.description,
    minPlayers: v3Scenario.minPlayers,
    maxPlayers: v3Scenario.maxPlayers,
    acts: v3Scenario.maxTurns,
    minutesPerAct: v3Scenario.minutesPerTurn,
    theme: {
      key: 'midnight-archive',
      background: '#0D1511',
      panel: '#17221A',
      text: '#F4EEDF',
      muted: '#B5BDAE',
      accent: '#D7B475',
      hero: 'archive',
    },
  },
  ...Object.entries(editions).map(([id, d]) => ({
    id,
    version: 3,
    title: d.title,
    description: d.description,
    genre: d.genre,
    duration: d.duration,
    defaultSubtitle: '随机两字',
    minPlayers: 2,
    maxPlayers: 4,
    acts: 4,
    minutesPerAct: id === 'reunion' ? 12 : 9,
    theme: {
      key: id,
      hero: id,
      background: id === 'reunion' ? '#231A15' : '#0C1B23',
      panel: id === 'reunion' ? '#35251B' : '#112D36',
      text: '#FFF6EA',
      muted: '#D3C5AD',
      accent: id === 'reunion' ? '#F5C18F' : '#91E5EF',
    },
  })),
];
