/** What a learner can know of a word: what it means, how it sounds (tones included), how it is written. */
export const SKILLS = ["meaning", "sound", "writing"] as const;

export type Skill = (typeof SKILLS)[number];

/** The exercises a learner answers. */
export const EXERCISES = [
  "recognition",
  "listening",
  "tones",
  "sentences",
  "handwriting",
  "translation",
] as const;

export type Exercise = (typeof EXERCISES)[number];

/** The skill an answer to each exercise trains. Sentence building trains its target word's meaning. */
export const SKILL_OF_EXERCISE = {
  recognition: "meaning",
  translation: "meaning",
  sentences: "meaning",
  listening: "sound",
  tones: "sound",
  handwriting: "writing",
} as const satisfies Record<Exercise, Skill>;
