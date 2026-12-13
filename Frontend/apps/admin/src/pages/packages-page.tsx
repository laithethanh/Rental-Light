import type {
  AdminBoostPrice,
  AdminListingPackage,
  UpdateAdminPackageInput,
  UpdateBoostPriceInput,
} from "@repo/api-client";
import {
  formatMoney,
  LISTING_CATEGORY_META,
  listingCategoryLabel,
  tierLabel,
} from "@repo/formatters";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Loader2, Pencil, XCircle } from "lucide-react";
import { useState } from "react";
import { Modal } from "../components/modal";
import { cn } from "../lib/cn";
import { listingApi } from "../lib/listing-api";

export function PackagesPage() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminListingPackage | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-listing-packages"],
    queryFn: () => listingApi.listAdminPackages(),
  });

  const update = useMutation({
    mutationFn: ({
      packageId,
      input,
    }: {
      packageId: number;
      input: UpdateAdminPackageInput;
    }) => listingApi.updateAdminPackage(packageId, input),
    onSuccess: () => {
      setEditing(null);
      void queryClient.invalidateQueries({
        queryKey: ["admin-listing-packages"],
      });
    },
    onError: () => setError("Không cập nhật được gói. Vui lòng thử lại."),
  });

  const packages = query.data ?? [];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Quản lý thời hạn và giá của các gói đăng tin. Giá hiển thị chưa gồm VAT.
      </p>

      {error ? (
        <div className="flex items-center justify-between rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <XCircle className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải gói…
          </div>
        ) : packages.length === 0 ? (
          <div className="py-16 text-center text-sm text-muted-foreground">
            Chưa có gói đăng tin nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Mã</th>
                  <th className="px-4 py-2.5 font-medium">Tên gói</th>
                  <th className="px-4 py-2.5 font-medium">Loại</th>
                  <th className="px-4 py-2.5 font-medium">Danh mục</th>
                  <th className="px-4 py-2.5 font-medium">Thời hạn</th>
                  <th className="px-4 py-2.5 font-medium">Giá</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right font-medium">Sửa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {packages.map((pkg) => (
                  <tr key={pkg.id} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {pkg.code}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {pkg.name}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-xs font-medium",
                          pkg.tier === "vip"
                            ? "bg-status-indigo-bg text-status-indigo-fg"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        {tierLabel(pkg.tier)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {listingCategoryLabel(pkg.category)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {pkg.durationDays} ngày
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {formatMoney(pkg.price)}
                    </td>
                    <td className="px-4 py-3">
                      {pkg.isActive ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-status-green-fg">
                          <CheckCircle2 className="size-3.5" /> Đang bán
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <XCircle className="size-3.5" /> Tạm ẩn
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setEditing(pkg);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium transition hover:bg-muted"
                      >
                        <Pencil className="size-3.5" /> Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing ? (
        <PackageEditor
          pkg={editing}
          saving={update.isPending}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            update.mutate({ packageId: editing.id, input })
          }
        />
      ) : null}

      <BoostPricesSection />
    </div>
  );
}

function BoostPricesSection() {
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<AdminBoostPrice | null>(null);
  const [error, setError] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ["admin-listing-boost-prices"],
    queryFn: () => listingApi.listAdminBoostPrices(),
  });

  const update = useMutation({
    mutationFn: ({
      packageId,
      input,
    }: {
      packageId: number;
      input: UpdateBoostPriceInput;
    }) => listingApi.updateAdminBoostPrice(packageId, input),
    onSuccess: () => {
      setEditing(null);
      void queryClient.invalidateQueries({
        queryKey: ["admin-listing-boost-prices"],
      });
    },
    onError: () => setError("Không cập nhật được giá đẩy tin. Vui lòng thử lại."),
  });

  const prices = query.data ?? [];

  return (
    <div className="space-y-3 pt-4">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Giá đẩy tin</h2>
        <p className="text-sm text-muted-foreground">
          Giá đẩy tin được tính riêng cho từng gói VIP. Giá hiển thị chưa gồm
          VAT.
        </p>
      </div>

      {error ? (
        <div className="flex items-center justify-between rounded-lg bg-status-red-bg px-3 py-2 text-sm text-status-red-fg">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)}>
            <XCircle className="size-4" />
          </button>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        {query.isPending ? (
          <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Đang tải giá đẩy tin…
          </div>
        ) : prices.length === 0 ? (
          <div className="py-10 text-center text-sm text-muted-foreground">
            Chưa cấu hình giá đẩy tin cho gói nào.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead className="border-b border-border bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Mã gói</th>
                  <th className="px-4 py-2.5 font-medium">Tên gói</th>
                  <th className="px-4 py-2.5 font-medium">Giá đẩy tin</th>
                  <th className="px-4 py-2.5 font-medium">Thời hạn</th>
                  <th className="px-4 py-2.5 font-medium">Trạng thái</th>
                  <th className="px-4 py-2.5 text-right font-medium">Sửa</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {prices.map((price) => (
                  <tr key={price.packageId} className="hover:bg-muted/40">
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                      {price.packageCode}
                    </td>
                    <td className="px-4 py-3 font-medium text-foreground">
                      {price.packageName}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-foreground">
                      {price.price === null ? "—" : formatMoney(price.price)}
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      {price.durationDays} ngày
                    </td>
                    <td className="px-4 py-3">
                      {price.isActive ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-status-green-fg">
                          <CheckCircle2 className="size-3.5" /> Đang bán
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <XCircle className="size-3.5" /> Tạm ẩn
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setError(null);
                          setEditing(price);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs font-medium transition hover:bg-muted"
                      >
                        <Pencil className="size-3.5" /> Sửa
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing ? (
        <BoostPriceEditor
          price={editing}
          saving={update.isPending}
          onClose={() => setEditing(null)}
          onSave={(input) =>
            update.mutate({ packageId: editing.packageId, input })
          }
        />
      ) : null}
    </div>
  );
}

interface BoostPriceEditorProps {
  price: AdminBoostPrice;
  saving: boolean;
  onClose: () => void;
  onSave: (input: UpdateBoostPriceInput) => void;
}

function BoostPriceEditor({
  price,
  saving,
  onClose,
  onSave,
}: BoostPriceEditorProps) {
  const [value, setValue] = useState(price.price ?? "");
  const [durationDays, setDurationDays] = useState(String(price.durationDays));
  const [isActive, setIsActive] = useState(price.isActive);

  const inputClass =
    "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

  const valid =
    value.trim() !== "" &&
    Number(value) >= 0 &&
    Number(durationDays) >= 1 &&
    Number(durationDays) <= 365;

  return (
    <Modal
      open
      title={`Sửa giá đẩy tin ${price.packageCode}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted"
          >
            Huỷ
          </button>
          <button
            type="button"
            disabled={!valid || saving}
            onClick={() =>
              onSave({
                price: String(Number(value)),
                durationDays: Number(durationDays),
                isActive,
              })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Lưu thay đổi
          </button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Giá đẩy tin (VND)</span>
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Thời hạn (ngày)</span>
          <input
            type="number"
            min={1}
            max={365}
            value={durationDays}
            onChange={(event) => setDurationDays(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="size-4 rounded border-border"
          />
          <span className="text-foreground">
            Đang bán (cho phép đẩy tin)
          </span>
        </label>
      </div>
    </Modal>
  );
}

interface PackageEditorProps {
  pkg: AdminListingPackage;
  saving: boolean;
  onClose: () => void;
  onSave: (input: {
    name: string;
    tier: "normal" | "vip";
    category: string | null;
    durationDays: number;
    price: string;
    isActive: boolean;
    sortOrder: number;
  }) => void;
}

function PackageEditor({ pkg, saving, onClose, onSave }: PackageEditorProps) {
  const [name, setName] = useState(pkg.name);
  const [tier, setTier] = useState<"normal" | "vip">(pkg.tier);
  const [category, setCategory] = useState<string>(pkg.category ?? "");
  const [durationDays, setDurationDays] = useState(String(pkg.durationDays));
  const [price, setPrice] = useState(pkg.price);
  const [isActive, setIsActive] = useState(pkg.isActive);
  const [sortOrder, setSortOrder] = useState(String(pkg.sortOrder));

  const inputClass =
    "w-full rounded-lg border border-border bg-card px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/30";

  const valid =
    name.trim().length >= 2 &&
    Number(durationDays) >= 1 &&
    Number(durationDays) <= 365 &&
    price.trim() !== "" &&
    Number(price) >= 0;

  return (
    <Modal
      open
      title={`Sửa gói ${pkg.code}`}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border px-3 py-2 text-sm font-medium transition hover:bg-muted"
          >
            Huỷ
          </button>
          <button
            type="button"
            disabled={!valid || saving}
            onClick={() =>
              onSave({
                name: name.trim(),
                tier,
                category: category === "" ? null : category,
                durationDays: Number(durationDays),
                price: String(Number(price)),
                isActive,
                sortOrder: Number(sortOrder),
              })
            }
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary-hover disabled:opacity-60"
          >
            {saving ? <Loader2 className="size-4 animate-spin" /> : null}
            Lưu thay đổi
          </button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm sm:col-span-2">
          <span className="font-medium text-foreground">Tên gói</span>
          <input
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Loại</span>
          <select
            value={tier}
            onChange={(event) => setTier(event.target.value as "normal" | "vip")}
            className={inputClass}
          >
            <option value="normal">Thường</option>
            <option value="vip">VIP</option>
          </select>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Danh mục</span>
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={inputClass}
          >
            <option value="">Tất cả danh mục</option>
            {LISTING_CATEGORY_META.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Thời hạn (ngày)</span>
          <input
            type="number"
            min={1}
            max={365}
            value={durationDays}
            onChange={(event) => setDurationDays(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Giá (VND)</span>
          <input
            value={price}
            onChange={(event) => setPrice(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="space-y-1 text-sm">
          <span className="font-medium text-foreground">Thứ tự hiển thị</span>
          <input
            type="number"
            min={0}
            max={1000}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            className={inputClass}
          />
        </label>

        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input
            type="checkbox"
            checked={isActive}
            onChange={(event) => setIsActive(event.target.checked)}
            className="size-4 rounded border-border"
          />
          <span className="text-foreground">Đang bán (hiển thị cho người dùng)</span>
        </label>
      </div>
    </Modal>
  );
}
