/** Which characters the app shows. Traditional is the default. */
export const SCRIPTS = ["traditional", "simplified"] as const;

/** How readings are written. Pinyin is the default. */
export const ROMANIZATIONS = ["pinyin", "zhuyin"] as const;

/** The languages of the interface and of meanings. */
export const LANGUAGES = ["en", "fr"] as const;

/** The daily goal is a number of practice items. */
export const DAILY_GOAL_RANGE = { min: 1, max: 500 } as const;
