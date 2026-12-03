import type { RandomEventId } from '../core/types';

export interface RandomEventDef {
  id: RandomEventId;
  name: string;
  effect: string;
}

export const RANDOM_EVENTS: Record<RandomEventId, RandomEventDef> = {
  'scope-change': { id: 'scope-change', name: 'Kravendring', effect: 'Kunden endrer kravene, og progressbaren faller et hakk.' },
  'build-broken': { id: 'build-broken', name: 'Bygget feiler', effect: 'Ingen minispill kan startes en kort stund.' },
  'customer-visit': { id: 'customer-visit', name: 'Kundebesøk', effect: 'Alle har større synsfelt en kort stund.' },
};

export const RANDOM_EVENT_IDS: RandomEventId[] = ['scope-change', 'build-broken', 'customer-visit'];
