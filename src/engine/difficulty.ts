export const difficulties = [
  { id: 'beginner', label: 'Başlangıç', skill: 0, depth: 2 },
  { id: 'easy', label: 'Kolay', skill: 4, depth: 4 },
  { id: 'medium', label: 'Orta', skill: 8, depth: 7 },
  { id: 'hard', label: 'Zor', skill: 14, depth: 10 },
  { id: 'expert', label: 'Usta', skill: 20, depth: 13 },
] as const;

export type DifficultyId = (typeof difficulties)[number]['id'];
export type Difficulty = (typeof difficulties)[number];
export function getDifficulty(id: DifficultyId): Difficulty {
  return difficulties.find((level) => level.id === id) ?? difficulties[0];
}
