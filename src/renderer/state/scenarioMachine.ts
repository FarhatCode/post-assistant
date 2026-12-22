import type { ScenarioPayload } from '@shared/types';

export type ScenarioPhase = 'idle' | 'pending' | 'done';

export interface ScenarioState {
  phase: ScenarioPhase;
  current: 'suhoor' | 'iftar' | 'night' | null;
  payload: (ScenarioPayload & {
    adhanPath?: string;
    adhanMuted?: boolean;
    adhanVolume?: number;
  }) | null;
  snoozeCount: number;
  cardIndex: number;
}

export type ScenarioEvent =
  | {
      type: 'FIRED';
      payload: ScenarioPayload & {
        adhanPath?: string;
        adhanMuted?: boolean;
        adhanVolume?: number;
      };
    }
  | { type: 'CLOSE' }
  | { type: 'SNOOZE' }
  | { type: 'NEXT_CARD'; total: number }
  | { type: 'PREV_CARD'; total: number }
  | { type: 'SET_INDEX'; index: number };

export const MAX_SNOOZE = 3;

export const initialScenarioState: ScenarioState = {
  phase: 'idle',
  current: null,
  payload: null,
  snoozeCount: 0,
  cardIndex: 0
};

/**
 * Стейт-машина сценариев всплытия:
 * IDLE → PENDING (суhур/ифтар/ночь) → DONE → IDLE
 */
export function scenarioReducer(
  state: ScenarioState,
  event: ScenarioEvent
): ScenarioState {
  switch (event.type) {
    case 'FIRED':
      return {
        phase: 'pending',
        current: event.payload.id,
        payload: event.payload,
        snoozeCount: state.current === event.payload.id ? state.snoozeCount : 0,
        cardIndex: 0
      };
    case 'CLOSE':
      return {
        ...state,
        phase: state.phase === 'pending' ? 'done' : 'idle',
        payload: state.phase === 'pending' ? state.payload : state.payload
      };
    case 'SNOOZE': {
      if (state.snoozeCount >= MAX_SNOOZE) return state;
      return { ...state, snoozeCount: state.snoozeCount + 1, phase: 'pending' };
    }
    case 'NEXT_CARD': {
      const next = state.cardIndex + 1;
      return {
        ...state,
        cardIndex: next >= event.total ? 0 : next
      };
    }
    case 'PREV_CARD': {
      const prev = state.cardIndex - 1;
      return {
        ...state,
        cardIndex: prev < 0 ? event.total - 1 : prev
      };
    }
    case 'SET_INDEX':
      return { ...state, cardIndex: event.index };
    default:
      return state;
  }
}

/** После Close окно сценария скрывается, машина возвращается в idle */
export function settleAfterClose(state: ScenarioState): ScenarioState {
  return { ...initialScenarioState, current: state.current };
}
