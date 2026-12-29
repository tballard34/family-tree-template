import { selection } from "d3-selection";

export function interrupt() {}
export const interpolateZoom = () => () => [0, 0, 1];
(selection.prototype as unknown as { interrupt: () => unknown }).interrupt = function () {
  return this;
};
