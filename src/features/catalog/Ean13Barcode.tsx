import { ean13ToBars, isValidEan13 } from "../../lib/ean13";

const MODULE_WIDTH = 2;
const BAR_HEIGHT = 50;

export function Ean13Barcode({ value }: { value: string }) {
  if (!isValidEan13(value)) return null;

  const bits = ean13ToBars(value);
  const width = bits.length * MODULE_WIDTH;
  const height = BAR_HEIGHT + 16;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      role="img"
      aria-label={`EAN-13 barcode ${value}`}
    >
      {bits.split("").map((bit, i) =>
        bit === "1" ? (
          <rect key={i} x={i * MODULE_WIDTH} y={0} width={MODULE_WIDTH} height={BAR_HEIGHT} fill="black" />
        ) : null,
      )}
      <text x={width / 2} y={height - 2} textAnchor="middle" fontSize="12" fontFamily="monospace" letterSpacing="2">
        {value}
      </text>
    </svg>
  );
}
