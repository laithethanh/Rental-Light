import type { UploadResult } from "@repo/api-client";
import type { ContractOccupant, Gender, ResidenceStatus } from "@repo/types";
import { Button, Modal, TextField, toast } from "@repo/ui";
import { Select } from "../ui/select";
import { useEffect, useState } from "react";
import { getActionErrorMessage } from "../../lib/errors";
import { useContractActions } from "../../hooks/use-contracts";
import { FileUploadField } from "../ui/file-upload-field";
import { MediaThumb } from "./media-thumb";

interface OccupantFormState {
  fullName: string;
  phone: string;
  idCardNumber: string;
  dateOfBirth: string;
  gender: Gender | "";
  hometown: string;
  permanentAddress: string;
  moveInDate: string;
  residenceStatus: ResidenceStatus;
  residenceRegisteredAt: string;
}

const emptyState = (moveInDate: string): OccupantFormState => ({
  fullName: "",
  phone: "",
  idCardNumber: "",
  dateOfBirth: "",
  gender: "",
  hometown: "",
  permanentAddress: "",
  moveInDate,
  residenceStatus: "not_registered",
  residenceRegisteredAt: "",
});

const fromOccupant = (occupant: ContractOccupant): OccupantFormState => ({
  fullName: occupant.fullName,
  phone: occupant.phone ?? "",
  idCardNumber: occupant.idCardNumber ?? "",
  dateOfBirth: occupant.dateOfBirth?.slice(0, 10) ?? "",
  gender: (occupant.gender as Gender | null) ?? "",
  hometown: occupant.hometown ?? "",
  permanentAddress: occupant.permanentAddress ?? "",
  moveInDate: occupant.moveInDate?.slice(0, 10) ?? "",
  residenceStatus: occupant.residenceStatus as ResidenceStatus,
  residenceRegisteredAt: occupant.residenceRegisteredAt?.slice(0, 10) ?? "",
});

export interface OccupantFormModalProps {
  contractId: number;
  houseId: number;
  occupant: ContractOccupant | null;
  defaultMoveInDate?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function OccupantFormModal({
  contractId,
  houseId,
  occupant,
  defaultMoveInDate,
  open,
  onOpenChange,
}: OccupantFormModalProps) {
  const actions = useContractActions(contractId);
  const [form, setForm] = useState<OccupantFormState>(
    emptyState(defaultMoveInDate ?? new Date().toISOString().slice(0, 10)),
  );
  const [front, setFront] = useState<UploadResult[]>([]);
  const [back, setBack] = useState<UploadResult[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!open) return;
    setForm(
      occupant === null
        ? emptyState(defaultMoveInDate ?? new Date().toISOString().slice(0, 10))
        : fromOccupant(occupant),
    );
    setFront([]);
    setBack([]);
    setErrors({});
  }, [open, occupant, defaultMoveInDate]);

  const set = <K extends keyof OccupantFormState>(
    key: K,
    value: OccupantFormState[K],
  ) => setForm((current) => ({ ...current, [key]: value }));

  const isEdit = occupant !== null;
  const busy = actions.addOccupant.isPending || actions.updateOccupant.isPending;

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (form.fullName.trim() === "") nextErrors.fullName = "Nhập họ tên.";
    if (form.phone.trim() !== "" && (form.phone.trim().length < 9 || form.phone.trim().length > 20)) {
      nextErrors.phone = "Số điện thoại 9–20 ký tự.";
    }
    if (
      form.idCardNumber.trim() !== "" &&
      (form.idCardNumber.trim().length < 6 || form.idCardNumber.trim().length > 20)
    ) {
      nextErrors.idCardNumber = "Số CCCD 6–20 ký tự.";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const base = {
      fullName: form.fullName.trim(),
      phone: form.phone.trim() === "" ? null : form.phone.trim(),
      idCardNumber:
        form.idCardNumber.trim() === "" ? null : form.idCardNumber.trim(),
      dateOfBirth: form.dateOfBirth === "" ? null : form.dateOfBirth,
      gender: form.gender === "" ? null : form.gender,
      hometown: form.hometown.trim() === "" ? null : form.hometown.trim(),
      permanentAddress:
        form.permanentAddress.trim() === ""
          ? null
          : form.permanentAddress.trim(),
      moveInDate: form.moveInDate === "" ? null : form.moveInDate,
      idCardFrontMediaId:
        front[0]?.mediaId ?? occupant?.idCardFrontMediaId ?? null,
      idCardBackMediaId: back[0]?.mediaId ?? occupant?.idCardBackMediaId ?? null,
    };

    try {
      if (isEdit) {
        await actions.updateOccupant.mutateAsync({
          contractId,
          houseId,
          occupantId: occupant.id,
          input: base,
        });
      } else {
        await actions.addOccupant.mutateAsync({
          contractId,
          houseId,
          input: {
            ...base,
            residenceStatus: form.residenceStatus,
            residenceRegisteredAt:
              form.residenceRegisteredAt === "" ? null : form.residenceRegisteredAt,
          },
        });
      }
      onOpenChange(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          isEdit ? "Không thể cập nhật người ở" : "Không thể thêm người ở",
          "hợp đồng hoặc danh sách người ở",
        ),
      );
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      size="lg"
      title={isEdit ? "Cập nhật người ở" : "Thêm người ở"}
      description={
        isEdit
          ? "Thông tin định danh phục vụ hợp đồng và đăng ký tạm trú."
          : "Thêm người cùng thuê. Nhập đúng số điện thoại tài khoản đã đăng ký để người ở xem được hợp đồng, hóa đơn và gửi yêu cầu sửa chữa."
      }
      footer={
        <>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={busy}>
            Huỷ
          </Button>
          <Button onClick={() => void submit()} loading={busy}>
            {isEdit ? "Lưu thay đổi" : "Thêm người ở"}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Họ và tên"
            value={form.fullName}
            onChange={(event) => set("fullName", event.target.value)}
            error={errors.fullName}
            required
          />
          <TextField
            label="Số điện thoại (liên kết tài khoản)"
            inputMode="tel"
            value={form.phone}
            onChange={(event) => set("phone", event.target.value)}
            error={errors.phone}
            optional
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Số CCCD"
            inputMode="numeric"
            value={form.idCardNumber}
            onChange={(event) => set("idCardNumber", event.target.value)}
            error={errors.idCardNumber}
            optional
          />
          <TextField
            label="Ngày sinh"
            type="date"
            value={form.dateOfBirth}
            onChange={(event) => set("dateOfBirth", event.target.value)}
            optional
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Select
            label="Giới tính"
            value={form.gender}
            onChange={(event) => set("gender", event.target.value as Gender | "")}
            optional
          >
            <option value="">Không rõ</option>
            <option value="male">Nam</option>
            <option value="female">Nữ</option>
            <option value="other">Khác</option>
          </Select>
          <TextField
            label="Ngày chuyển vào"
            type="date"
            value={form.moveInDate}
            onChange={(event) => set("moveInDate", event.target.value)}
            optional
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Quê quán"
            value={form.hometown}
            onChange={(event) => set("hometown", event.target.value)}
            optional
          />
          <TextField
            label="Địa chỉ thường trú"
            value={form.permanentAddress}
            onChange={(event) => set("permanentAddress", event.target.value)}
            optional
          />
        </div>

        {!isEdit ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Tình trạng tạm trú"
              value={form.residenceStatus}
              onChange={(event) =>
                set("residenceStatus", event.target.value as ResidenceStatus)
              }
            >
              <option value="not_registered">Chưa đăng ký</option>
              <option value="registered">Đã đăng ký</option>
              <option value="expired">Đã hết hạn</option>
            </Select>
            <TextField
              label="Ngày đăng ký tạm trú"
              type="date"
              value={form.residenceRegisteredAt}
              onChange={(event) => set("residenceRegisteredAt", event.target.value)}
              disabled={form.residenceStatus === "not_registered"}
              optional
            />
          </div>
        ) : null}

        <div className="space-y-3">
          <p className="text-sm font-medium text-foreground">Ảnh CCCD</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              {occupant?.idCardFrontMediaId !== null &&
              occupant?.idCardFrontMediaId !== undefined ? (
                <MediaThumb
                  mediaId={occupant.idCardFrontMediaId}
                  label="CCCD mặt trước"
                />
              ) : null}
              <FileUploadField
                label="Mặt trước"
                purpose="kyc"
                value={front}
                onChange={setFront}
                accept="image/*"
                maxSizeMb={10}
                optional
              />
            </div>
            <div className="space-y-2">
              {occupant?.idCardBackMediaId !== null &&
              occupant?.idCardBackMediaId !== undefined ? (
                <MediaThumb
                  mediaId={occupant.idCardBackMediaId}
                  label="CCCD mặt sau"
                />
              ) : null}
              <FileUploadField
                label="Mặt sau"
                purpose="kyc"
                value={back}
                onChange={setBack}
                accept="image/*"
                maxSizeMb={10}
                optional
              />
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
}
