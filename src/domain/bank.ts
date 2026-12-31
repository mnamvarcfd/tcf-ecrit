import adaptations from '../data/adaptations.json' with { type: 'json' };
import raw from '../data/tasks.json' with { type: 'json' };
import type { WritingTask } from './types.ts';

export const SOURCES = {
  fei: {
    kind: 'official-sample-adaptation',
    label: 'Exemple officiel adapté · France Éducation international · 2022',
    url: 'https://www.france-education-international.fr/document/tcf-tp-qc-ca-exemple-epreuve-ee',
  },
  feb: {
    kind: 'practice-archive-adaptation',
    label: 'Entraînement adapté · Prep TCF Canada · février 2025',
    url: 'https://preptcfcanada.com/fevrier-2025-expression-ecrite/',
  },
  jan: {
    kind: 'practice-archive-adaptation',
    label: 'Entraînement adapté · Prep TCF Canada · janvier 2024',
    url: 'https://preptcfcanada.com/janvier-2024-expression-ecrite/',
  },
  project: {
    kind: 'simulation',
    label: 'Simulation originale · TCF Écrit · banque du 30 décembre 2026',
    url: 'https://github.com/ignsm/tcf-ecrit/blob/34363248dcafd2b518977856821ebfddac6fce15/src/data/tasks.json',
  },
} as const;

export type BankTask = WritingTask & { source: keyof typeof SOURCES; combination?: number };

export const TASKS: BankTask[] = [...(adaptations as BankTask[]), ...raw.map((task) => ({ ...(task as WritingTask), source: 'project' as const }))];

export const taskById = (id: string) => TASKS.find((t) => t.id === id);

/** The task of a text or a draft part: the pasted topic saved with it, or the one in the bank. */
export const taskOf = (item: { taskId: string; task?: WritingTask }): (WritingTask & Partial<BankTask>) | undefined => item.task ?? taskById(item.taskId);
