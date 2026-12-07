import { initStackedSheets, type StackedSheetsSettings } from "./stacked-sheets";

/** Homepage card stack. Case studies use `case-study-sheets.ts`. */
export const HOME_SHEETS: StackedSheetsSettings = {
  selector: "[data-home-sheet]",
  topVar: "--home-sheet-top",
  opacityVar: "--home-sheet-opacity",
  fadeTo: 0.01,
  fadeCurve: "smooth",
  topOffset: 0,
  holdDistance: "20vh",
  minHoldTime: 100,
  /* Stack only above the mobile layout. ≤600px scrolls as normal sections. */
  minWidth: 601,
};

export function initHomeSheets() {
  const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;
  // A real phone keeps normal scroll in landscape too, where the viewport
  // can be wider than the 600px mobile layout.
  initStackedSheets(
    touch
      ? { ...HOME_SHEETS, minHoldTime: 0, minWidth: 100000 }
      : HOME_SHEETS,
  );
}
