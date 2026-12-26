// One spelling per measurement, on lower-case text: "9 watts" -> "9w",
// "15-L" -> "15l", and fan sweeps in inches -> the millimetres they're sold as.
const UNITS = { watts: "w", watt: "w", litres: "l", litre: "l", liters: "l", liter: "l", ltrs: "l", ltr: "l", lt: "l", volts: "v", volt: "v", kelvin: "k", metres: "m", metre: "m", meters: "m", meter: "m", mtr: "m", feet: "ft", inches: "inch", '"': "inch", "”": "inch", "″": "inch" };
const SWEEP_MM = { 6: 150, 8: 200, 9: 225, 10: 250, 12: 300, 16: 400, 18: 450, 20: 500, 24: 600, 36: 900, 42: 1050, 48: 1200, 56: 1400, 60: 1500 };

export function normalizeUnits(text) {
  return text.replace(
    /(\d+(?:\.\d+)?)[\s-]*(mm|cm|watts?|w|litres?|liters?|ltrs?|lt|l|volts?|v|kelvin|k|met(?:re|er)s?|mtr|m|feet|ft|inch(?:es)?|["”″])(?![a-z0-9])/g,
    (_, amount, unit) => {
      const short = UNITS[unit] ?? unit;
      return short === "inch" && SWEEP_MM[amount] ? `${SWEEP_MM[amount]}mm ` : `${amount}${short} `;
    },
  );
}
