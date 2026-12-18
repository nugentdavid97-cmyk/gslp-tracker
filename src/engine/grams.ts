/** Engine arithmetic is done in integer grams to avoid floating-point drift. */
export const toG = (kg: number): number => Math.round(kg * 1000);
export const toKg = (g: number): number => g / 1000;
