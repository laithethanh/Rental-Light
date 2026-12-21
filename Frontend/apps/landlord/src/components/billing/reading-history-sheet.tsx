import { useQuery } from "@tanstack/react-query";
import { Button, EmptyState, Sheet } from "@repo/ui";
import { History } from "lucide-react";
import { landlordBillsApi } from "../../lib/billing-api";
import { formatMeterValue, READING_TYPE_LABEL } from "../../lib/billing";
import { getErrorMessage } from "../../lib/errors";
import { queryKeys } from "../../lib/query-keys";
import { LoadingBlock } from "../ui/states";
import { ReadingImageButton } from "./reading-image-button";

export interface ReadingHistorySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  houseId: number | null;
  roomId: number | null;
  roomNumber: string | null;
  year: number;
}

export function ReadingHistorySheet({
  open,
  onOpenChange,
  houseId,
  roomId,
  roomNumber,
  year,
}: ReadingHistorySheetProps) {
  const query = useQuery({
    queryKey: queryKeys.houseMeterReadings(houseId ?? 0, {
      roomId: roomId ?? 0,
      year,
    }),
    queryFn: () =>
      landlordBillsApi.listHouseReadings(houseId as number, {
        roomId: roomId as number,
        year,
      }),
    enabled: open && houseId !== null && roomId !== null,
    staleTime: 20_000,
  });

  const readings = [...(query.data ?? [])].sort((a, b) => {
    if (a.month !== b.month) return b.month - a.month;
    return a.serviceName.localeCompare(b.serviceName);
  });

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={`Lịch sử chỉ số · Phòng ${roomNumber ?? ""}`}
      description={`Các lần ghi chỉ số trong năm ${year}.`}
      width="lg"
    >
      {query.isLoading ? (
        <LoadingBlock label="Đang tải lịch sử chỉ số..." rows={4} />
      ) : query.isError ? (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {getErrorMessage(
              query.error,
              "Không thể tải lịch sử chỉ số. Vui lòng kiểm tra kết nối và thử lại.",
            )}
          </p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </div>
      ) : readings.length === 0 ? (
        <EmptyState
          icon={<History className="size-5" strokeWidth={1.8} aria-hidden />}
          title="Chưa có chỉ số trong năm"
          description="Chỉ số đã ghi trong năm sẽ được tổng hợp tại đây."
        />
      ) : (
        <ul className="space-y-2">
          {readings.map((reading) => (
            <li
              key={reading.id}
              className="rounded-xl border border-border bg-card p-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">
                    {reading.serviceName}
                  </p>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Tháng {reading.month}/{reading.year} ·{" "}
                    {READING_TYPE_LABEL[reading.readingType]} · {reading.unit}
                  </p>
                </div>
                <ReadingImageButton
                  mediaId={reading.imageProofMediaId}
                  disabled
                  onChange={() => undefined}
                />
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-xs">
                <div>
                  <p className="text-muted-foreground">Chỉ số cũ</p>
                  <p className="font-semibold text-foreground tabular-nums">
                    {formatMeterValue(reading.oldValue)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Chỉ số mới</p>
                  <p className="font-semibold text-foreground tabular-nums">
                    {formatMeterValue(reading.newValue)}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Sử dụng</p>
                  <p className="font-semibold text-foreground tabular-nums">
                    {formatMeterValue(reading.usageValue)}
                  </p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  );
}
