import type {
  AdhocBillItemInput,
  BillItemType,
  CreateAdhocBillInput,
} from "@repo/types";
import { Plus, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Field, Modal, Select, Textarea, TextField } from "@repo/ui";
import { useBillActions } from "../../hooks/use-bills";
import {
  useHouseBillingContracts,
  useHouseServices,
} from "../../hooks/use-meter-readings";
import {
  BILL_ITEM_TYPE_LABEL,
  BILL_ITEM_TYPE_HINT,
} from "../../lib/billing";
import { isMoneyInputValid } from "../../lib/money";

const ITEM_TYPES: readonly BillItemType[] = [
  "other",
  "service",
  "discount",
  "penalty",
  "prorate",
];

interface ItemDraft {
  key: string;
  itemType: BillItemType;
  serviceId: number | null;
  description: string;
  quantity: string;
  unit: string;
  unitPrice: string;
}

const emptyItem = (key: string): ItemDraft => ({
  key,
  itemType: "other",
  serviceId: null,
  description: "",
  quantity: "1",
  unit: "",
  unitPrice: "",
});

const QUANTITY_PATTERN = /^\d{1,10}(\.\d{1,2})?$/;

const ADHOC_CONTRACT_STATUSES = new Set([
  "active",
  "finished",
  "liquidated",
  "terminated",
]);

const quantityValid = (value: string): boolean => {
  const trimmed = value.trim();
  return QUANTITY_PATTERN.test(trimmed) && Number(trimmed) > 0;
};

export interface AdhocBillDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number;
  defaultMonth: number;
  defaultYear: number;
}

export function AdhocBillDialog({
  open,
  onOpenChange,
  houseId,
  defaultMonth,
  defaultYear,
}: AdhocBillDialogProps) {
  const counter = useRef(0);
  const nextKey = () => {
    counter.current += 1;
    return `item-${counter.current}`;
  };

  const [contractId, setContractId] = useState<number | null>(null);
  const [month, setMonth] = useState(defaultMonth);
  const [year, setYear] = useState(defaultYear);
  const [note, setNote] = useState("");
  const [items, setItems] = useState<ItemDraft[]>([]);

  const { createAdhocBill } = useBillActions(houseId);
  const contractsQuery = useHouseBillingContracts(open ? houseId : null);
  const servicesQuery = useHouseServices(open ? houseId : null);

  useEffect(() => {
    if (!open) {
      setContractId(null);
      setItems([]);
      setNote("");
      return;
    }
    setMonth(defaultMonth);
    setYear(defaultYear);
    setItems([emptyItem(nextKey())]);
    setContractId(null);
    // nextKey is stable through the ref; resetting only when reopened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [defaultMonth, defaultYear, open]);

  const activeContracts = useMemo(
    () =>
      (contractsQuery.data?.data ?? []).filter((contract) =>
        ADHOC_CONTRACT_STATUSES.has(contract.status),
      ),
    [contractsQuery.data],
  );

  const services = useMemo(
    () => (servicesQuery.data?.data ?? []).filter((service) => service.isActive),
    [servicesQuery.data],
  );

  const patchItem = (key: string, patch: Partial<ItemDraft>) => {
    setItems((current) =>
      current.map((item) => (item.key === key ? { ...item, ...patch } : item)),
    );
  };

  const addItem = () => {
    setItems((current) => [...current, emptyItem(nextKey())]);
  };

  const removeItem = (key: string) => {
    setItems((current) =>
      current.length <= 1 ? current : current.filter((item) => item.key !== key),
    );
  };

  const itemsValid = items.every(
    (item) =>
      item.description.trim() !== "" &&
      quantityValid(item.quantity) &&
      isMoneyInputValid(item.unitPrice) &&
      (item.itemType !== "service" || item.serviceId !== null),
  );

  const yearValid = Number.isInteger(year) && year >= 2000 && year <= 2100;
  const canSubmit = contractId !== null && itemsValid && yearValid;

  const handleSubmit = () => {
    if (contractId === null || !itemsValid || !yearValid) return;

    const payloadItems: AdhocBillItemInput[] = items.map((item) => ({
      itemType: item.itemType,
      serviceId:
        item.itemType === "service" ? (item.serviceId ?? undefined) : undefined,
      description: item.description.trim(),
      quantity: item.quantity.trim(),
      unit: item.unit.trim() === "" ? null : item.unit.trim(),
      unitPrice: item.unitPrice.trim(),
    }));

    const input: CreateAdhocBillInput = {
      items: payloadItems,
      month,
      year,
      issue: false,
      ...(note.trim() === "" ? {} : { note: note.trim() }),
    };

    createAdhocBill.mutate(
      { contractId, input },
      {
        onSuccess: () => {
          onOpenChange(false);
        },
      },
    );
  };

  const inputClass =
    "h-9 w-full rounded-lg border border-input bg-card px-2.5 text-sm text-foreground outline-none transition-colors placeholder:text-muted-foreground/70 focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-60";

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Tạo hóa đơn phát sinh"
      description="Tạo hóa đơn riêng cho một hợp đồng, ví dụ phí sửa chữa, phạt hoặc dịch vụ phát sinh."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Hủy
          </Button>
          <Button
            loading={createAdhocBill.isPending}
            disabled={!canSubmit}
            onClick={handleSubmit}
          >
            Tạo hóa đơn nháp
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Hợp đồng" required>
          <Select
            value={contractId ?? ""}
            onChange={(event) =>
              setContractId(
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
          >
            <option value="">Chọn hợp đồng</option>
            {activeContracts.map((contract) => (
              <option key={contract.id} value={contract.id}>
                Phòng {contract.room.roomNumber} · {contract.tenant.fullName} ·{" "}
                {contract.contractCode}
              </option>
            ))}
          </Select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Tháng">
            <Select
              value={month}
              onChange={(event) => setMonth(Number(event.target.value))}
            >
              {Array.from({ length: 12 }, (_, index) => index + 1).map((value) => (
                <option key={value} value={value}>
                  Tháng {value}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Năm"
            error={
              yearValid ? undefined : "Năm phải nằm trong khoảng 2000 - 2100."
            }
          >
            <TextField
              type="number"
              inputMode="numeric"
              min={2000}
              max={2100}
              value={Number.isFinite(year) ? year : ""}
              onChange={(event) => setYear(Number(event.target.value))}
            />
          </Field>
        </div>

        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-foreground">Khoản mục</p>
            <Button
              size="sm"
              variant="outline"
              leftIcon={<Plus className="size-3.5" strokeWidth={2} aria-hidden />}
              onClick={addItem}
            >
              Thêm dòng
            </Button>
          </div>

          {items.map((item, index) => (
            <div
              key={item.key}
              className="space-y-2 rounded-xl border border-border bg-muted/20 p-3"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-muted-foreground">
                  Dòng {index + 1}
                </p>
                <button
                  type="button"
                  aria-label="Xóa dòng"
                  disabled={items.length <= 1}
                  onClick={() => removeItem(item.key)}
                  className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" strokeWidth={1.9} aria-hidden />
                </button>
              </div>

              <div className="grid gap-2 sm:grid-cols-[9rem_1fr]">
                <select
                  aria-label={`Loại khoản mục dòng ${index + 1}`}
                  className={inputClass}
                  value={item.itemType}
                  onChange={(event) =>
                    patchItem(item.key, {
                      itemType: event.target.value as BillItemType,
                      ...(event.target.value === "service"
                        ? {}
                        : { serviceId: null }),
                    })
                  }
                >
                  {ITEM_TYPES.map((type) => (
                    <option key={type} value={type}>
                      {BILL_ITEM_TYPE_LABEL[type]}
                    </option>
                  ))}
                </select>
                <input
                  aria-label={`Mô tả dòng ${index + 1}`}
                  className={inputClass}
                  placeholder="Mô tả khoản thu/chi"
                  value={item.description}
                  onChange={(event) =>
                    patchItem(item.key, { description: event.target.value })
                  }
                />
              </div>

              {item.itemType === "service" ? (
                <select
                  aria-label={`Dịch vụ dòng ${index + 1}`}
                  className={inputClass}
                  value={item.serviceId ?? ""}
                  onChange={(event) => {
                    const id =
                      event.target.value === ""
                        ? null
                        : Number(event.target.value);
                    const service = services.find((entry) => entry.id === id);
                    patchItem(item.key, {
                      serviceId: id,
                      ...(service !== undefined
                        ? {
                            description: service.name,
                            unit: service.unit,
                            unitPrice: service.price,
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="">Chọn dịch vụ</option>
                  {services.map((service) => (
                    <option key={service.id} value={service.id}>
                      {service.name}
                    </option>
                  ))}
                </select>
              ) : null}

              <div className="grid grid-cols-3 gap-2">
                <label className="block">
                  <span className="mb-1 block text-[11px] text-muted-foreground">
                    Số lượng
                  </span>
                  <input
                    aria-label={`Số lượng dòng ${index + 1}`}
                    inputMode="decimal"
                    className={inputClass}
                    value={item.quantity}
                    onChange={(event) =>
                      patchItem(item.key, { quantity: event.target.value })
                    }
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-muted-foreground">
                    Đơn vị
                  </span>
                  <input
                    aria-label={`Đơn vị dòng ${index + 1}`}
                    className={inputClass}
                    placeholder="lần, cái..."
                    value={item.unit}
                    onChange={(event) =>
                      patchItem(item.key, { unit: event.target.value })
                    }
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[11px] text-muted-foreground">
                    Đơn giá
                  </span>
                  <input
                    aria-label={`Đơn giá dòng ${index + 1}`}
                    inputMode="decimal"
                    className={inputClass}
                    placeholder="0"
                    value={item.unitPrice}
                    onChange={(event) =>
                      patchItem(item.key, { unitPrice: event.target.value })
                    }
                  />
                </label>
              </div>

              {BILL_ITEM_TYPE_HINT[item.itemType] !== undefined ? (
                <p className="text-[11px] text-muted-foreground">
                  {BILL_ITEM_TYPE_HINT[item.itemType]}
                </p>
              ) : null}
            </div>
          ))}

          {!itemsValid ? (
            <p className="text-xs text-destructive">
              Mỗi dòng cần mô tả, số lượng hợp lệ và đơn giá lớn hơn 0.
            </p>
          ) : null}
        </section>

        <Field label="Ghi chú" optional>
          <Textarea
            value={note}
            rows={2}
            maxLength={500}
            placeholder="Thông tin thêm cho người thuê (không bắt buộc)"
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </div>
    </Modal>
  );
}
