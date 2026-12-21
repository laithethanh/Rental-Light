import {
  Button,
  PositiveIdFilter,
  SearchInput,
  SegmentedControl,
  Select,
  TextField,
  cn,
} from "@repo/ui";
import { ChevronDown, RefreshCw, RotateCcw } from "lucide-react";
import { EntitySearchSelect } from "../entity-search-select";
import {
  ACTIVITY_LOG_ACTION_OPTIONS,
  ACTIVITY_LOG_ENTITY_OPTIONS,
  ACTIVITY_LOG_RANGE_OPTIONS,
  ACTIVITY_LOG_SEARCH_MAX_LENGTH,
  parseActivityLogRange,
  type ActivityLogRange,
} from "../../lib/activity-log-filter";
import {
  getAdminUserOption,
  searchAdminUsers,
} from "../../lib/entity-picker";
import { adminKeys } from "../../lib/query-keys";

interface CodeSelectFilterProps {
  id: string;
  label: string;
  allLabel: string;
  value: string;
  options: readonly { value: string; label: string }[];
  widthClassName: string;
  onCommit: (value: string) => void;
}

function CodeSelectFilter({
  id,
  label,
  allLabel,
  value,
  options,
  widthClassName,
  onCommit,
}: CodeSelectFilterProps) {
  return (
    <div className={cn("w-full", widthClassName)}>
      <Select
        id={id}
        aria-label={label}
        value={value}
        onChange={(event) => onCommit(event.target.value)}
        className="h-9 w-full text-sm"
      >
        <option value="">{allLabel}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </Select>
    </div>
  );
}

export interface ActivityLogFiltersProps {
  range: ActivityLogRange;
  customFrom: string;
  customTo: string;
  fromError: string | null;
  toError: string | null;
  search: string;
  userId: number | undefined;
  actionType: string;
  entityType: string;
  entityId: number | undefined;
  hasActiveFilters: boolean;
  isRefreshing: boolean;
  refreshDisabled: boolean;
  onRangeChange: (range: ActivityLogRange) => void;
  onCustomFromChange: (value: string) => void;
  onCustomToChange: (value: string) => void;
  onSearchChange: (value: string) => void;
  onUserIdChange: (value: number | undefined) => void;
  onActionTypeChange: (value: string) => void;
  onEntityTypeChange: (value: string) => void;
  onEntityIdChange: (value: number | undefined) => void;
  onReset: () => void;
  onRefresh: () => void;
}

export function ActivityLogFilters({
  range,
  customFrom,
  customTo,
  fromError,
  toError,
  search,
  userId,
  actionType,
  entityType,
  entityId,
  hasActiveFilters,
  isRefreshing,
  refreshDisabled,
  onRangeChange,
  onCustomFromChange,
  onCustomToChange,
  onSearchChange,
  onUserIdChange,
  onActionTypeChange,
  onEntityTypeChange,
  onEntityIdChange,
  onReset,
  onRefresh,
}: ActivityLogFiltersProps) {
  const rangeItems = ACTIVITY_LOG_RANGE_OPTIONS.map((option) => ({
    value: option.value,
    label:
      option.value === "custom" ? (
        <span className="inline-flex items-center gap-1">
          {option.label}
          <ChevronDown
            className={cn(
              "size-3.5 transition-transform",
              range === "custom" && "rotate-180",
            )}
            strokeWidth={2}
            aria-hidden
          />
        </span>
      ) : (
        option.label
      ),
  }));

  return (
    <div className="mb-4 space-y-3 rounded-xl border border-border bg-card p-3 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedControl
          items={rangeItems}
          value={range}
          onValueChange={(value) => onRangeChange(parseActivityLogRange(value))}
          ariaLabel="Khoảng thời gian nhật ký"
        />
        <Button
          variant="outline"
          size="md"
          loading={isRefreshing}
          disabled={refreshDisabled}
          leftIcon={<RefreshCw aria-hidden />}
          onClick={onRefresh}
          className="h-10"
        >
          Làm mới
        </Button>
      </div>

      {range === "custom" ? (
        <div className="rounded-lg border border-border/70 bg-muted/30 p-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div className="grid w-full gap-3 sm:max-w-xl sm:grid-cols-2">
              <TextField
                id="activity-log-filter-from"
                label="Từ thời điểm"
                type="datetime-local"
                value={customFrom}
                max={customTo !== "" ? customTo : undefined}
                error={fromError ?? undefined}
                onChange={(event) => onCustomFromChange(event.target.value)}
                className="h-9 w-full text-sm tabular-nums"
              />
              <TextField
                id="activity-log-filter-to"
                label="Đến thời điểm"
                type="datetime-local"
                value={customTo}
                min={customFrom !== "" ? customFrom : undefined}
                error={toError ?? undefined}
                onChange={(event) => onCustomToChange(event.target.value)}
                className="h-9 w-full text-sm tabular-nums"
              />
            </div>
            <p className="text-xs leading-relaxed text-muted-foreground sm:pt-7">
              Giờ Việt Nam (UTC+7)
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-start gap-2 border-t border-border/70 pt-3">
        <SearchInput
          value={search}
          onChange={onSearchChange}
          placeholder="Tìm theo mô tả…"
          ariaLabel="Tìm nhật ký theo mô tả"
          debounceMs={300}
          maxLength={ACTIVITY_LOG_SEARCH_MAX_LENGTH}
          className="min-w-[220px] flex-1 sm:max-w-xs"
        />
        <EntitySearchSelect
          id="activity-log-filter-user-id"
          label="Lọc theo người dùng"
          placeholder="Chọn người dùng"
          searchPlaceholder="Tìm theo tên, SĐT hoặc email…"
          clearLabel="Tất cả người dùng"
          value={userId}
          className="sm:w-48"
          onChange={onUserIdChange}
          queryKey={(search) =>
            adminKeys.users({ picker: true, page: 1, limit: 20, search })
          }
          loadOptions={searchAdminUsers}
          resolveSelected={getAdminUserOption}
        />
        <CodeSelectFilter
          id="activity-log-filter-action-type"
          label="Lọc theo hành động"
          allLabel="Tất cả hành động"
          value={actionType}
          options={ACTIVITY_LOG_ACTION_OPTIONS}
          widthClassName="sm:w-56"
          onCommit={onActionTypeChange}
        />
        <CodeSelectFilter
          id="activity-log-filter-entity-type"
          label="Lọc theo loại thực thể"
          allLabel="Tất cả thực thể"
          value={entityType}
          options={ACTIVITY_LOG_ENTITY_OPTIONS}
          widthClassName="sm:w-52"
          onCommit={onEntityTypeChange}
        />
        <PositiveIdFilter
          id="activity-log-filter-entity-id"
          label="Lọc theo ID thực thể (nâng cao)"
          placeholder="ID thực thể (nếu biết)"
          value={entityId}
          className="sm:w-28"
          onCommit={onEntityIdChange}
        />
        {hasActiveFilters ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={onReset}
            leftIcon={<RotateCcw aria-hidden />}
            className="h-9 shrink-0 text-muted-foreground"
          >
            Xoá bộ lọc
          </Button>
        ) : null}
      </div>
    </div>
  );
}
