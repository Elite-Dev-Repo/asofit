export const VIEWS = ["front", "left", "back", "right"] as const;
export type View = (typeof VIEWS)[number];
