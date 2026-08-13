const L_CODES = [
  "0001101",
  "0011001",
  "0010011",
  "0111101",
  "0100011",
  "0110001",
  "0101111",
  "0111011",
  "0110111",
  "0001011",
];

const G_CODES = [
  "0100111",
  "0110011",
  "0011011",
  "0100001",
  "0011101",
  "0111001",
  "0000101",
  "0010001",
  "0001001",
  "0010111",
];

const R_CODES = [
  "1110010",
  "1100110",
  "1101100",
  "1000010",
  "1011100",
  "1001110",
  "1010000",
  "1000100",
  "1001000",
  "1110100",
];

/** Which of the 6 left-hand digits use the G parity table, keyed by the first (implied) digit. */
const FIRST_DIGIT_PARITY = [
  "LLLLLL",
  "LLGLGG",
  "LLGGLG",
  "LLGGGL",
  "LGLLGG",
  "LGGLLG",
  "LGGGLL",
  "LGLGLG",
  "LGLGGL",
  "LGGLGL",
];

export function ean13CheckDigit(first12: string): number {
  const digits = first12.split("").map(Number);
  const sum = digits.reduce((acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3), 0);
  return (10 - (sum % 10)) % 10;
}

/** Barcode field values aren't guaranteed to carry a correct check digit, so this only
 * validates the shape (13 digits) needed to encode bars — it doesn't enforce the checksum. */
export function isValidEan13(value: string): boolean {
  return /^\d{13}$/.test(value);
}

/** Returns the 95-module black/white bit pattern for a valid EAN-13 string. */
export function ean13ToBars(value: string): string {
  const first = Number(value[0]);
  const left = value.slice(1, 7);
  const right = value.slice(7, 13);
  const parity = FIRST_DIGIT_PARITY[first];

  const leftBits = left
    .split("")
    .map((d, i) => (parity[i] === "L" ? L_CODES[Number(d)] : G_CODES[Number(d)]))
    .join("");
  const rightBits = right
    .split("")
    .map((d) => R_CODES[Number(d)])
    .join("");

  return `101${leftBits}01010${rightBits}101`;
}
