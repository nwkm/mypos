export type VoiceAction = "add" | "remove";

export interface ParsedVoiceCommand {
  action: VoiceAction;
  qty: number;
  productQuery: string;
}

const EN_REMOVE_WORDS = ["remove", "delete", "take out"];
const EN_ADD_WORDS = ["add", "put in"];

const KM_REMOVE_WORDS = ["លុប", "ដក"];
const KM_ADD_WORDS = ["បន្ថែម"];

const EN_NUMBER_WORDS: Record<string, number> = {
  zero: 0,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  thirteen: 13,
  fourteen: 14,
  fifteen: 15,
  sixteen: 16,
  seventeen: 17,
  eighteen: 18,
  nineteen: 19,
  twenty: 20,
};

/** Khmer doesn't space-separate words, and its numbers are compounds (e.g.
 * "six" = "five" + "one"), so entries are ordered longest-first to avoid a
 * short compound's prefix (e.g. "ដប់" = 10) matching before the longer word
 * that contains it (e.g. "ដប់ប្រាំមួយ" = 16). */
const KM_NUMBER_WORDS: [string, number][] = [
  ["ដប់ប្រាំមួយ", 16],
  ["ដប់ប្រាំពីរ", 17],
  ["ដប់ប្រាំបី", 18],
  ["ដប់ប្រាំបួន", 19],
  ["ប្រាំមួយ", 6],
  ["ប្រាំពីរ", 7],
  ["ប្រាំបី", 8],
  ["ប្រាំបួន", 9],
  ["ដប់មួយ", 11],
  ["ដប់ពីរ", 12],
  ["ដប់បី", 13],
  ["ដប់បួន", 14],
  ["ដប់ប្រាំ", 15],
  ["ម្ភៃ", 20],
  ["ដប់", 10],
  ["ប្រាំ", 5],
  ["សូន្យ", 0],
  ["មួយ", 1],
  ["ពីរ", 2],
  ["បី", 3],
  ["បួន", 4],
];

const KM_DIGITS: Record<string, string> = {
  "០": "0",
  "១": "1",
  "២": "2",
  "៣": "3",
  "៤": "4",
  "៥": "5",
  "៦": "6",
  "៧": "7",
  "៨": "8",
  "៩": "9",
};

function normalizeKhmerDigits(text: string): string {
  return text.replace(/[០-៩]/g, (ch) => KM_DIGITS[ch] ?? ch);
}

/** Finds the first `needles` entry present in `text`, removes it, and
 * collapses the resulting gap. Returns `matchedIndex: -1` if none matched. */
function stripFirstOccurrence(text: string, needles: string[]): { text: string; matchedIndex: number } {
  for (let i = 0; i < needles.length; i++) {
    const idx = text.indexOf(needles[i]);
    if (idx !== -1) {
      const stripped = text.slice(0, idx) + " " + text.slice(idx + needles[i].length);
      return { text: stripped.trim().replace(/\s+/g, " "), matchedIndex: i };
    }
  }
  return { text, matchedIndex: -1 };
}

/** Bilingual heuristic parser (not NLP): strips a known action verb and a
 * quantity (digit, Khmer digit, or a small EN/KM number-word table covering
 * 0-20), and treats what's left as the product-name search query. Khmer
 * numeral placement and classifier words (e.g. "ដប" = bottle) aren't
 * modeled, so Khmer phrasing is more likely to be misparsed than English —
 * a known v1 limitation, not a bug. */
export function parseVoiceCommand(transcript: string, locale: "en" | "km"): ParsedVoiceCommand {
  let text = normalizeKhmerDigits(transcript.trim());
  if (locale === "en") text = text.toLowerCase();

  const removeWords = locale === "km" ? KM_REMOVE_WORDS : EN_REMOVE_WORDS;
  const addWords = locale === "km" ? KM_ADD_WORDS : EN_ADD_WORDS;

  let action: VoiceAction = "add";
  const removeResult = stripFirstOccurrence(text, removeWords);
  if (removeResult.matchedIndex !== -1) {
    action = "remove";
    text = removeResult.text;
  } else {
    const addResult = stripFirstOccurrence(text, addWords);
    if (addResult.matchedIndex !== -1) text = addResult.text;
  }

  let qty = 1;
  const digitMatch = text.match(/\d+/);
  if (digitMatch && digitMatch.index !== undefined) {
    qty = parseInt(digitMatch[0], 10);
    text = (text.slice(0, digitMatch.index) + " " + text.slice(digitMatch.index + digitMatch[0].length))
      .trim()
      .replace(/\s+/g, " ");
  } else if (locale === "en") {
    const tokens = text.split(/\s+/);
    const match = tokens.find((token) => token in EN_NUMBER_WORDS);
    if (match) {
      qty = EN_NUMBER_WORDS[match];
      text = tokens.filter((token) => token !== match).join(" ");
    }
  } else {
    const numResult = stripFirstOccurrence(
      text,
      KM_NUMBER_WORDS.map(([word]) => word),
    );
    if (numResult.matchedIndex !== -1) {
      qty = KM_NUMBER_WORDS[numResult.matchedIndex][1];
      text = numResult.text;
    }
  }

  return { action, qty: qty > 0 ? qty : 1, productQuery: text.trim() };
}
