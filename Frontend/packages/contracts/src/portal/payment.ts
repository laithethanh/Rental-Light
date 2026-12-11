import { z } from "zod";

// Mirror of Backend/src/validators/payment.validator.ts — update both together.

const positiveId = z.coerce.number().int().positive();

const money = z
  .string()
  .trim()
  .regex(
    /^\d+(\.\d{1,2})?$/,
    "Số tiền phải là số dương, tối đa 2 chữ số thập phân.",
  )
  .refine((value) => !/^0+(\.0{1,2})?$/.test(value), "Số tiền phải lớn hơn 0.");

const allocationSchema = z.object({
  billId: positiveId,
  amount: money,
});

export const createPaymentSchema = z
  .object({
    depositId: positiveId.optional(),
    billId: positiveId.optional(),
    allocations: z.array(allocationSchema).min(1).max(50).optional(),
    collectionMode: z.enum(["platform", "direct"]),
    method: z.enum([
      "cash",
      "bank_transfer",
      "momo",
      "zalopay",
      "vnpay",
      "deposit_offset",
    ]),
    amount: money,
    proofImageMediaId: positiveId.optional(),
    transferContent: z.string().trim().max(255).optional(),
  })
  .superRefine((value, ctx) => {
    const targets = [
      value.depositId !== undefined,
      value.billId !== undefined,
      value.allocations !== undefined,
    ].filter(Boolean);

    if (targets.length !== 1) {
      ctx.addIssue({
        code: "custom",
        path: ["depositId"],
        message: "Giao dịch chỉ được thanh toán cho một đối tượng.",
      });
      return;
    }

    if (value.allocations === undefined) {
      return;
    }

    const seen = new Set<number>();

    value.allocations.forEach((allocation, index) => {
      if (seen.has(allocation.billId)) {
        ctx.addIssue({
          code: "custom",
          path: ["allocations", index, "billId"],
          message: "Hóa đơn đã được phân bổ trong giao dịch này.",
        });
        return;
      }

      seen.add(allocation.billId);
    });

    const total = value.allocations.reduce(
      (sum, allocation) => sum + Number(allocation.amount),
      0,
    );

    if (Math.round(total * 100) !== Math.round(Number(value.amount) * 100)) {
      ctx.addIssue({
        code: "custom",
        path: ["allocations"],
        message: "Tổng phân bổ phải bằng số tiền thanh toán.",
      });
    }
  });

export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
