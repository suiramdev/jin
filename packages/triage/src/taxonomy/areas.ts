import type { LabelDefinition } from "./labels";

export const AREA_KEYS = [
  "platform",
  "content",
  "engine",
  "exercises",
  "practice",
] as const;

export type AreaKey = (typeof AREA_KEYS)[number];

interface AreaDefinition extends LabelDefinition {
  readonly criterion: string;
}

export const AREAS = {
  content: {
    color: "c2e0c6",
    criterion:
      "The learner's own vocabulary: the vocabulary bank, quick add and manual entry, importing text, photos, screenshots or PDFs, OCR and extraction, the review screen, dictionaries and reference data, starter content or sharing with classmates",
    description:
      "Vocabulary bank, quick add, text, photo and PDF import, review, reference data",
    name: "area: content",
  },
  engine: {
    color: "fbca04",
    criterion:
      "The learning engine: spaced repetition (FSRS), item states per skill, level-aware sentence generation (i+1), segmentation against known words, or text-to-speech audio",
    description: "Spaced repetition, sentence generation, text-to-speech",
    name: "area: engine",
  },
  exercises: {
    color: "f9d0c4",
    criterion:
      "An exercise: recognition, listening, tones, sentence reconstruction, handwriting and stroke order, translation, or pronunciation scoring",
    description:
      "Recognition, listening, tones, sentences, handwriting, translation, pronunciation",
    name: "area: exercises",
  },
  platform: {
    color: "bfd4f2",
    criterion:
      "The platform: architecture and tech stack, backend and frontend, the all-in-one mode, local-first storage and sync, accounts and sign-in, profile and settings, or shipping to iOS, Android or the web",
    description:
      "Architecture, all-in-one mode, local-first sync, auth, settings, iOS, Android and web",
    name: "area: platform",
  },
  practice: {
    color: "d4c5f9",
    criterion:
      "Practice and habit: the free practice home, reminders and notifications, the streak, progress per word and for the whole vocabulary, a guided path, or gamification such as XP and leagues",
    description: "Practice home, reminders, streak, progress, gamification",
    name: "area: practice",
  },
} as const satisfies Record<AreaKey, AreaDefinition>;

export const AREA_LABELS: readonly string[] = AREA_KEYS.map(
  (key) => AREAS[key].name
);
