import { ApiError } from "@repo/api-client";
import { PERMISSION_CODES, type AdminActivityLog } from "@repo/types";
import {
  Button,
  DataTable,
  EmptyState,
  ErrorState,
  ForbiddenState,
  IconButton,
  PageHeader,
  Pagination,
  cn,
  type DataTableColumn,
} from "@repo/ui";
import { usePermissions } from "@repo/ui/vite";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  ScrollText,
  Server,
} from "lucide-react";
import { useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ActivityLogExpandedRow } from "../components/activity-logs/activity-log-expanded-row";
import { ActivityLogFilters } from "../components/activity-logs/activity-log-filters";
import { EntityLink } from "../components/subscriptions/entity-link";
import {
  ACTIVITY_LOG_FILTER_MAX_LENGTH,
  ACTIVITY_LOG_PAGE_SIZE,
  ACTIVITY_LOG_SEARCH_MAX_LENGTH,
  DEFAULT_ACTIVITY_LOG_RANGE,
  formatActivityLogDateTime,
  getActivityLogActionLabel,
  getActivityLogEntityLabel,
  getActivityLogEntityTarget,
  getActivityLogFromFieldError,
  normalizeDateTimeLocalValue,
  parseActivityLogRange,
  parsePage,
  parsePositiveInt,
  parseTextFilter,
  presetActivityLogRange,
  seedCustomActivityLogRange,
  validateActivityLogCustomRange,
  type ActivityLogRange,
} from "../lib/activity-log-filter";
import { adminKeys } from "../lib/query-keys";
import { supportApi } from "../lib/support-api";

interface ActivityLogUrlState {
  range: ActivityLogRange;
  from: string;
  to: string;
  search: string;
  userId: number | undefined;
  actionType: string;
  entityType: string;
  entityId: number | undefined;
  page: number;
}

const stopRowActivationOnKey = (event: ReactKeyboardEvent<HTMLElement>) => {
  if (event.key === "Enter" || event.key === " ") {
    event.stopPropagation();
  }
};

export function ActivityLogsPage() {
  const permissions = usePermissions();
  const [searchParams, setSearchParams] = useSearchParams();

  const range = parseActivityLogRange(searchParams.get("range"));
  const customFrom =
    range === "custom"
      ? normalizeDateTimeLocalValue(searchParams.get("from"))
      : "";
  const customTo =
    range === "custom"
      ? normalizeDateTimeLocalValue(searchParams.get("to"))
      : "";
  const search = parseTextFilter(
    searchParams.get("search"),
    ACTIVITY_LOG_SEARCH_MAX_LENGTH,
  );
  const userId = parsePositiveInt(searchParams.get("userId"));
  const actionType = parseTextFilter(
    searchParams.get("actionType"),
    ACTIVITY_LOG_FILTER_MAX_LENGTH,
  );
  const entityType = parseTextFilter(
    searchParams.get("entityType"),
    ACTIVITY_LOG_FILTER_MAX_LENGTH,
  );
  const entityId = parsePositiveInt(searchParams.get("entityId"));
  const page = parsePage(searchParams.get("page"));

  const writeParams = (next: ActivityLogUrlState) => {
    const params = new URLSearchParams();

    if (next.range !== DEFAULT_ACTIVITY_LOG_RANGE) {
      params.set("range", next.range);
    }

    if (next.range === "custom") {
      const nextFrom = normalizeDateTimeLocalValue(next.from);
      const nextTo = normalizeDateTimeLocalValue(next.to);

      if (nextFrom !== "") params.set("from", nextFrom);
      if (nextTo !== "") params.set("to", nextTo);
    }

    const nextSearch = parseTextFilter(
      next.search,
      ACTIVITY_LOG_SEARCH_MAX_LENGTH,
    );

    if (nextSearch !== "") params.set("search", nextSearch);
    if (next.userId !== undefined) params.set("userId", String(next.userId));

    const nextActionType = parseTextFilter(
      next.actionType,
      ACTIVITY_LOG_FILTER_MAX_LENGTH,
    );

    if (nextActionType !== "") params.set("actionType", nextActionType);

    const nextEntityType = parseTextFilter(
      next.entityType,
      ACTIVITY_LOG_FILTER_MAX_LENGTH,
    );

    if (nextEntityType !== "") params.set("entityType", nextEntityType);
    if (next.entityId !== undefined) {
      params.set("entityId", String(next.entityId));
    }
    if (next.page > 1) params.set("page", String(next.page));

    setSearchParams(params, { replace: true });
  };

  const currentParams: ActivityLogUrlState = {
    range,
    from: customFrom,
    to: customTo,
    search,
    userId,
    actionType,
    entityType,
    entityId,
    page,
  };

  const customValidation =
    range === "custom"
      ? validateActivityLogCustomRange(customFrom, customTo)
      : null;
  const invalidCustomRange =
    customValidation !== null &&
    (customValidation.fromError !== null ||
      customValidation.toError !== null);

  let fromIso: string | undefined;
  let toIso: string | undefined;

  if (range === "custom") {
    if (
      customValidation !== null &&
      customValidation.fromDate !== null &&
      customValidation.toDate !== null
    ) {
      fromIso = customValidation.fromDate.toISOString();
      toIso = customValidation.toDate.toISOString();
    }
  } else {
    const preset = presetActivityLogRange(range);
    fromIso = preset.from;
    toIso = preset.to;
  }

  const queryParams = {
    page,
    limit: ACTIVITY_LOG_PAGE_SIZE,
    userId,
    actionType: actionType === "" ? undefined : actionType,
    entityType: entityType === "" ? undefined : entityType,
    entityId,
    search: search === "" ? undefined : search,
    from: invalidCustomRange ? undefined : fromIso,
    to: invalidCustomRange ? undefined : toIso,
  };

  const query = useQuery({
    queryKey: adminKeys.activityLogs(queryParams),
    queryFn: () => supportApi.listActivityLogs(queryParams),
    placeholderData: keepPreviousData,
    enabled: !invalidCustomRange,
  });

  const [expandedIds, setExpandedIds] = useState<ReadonlySet<number>>(
    () => new Set(),
  );

  const toggleExpanded = (id: number) => {
    setExpandedIds((previous) => {
      const next = new Set(previous);

      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }

      return next;
    });
  };

  const isForbidden =
    query.isError &&
    query.error instanceof ApiError &&
    query.error.status === 403;

  const serverFromError =
    range === "custom" && query.isError
      ? getActivityLogFromFieldError(query.error)
      : undefined;
  const showRangeErrorState = invalidCustomRange || serverFromError !== undefined;
  const fromError = customValidation?.fromError ?? serverFromError ?? null;
  const toError = customValidation?.toError ?? null;

  const hasActiveFilters =
    range !== DEFAULT_ACTIVITY_LOG_RANGE ||
    search !== "" ||
    userId !== undefined ||
    actionType !== "" ||
    entityType !== "" ||
    entityId !== undefined;

  const resetFilters = () => {
    writeParams({
      range: DEFAULT_ACTIVITY_LOG_RANGE,
      from: "",
      to: "",
      search: "",
      userId: undefined,
      actionType: "",
      entityType: "",
      entityId: undefined,
      page: 1,
    });
  };

  const handleRangeChange = (nextRange: ActivityLogRange) => {
    if (nextRange === range) return;

    if (nextRange === "custom") {
      const seeded = seedCustomActivityLogRange(range);

      writeParams({
        ...currentParams,
        range: "custom",
        from: seeded.from,
        to: seeded.to,
        page: 1,
      });
      return;
    }

    writeParams({
      ...currentParams,
      range: nextRange,
      from: "",
      to: "",
      page: 1,
    });
  };

  const handleCustomFromChange = (value: string) => {
    const nextFrom = normalizeDateTimeLocalValue(value);

    if (nextFrom === customFrom) return;

    writeParams({ ...currentParams, from: nextFrom, page: 1 });
  };

  const handleCustomToChange = (value: string) => {
    const nextTo = normalizeDateTimeLocalValue(value);

    if (nextTo === customTo) return;

    writeParams({ ...currentParams, to: nextTo, page: 1 });
  };

  const handleSearchChange = (value: string) => {
    const nextSearch = parseTextFilter(
      value,
      ACTIVITY_LOG_SEARCH_MAX_LENGTH,
    );

    if (nextSearch === search) return;

    writeParams({ ...currentParams, search: nextSearch, page: 1 });
  };

  const handleUserIdChange = (value: number | undefined) => {
    if (value === userId) return;

    writeParams({ ...currentParams, userId: value, page: 1 });
  };

  const handleActionTypeChange = (value: string) => {
    if (value === actionType) return;

    writeParams({ ...currentParams, actionType: value, page: 1 });
  };

  const handleEntityTypeChange = (value: string) => {
    if (value === entityType) return;

    writeParams({ ...currentParams, entityType: value, page: 1 });
  };

  const handleEntityIdChange = (value: number | undefined) => {
    if (value === entityId) return;

    writeParams({ ...currentParams, entityId: value, page: 1 });
  };

  const handlePageChange = (nextPage: number) => {
    writeParams({ ...currentParams, page: Math.max(1, nextPage) });
  };

  const canViewUsers = permissions.has(PERMISSION_CODES.ACCOUNTS_VIEW);

  const columns: DataTableColumn<AdminActivityLog>[] = [
    {
      key: "createdAt",
      header: "Thời gian",
      width: "156px",
      cell: (log) => (
        <span className="text-xs whitespace-nowrap text-muted-foreground tabular-nums">
          {formatActivityLogDateTime(log.createdAt)}
        </span>
      ),
    },
    {
      key: "actor",
      header: "Người thực hiện",
      width: "164px",
      cell: (log) => {
        if (log.userId === null) {
          return (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Server className="size-3.5 shrink-0" strokeWidth={1.9} aria-hidden />
              <span>Hệ thống</span>
            </div>
          );
        }

        const fullName = log.user?.fullName.trim() ?? "";
        const displayName = fullName !== "" ? fullName : `#${log.userId}`;

        return (
          <div className="min-w-0">
            <EntityLink
              to={`/users/${log.userId}`}
              enabled={canViewUsers}
              ariaLabel={`Xem người dùng ${displayName}`}
              stopRowActivation
              className={cn(
                "min-w-0 max-w-full font-sans text-sm font-medium",
                !canViewUsers && "text-muted-foreground",
              )}
            >
              <span className="truncate">{displayName}</span>
            </EntityLink>
            {fullName !== "" ? (
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                #{log.userId}
              </p>
            ) : null}
          </div>
        );
      },
    },
    {
      key: "actionType",
      header: "Hành động",
      width: "208px",
      cell: (log) => {
        const actionLabel = getActivityLogActionLabel(log.actionType);

        return (
          <span
            title={`${actionLabel} (${log.actionType})`}
            className="inline-block max-w-full truncate rounded-md bg-muted px-2 py-1 align-middle text-xs font-medium text-foreground"
          >
            {actionLabel}
          </span>
        );
      },
    },
    {
      key: "entity",
      header: "Thực thể",
      width: "172px",
      cell: (log) => {
        if (log.entityType === null && log.entityId === null) {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        if (log.entityType === null) {
          return (
            <span className="font-mono text-xs text-muted-foreground">
              #{log.entityId}
            </span>
          );
        }

        if (log.entityId === null) {
          return (
            <span
              title={log.entityType}
              className="inline-block max-w-full truncate align-middle text-xs text-muted-foreground"
            >
              {getActivityLogEntityLabel(log.entityType)}
            </span>
          );
        }

        const entityLabel = getActivityLogEntityLabel(log.entityType);
        const label = `${entityLabel} #${log.entityId}`;
        const target = getActivityLogEntityTarget(
          log.entityType,
          log.entityId,
        );
        const linkEnabled =
          target !== null && permissions.has(target.permission);

        return (
          <EntityLink
            to={target?.to ?? ""}
            enabled={linkEnabled}
            ariaLabel={`Xem ${entityLabel} #${log.entityId}`}
            stopRowActivation
            className="min-w-0 max-w-full"
          >
            <span className="truncate" title={`${log.entityType}#${log.entityId}`}>
              {label}
            </span>
          </EntityLink>
        );
      },
    },
    {
      key: "description",
      header: "Mô tả",
      cell: (log) => {
        const description = log.description?.trim() ?? "";

        if (description === "") {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        return (
          <p
            className="line-clamp-1 max-w-[360px] text-sm leading-relaxed break-words text-foreground"
            title={description}
          >
            {description}
          </p>
        );
      },
    },
    {
      key: "ipAddress",
      header: "IP",
      width: "120px",
      cell: (log) => {
        const ipAddress = log.ipAddress?.trim() ?? "";

        if (ipAddress === "") {
          return <span className="text-xs text-muted-foreground">—</span>;
        }

        return (
          <span
            className="block max-w-[112px] truncate font-mono text-xs text-muted-foreground"
            title={ipAddress}
          >
            {ipAddress}
          </span>
        );
      },
    },
    {
      key: "expand",
      header: <span className="sr-only">Mở rộng</span>,
      width: "44px",
      align: "right",
      cell: (log) => {
        const expanded = expandedIds.has(log.id);

        return (
          <IconButton
            size="sm"
            variant="ghost"
            label={
              expanded
                ? `Thu gọn nhật ký #${log.id}`
                : `Mở rộng nhật ký #${log.id}`
            }
            aria-expanded={expanded}
            icon={
              expanded ? (
                <ChevronDown aria-hidden />
              ) : (
                <ChevronRight aria-hidden />
              )
            }
            onClick={(event) => {
              event.stopPropagation();
              toggleExpanded(log.id);
            }}
            onKeyDown={stopRowActivationOnKey}
            className="ml-auto"
          />
        );
      },
    },
  ];

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const emptyState = (
    <EmptyState
      icon={<ScrollText className="size-5" strokeWidth={1.8} />}
      title="Không có nhật ký phù hợp"
      description="Không có nhật ký nào khớp với khoảng thời gian và bộ lọc hiện tại."
      action={
        hasActiveFilters ? (
          <Button variant="outline" size="sm" onClick={resetFilters}>
            Xoá bộ lọc
          </Button>
        ) : undefined
      }
    />
  );

  return (
    <div>
      <PageHeader
        title="Nhật ký hoạt động"
        description="Toàn bộ thao tác quản trị và hệ thống."
      />

      {isForbidden ? (
        <ForbiddenState permission={PERMISSION_CODES.SYSTEM_LOG_VIEW} />
      ) : (
        <>
          <ActivityLogFilters
            range={range}
            customFrom={customFrom}
            customTo={customTo}
            fromError={fromError}
            toError={toError}
            search={search}
            userId={userId}
            actionType={actionType}
            entityType={entityType}
            entityId={entityId}
            hasActiveFilters={hasActiveFilters}
            isRefreshing={query.isFetching}
            refreshDisabled={showRangeErrorState}
            onRangeChange={handleRangeChange}
            onCustomFromChange={handleCustomFromChange}
            onCustomToChange={handleCustomToChange}
            onSearchChange={handleSearchChange}
            onUserIdChange={handleUserIdChange}
            onActionTypeChange={handleActionTypeChange}
            onEntityTypeChange={handleEntityTypeChange}
            onEntityIdChange={handleEntityIdChange}
            onReset={resetFilters}
            onRefresh={() => void query.refetch()}
          />

          {showRangeErrorState ? (
            <EmptyState
              icon={<CalendarClock className="size-5" strokeWidth={1.8} />}
              title="Khoảng thời gian chưa hợp lệ"
              description="Vui lòng chọn khoảng thời gian hợp lệ để xem nhật ký hoạt động."
            />
          ) : query.isError ? (
            <ErrorState
              title="Không thể tải nhật ký hoạt động"
              error={query.error}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <>
              <DataTable
                columns={columns}
                rows={items}
                rowKey={(log) => log.id}
                loading={query.isLoading}
                skeletonRows={10}
                onRowClick={(log) => toggleExpanded(log.id)}
                isRowExpanded={(log) => expandedIds.has(log.id)}
                renderExpandedRow={(log) => <ActivityLogExpandedRow log={log} />}
                ariaLabel="Danh sách nhật ký hoạt động"
                empty={emptyState}
              />

              {pagination !== null && pagination.total > 0 ? (
                <Pagination
                  className="mt-4"
                  page={pagination.page}
                  limit={pagination.limit}
                  total={pagination.total}
                  totalPages={pagination.totalPages}
                  onPageChange={handlePageChange}
                  itemLabel="nhật ký"
                />
              ) : null}
            </>
          )}
        </>
      )}
    </div>
  );
}
