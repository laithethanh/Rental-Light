import type { MyListing } from "@repo/types";
import { categoryLabel, formatDate, formatMoney, tierLabel } from "@repo/formatters";
import {
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Loader2,
  Search,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { Modal } from "../components/modal";
import { StatusBadge } from "../components/status-badge";
import { cn } from "../lib/cn";
import { listingApi } from "../lib/listing-api";

const STATUS_TABS = [
  { value: "pending_review", label: "Chờ duyệt" },
  { value: "published", label: "Đã đăng" },
  { value: "rejected", label: "Bị từ chối" },
  { value: "expired", label: "Hết hạn" },
  { value: "hidden", label: "Đã ẩn" },
  { value: "", label: "Tất cả" },
] as const;

export function ListingsPage() {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<string>("pending_review");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [detailId, setDetailId] = useState<number | null>(null);
  const [rejecting, setRejecting] = useState<MyListing | null>(null);
  const [reason, setReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-listings", page, status, search],
    queryFn: () =>
      listingApi.listAdmin({
        page,
        limit: 20,
        status: status === "" ? undefined : (status as MyListing["status"]),
        search: search === "" ? undefined : search,
      }),
  });

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["admin-listings"] });
    void queryClient.invalidateQueries({ queryKey: ["admin-listing-detail"] });
  };

  const approve = useMutation({
    mutationFn: (listingId: number) => listingApi.approve(listingId),
    onSuccess: invalidate,
    onError: () => setActionError("Không duyệt được tin. Vui lòng thử lại."),
  });

  const reject = useMutation({
    mutationFn: ({ listingId, reason }: { listingId: number; reason: string }) =>
      listingApi.reject(listingId, reason),
    onSuccess: () => {
      setRejecting(null);
      setReason("");
      invalidate();
    },
    onError: () => setActionError("Không từ chối được tin. Vui lòng thử lại."),
  });

  const hide = useMutation({
    mutationFn: (listingId: number) => listingApi.adminHide(listingId),
    onSuccess: invalidate,
    onError: () => setActionError("Không ẩn được tin. Vui lòng thử lại."),
  });

  const items = query.data?.data ?? [];
  const pagination = query.data?.pagination ?? null;

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  };

  const changeStatus = (value: string) => {
    setStatus(value);
    setPage(1);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap gap-1 rounded-xl border border-border bg-card p-1">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.value === "" ? "all" : tab.value}
              type="button"
              onClick={() => changeStatus(tab.value)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-sm font-medium transition",
                status === tab.value
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form onSubmit={submitSearch} className="flex items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              value={searchInput}
              onChange={(event) => setSearchInput(event.target.value)}
              placeholder="Tìm theo tiêu đề, địa chỉ…"
              className="w-64 rounded-lg border border-border bg-card py-2 pr-3 pl-9 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg border border-border bg-card px-3 py-2 text-sm font-medium text-foreground transition hover:bg-muted"
          >
            Tìm
          </button>
        </form>
      </div>

      {actionError ? (
        <div className="flex items-center justify-between rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)}>
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải danh sách…
          </div>
        ) : query.isError ? (
          <div className="py-16 text-center text-sm text-destructive">
            Không tải được danh sách tin đăng.
          </div>
        ) : items.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Không có tin đăng nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tin đăng</th>
                  <th className="px-4 py-2.5 font-medium">Danh mục</th>
                  <th className="px-4 py-2.5 font-medium">Giá</th>
                  <th className="px-4 py-2.5 font-medium">Gói</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 font-medium">Ngày tạo</th>
                  <th className="px-4 py-2.5 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((listing) => (
                  <tr key={listing.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3">
                      <p className="max-w-[280px] truncate font-medium text-foreground">
                        {listing.title}
                      </p>
                      <p className="mt-0.5 max-w-[280px] truncate text-xs text-muted-foreground">
                        {listing.address}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {categoryLabel(listing.category)}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {formatMoney(listing.price)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          listing.tier === "vip"
                            ? "bg-status-indigo-bg text-status-indigo-fg"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {tierLabel(listing.tier)}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge domain="listing" status={listing.status} />
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted-foreground">
                      {formatDate(listing.createdAt)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailId(listing.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground transition hover:bg-muted"
                        >
                          <Eye className="size-3.5" /> Xem
                        </button>
                        {listing.status === "pending_review" ? (
                          <>
                            <button
                              type="button"
                              disabled={approve.isPending}
                              onClick={() => approve.mutate(listing.id)}
                              className="inline-flex items-center gap-1 rounded-md bg-status-green-fg px-2 py-1 text-xs font-medium text-white transition hover:opacity-90 disabled:opacity-60"
                            >
                              <Check className="size-3.5" /> Duyệt
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRejecting(listing);
                                setReason("");
                              }}
                              className="inline-flex items-center gap-1 rounded-md bg-destructive px-2 py-1 text-xs font-medium text-destructive-foreground transition hover:opacity-90"
                            >
                              <X className="size-3.5" /> Từ chối
                            </button>
                          </>
                        ) : null}
                        {listing.status === "published" ||
                        listing.status === "expired" ? (
                          <button
                            type="button"
                            disabled={hide.isPending}
                            onClick={() => hide.mutate(listing.id)}
                            className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium text-foreground transition hover:bg-muted disabled:opacity-60"
                          >
                            <EyeOff className="size-3.5" /> Ẩn tin
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination && pagination.totalPages > 1 ? (
        <div className="flex items-center justify-between text-sm text-muted-foreground">
          <span>
            Trang {pagination.page}/{pagination.totalPages} · {pagination.total} tin
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 transition hover:bg-muted disabled:opacity-50"
            >
              <ChevronLeft className="size-4" /> Trước
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages}
              onClick={() => setPage((value) => value + 1)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2.5 py-1.5 transition hover:bg-muted disabled:opacity-50"
            >
              Sau <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      ) : null}

      <ListingDetailModal
        listingId={detailId}
        onClose={() => setDetailId(null)}
        onReject={(listing) => {
          setDetailId(null);
          setRejecting(listing);
          setReason("");
        }}
        onApprove={(listingId) => approve.mutate(listingId)}
        approving={approve.isPending}
      />

      <Modal
        open={rejecting !== null}
        title="Từ chối tin đăng"
        description={rejecting?.title}
        onClose={() => setRejecting(null)}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRejecting(null)}
              className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted"
            >
              Huỷ
            </button>
            <button
              type="button"
              disabled={reject.isPending || reason.trim().length < 3}
              onClick={() => {
                if (rejecting === null) return;
                reject.mutate({ listingId: rejecting.id, reason: reason.trim() });
              }}
              className="inline-flex items-center gap-2 rounded-lg bg-destructive px-3 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90 disabled:opacity-60"
            >
              {reject.isPending ? <Loader2 className="size-4 animate-spin" /> : null}
              Xác nhận từ chối
            </button>
          </div>
        }
      >
        <label
          htmlFor="reject-reason"
          className="text-sm font-medium text-foreground"
        >
          Lý do từ chối
        </label>
        <textarea
          id="reject-reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={4}
          maxLength={500}
          placeholder="VD: Hình ảnh không rõ ràng, thông tin giá không hợp lệ…"
          className="mt-2 w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30"
        />
        <p className="mt-1 text-xs text-muted-foreground">
          Tối thiểu 3 ký tự, tối đa 500 ký tự.
        </p>
      </Modal>
    </div>
  );
}

interface ListingDetailModalProps {
  listingId: number | null;
  onClose: () => void;
  onApprove: (listingId: number) => void;
  onReject: (listing: MyListing) => void;
  approving: boolean;
}

function ListingDetailModal({
  listingId,
  onClose,
  onApprove,
  onReject,
  approving,
}: ListingDetailModalProps) {
  const query = useQuery({
    queryKey: ["admin-listing-detail", listingId],
    queryFn: () => listingApi.getAdminDetail(listingId as number),
    enabled: listingId !== null,
  });

  const detail = query.data ?? null;

  return (
    <Modal
      open={listingId !== null}
      title="Chi tiết tin đăng"
      onClose={onClose}
      className="sm:max-w-3xl"
      footer={
        detail && detail.status === "pending_review" ? (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onReject(detail)}
              className="rounded-lg bg-destructive px-3 py-2 text-sm font-medium text-destructive-foreground transition hover:opacity-90"
            >
              Từ chối
            </button>
            <button
              type="button"
              disabled={approving}
              onClick={() => onApprove(detail.id)}
              className="inline-flex items-center gap-2 rounded-lg bg-status-green-fg px-3 py-2 text-sm font-medium text-white transition hover:opacity-90 disabled:opacity-60"
            >
              {approving ? <Loader2 className="size-4 animate-spin" /> : null}
              Duyệt tin
            </button>
          </div>
        ) : null
      }
    >
      {query.isPending ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-muted-foreground">
          <Loader2 className="size-4 animate-spin" /> Đang tải chi tiết…
        </div>
      ) : detail === null ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Không tải được chi tiết tin đăng.
        </p>
      ) : (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge domain="listing" status={detail.status} />
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
              {categoryLabel(detail.category)}
            </span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                detail.tier === "vip"
                  ? "bg-status-indigo-bg text-status-indigo-fg"
                  : "bg-muted text-muted-foreground",
              )}
            >
              {tierLabel(detail.tier)}
            </span>
          </div>

          <div>
            <h3 className="text-lg font-semibold text-foreground">
              {detail.title}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {detail.address}
              {detail.wardName ? `, ${detail.wardName}` : ""}
              {detail.districtName ? `, ${detail.districtName}` : ""}
              {`, ${detail.provinceName}`}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <InfoTile label="Giá thuê" value={formatMoney(detail.price)} />
            <InfoTile
              label="Tiền cọc"
              value={
                detail.depositAmount ? formatMoney(detail.depositAmount) : "—"
              }
            />
            <InfoTile
              label="Diện tích"
              value={detail.area ? `${detail.area} m²` : "—"}
            />
            <InfoTile label="Lượt xem" value={String(detail.viewCount)} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <InfoTile label="Người đăng (ID)" value={String(detail.userId)} />
            <InfoTile
              label="Nhà / Phòng"
              value={`${detail.houseId ?? "—"} / ${detail.roomId ?? "—"}`}
            />
            <InfoTile label="Liên hệ" value={`${detail.contactName} · ${detail.contactPhone}`} />
            <InfoTile label="Ngày tạo" value={formatDate(detail.createdAt)} />
          </div>

          {detail.rejectReason ? (
            <div className="rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
              Lý do từ chối trước đó: {detail.rejectReason}
            </div>
          ) : null}

          <div>
            <p className="mb-1.5 text-sm font-medium text-foreground">Mô tả</p>
            <p className="whitespace-pre-line rounded-lg bg-muted px-3 py-2 text-sm text-foreground">
              {detail.description}
            </p>
          </div>

          {detail.images.length > 0 ? (
            <div>
              <p className="mb-1.5 text-sm font-medium text-foreground">
                Hình ảnh
              </p>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {detail.images.map((image) => (
                  <a
                    key={image.id}
                    href={image.url ?? "#"}
                    target="_blank"
                    rel="noreferrer"
                    className="aspect-square overflow-hidden rounded-lg border border-border bg-muted"
                  >
                    {image.url ? (
                      <img
                        src={image.url}
                        alt=""
                        className="size-full object-cover"
                      />
                    ) : null}
                  </a>
                ))}
              </div>
            </div>
          ) : null}

          {detail.amenities.length > 0 ? (
            <div>
              <p className="mb-1.5 text-sm font-medium text-foreground">
                Tiện ích
              </p>
              <div className="flex flex-wrap gap-1.5">
                {detail.amenities.map((amenity) => (
                  <span
                    key={amenity.id}
                    className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground"
                  >
                    {amenity.name}
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      )}
    </Modal>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border bg-background px-3 py-2">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-0.5 text-sm font-medium text-foreground">{value}</p>
    </div>
  );
}
