import { extractValidationIssues } from "@repo/api-client";
import { Button, TextField, toast } from "@repo/ui";
import Decimal from "decimal.js";
import { useState, type FormEvent } from "react";
import {
  getLandlordKycErrorCode,
  getLandlordMutationErrorMessage,
  shouldRefetchLandlordApplicationOnError,
  useUpdateLandlordCommissionMutation,
} from "../../lib/landlord-kyc-mutations";

export interface LandlordCommissionFormProps {
  userId: number;
  commissionPercent: string | null;
}

const parseCommissionPercent = (
  raw: string,
): { value: string | null; error?: string } => {
  const trimmed = raw.trim();

  if (trimmed === "") {
    return { value: null };
  }

  let decimal: Decimal;

  try {
    decimal = new Decimal(trimmed);
  } catch {
    return {
      value: null,
      error: "Tỷ lệ hoa hồng phải là số từ 0 đến 100.",
    };
  }

  if (!decimal.isFinite()) {
    return {
      value: null,
      error: "Tỷ lệ hoa hồng phải là số từ 0 đến 100.",
    };
  }

  if (decimal.lessThan(0) || decimal.greaterThan(100)) {
    return {
      value: null,
      error: "Tỷ lệ hoa hồng phải từ 0 đến 100.",
    };
  }

  if (decimal.decimalPlaces() > 2) {
    return {
      value: null,
      error: "Tỷ lệ hoa hồng tối đa 2 chữ số thập phân.",
    };
  }

  return { value: decimal.toFixed(2) };
};

export function LandlordCommissionForm({
  userId,
  commissionPercent,
}: LandlordCommissionFormProps) {
  const mutation = useUpdateLandlordCommissionMutation();
  const [value, setValue] = useState(commissionPercent ?? "");
  const [error, setError] = useState<string | undefined>(undefined);

  const canSubmit =
    !mutation.isPending && value.trim() !== (commissionPercent ?? "");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmit) return;

    const parsed = parseCommissionPercent(value);

    if (parsed.error !== undefined) {
      setError(parsed.error);
      return;
    }

    setError(undefined);

    try {
      await mutation.mutateAsync({
        userId,
        commissionPercent: parsed.value,
      });

      setValue(parsed.value ?? "");
      setError(undefined);

      toast.success(
        parsed.value === null
          ? "Đã bỏ đặt hoa hồng chủ trọ."
          : `Đã cập nhật hoa hồng thành ${parsed.value}%.`,
      );
    } catch (errorValue) {
      const issues = extractValidationIssues(errorValue);
      const commissionIssue = issues.find(
        (issue) => issue.path === "commissionPercent",
      );

      if (commissionIssue !== undefined) {
        setError(commissionIssue.message);
        return;
      }

      const code = getLandlordKycErrorCode(errorValue);

      if (code === "COMMISSION_OUT_OF_RANGE") {
        setError(getLandlordMutationErrorMessage(errorValue, "commission"));
        return;
      }

      toast.error(getLandlordMutationErrorMessage(errorValue, "commission"));

      if (shouldRefetchLandlordApplicationOnError(errorValue)) {
        setError(undefined);
      }
    }
  };

  return (
    <form
      onSubmit={(event) => void handleSubmit(event)}
      className="flex flex-wrap items-start gap-3"
      noValidate
    >
      <div className="w-full sm:w-48">
        <TextField
          label="Hoa hồng"
          type="number"
          inputMode="decimal"
          min={0}
          max={100}
          step={0.01}
          value={value}
          error={error}
          hint="Từ 0 đến 100%. Để trống để bỏ đặt hoa hồng."
          placeholder="Chưa đặt"
          rightSlot={
            <span className="pr-2 text-xs text-muted-foreground">%</span>
          }
          onChange={(event) => {
            setValue(event.target.value);
            if (error !== undefined) setError(undefined);
          }}
        />
      </div>
      <Button
        type="submit"
        variant="outline"
        size="md"
        loading={mutation.isPending}
        disabled={!canSubmit}
        className="mt-6"
      >
        Cập nhật
      </Button>
    </form>
  );
}
