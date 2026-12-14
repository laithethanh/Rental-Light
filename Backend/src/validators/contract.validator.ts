import { z } from 'zod';
import {
  ASSET_CONDITION_STATUSES,
  CONTRACT_STATUSES,
  GENDERS,
  HANDOVER_TYPES,
  RESIDENCE_STATUSES,
} from '../models';
import { MONEY_REGEX } from '../utils/money';

const positiveId = z.coerce.number().int().positive();

const money = z
  .string()
  .trim()
  .regex(MONEY_REGEX, 'Số tiền phải là số không âm, tối đa 2 chữ số thập phân.');

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const optionalDate = z.string().date().nullable().optional();

const occupantFields = {
  userId: positiveId.nullable().optional(),
  fullName: z.string().trim().min(1).max(255),
  phone: z.string().trim().min(9).max(20).nullable().optional(),
  idCardNumber: z.string().trim().min(6).max(20).nullable().optional(),
  dateOfBirth: optionalDate,
  gender: z.enum(GENDERS).nullable().optional(),
  hometown: optionalText(255),
  permanentAddress: optionalText(255),
  idCardFrontMediaId: positiveId.nullable().optional(),
  idCardBackMediaId: positiveId.nullable().optional(),
  moveInDate: optionalDate,
  residenceStatus: z.enum(RESIDENCE_STATUSES).optional(),
  residenceRegisteredAt: optionalDate,
};

const occupantInputSchema = z.object(occupantFields);

export const houseContractParamSchema = z.object({ houseId: positiveId });
export const contractIdParamSchema = z.object({ contractId: positiveId });
export const occupantParamSchema = z.object({
  contractId: positiveId,
  occupantId: positiveId,
});
export const handoverIdParamSchema = z.object({ handoverId: positiveId });

export const listContractsQuerySchema = z.object({
  status: z.enum(CONTRACT_STATUSES).optional(),
  houseId: positiveId.optional(),
  as: z.enum(['tenant', 'landlord']).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createContractSchema = z.object({
  roomId: positiveId,
  tenantPhone: z.string().trim().min(9).max(20),
  startDate: z.string().date(),
  endDate: z.string().date().nullable().optional(),
  monthlyRent: money.optional(),
  depositAmount: money.optional(),
  paymentCycle: z.coerce.number().int().min(1).max(12).optional(),
  paymentDueDay: z.coerce.number().int().min(1).max(28).optional(),
  noticeDays: z.coerce.number().int().min(0).max(365).optional(),
  note: optionalText(2000),
  depositId: positiveId.nullable().optional(),
  renewedFromContractId: positiveId.nullable().optional(),
  occupants: z.array(occupantInputSchema).max(50).optional(),
});

export const updateContractSchema = z.object({
  tenantPhone: z.string().trim().min(9).max(20).optional(),
  startDate: z.string().date().optional(),
  endDate: z.string().date().nullable().optional(),
  monthlyRent: money.optional(),
  depositAmount: money.optional(),
  paymentCycle: z.coerce.number().int().min(1).max(12).optional(),
  paymentDueDay: z.coerce.number().int().min(1).max(28).optional(),
  noticeDays: z.coerce.number().int().min(0).max(365).optional(),
  note: optionalText(2000),
  depositId: positiveId.nullable().optional(),
});

export const sendForSignatureSchema = z.object({}).default({});

export const uploadSignedContractSchema = z.object({
  contractPdfMediaId: positiveId,
});

export const activateContractSchema = z.object({}).default({});

export const cancelContractSchema = z
  .object({
    terminationReason: z.string().trim().max(500).optional(),
  })
  .default({});

export const finishContractSchema = z.object({}).default({});

export const terminateContractSchema = z
  .object({
    terminationReason: z.string().trim().max(500).optional(),
  })
  .default({});

export const liquidateContractSchema = z
  .object({
    note: z.string().trim().max(2000).optional(),
  })
  .default({});

export const extendContractSchema = z
  .object({
    endDate: z.string().date(),
    newRent: money.optional(),
    effectiveFrom: z.string().date().optional(),
    reason: optionalText(255),
  })
  .superRefine((value, ctx) => {
    if (value.newRent !== undefined && value.effectiveFrom === undefined) {
      ctx.addIssue({
        code: 'custom',
        path: ['effectiveFrom'],
        message: 'Cần ngày áp dụng giá thuê mới.',
      });
    }
  });

export const addOccupantSchema = occupantInputSchema.extend({
  isRepresentative: z.boolean().optional(),
});

export const updateOccupantSchema = z.object({
  fullName: z.string().trim().min(1).max(255).optional(),
  phone: z.string().trim().min(9).max(20).nullable().optional(),
  idCardNumber: z.string().trim().min(6).max(20).nullable().optional(),
  dateOfBirth: optionalDate,
  gender: z.enum(GENDERS).nullable().optional(),
  hometown: optionalText(255),
  permanentAddress: optionalText(255),
  idCardFrontMediaId: positiveId.nullable().optional(),
  idCardBackMediaId: positiveId.nullable().optional(),
  moveInDate: optionalDate,
  isRepresentative: z.boolean().optional(),
});

export const moveOutOccupantSchema = z.object({
  moveOutDate: z.string().date(),
  newRepresentativeOccupantId: positiveId.optional(),
});

export const updateOccupantResidenceSchema = z.object({
  residenceStatus: z.enum(RESIDENCE_STATUSES),
  residenceRegisteredAt: optionalDate,
});

export const createRentChangeSchema = z.object({
  newRent: money,
  effectiveFrom: z.string().date(),
  reason: optionalText(255),
});

export const createHandoverSchema = z
  .object({
    type: z.enum(HANDOVER_TYPES),
    handoverAt: z.coerce.date().optional(),
    note: optionalText(2000),
    items: z
      .array(
        z.object({
          roomAssetId: positiveId.nullable().optional(),
          itemName: z.string().trim().min(1).max(100).optional(),
          conditionStatus: z.enum(ASSET_CONDITION_STATUSES).optional(),
          note: optionalText(255),
          photoMediaId: positiveId.nullable().optional(),
        }),
      )
      .max(200)
      .optional(),
  })
  .superRefine((value, ctx) => {
    value.items?.forEach((item, index) => {
      if (item.roomAssetId === undefined && item.itemName === undefined) {
        ctx.addIssue({
          code: 'custom',
          path: ['items', index, 'itemName'],
          message: 'Cần chọn tài sản hoặc nhập tên hạng mục.',
        });
      }
    });
  });

export type CreateContractInput = z.infer<typeof createContractSchema>;
export type UpdateContractInput = z.infer<typeof updateContractSchema>;
export type ExtendContractInput = z.infer<typeof extendContractSchema>;
export type AddOccupantInput = z.infer<typeof addOccupantSchema>;
export type UpdateOccupantInput = z.infer<typeof updateOccupantSchema>;
export type MoveOutOccupantInput = z.infer<typeof moveOutOccupantSchema>;
export type UpdateOccupantResidenceInput = z.infer<
  typeof updateOccupantResidenceSchema
>;
export type CreateRentChangeInput = z.infer<typeof createRentChangeSchema>;
export type CreateHandoverInput = z.infer<typeof createHandoverSchema>;
export type ListContractsQuery = z.infer<typeof listContractsQuerySchema>;
