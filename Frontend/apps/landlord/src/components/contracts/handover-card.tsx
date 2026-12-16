import type { HandoverRecord, HandoverType } from "@repo/types";
import { Button } from "@repo/ui";
import {
  Boxes,
  CheckCircle2,
  ChevronDown,
  PenLine,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { cn } from "../../lib/cn";
import { formatDateTimeValue } from "../../lib/format";
import { useContractActions } from "../../hooks/use-contracts";
import { ConditionBadge, HANDOVER_TYPE_LABEL } from "./contract-badges";
import { MediaThumb } from "./media-thumb";

export interface HandoverCardProps {
  handover: HandoverRecord;
  contractId: number;
  houseId: number;
  canManage: boolean;
}

export function HandoverCard({
  handover,
  contractId,
  houseId,
  canManage,
}: HandoverCardProps) {
  const actions = useContractActions(contractId);
  const [expanded, setExpanded] = useState(true);

  const landlordSigned = handover.landlordSignedAt !== null;
  const tenantSigned = handover.tenantSignedAt !== null;
  const bothSigned = landlordSigned && tenantSigned;

  return (
    <article className="surface-panel overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "grid size-10 shrink-0 place-items-center rounded-xl",
              bothSigned
                ? "bg-status-green-bg text-status-green-fg"
                : "bg-status-yellow-bg text-status-yellow-fg",
            )}
            aria-hidden
          >
            {bothSigned ? (
              <CheckCircle2 className="size-5" strokeWidth={1.9} />
            ) : (
              <PenLine className="size-5" strokeWidth={1.9} />
            )}
          </span>
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {HANDOVER_TYPE_LABEL[handover.type as HandoverType] ?? handover.type}
            </h3>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {formatDateTimeValue(handover.handoverAt)} · {handover.items.length}{" "}
              hạng mục
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SignaturePill
            label="Chủ trọ"
            signed={landlordSigned}
            at={handover.landlordSignedAt}
          />
          <SignaturePill
            label="Khách thuê"
            signed={tenantSigned}
            at={handover.tenantSignedAt}
          />
          {canManage && !landlordSigned ? (
            <Button
              size="sm"
              variant="outline"
              leftIcon={<UserCheck />}
              loading={actions.signHandover.isPending}
              onClick={() =>
                actions.signHandover.mutate({
                  handoverId: handover.id,
                  houseId,
                  contractId,
                })
              }
            >
              Ký chủ trọ
            </Button>
          ) : null}
        </div>
      </div>

      {handover.note !== null && handover.note.trim() !== "" ? (
        <p className="mx-4 mb-3 rounded-lg bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
          {handover.note}
        </p>
      ) : null}

      <button
        type="button"
        onClick={() => setExpanded((value) => !value)}
        aria-expanded={expanded}
        className="flex w-full items-center justify-between gap-2 border-t border-border px-4 py-2.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted/50 hover:text-foreground"
      >
        <span className="inline-flex items-center gap-1.5">
          <Boxes className="size-3.5" strokeWidth={1.9} aria-hidden />
          Danh sách hạng mục
        </span>
        <ChevronDown
          className={cn("size-3.5 transition-transform", expanded && "rotate-180")}
          strokeWidth={2}
          aria-hidden
        />
      </button>

      {expanded ? (
        <ul className="divide-y divide-border border-t border-border">
          {handover.items.map((item) => (
            <li key={item.id} className="flex items-start gap-3 px-4 py-2.5">
              {item.photoMediaId !== null ? (
                <MediaThumb
                  mediaId={item.photoMediaId}
                  label={item.itemName}
                  className="w-16 shrink-0"
                />
              ) : null}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-sm text-foreground">{item.itemName}</p>
                  <ConditionBadge status={item.conditionStatus} />
                </div>
                {item.note !== null && item.note.trim() !== "" ? (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {item.note}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
          {handover.items.length === 0 ? (
            <li className="px-4 py-4 text-center text-xs text-muted-foreground">
              Không có hạng mục.
            </li>
          ) : null}
        </ul>
      ) : null}
    </article>
  );
}

function SignaturePill({
  label,
  signed,
  at,
}: {
  label: string;
  signed: boolean;
  at: string | null;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium",
        signed
          ? "bg-status-green-bg text-status-green-fg"
          : "bg-status-gray-bg text-status-gray-fg",
      )}
      title={at === null ? undefined : formatDateTimeValue(at)}
    >
      {signed ? (
        <CheckCircle2 className="size-3" strokeWidth={2.4} aria-hidden />
      ) : null}
      {label}: {signed ? "đã ký" : "chưa ký"}
    </span>
  );
}
