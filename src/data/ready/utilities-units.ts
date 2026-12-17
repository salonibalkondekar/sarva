import type { ReadyInfo } from '../ready.ts';

const ruler = 'M3 17l14-14 4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2';
const conv = (kind: string, desc: string, icon = ruler): ReadyInfo => ({ impl: 'unit-converter', description: desc, icon });

const tools: Record<string, ReadyInfo> = {
  'unit-converter': conv('', 'Length, weight, temperature, area, volume, data, pressure, energy, fuel economy and more. Type in any unit and see all the others.', 'M4 7h12l-3-3M20 17H8l3 3'),
  'length-converter': conv('length', 'Metres, feet, inches, miles and more, all at once. Type 5\'11" and get centimetres.'),
  'weight-converter': conv('weight', 'Kilograms, pounds, ounces, stone, grams, tola and troy ounces, with stone-and-pounds too.', 'M6 8h12l2 12H4zM9 8a3 3 0 1 1 6 0'),
  'temperature-converter': conv('temperature', 'Celsius, Fahrenheit, Kelvin and Rankine. Warns below absolute zero.', 'M14 14.76V5a2 2 0 1 0-4 0v9.76a4 4 0 1 0 4 0z'),
  'speed-converter': conv('speed', 'km/h, mph, m/s, knots and feet per second.', 'M12 14l4-4M4 18a9 9 0 1 1 16 0'),
  'area-converter': conv('area', 'Square feet, square metres, acres, hectares, gaj, cent and guntha.', 'M4 4h16v16H4zM4 12h16M12 4v16'),
  'volume-converter': conv('volume', 'Litres, millilitres, US and UK gallons, cups, fluid ounces and cubic feet.', 'M7 3h10M8 3v4l-3 5v8h14v-8l-3-5V3'),
  'bytes-converter': conv('data', 'Bytes, KB, MB, GB, TB and their binary cousins KiB, MiB, GiB, plus bits for network speeds.', 'M4 6h16v4H4zM4 14h16v4H4zM7 8h.01M7 16h.01'),
  'number-base-converter': { impl: 'number-base-converter', description: 'Binary, octal, decimal, hex and any base up to 36. Numbers of any length, with 8/16/32/64-bit two’s complement.', icon: 'M5 4h3v16H5zM12 4l7 16M19 4l-7 16' },
  'roman-numeral-converter': { impl: 'roman-numeral-converter', description: 'Numbers to Roman numerals and back, with how each part adds up. Up to 3,999,999 with bar letters.', icon: 'M5 5h14M5 19h14M8 5v14M12 5v14M16 5v14' },
  'number-to-words': { impl: 'number-to-words', description: 'Spell out any number in English: million or lakh-crore system, ordinals (twenty-first), decimals and very long numbers.', icon: 'M4 7h16M4 12h10M4 17h7M17 15l3 3-3 3' },
  'amount-in-words': { impl: 'amount-in-words', description: 'Write an amount the way a cheque needs it: Rupees … Only, or … and 50/100 dollars. INR, USD, EUR, GBP and AED.', icon: 'M3 6h18v12H3zM7 10h6M7 14h4M16 13h2' },
};

export default tools;
