// "fresh tomato and corn salad" -> "Fresh Tomato And Corn Salad".
// Only the first letter of each word changes, so "BBQ ribs" stays "BBQ Ribs".
// (In templates the same look comes from Bootstrap's .text-capitalize class.)
export function titleCase(text: string): string {
  return text.replace(/(^|\s)(\S)/g, (_match, space: string, letter: string) => space + letter.toUpperCase());
}

// 45 -> "45 min", 90 -> "1 h 30 min", 120 -> "2 h"
export function formatMinutes(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
