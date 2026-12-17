// Units and their exact definitions (to the SI base of each kind). Values marked "exact" are defined that way;
// a few (Mach, inHg) are conventional values and say so in their label.

export interface Unit {
  id: string;
  name: string;
  sym: string;
  /** Size in the kind's base unit; ignored when to/from are given. */
  f?: number;
  to?: (x: number) => number;
  from?: (b: number) => number;
  /** Shown in the short list. */
  common?: boolean;
  /** Group heading inside the table, e.g. "Decimal (1000)". */
  group?: string;
}

export interface Kind {
  id: string;
  name: string;
  base: string;
  units: Unit[];
}

const u = (id: string, name: string, sym: string, f: number, common = false, group?: string): Unit => ({ id, name, sym, f, common, group });

export const KINDS: Kind[] = [
  {
    id: 'length',
    name: 'Length',
    base: 'm',
    units: [
      u('mm', 'Millimetre', 'mm', 0.001, true, 'Metric'),
      u('cm', 'Centimetre', 'cm', 0.01, true, 'Metric'),
      u('m', 'Metre', 'm', 1, true, 'Metric'),
      u('km', 'Kilometre', 'km', 1000, true, 'Metric'),
      u('um', 'Micrometre', 'µm', 1e-6, false, 'Metric'),
      u('nm', 'Nanometre', 'nm', 1e-9, false, 'Metric'),
      u('in', 'Inch', 'in', 0.0254, true, 'Imperial / US'),
      u('ft', 'Foot', 'ft', 0.3048, true, 'Imperial / US'),
      u('yd', 'Yard', 'yd', 0.9144, true, 'Imperial / US'),
      u('mi', 'Mile', 'mi', 1609.344, true, 'Imperial / US'),
      u('thou', 'Thou (mil)', 'mil', 0.0000254, false, 'Imperial / US'),
      u('furlong', 'Furlong', 'fur', 201.168, false, 'Imperial / US'),
      u('nmi', 'Nautical mile', 'nmi', 1852, false, 'Sea and space'),
      u('au', 'Astronomical unit', 'au', 149597870700, false, 'Sea and space'),
      u('ly', 'Light-year', 'ly', 9460730472580800, false, 'Sea and space'),
    ],
  },
  {
    id: 'weight',
    name: 'Weight',
    base: 'kg',
    units: [
      u('mg', 'Milligram', 'mg', 1e-6, true, 'Metric'),
      u('g', 'Gram', 'g', 0.001, true, 'Metric'),
      u('kg', 'Kilogram', 'kg', 1, true, 'Metric'),
      u('t', 'Tonne', 't', 1000, true, 'Metric'),
      u('ug', 'Microgram', 'µg', 1e-9, false, 'Metric'),
      u('ct', 'Carat', 'ct', 0.0002, false, 'Metric'),
      u('oz', 'Ounce', 'oz', 0.028349523125, true, 'Imperial / US'),
      u('lb', 'Pound', 'lb', 0.45359237, true, 'Imperial / US'),
      u('st', 'Stone', 'st', 6.35029318, true, 'Imperial / US'),
      u('ton-us', 'Short ton (US)', 'ton', 907.18474, false, 'Imperial / US'),
      u('ton-uk', 'Long ton (UK)', 'LT', 1016.0469088, false, 'Imperial / US'),
      u('gr', 'Grain', 'gr', 0.00006479891, false, 'Imperial / US'),
      u('ozt', 'Troy ounce', 'oz t', 0.0311034768, false, 'Precious metals'),
      u('tola', 'Tola', 'tola', 0.0116638038, false, 'Precious metals'),
    ],
  },
  {
    id: 'temperature',
    name: 'Temperature',
    base: 'K',
    units: [
      { id: 'c', name: 'Celsius', sym: '°C', to: (x) => x + 273.15, from: (k) => k - 273.15, common: true },
      { id: 'f', name: 'Fahrenheit', sym: '°F', to: (x) => ((x - 32) * 5) / 9 + 273.15, from: (k) => ((k - 273.15) * 9) / 5 + 32, common: true },
      { id: 'k', name: 'Kelvin', sym: 'K', to: (x) => x, from: (k) => k, common: true },
      { id: 'r', name: 'Rankine', sym: '°R', to: (x) => (x * 5) / 9, from: (k) => (k * 9) / 5 },
    ],
  },
  {
    id: 'speed',
    name: 'Speed',
    base: 'm/s',
    units: [
      u('kmh', 'Kilometres per hour', 'km/h', 1 / 3.6, true),
      u('mph', 'Miles per hour', 'mph', 0.44704, true),
      u('ms', 'Metres per second', 'm/s', 1, true),
      u('kn', 'Knot', 'kn', 1852 / 3600, true),
      u('fts', 'Feet per second', 'ft/s', 0.3048, true),
      u('mach', 'Mach (at sea level, 15 °C)', 'Ma', 340.294),
      u('c', 'Speed of light', 'c', 299792458),
    ],
  },
  {
    id: 'area',
    name: 'Area',
    base: 'm²',
    units: [
      u('mm2', 'Square millimetre', 'mm²', 1e-6, false, 'Metric'),
      u('cm2', 'Square centimetre', 'cm²', 1e-4, true, 'Metric'),
      u('m2', 'Square metre', 'm²', 1, true, 'Metric'),
      u('ha', 'Hectare', 'ha', 10000, true, 'Metric'),
      u('km2', 'Square kilometre', 'km²', 1e6, true, 'Metric'),
      u('in2', 'Square inch', 'in²', 0.00064516, false, 'Imperial / US'),
      u('ft2', 'Square foot', 'ft²', 0.09290304, true, 'Imperial / US'),
      u('yd2', 'Square yard (gaj)', 'yd²', 0.83612736, true, 'Imperial / US'),
      u('ac', 'Acre', 'ac', 4046.8564224, true, 'Imperial / US'),
      u('mi2', 'Square mile', 'mi²', 2589988.110336, false, 'Imperial / US'),
      u('cent', 'Cent (1/100 acre)', 'cent', 40.468564224, false, 'India'),
      u('guntha', 'Guntha (1,089 ft²)', 'guntha', 101.17141056, false, 'India'),
    ],
  },
  {
    id: 'volume',
    name: 'Volume',
    base: 'm³',
    units: [
      u('ml', 'Millilitre', 'mL', 1e-6, true, 'Metric'),
      u('l', 'Litre', 'L', 0.001, true, 'Metric'),
      u('m3', 'Cubic metre', 'm³', 1, true, 'Metric'),
      u('cm3', 'Cubic centimetre (cc)', 'cm³', 1e-6, false, 'Metric'),
      u('tsp', 'Teaspoon (US)', 'tsp', 4.92892159375e-6, false, 'US'),
      u('tbsp', 'Tablespoon (US)', 'tbsp', 1.478676478125e-5, false, 'US'),
      u('floz', 'Fluid ounce (US)', 'fl oz', 2.95735295625e-5, true, 'US'),
      u('cup', 'Cup (US)', 'cup', 2.365882365e-4, true, 'US'),
      u('pt', 'Pint (US)', 'pt', 4.73176473e-4, false, 'US'),
      u('qt', 'Quart (US)', 'qt', 9.46352946e-4, false, 'US'),
      u('gal', 'Gallon (US)', 'gal', 3.785411784e-3, true, 'US'),
      u('floz-uk', 'Fluid ounce (UK)', 'fl oz', 2.84130625e-5, false, 'UK'),
      u('pt-uk', 'Pint (UK)', 'pt', 5.6826125e-4, true, 'UK'),
      u('gal-uk', 'Gallon (UK)', 'gal', 4.54609e-3, true, 'UK'),
      u('in3', 'Cubic inch', 'in³', 1.6387064e-5, false, 'Cubic'),
      u('ft3', 'Cubic foot', 'ft³', 0.028316846592, false, 'Cubic'),
      u('bbl', 'Barrel (oil)', 'bbl', 0.158987294928, false, 'Cubic'),
    ],
  },
  {
    id: 'data',
    name: 'Data',
    base: 'B',
    units: [
      u('bit', 'Bit', 'bit', 1 / 8, true, 'Bits and bytes'),
      u('B', 'Byte', 'B', 1, true, 'Bits and bytes'),
      u('kB', 'Kilobyte', 'kB', 1e3, true, 'Decimal (1 kB = 1,000 B)'),
      u('MB', 'Megabyte', 'MB', 1e6, true, 'Decimal (1 kB = 1,000 B)'),
      u('GB', 'Gigabyte', 'GB', 1e9, true, 'Decimal (1 kB = 1,000 B)'),
      u('TB', 'Terabyte', 'TB', 1e12, true, 'Decimal (1 kB = 1,000 B)'),
      u('PB', 'Petabyte', 'PB', 1e15, false, 'Decimal (1 kB = 1,000 B)'),
      u('KiB', 'Kibibyte', 'KiB', 1024, true, 'Binary (1 KiB = 1,024 B)'),
      u('MiB', 'Mebibyte', 'MiB', 1024 ** 2, true, 'Binary (1 KiB = 1,024 B)'),
      u('GiB', 'Gibibyte', 'GiB', 1024 ** 3, true, 'Binary (1 KiB = 1,024 B)'),
      u('TiB', 'Tebibyte', 'TiB', 1024 ** 4, false, 'Binary (1 KiB = 1,024 B)'),
      u('PiB', 'Pebibyte', 'PiB', 1024 ** 5, false, 'Binary (1 KiB = 1,024 B)'),
      u('kbit', 'Kilobit', 'kbit', 125, false, 'Network (bits)'),
      u('Mbit', 'Megabit', 'Mbit', 125000, false, 'Network (bits)'),
      u('Gbit', 'Gigabit', 'Gbit', 1.25e8, false, 'Network (bits)'),
    ],
  },
  {
    id: 'time',
    name: 'Time',
    base: 's',
    units: [
      u('ms', 'Millisecond', 'ms', 0.001),
      u('s', 'Second', 's', 1, true),
      u('min', 'Minute', 'min', 60, true),
      u('h', 'Hour', 'h', 3600, true),
      u('d', 'Day', 'd', 86400, true),
      u('wk', 'Week', 'wk', 604800, true),
      u('mo', 'Month (average)', 'mo', 2629746, true),
      u('yr', 'Year (average, 365.2425 d)', 'yr', 31556952, true),
      u('us', 'Microsecond', 'µs', 1e-6),
    ],
  },
  {
    id: 'pressure',
    name: 'Pressure',
    base: 'Pa',
    units: [
      u('pa', 'Pascal', 'Pa', 1, true),
      u('kpa', 'Kilopascal', 'kPa', 1000, true),
      u('mpa', 'Megapascal', 'MPa', 1e6),
      u('bar', 'Bar', 'bar', 100000, true),
      u('mbar', 'Millibar (hPa)', 'mbar', 100, true),
      u('atm', 'Atmosphere', 'atm', 101325, true),
      u('psi', 'Pound per square inch', 'psi', 6894.757293168361, true),
      u('mmhg', 'Millimetre of mercury', 'mmHg', 133.322387415, true),
      u('torr', 'Torr', 'Torr', 101325 / 760),
      u('inhg', 'Inch of mercury (0 °C)', 'inHg', 3386.389),
    ],
  },
  {
    id: 'energy',
    name: 'Energy',
    base: 'J',
    units: [
      u('j', 'Joule', 'J', 1, true),
      u('kj', 'Kilojoule', 'kJ', 1000, true),
      u('cal', 'Calorie', 'cal', 4.184, true),
      u('kcal', 'Kilocalorie (food Calorie)', 'kcal', 4184, true),
      u('wh', 'Watt-hour', 'Wh', 3600, true),
      u('kwh', 'Kilowatt-hour (unit)', 'kWh', 3.6e6, true),
      u('btu', 'British thermal unit', 'BTU', 1055.05585262, true),
      u('ev', 'Electronvolt', 'eV', 1.602176634e-19),
      u('ftlb', 'Foot-pound', 'ft·lbf', 1.3558179483314004),
    ],
  },
  {
    id: 'power',
    name: 'Power',
    base: 'W',
    units: [
      u('w', 'Watt', 'W', 1, true),
      u('kw', 'Kilowatt', 'kW', 1000, true),
      u('mw', 'Megawatt', 'MW', 1e6, true),
      u('hp', 'Horsepower (mechanical)', 'hp', 745.6998715822702, true),
      u('ps', 'Metric horsepower (PS)', 'PS', 735.49875, true),
      u('btuh', 'BTU per hour', 'BTU/h', 0.2930710701722222, true),
      u('tr', 'Ton of refrigeration (AC ton)', 'TR', 3516.8528420667),
    ],
  },
  {
    id: 'angle',
    name: 'Angle',
    base: 'rad',
    units: [
      u('deg', 'Degree', '°', Math.PI / 180, true),
      u('rad', 'Radian', 'rad', 1, true),
      u('grad', 'Gradian', 'gon', Math.PI / 200, true),
      u('arcmin', 'Minute of arc', '′', Math.PI / 10800, true),
      u('arcsec', 'Second of arc', '″', Math.PI / 648000, true),
      u('turn', 'Turn', 'turn', Math.PI * 2, true),
    ],
  },
  {
    id: 'frequency',
    name: 'Frequency',
    base: 'Hz',
    units: [u('hz', 'Hertz', 'Hz', 1, true), u('khz', 'Kilohertz', 'kHz', 1e3, true), u('mhz', 'Megahertz', 'MHz', 1e6, true), u('ghz', 'Gigahertz', 'GHz', 1e9, true), u('rpm', 'Revolutions per minute', 'rpm', 1 / 60, true)],
  },
  {
    id: 'fuel',
    name: 'Fuel economy',
    base: 'km/L',
    units: [
      { id: 'kml', name: 'Kilometres per litre', sym: 'km/L', to: (x) => x, from: (b) => b, common: true },
      { id: 'l100', name: 'Litres per 100 km', sym: 'L/100 km', to: (x) => 100 / x, from: (b) => 100 / b, common: true },
      { id: 'mpg', name: 'Miles per gallon (US)', sym: 'mpg', to: (x) => (x * 1.609344) / 3.785411784, from: (b) => (b * 3.785411784) / 1.609344, common: true },
      { id: 'mpg-uk', name: 'Miles per gallon (UK)', sym: 'mpg', to: (x) => (x * 1.609344) / 4.54609, from: (b) => (b * 4.54609) / 1.609344, common: true },
    ],
  },
];

export const kindById = (id: string) => KINDS.find((k) => k.id === id) ?? KINDS[0];

export const toBase = (unit: Unit, x: number) => (unit.to ? unit.to(x) : x * unit.f!);
export const fromBase = (unit: Unit, b: number) => (unit.from ? unit.from(b) : b / unit.f!);

export function convert(kind: Kind, fromId: string, toId: string, x: number): number {
  const a = kind.units.find((v) => v.id === fromId)!;
  const b = kind.units.find((v) => v.id === toId)!;
  return fromBase(b, toBase(a, x));
}

/** Which kinds may be below zero (only temperature, in °C/°F). */
export const allowsNegative = (kind: Kind, unit: Unit) => kind.id === 'temperature' && unit.id !== 'k' && unit.id !== 'r';

/** Reads mixed amounts: 5'11", 5 ft 11 in, 11 st 4 lb, 3 lb 2 oz. Returns the value in `as` units. */
export function readMixed(kind: Kind, text: string, as: string): number | undefined {
  const s = text.trim().toLowerCase();
  const pairs: Record<string, [RegExp, string, string][]> = {
    length: [
      [/^(-?\d+(?:\.\d+)?)\s*(?:'|′|ft|feet|foot)\s*(\d+(?:\.\d+)?)?\s*(?:"|″|in|inch|inches)?$/, 'ft', 'in'],
      [/^(-?\d+(?:\.\d+)?)\s*m\s*(\d+(?:\.\d+)?)\s*cm$/, 'm', 'cm'],
    ],
    weight: [
      [/^(\d+(?:\.\d+)?)\s*st(?:one)?s?\s*(\d+(?:\.\d+)?)?\s*(?:lb|lbs|pounds?)?$/, 'st', 'lb'],
      [/^(\d+(?:\.\d+)?)\s*(?:lb|lbs|pounds?)\s*(\d+(?:\.\d+)?)?\s*(?:oz|ounces?)?$/, 'lb', 'oz'],
      [/^(\d+(?:\.\d+)?)\s*kg\s*(\d+(?:\.\d+)?)\s*g$/, 'kg', 'g'],
    ],
  };
  for (const [re, big, small] of pairs[kind.id] ?? []) {
    const m = re.exec(s);
    if (!m) continue;
    const b = kind.units.find((x) => x.id === big)!;
    const sm = kind.units.find((x) => x.id === small)!;
    const base = toBase(b, Number(m[1])) + (m[2] ? toBase(sm, Number(m[2])) * Math.sign(Number(m[1]) || 1) : 0);
    return fromBase(kind.units.find((x) => x.id === as)!, base);
  }
  return undefined;
}

/** "5 ft 10.9 in", "11 st 4.2 lb": a whole number of the big unit plus the rest. */
export function mixed(kind: Kind, base: number): { label: string; text: string }[] {
  const out: { label: string; text: string }[] = [];
  const split = (big: string, small: string, per: number, label: string, digits = 1) => {
    const b = kind.units.find((x) => x.id === big)!;
    const v = fromBase(b, Math.abs(base));
    let whole = Math.floor(v + 1e-9);
    let rest = Math.round((v - whole) * per * 10 ** digits) / 10 ** digits;
    if (rest >= per) {
      whole += 1;
      rest = 0;
    }
    out.push({ label, text: `${base < 0 ? '−' : ''}${whole.toLocaleString()} ${big} ${rest.toLocaleString(undefined, { maximumFractionDigits: digits })} ${small}` });
  };
  if (kind.id === 'length') split('ft', 'in', 12, 'Feet and inches');
  if (kind.id === 'weight') {
    split('st', 'lb', 14, 'Stone and pounds');
    split('lb', 'oz', 16, 'Pounds and ounces');
  }
  return out;
}
