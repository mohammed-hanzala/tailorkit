/** For example, "1 line" or "3 lines". */
export const countLabel = (count: number, noun: string) => `${count} ${noun}${count === 1 ? "" : "s"}`;
