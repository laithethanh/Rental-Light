import type { ContractOccupant } from "@repo/types";
import { Button, Modal, TextField, toast } from "@repo/ui";
import { Select } from "../ui/select";
import {
  BadgeCheck,
  CalendarDays,
  LogOut,
  Pencil,
  Phone,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState } from "react";
import { cn } from "../../lib/cn";
import { getActionErrorMessage } from "../../lib/errors";
import { displayOrDash, formatDateValue, getInitials } from "../../lib/format";
import { useContractActions } from "../../hooks/use-contracts";
import { ResidenceBadge } from "./contract-badges";
import { MediaThumb } from "./media-thumb";
import { OccupantFormModal } from "./occupant-form-modal";

const GENDER_LABEL: Record<string, string> = {
  male: "Nam",
  female: "Nữ",
  other: "Khác",
};

export interface OccupantCardProps {
  occupant: ContractOccupant;
  contractId: number;
  houseId: number;
  contractStartDate: string;
  canManage: boolean;
  otherActiveOccupants: ContractOccupant[];
}

export function OccupantCard({
  occupant,
  contractId,
  houseId,
  contractStartDate,
  canManage,
  otherActiveOccupants,
}: OccupantCardProps) {
  const actions = useContractActions(contractId);
  const [editOpen, setEditOpen] = useState(false);
  const [residenceOpen, setResidenceOpen] = useState(false);
  const [moveOutOpen, setMoveOutOpen] = useState(false);

  const [residenceStatus, setResidenceStatus] = useState(occupant.residenceStatus);
  const [registeredAt, setRegisteredAt] = useState(
    occupant.residenceRegisteredAt?.slice(0, 10) ?? "",
  );
  const [moveOutDate, setMoveOutDate] = useState(
    new Date().toISOString().slice(0, 10),
  );
  const [newRepId, setNewRepId] = useState("");

  useEffect(() => {
    if (!residenceOpen) return;
    setResidenceStatus(occupant.residenceStatus);
    setRegisteredAt(occupant.residenceRegisteredAt?.slice(0, 10) ?? "");
  }, [residenceOpen, occupant]);

  const movedOut = occupant.moveOutDate !== null;
  const editable = canManage && !movedOut;

  const saveResidence = async () => {
    try {
      await actions.updateResidence.mutateAsync({
        contractId,
        houseId,
        occupantId: occupant.id,
        input: {
          residenceStatus: residenceStatus as "not_registered" | "registered" | "expired",
          residenceRegisteredAt: registeredAt === "" ? null : registeredAt,
        },
      });
      setResidenceOpen(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể cập nhật thông tin tạm trú",
          "hợp đồng hoặc thông tin người ở",
        ),
      );
    }
  };

  const saveMoveOut = async () => {
    if (
      occupant.isRepresentative &&
      otherActiveOccupants.length > 0 &&
      newRepId === ""
    ) {
      toast.error("Chọn người đại diện thay thế trước khi trả phòng.");
      return;
    }
    try {
      await actions.moveOutOccupant.mutateAsync({
        contractId,
        houseId,
        occupantId: occupant.id,
        input: {
          moveOutDate,
          newRepresentativeOccupantId:
            newRepId === "" ? undefined : Number(newRepId),
        },
      });
      setMoveOutOpen(false);
    } catch (error) {
      toast.error(
        getActionErrorMessage(
          error,
          "Không thể ghi nhận trả phòng",
          "hợp đồng hoặc danh sách người ở",
        ),
      );
    }
  };

  return (
    <article
      className={cn(
        "surface-panel overflow-hidden p-4 transition-colors",
        movedOut && "opacity-70",
      )}
    >
      <div className="flex items-start gap-3">
        <span
          className={cn(
            "grid size-11 shrink-0 place-items-center rounded-full text-sm font-semibold",
            occupant.isRepresentative
              ? "bg-primary/10 text-primary"
              : "bg-muted text-muted-foreground",
          )}
          aria-hidden
        >
          {getInitials(occupant.fullName)}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-semibold text-foreground">
              {occupant.fullName}
            </h3>
            {occupant.isRepresentative ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-status-indigo-bg px-2 py-0.5 text-[11px] font-medium text-status-indigo-fg">
                <BadgeCheck className="size-3" strokeWidth={2.2} aria-hidden />
                Đại diện
              </span>
            ) : null}
            {movedOut ? (
              <span className="inline-flex items-center rounded-full bg-status-gray-bg px-2 py-0.5 text-[11px] font-medium text-status-gray-fg">
                Đã trả phòng
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted-foreground">
            <Phone className="size-3" strokeWidth={1.9} aria-hidden />
            {displayOrDash(occupant.phone)}
          </p>
        </div>

        {editable ? (
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              aria-label="Sửa người ở"
              onClick={() => setEditOpen(true)}
              className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Pencil className="size-3.5" strokeWidth={1.9} aria-hidden />
            </button>
            {!occupant.isRepresentative ? (
              <button
                type="button"
                aria-label="Ghi nhận trả phòng"
                onClick={() => setMoveOutOpen(true)}
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="size-3.5" strokeWidth={1.9} aria-hidden />
              </button>
            ) : otherActiveOccupants.length > 0 ? (
              <button
                type="button"
                aria-label="Ghi nhận trả phòng"
                onClick={() => setMoveOutOpen(true)}
                className="inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring"
              >
                <LogOut className="size-3.5" strokeWidth={1.9} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
        <div>
          <dt className="text-muted-foreground">CCCD</dt>
          <dd className="truncate font-medium text-foreground">
            {displayOrDash(occupant.idCardNumber)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Ngày sinh</dt>
          <dd className="font-medium text-foreground">
            {occupant.dateOfBirth === null
              ? "-"
              : formatDateValue(occupant.dateOfBirth)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Giới tính</dt>
          <dd className="font-medium text-foreground">
            {occupant.gender === null
              ? "-"
              : (GENDER_LABEL[occupant.gender] ?? occupant.gender)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Chuyển vào</dt>
          <dd className="inline-flex items-center gap-1 font-medium text-foreground">
            <CalendarDays className="size-3 text-muted-foreground" strokeWidth={1.9} aria-hidden />
            {formatDateValue(occupant.moveInDate)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">
            {movedOut ? "Đã trả phòng" : "Tạm trú"}
          </dt>
          <dd>
            {movedOut ? (
              <span className="font-medium text-foreground">
                {formatDateValue(occupant.moveOutDate)}
              </span>
            ) : (
              <ResidenceBadge status={occupant.residenceStatus} />
            )}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Quê quán</dt>
          <dd className="truncate font-medium text-foreground">
            {displayOrDash(occupant.hometown)}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Đăng ký tạm trú</dt>
          <dd className="font-medium text-foreground">
            {occupant.residenceStatus === "not_registered" ||
            occupant.residenceRegisteredAt === null
              ? "-"
              : formatDateValue(occupant.residenceRegisteredAt)}
          </dd>
        </div>
        <div className="col-span-2">
          <dt className="text-muted-foreground">Địa chỉ thường trú</dt>
          <dd className="font-medium text-foreground">
            {displayOrDash(occupant.permanentAddress)}
          </dd>
        </div>
      </dl>

      {occupant.idCardFrontMediaId !== null ||
      occupant.idCardBackMediaId !== null ? (
        <div className="mt-3 grid grid-cols-2 gap-2">
          {occupant.idCardFrontMediaId !== null ? (
            <MediaThumb
              mediaId={occupant.idCardFrontMediaId}
              label={`CCCD mặt trước của ${occupant.fullName}`}
            />
          ) : null}
          {occupant.idCardBackMediaId !== null ? (
            <MediaThumb
              mediaId={occupant.idCardBackMediaId}
              label={`CCCD mặt sau của ${occupant.fullName}`}
            />
          ) : null}
        </div>
      ) : null}

      {editable ? (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-border pt-3">
          <Button
            size="sm"
            variant="ghost"
            leftIcon={<ShieldCheck />}
            onClick={() => setResidenceOpen(true)}
          >
            Cập nhật tạm trú
          </Button>
        </div>
      ) : null}

      <OccupantFormModal
        contractId={contractId}
        houseId={houseId}
        occupant={occupant}
        defaultMoveInDate={contractStartDate}
        open={editOpen}
        onOpenChange={setEditOpen}
      />

      <Modal
        open={residenceOpen}
        onOpenChange={setResidenceOpen}
        size="sm"
        title="Cập nhật tạm trú"
        description={`Tình trạng đăng ký tạm trú của ${occupant.fullName}.`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setResidenceOpen(false)}
              disabled={actions.updateResidence.isPending}
            >
              Huỷ
            </Button>
            <Button
              onClick={() => void saveResidence()}
              loading={actions.updateResidence.isPending}
            >
              Lưu
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Select
            label="Tình trạng"
            value={residenceStatus}
            onChange={(event) => setResidenceStatus(event.target.value)}
          >
            <option value="not_registered">Chưa đăng ký</option>
            <option value="registered">Đã đăng ký</option>
            <option value="expired">Đã hết hạn</option>
          </Select>
          <TextField
            label="Ngày đăng ký"
            type="date"
            value={registeredAt}
            onChange={(event) => setRegisteredAt(event.target.value)}
            disabled={residenceStatus === "not_registered"}
            optional
          />
        </div>
      </Modal>

      <Modal
        open={moveOutOpen}
        onOpenChange={setMoveOutOpen}
        size="sm"
        title="Ghi nhận trả phòng"
        description={`Đánh dấu ${occupant.fullName} đã rời phòng. Số người ở của phòng được cập nhật tự động.`}
        footer={
          <>
            <Button
              variant="ghost"
              onClick={() => setMoveOutOpen(false)}
              disabled={actions.moveOutOccupant.isPending}
            >
              Huỷ
            </Button>
            <Button
              variant="destructive"
              onClick={() => void saveMoveOut()}
              loading={actions.moveOutOccupant.isPending}
            >
              Xác nhận trả phòng
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <TextField
            label="Ngày trả phòng"
            type="date"
            value={moveOutDate}
            onChange={(event) => setMoveOutDate(event.target.value)}
            required
          />
          {occupant.isRepresentative && otherActiveOccupants.length > 0 ? (
            <Select
              label="Người đại diện mới"
              value={newRepId}
              onChange={(event) => setNewRepId(event.target.value)}
              hint="Cần chọn người đại diện thay thế khi người đại diện trả phòng."
            >
              <option value="">Chọn người ở</option>
              {otherActiveOccupants.map((other) => (
                <option key={other.id} value={String(other.id)}>
                  {other.fullName}
                </option>
              ))}
            </Select>
          ) : null}
        </div>
      </Modal>
    </article>
  );
}
