import type { ReadyInfo } from '../ready.ts';

const t = (impl: string, description: string, icon: string): ReadyInfo => ({ impl, description, icon });
const calc = 'M6 3h12v18H6zM9 7h6M9 11h.01M12 11h.01M15 11h.01M9 14h.01M12 14h.01M15 14h.01M9 17h.01M12 17h.01M15 17h.01';

const tools: Record<string, ReadyInfo> = {
  'scientific-calculator': t('scientific-calculator', 'A calculator you can type into or tap: brackets, powers, roots, trig in degrees or radians, memory, and a history kept on your device.', calc),
  'scientific-calculator-pro': t('scientific-calculator', 'The full scientific keypad: inverse and hyperbolic trig, logs, factorials, nCr, nth roots, memory and history. Answers shown as fractions too.', calc),
  'percentage-calculator': t('percentage-calculator', 'Four percentage questions on one page: X% of Y, X is what % of Y, X is Y% of what, and increase or decrease by a %.', 'M19 5L5 19M6.5 6.5h.01M17.5 17.5h.01'),
  'percentage-change': t('percentage-change', 'Percentage increase or decrease from one number to another, and the % needed to get back again.', 'M3 17l6-6 4 4 8-8M15 7h6v6'),
  'ratio-calculator': t('ratio-calculator', 'Simplify ratios (even with decimals), scale them up or down, or share a total out in a ratio.', 'M8 6v.01M8 18v.01M16 6v.01M16 18v.01M12 4v16'),
  'proportion-calculator': t('proportion-calculator', 'Solve a/b = c/d for whichever box you leave empty, with the cross-multiplication shown.', 'M4 8h6M4 16h6M14 8h6M14 16h6M11 12h2'),
  'average-calculator': t('average-calculator', 'Mean, median, mode, range, geometric and harmonic means and standard deviation for any list of numbers.', 'M4 20V10M10 20V4M16 20v-8M3 12h18'),
  'weighted-average': t('weighted-average', 'Average with weights, like grades by credit or marks by percentage, next to the plain average.', 'M6 20h12M12 4v16M5 8l-3 6h6zM19 8l-3 6h6zM5 8h14'),
  'prime-number-checker': t('prime-number-checker', 'Is it prime? Numbers of any size, with prime factors, divisors, nearest primes and a list of primes in a range.', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 8v8'),
  'gcd-and-lcm-calculator': t('gcd-and-lcm-calculator', 'Greatest common divisor and least common multiple of two or more numbers, with Euclid’s steps and a prime-power table.', 'M8 12a4 4 0 1 0 0 .01M16 12a4 4 0 1 0 0 .01'),
  'factorial-calculator': t('factorial-calculator', 'Exact n! up to 50,000 with every digit, digit count and trailing zeros. Double factorials and fractions too.', 'M12 4v11M12 19v.01'),
  'exponent-and-root-calculator': t('exponent-and-root-calculator', 'Powers with every digit for whole numbers, and square, cube or nth roots with perfect powers spotted.', 'M5 19l5-12 5 12M17 4h3l-3 4h3'),
  'logarithm-calculator': t('logarithm-calculator', 'Logarithms in base 10, e, 2 or any base, with ln, log₁₀ and log₂ side by side, and antilogs.', 'M4 20c4-12 10-15 16-16M4 4v16h16'),
  'modulo-calculator': t('modulo-calculator', 'a mod n for numbers of any size, how negatives differ between maths and programming, and fast modular powers.', 'M7 7a3 3 0 1 0 0 .01M17 17a3 3 0 1 0 0 .01M19 5L5 19'),
  'quadratic-equation-solver': t('quadratic-equation-solver', 'Solve ax² + bx + c = 0: real or complex roots, discriminant, factored form, vertex and a graph.', 'M4 4c3 16 13 16 16 0M3 14h18'),
  'fraction-calculator': t('fraction-calculator', 'Add, subtract, multiply and divide fractions and mixed numbers, step by step. Turn decimals, even repeating ones, into fractions.', 'M8 4l-2 6M4 14h16M14 18h4M16 16v4'),
};

export default tools;
