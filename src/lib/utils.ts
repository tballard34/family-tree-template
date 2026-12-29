import { clsx, type ClassValue } from "clsx";

export const cn = (...classes: ClassValue[]) => clsx(classes);

/** The `phone:` layout from index.css, where panels cover the bottom of the screen instead of the side. */
export const isPhone = () => matchMedia("(width < 48rem) and (height >= 500px), (width < 30rem)").matches;
/** The middle of what an open panel leaves showing. */
export const clearOfPanel = (w: number, h: number): [number, number] =>
  isPhone() ? [w / 2, (56 + h * 0.28) / 2] : [(w - Math.min(440, w * 0.6) - 10) / 2, h / 2];
