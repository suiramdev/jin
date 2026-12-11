export interface LabelDefinition {
  readonly name: string;
  readonly color: string;
  readonly description: string;
}

export const TYPE_KEYS = [
  "bug",
  "documentation",
  "feature",
  "maintenance",
] as const;

export type TypeKey = (typeof TYPE_KEYS)[number];

export const DOCUMENTATION_LABEL = "documentation";

export const ISSUE_TYPES = {
  bug: "Bug",
  documentation: "Task",
  feature: "Feature",
  maintenance: "Task",
} as const satisfies Record<TypeKey, string>;

export const typesOfIssueType = (name: string): TypeKey[] =>
  TYPE_KEYS.filter((key) => ISSUE_TYPES[key] === name);

export const typeOfIssue = (
  issueType: string | undefined,
  labels: readonly string[]
): TypeKey | undefined => {
  const keys = issueType === undefined ? [] : typesOfIssueType(issueType);

  if (keys.length > 1) {
    return labels.includes(DOCUMENTATION_LABEL)
      ? "documentation"
      : "maintenance";
  }

  return keys[0];
};

export const LEVELS = ["Low", "Medium", "High"] as const;

export type Level = (typeof LEVELS)[number];

export const isLevel = (value: string | undefined): value is Level =>
  LEVELS.some((level) => level === value);

export const ISSUE_FIELDS = {
  impact: "Impact",
  priority: "Priority",
} as const;

export type FieldKey = keyof typeof ISSUE_FIELDS;

export const FIELD_KEYS: readonly FieldKey[] = ["impact", "priority"];

export type FieldValues = Partial<Record<FieldKey, Level>>;

export const fieldValuesOf = (
  values: readonly {
    readonly name: string | undefined;
    readonly value: string | undefined;
  }[]
): FieldValues => {
  const levels: FieldValues = {};

  for (const key of FIELD_KEYS) {
    const value = values.find(
      (entry) => entry.name === ISSUE_FIELDS[key]
    )?.value;

    if (isLevel(value)) {
      levels[key] = value;
    }
  }

  return levels;
};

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
      "The learner's own base: lessons, manual entry, photo, screenshot or PDF import, OCR and extraction, the review screen, dictionaries and reference data, starter content or sharing a lesson",
    description:
      "Lessons, manual entry, photo and PDF import, review, reference data",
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
      "Practice and habit: the free practice home, reminders and notifications, the streak, progress per word and lesson, a guided path, or gamification such as XP and leagues",
    description: "Practice home, reminders, streak, progress, gamification",
    name: "area: practice",
  },
} as const satisfies Record<AreaKey, AreaDefinition>;

export const AREA_LABELS: readonly string[] = AREA_KEYS.map(
  (key) => AREAS[key].name
);

export const GOOD_FIRST_ISSUE_LABEL = "good first issue";
export const HELP_WANTED_LABEL = "help wanted";

export const LABELS: readonly LabelDefinition[] = [
  {
    color: "0075ca",
    description: "A Task issue about the README, product doc, ADRs or guides",
    name: DOCUMENTATION_LABEL,
  },
  {
    color: "7057ff",
    description: "Fully specified, small and well scoped, good for newcomers",
    name: GOOD_FIRST_ISSUE_LABEL,
  },
  {
    color: "008672",
    description: "Fully specified and open to outside contributors",
    name: HELP_WANTED_LABEL,
  },
  ...AREA_KEYS.map((key) => {
    const { color, description, name } = AREAS[key];

    return { color, description, name };
  }),
];
