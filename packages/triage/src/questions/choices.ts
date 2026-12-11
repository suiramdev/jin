export const NO_DUPLICATE = "none";

export const NO_AREA = "none";

export const NO_GOOD_FIRST_ISSUE = "none";
export const GOOD_FIRST_ISSUE_CHOICE = "good_first_issue";

const DUPLICATE_KEY_PREFIX = "item-";

export const duplicateKey = (number: number) =>
  `${DUPLICATE_KEY_PREFIX}${number}`;

export const candidateNumber = (key: string) =>
  key.startsWith(DUPLICATE_KEY_PREFIX)
    ? Number(key.slice(DUPLICATE_KEY_PREFIX.length))
    : undefined;
