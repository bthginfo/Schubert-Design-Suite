/** Parts of one room repeat its name: „Bad · 4200 × 3200 mm · Wand 1“. In a list the last piece is enough, as long as it stays unique. */
export function briefName(label: string, all: readonly string[]): string {
  const end = (value: string) => value.split(' · ').at(-1)!;
  return all.filter(item => end(item) === end(label)).length > 1 ? label : end(label);
}
