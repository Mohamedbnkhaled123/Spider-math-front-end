export interface IExamStudyToolsState {
  crossedOutOptions: Record<string, number[]>;
  highlightedTokens: Record<string, number[]>;
}

const STORAGE_PREFIX = 'sm_exam_study_tools_v1_';
const memoryStore = new Map<string, IExamStudyToolsState>();

function createEmptyState(): IExamStudyToolsState {
  return {
    crossedOutOptions: {},
    highlightedTokens: {}
  };
}

function getStorageKey(attemptKey: string): string {
  return `${STORAGE_PREFIX}${attemptKey}`;
}

function cloneState(state: IExamStudyToolsState): IExamStudyToolsState {
  const crossedOutOptions: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(state.crossedOutOptions || {})) {
    crossedOutOptions[k] = Array.isArray(v) ? [...v] : [];
  }
  const highlightedTokens: Record<string, number[]> = {};
  for (const [k, v] of Object.entries(state.highlightedTokens || {})) {
    highlightedTokens[k] = Array.isArray(v) ? [...v] : [];
  }
  return { crossedOutOptions, highlightedTokens };
}

export function readExamStudyToolsState(attemptKey: string): IExamStudyToolsState {
  if (!attemptKey) return createEmptyState();
  const inMemory = memoryStore.get(attemptKey);
  if (inMemory) {
    return cloneState(inMemory);
  }

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      const raw = window.sessionStorage.getItem(getStorageKey(attemptKey));
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<IExamStudyToolsState>;
        const hydrated: IExamStudyToolsState = {
          crossedOutOptions:
            parsed && typeof parsed.crossedOutOptions === 'object' && parsed.crossedOutOptions
              ? parsed.crossedOutOptions
              : {},
          highlightedTokens:
            parsed && typeof parsed.highlightedTokens === 'object' && parsed.highlightedTokens
              ? parsed.highlightedTokens
              : {}
        };
        memoryStore.set(attemptKey, cloneState(hydrated));
        return cloneState(hydrated);
      }
    } catch {
      // Ignore storage access errors
    }
  }

  return createEmptyState();
}

export function saveExamStudyToolsState(attemptKey: string, state: IExamStudyToolsState): void {
  if (!attemptKey) return;
  const copy = cloneState(state);
  memoryStore.set(attemptKey, copy);

  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.setItem(getStorageKey(attemptKey), JSON.stringify(copy));
    } catch {
      // Ignore storage quota or private mode errors
    }
  }
}

export function toggleCrossedOutOption(
  attemptKey: string,
  questionId: string,
  optionIndex: number
): number[] {
  const state = readExamStudyToolsState(attemptKey);
  const current = new Set<number>(state.crossedOutOptions[questionId] ?? []);
  if (current.has(optionIndex)) {
    current.delete(optionIndex);
  } else {
    current.add(optionIndex);
  }
  const next = Array.from(current).sort((a, b) => a - b);
  state.crossedOutOptions[questionId] = next;
  saveExamStudyToolsState(attemptKey, state);
  return next;
}

export function uncrossOption(
  attemptKey: string,
  questionId: string,
  optionIndex: number
): number[] {
  const state = readExamStudyToolsState(attemptKey);
  const current = state.crossedOutOptions[questionId] ?? [];
  if (!current.includes(optionIndex)) {
    return current;
  }
  const next = current.filter((idx) => idx !== optionIndex);
  state.crossedOutOptions[questionId] = next;
  saveExamStudyToolsState(attemptKey, state);
  return next;
}

export function setHighlightedTokensForQuestion(
  attemptKey: string,
  questionId: string,
  tokenIndices: ReadonlyArray<number>
): number[] {
  const state = readExamStudyToolsState(attemptKey);
  const next = Array.from(
    new Set(tokenIndices.filter((n) => Number.isInteger(n) && n >= 0))
  ).sort((a, b) => a - b);
  state.highlightedTokens[questionId] = next;
  saveExamStudyToolsState(attemptKey, state);
  return next;
}

export function clearHighlightsForQuestion(attemptKey: string, questionId: string): void {
  const state = readExamStudyToolsState(attemptKey);
  delete state.highlightedTokens[questionId];
  saveExamStudyToolsState(attemptKey, state);
}

export function clearExamStudyToolsState(attemptKey: string): void {
  if (!attemptKey) return;
  memoryStore.delete(attemptKey);
  if (typeof window !== 'undefined' && window.sessionStorage) {
    try {
      window.sessionStorage.removeItem(getStorageKey(attemptKey));
    } catch {
      // Ignore storage errors
    }
  }
}
