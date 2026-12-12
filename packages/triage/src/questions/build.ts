import { AREA_KEYS, AREAS } from "../taxonomy/areas";
import {
  GOOD_FIRST_ISSUE_CHOICE,
  NO_AREA,
  NO_DUPLICATE,
  NO_GOOD_FIRST_ISSUE,
  duplicateKey,
} from "./choices";
import type { Question, SubjectKind } from "./types";

interface DuplicateCandidate {
  readonly number: number;
  readonly title: string;
}

const MAX_CANDIDATE_TITLE_LENGTH = 200;

const AREA_QUESTION: Question = {
  criteria: {
    ...Object.fromEntries(AREA_KEYS.map((key) => [key, AREAS[key].criterion])),
    [NO_AREA]:
      "Repository tooling, CI or project housekeeping that belongs to no part of the app",
  },
  instructions: "Which part of jin is this issue about?",
  type: "choice",
};

const TYPE_QUESTION: Question = {
  criteria: {
    bug: "Something in jin crashes, fails or behaves differently from what it should today",
    documentation:
      "A mistake, gap or confusing passage in the README, the product doc, an ADR or the contributor guides",
    feature:
      "A request for a capability jin does not have, or to improve, extend or polish something it already does",
    maintenance:
      "Housekeeping: dependencies, refactoring, tooling, tests, CI or repository chores",
  },
  instructions: "What kind of request is this issue?",
  type: "choice",
};

const IMPACT_QUESTION: Question = {
  criteria: [
    "Cosmetic, or very few learners affected",
    "A feature degrades for some learners, and a workaround exists",
    "A main flow breaks for many learners with no workaround, or their vocabulary, review history, credentials or personal data are at risk",
  ],
  instructions: "How much does this affect the people who learn with jin?",
  type: "score",
};

const BLOCKED_QUESTION: Question = {
  criteria: {
    false: "Nothing outside it holds this work back",
    true: "The text says it waits on another issue or pull request, an upstream release or an outside decision",
  },
  instructions:
    "Does the text say this work waits on something outside it before it can go on?",
  type: "noul",
};

const REGRESSION_QUESTION: Question = {
  criteria: {
    false: "A new problem, a request, or a change unrelated to a breakage",
    true: "It worked before and broke after an update, a release or a change",
  },
  instructions:
    "Is this about something that used to work and broke after a change?",
  type: "noul",
};

const SECURITY_QUESTION: Question = {
  criteria: {
    false: "No security or privacy concern",
    true: "A vulnerability, or a risk to credentials, authentication, learner data or privacy",
  },
  instructions:
    "Is this about a security vulnerability or a risk to credentials, learner data or privacy?",
  type: "noul",
};

const GOOD_FIRST_ISSUE_QUESTION: Question = {
  criteria: {
    [GOOD_FIRST_ISSUE_CHOICE]: "Small, well scoped, and touches few files",
    [NO_GOOD_FIRST_ISSUE]:
      "Large, vague, needs deep knowledge of the architecture, or too little is said to judge",
  },
  instructions:
    "Could a newcomer to the codebase complete this without deep knowledge of its architecture?",
  type: "choice",
};

const PULL_REQUEST_SUMMARY_QUESTION: Question = {
  criteria: {
    false: "Empty, the template text, or only a title repeated",
    true: "It says what changed and what a reviewer should read first",
  },
  instructions:
    "Does the Summary section of this pull request say what changed and what a reviewer should look at first?",
  type: "noul",
};

const duplicateQuestion = (candidates: readonly DuplicateCandidate[]) =>
  ({
    criteria: Object.fromEntries([
      [
        NO_DUPLICATE,
        "None of them describes the same problem, request or change",
      ],
      ...candidates.map((candidate) => [
        duplicateKey(candidate.number),
        candidate.title.slice(0, MAX_CANDIDATE_TITLE_LENGTH),
      ]),
    ]),
    instructions:
      "Which existing open item describes the same problem, request or change as this one?",
    type: "choice",
  }) satisfies Question;

export const buildQuestions = (
  kind: SubjectKind,
  candidates: readonly DuplicateCandidate[]
) => {
  const questions: Record<string, Question> = {
    blocked: BLOCKED_QUESTION,
  };

  if (kind === "issue") {
    questions.type = TYPE_QUESTION;
    questions.area = AREA_QUESTION;
    questions.good_first_issue = GOOD_FIRST_ISSUE_QUESTION;
    questions.impact = IMPACT_QUESTION;
    questions.regression = REGRESSION_QUESTION;
    questions.security = SECURITY_QUESTION;
  } else {
    questions.pr_summary = PULL_REQUEST_SUMMARY_QUESTION;
  }

  if (candidates.length > 0) {
    questions.duplicate = duplicateQuestion(candidates);
  }

  return questions;
};
