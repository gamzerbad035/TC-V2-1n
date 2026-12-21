import locations from "./nigeria-lgas.json";

export const states = Object.keys(locations);
export const federalCapital = "Federal Capital Territory";
export function isNigeria(country: string) {
  return /^(?:nigeria|ng|nga|federal republic of nigeria)$/i.test(
    country.trim(),
  );
}
export function areasFor(state: string): readonly string[] {
  return Object.prototype.hasOwnProperty.call(locations, state)
    ? locations[state as keyof typeof locations]
    : [];
}
