/** Heights of the inbox header. The list is padded by the same numbers. */
export const BAR = 52;
export const TITLE = 52;
export const RIBBON = 56;
export const headerHeight = (top: number) => top + BAR + TITLE + RIBBON;
/** Past this offset the reader counts as "scrolled down". */
export const SCROLLED = 80;
