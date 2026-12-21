import type { MeterReading, ReadingType } from "@repo/types";
import { computeUsage, isMeterInputValid } from "../../lib/billing";
import { compareMoney } from "../../lib/money";

export interface ReadingDraft {
  roomId: number;
  roomNumber: string;
  saved: MeterReading | null;
  oldValue: string;
  oldValueLocked: boolean;
  newValue: string;
  readingType: ReadingType;
  isMeterReset: boolean;
  imageMediaId: number | null;
  error: string | null;
}

export type ReadingDraftPatch = Partial<
  Pick<
    ReadingDraft,
    "oldValue" | "newValue" | "readingType" | "isMeterReset" | "imageMediaId"
  >
>;

export type ReadingDraftStatus = "saved" | "untouched" | "changed" | "error";

export const readingDraftUsage = (draft: ReadingDraft): string | null =>
  computeUsage(draft.oldValue, draft.newValue, draft.isMeterReset);

export const isReadingDraftDirty = (draft: ReadingDraft): boolean => {
  if (draft.saved === null) {
    return draft.newValue.trim() !== "" || draft.imageMediaId !== null;
  }

  return (
    compareMoney(draft.oldValue, draft.saved.oldValue) !== 0 ||
    compareMoney(draft.newValue, draft.saved.newValue) !== 0 ||
    draft.readingType !== draft.saved.readingType ||
    draft.isMeterReset !== draft.saved.isMeterReset ||
    draft.imageMediaId !== draft.saved.imageProofMediaId
  );
};

export const validateReadingDraft = (draft: ReadingDraft): string | null => {
  if (draft.newValue.trim() === "") return "Chưa nhập chỉ số mới.";

  const oldValue = draft.oldValue.trim() === "" ? "0" : draft.oldValue;

  if (!isMeterInputValid(oldValue)) {
    return "Chỉ số cũ không hợp lệ.";
  }

  if (!isMeterInputValid(draft.newValue)) {
    return "Chỉ số mới không hợp lệ.";
  }

  if (!draft.isMeterReset && compareMoney(draft.newValue, oldValue) < 0) {
    return "Chỉ số mới phải lớn hơn hoặc bằng chỉ số cũ.";
  }

  return null;
};

export const readingDraftLiveError = (draft: ReadingDraft): string | null => {
  if (!isReadingDraftDirty(draft)) return null;
  if (draft.newValue.trim() === "") return null;

  const oldValue = draft.oldValue.trim() === "" ? "0" : draft.oldValue.trim();

  if (!isMeterInputValid(oldValue) || !isMeterInputValid(draft.newValue)) {
    return null;
  }

  if (!draft.isMeterReset && compareMoney(draft.newValue, oldValue) < 0) {
    return "Chỉ số mới phải lớn hơn hoặc bằng chỉ số cũ.";
  }

  return null;
};

export const readingDraftStatus = (draft: ReadingDraft): ReadingDraftStatus => {
  if (draft.error !== null) return "error";
  if (isReadingDraftDirty(draft)) return "changed";
  if (draft.saved !== null) return "saved";
  return "untouched";
};
