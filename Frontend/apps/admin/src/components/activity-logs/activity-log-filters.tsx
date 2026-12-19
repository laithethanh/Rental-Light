import {
  Button,
  SearchInput,
  SegmentedControl,
  TextField,
  cn,
} from "@repo/ui";
import { ChevronDown, RefreshCw, RotateCcw } from "lucide-react";
import { useId, useState } from "react";
import {
  ACTIVITY_LOG_ACTION_SUGGESTIONS,
  ACTIVITY_LOG_ENTITY_SUGGESTIONS,
  ACTIVITY_LOG_FILTER_MAX_LENGTH,
  ACTIVITY_LOG_RANGE_OPTIONS,
  ACTIVITY_LOG_SEARCH_MAX_LENGTH,
  parseActivityLogRange,
  parsePositiveIntInput,
  parseTextFilter,
  type ActivityLogRange,
} from "../../lib/activity-log-filter";

interface PositiveIntFilterProps {
  id: string;
  label: string;
  placeholder: string;
  value: number | undefined;
  widthClassName: string;
  onCommit: (value: number | undefined) => void;
}

function PositiveIntFilter({
  id,
  label,
  placeholder,
  value,
  widthClassName,
  onCommit,
}: PositiveIntFilterProps) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  const [error, setError] = useState<string | null>(null);

  const commit = () => {
    const parsed = parsePositiveIntInput(draft);

    if (parsed.error !== null) {
      setError(parsed.error);
      return;
    }

    setError(null);
    setDraft(parsed.value === undefined ? "" : String(parsed.value));
    onCommit(parsed.value);
  };

  return (
    <div className={cn("w-full", widthClassName)}>
      <TextField
        id={id}
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        error={error ?? undefined}
        onChange={(event) => {
          setDraft(event.target.value);
          if (error !== null) setError(null);
        }}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-full text-sm tabular-nums"
      />
      {error !== null ? (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1 text-xs font-medium text-destructive"
        >
          {error}
        </p>
      ) : null}
    </div>
  );
}

interface SuggestionTextFilterProps {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  suggestions: readonly string[];
  widthClassName: string;
  onCommit: (value: string) => void;
}

function SuggestionTextFilter({
  id,
  label,
  placeholder,
  value,
  suggestions,
  widthClassName,
  onCommit,
}: SuggestionTextFilterProps) {
  const [draft, setDraft] = useState(value);
  const listId = useId();

  const commit = () => {
    const next = parseTextFilter(draft, ACTIVITY_LOG_FILTER_MAX_LENGTH);

    setDraft(next);
    onCommit(next);
  };

  return (
    <div className={cn("w-full", widthClassName)}>
      <TextField
        id={id}
        type="text"
        list={listId}
        autoComplete="off"
        spellCheck={false}
        maxLength={ACTIVITY_LOG_FILTER_MAX_LENGTH}
        aria-label={label}
        placeholder={placeholder}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.currentTarget.blur();
          }
        }}
        className="h-9 w-full font-mono text-sm"
      />
      <datalist id={listId}>
        {suggestions.map((suggestion) => (
          <option key={suggestion} value={suggestion} />
        ))}
      </datalist>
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
        <PositiveIntFilter
          key={userId === undefined ? "user:" : `user:${userId}`}
          id="activity-log-filter-user-id"
          label="Lọc theo ID người dùng"
          placeholder="ID người dùng"
          value={userId}
          widthClassName="sm:w-36"
          onCommit={onUserIdChange}
        />
        <SuggestionTextFilter
          key={actionType === "" ? "action:" : `action:${actionType}`}
          id="activity-log-filter-action-type"
          label="Lọc theo hành động"
          placeholder="Hành động"
          value={actionType}
          suggestions={ACTIVITY_LOG_ACTION_SUGGESTIONS}
          widthClassName="sm:w-40"
          onCommit={onActionTypeChange}
        />
        <SuggestionTextFilter
          key={entityType === "" ? "entity:" : `entity:${entityType}`}
          id="activity-log-filter-entity-type"
          label="Lọc theo loại thực thể"
          placeholder="Thực thể"
          value={entityType}
          suggestions={ACTIVITY_LOG_ENTITY_SUGGESTIONS}
          widthClassName="sm:w-40"
          onCommit={onEntityTypeChange}
        />
        <PositiveIntFilter
          key={entityId === undefined ? "entity-id:" : `entity-id:${entityId}`}
          id="activity-log-filter-entity-id"
          label="Lọc theo ID thực thể"
          placeholder="ID thực thể"
          value={entityId}
          widthClassName="sm:w-28"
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
