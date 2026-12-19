import type { AdminActivityLog } from "@repo/types";
import { JsonViewer } from "@repo/ui";

export interface ActivityLogExpandedRowProps {
  log: AdminActivityLog;
}

export function ActivityLogExpandedRow({ log }: ActivityLogExpandedRowProps) {
  const description = log.description?.trim() ?? "";

  return (
    <div
      className="space-y-4"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => event.stopPropagation()}
    >
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-muted-foreground">
          Mô tả đầy đủ
        </p>
        {description !== "" ? (
          <p className="max-w-4xl text-sm leading-relaxed break-words whitespace-pre-line text-foreground">
            {description}
          </p>
        ) : (
          <p className="text-sm text-muted-foreground">Không có mô tả.</p>
        )}
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <JsonViewer
          value={log.oldData}
          label="oldData"
          copyLabel="dữ liệu cũ"
        />
        <JsonViewer
          value={log.newData}
          label="newData"
          copyLabel="dữ liệu mới"
        />
      </div>

      <dl className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-border/70 pt-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-1.5">
          <dt>Nhật ký</dt>
          <dd className="font-mono text-foreground">#{log.id}</dd>
        </div>
        <div className="flex min-w-0 items-baseline gap-1.5">
          <dt className="shrink-0">User agent</dt>
          <dd className="min-w-0 font-mono break-all text-foreground">
            {log.userAgent ?? "—"}
          </dd>
        </div>
      </dl>
    </div>
  );
}
