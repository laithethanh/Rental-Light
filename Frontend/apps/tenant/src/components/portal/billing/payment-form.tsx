"use client";

import Decimal from "decimal.js";
import { AlertTriangle, Loader2, Send } from "lucide-react";
import { useState } from "react";
import type {
  BankTransferInstruction,
  Payment,
  PaymentMethod,
} from "@repo/types";
import { getActionErrorMessage } from "@/lib/errors";
import { Alert } from "@/components/feedback/alert";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { BankTransferInfo } from "@/components/portal/lease/bank-transfer-info";
import { ProofUploadField } from "@/components/portal/lease/proof-upload-field";
import { uploadApi } from "@/lib/api-domains";
import { formatMoney } from "@/lib/format";
import { METHOD_LABEL } from "./labels";
import {
  amountInputToAmount,
  amountInWords,
  formatAmountInput,
  initialAmountInput,
  isValidAmountInput,
  remainingOf,
  sanitizeAmountInput,
} from "./money";
import { useCreatePayment } from "./mutations";

const ALL_METHODS: PaymentMethod[] = ["bank_transfer"];

export const createIdempotencyKey = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
};

export interface PaymentAllocationInput {
  billId: number;
  amount: string;
}

interface PaymentFormProps {
  amountDue: string;
  transferContent: string;
  billId?: number;
  depositId?: number;
  allocations?: PaymentAllocationInput[];
  allowDirect: boolean;
  methods?: PaymentMethod[];
  instruction?: BankTransferInstruction | null;
  lockAmount?: boolean;
  idPrefix: string;
  onSubmitted: (payment: Payment) => void;
}

export function PaymentForm({
  amountDue,
  transferContent,
  billId,
  depositId,
  allocations,
  allowDirect,
  methods = ALL_METHODS,
  instruction,
  lockAmount = false,
  idPrefix,
  onSubmitted,
}: PaymentFormProps) {
  const createPayment = useCreatePayment();
  const remaining = remainingOf(amountDue, "0");
  const availableMethods = methods.length > 0 ? methods : ALL_METHODS;
  const [methodSelection, setMethodSelection] =
    useState<PaymentMethod | null>(null);
  const method: PaymentMethod =
    methodSelection !== null && availableMethods.includes(methodSelection)
      ? methodSelection
      : availableMethods[0];
  const [rawAmount, setRawAmount] = useState(() => initialAmountInput(remaining));
  const [content, setContent] = useState(transferContent);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey] = useState(createIdempotencyKey);
  const amountValid = lockAmount || isValidAmountInput(rawAmount);
  const effectiveAmount = lockAmount
    ? remaining.toFixed(2)
    : isValidAmountInput(rawAmount)
      ? amountInputToAmount(rawAmount)
      : "";
  const remainingAfter =
    effectiveAmount === ""
      ? remaining
      : new Decimal(amountDue).minus(effectiveAmount);

  const handleSubmit = async () => {
    let amount: string;

    if (lockAmount) {
      amount = remaining.toFixed(2);
    } else {
      if (!isValidAmountInput(rawAmount)) {
        setError("Vui lòng nhập số tiền hợp lệ.");
        return;
      }

      amount = amountInputToAmount(rawAmount);

      if (new Decimal(amount).greaterThan(remaining)) {
        setError("Số tiền vượt quá số còn nợ của hóa đơn.");
        return;
      }
    }

    if (new Decimal(amount).lessThanOrEqualTo(0)) {
      setError("Số tiền thanh toán phải lớn hơn 0.");
      return;
    }

    if (file === null) {
      setError("Vui lòng tải ảnh chứng từ chuyển khoản.");
      return;
    }

    setError(undefined);
    setSubmitting(true);

    try {
      const uploaded = await uploadApi.upload("payment_proof", file);

      const payment = await createPayment.mutateAsync({
        idempotencyKey,
        input: {
          ...(billId !== undefined ? { billId } : {}),
          ...(depositId !== undefined ? { depositId } : {}),
          ...(allocations !== undefined ? { allocations } : {}),
          method,
          amount,
          proofImageMediaId: uploaded.mediaId,
          transferContent: content.trim() === "" ? undefined : content.trim(),
        },
      });

      onSubmitted(payment);
    } catch (submitError) {
      setError(
        getActionErrorMessage(
          submitError,
          "Không thể gửi xác nhận thanh toán",
          "hóa đơn hoặc giao dịch",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (!allowDirect) {
    return (
      <Alert variant="warning" title="Chủ trọ chưa bật thanh toán trực tuyến">
        Nhà trọ này hiện chưa cấu hình hình thức thanh toán trực tuyến. Vui lòng
        liên hệ chủ trọ để được hướng dẫn đóng tiền.
      </Alert>
    );
  }

  return (
    <div className="space-y-4">
      {instruction !== undefined && instruction !== null && (
        <>
          {!lockAmount && effectiveAmount !== "" && (
            <div className="rounded-xl border border-primary/30 bg-secondary/60 px-3.5 py-2.5 text-sm text-foreground">
              Bạn đang báo trả{" "}
              <span className="font-bold">{formatMoney(effectiveAmount)}</span>
              {remainingAfter.greaterThan(0) && (
                <>
                  {" "}
                  / còn nợ{" "}
                  <span className="font-bold">
                    {formatMoney(remainingAfter.toFixed(2))}
                  </span>
                </>
              )}
            </div>
          )}
          <BankTransferInfo
            instruction={instruction}
            amountOverride={amountValid && !lockAmount ? effectiveAmount : undefined}
            transferContentOverride={
              content.trim() === "" ? undefined : content.trim()
            }
          />
        </>
      )}

      <div className="rounded-xl border border-border bg-surface-sunken px-3.5 py-3">
        <p className="text-xs font-medium text-muted-foreground">
          {lockAmount ? "Số tiền thanh toán" : "Số tiền còn nợ"}
        </p>
        <p className="text-xl font-extrabold tracking-tight text-foreground">
          {formatMoney(amountDue)}
        </p>
      </div>

      {!lockAmount && (
        <div>
          <label
            htmlFor={`${idPrefix}-amount`}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Số tiền thanh toán <span className="text-destructive">*</span>
          </label>
          <div className="relative">
            <input
              id={`${idPrefix}-amount`}
              inputMode="numeric"
              autoComplete="off"
              value={formatAmountInput(rawAmount)}
              onChange={(event) => {
                setRawAmount(sanitizeAmountInput(event.target.value));
                setError(undefined);
              }}
              disabled={submitting}
              aria-invalid={!isValidAmountInput(rawAmount)}
              className="h-11 w-full rounded-lg border border-border bg-surface-raised px-3 pr-9 text-right text-base font-semibold tabular-nums text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
              ₫
            </span>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Có thể đóng một phần, tối đa bằng số còn nợ.
          </p>
          {amountValid && (
            <p className="mt-1 text-xs font-medium text-foreground">
              Bằng chữ: {amountInWords(rawAmount)}
            </p>
          )}
        </div>
      )}

      {availableMethods.length > 1 && (
        <div>
          <label
            htmlFor={`${idPrefix}-method`}
            className="mb-1.5 block text-sm font-medium text-foreground"
          >
            Phương thức
          </label>
          <Select
            id={`${idPrefix}-method`}
            value={method}
            onValueChange={(value) =>
              setMethodSelection(value as PaymentMethod)
            }
            disabled={submitting}
            options={availableMethods.map((option) => ({
              value: option,
              label: METHOD_LABEL[option] ?? option,
            }))}
          />
        </div>
      )}

      <div>
        <label
          htmlFor={`${idPrefix}-content`}
          className="mb-1.5 block text-sm font-medium text-foreground"
        >
          Nội dung chuyển khoản
        </label>
        <input
          id={`${idPrefix}-content`}
          value={content}
          onChange={(event) => setContent(event.target.value)}
          disabled={submitting}
          maxLength={120}
          className="h-10 w-full rounded-lg border border-border bg-surface-raised px-3 text-sm text-foreground focus-visible:border-ring focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        />
      </div>

      <ProofUploadField
        id={`${idPrefix}-proof`}
        file={file}
        onChange={(nextFile) => {
          setFile(nextFile);
          if (nextFile !== null) {
            setError(undefined);
          }
        }}
        disabled={submitting}
      />

      {error !== undefined && (
        <Alert variant="destructive" title="Chưa thể gửi xác nhận">
          {error}
        </Alert>
      )}

      <div className="flex items-center gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
        <AlertTriangle
          className="size-4 shrink-0 text-status-yellow-fg"
          aria-hidden
        />
        Chỉ gửi sau khi bạn đã chuyển khoản đúng số tiền và nội dung.
      </div>

      {file === null && (
        <p className="text-xs text-muted-foreground">
          Bạn cần đính kèm ảnh chứng từ chuyển khoản để gửi xác nhận.
        </p>
      )}

      <Button
        className="h-11 w-full"
        disabled={submitting || file === null}
        onClick={() => {
          void handleSubmit();
        }}
      >
        {submitting ? (
          <Loader2 className="size-4 animate-spin" aria-hidden />
        ) : (
          <Send className="size-4" aria-hidden />
        )}
        {submitting ? "Đang gửi…" : "Tôi đã chuyển khoản"}
      </Button>
    </div>
  );
}
