// src/components/transfer-list/constants.ts

export const TRANSFER_LIST_DEFAULTS = {
  SOURCE_LABEL: "Available",
  TARGET_LABEL: "Selected",
  MOVE_TO_TARGET_LABEL: "Move to selected",
  MOVE_TO_SOURCE_LABEL: "Move to available",
  ARIA_LABEL: "Transfer list",
  EMPTY_TEXT: "No items",
  COMPONENT_NAME: "transfer-list",
  HEIGHT: 240,
} as const;

export const TRANSFER_LIST_EVENTS = {
  CHANGE: "change",
} as const;
