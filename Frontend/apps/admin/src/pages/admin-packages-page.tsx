import type { AdminBoostPrice, AdminListingPackage } from "@repo/api-client";
import { listingCategoryLabel } from "@repo/formatters";
import {
  DataTable,
  EmptyState,
  ErrorState,
  IconButton,
  MoneyText,
  PageHeader,
  StatusBadge,
  type DataTableColumn,
} from "@repo/ui";
import { useQuery } from "@tanstack/react-query";
import { Package, Pencil, Rocket } from "lucide-react";
import { useState } from "react";
import { ListingTierBadge } from "../components/listing-tier-badge";
import { BoostPriceEditDialog } from "../components/packages/boost-price-edit-dialog";
import { PackageEditDialog } from "../components/packages/package-edit-dialog";
import { listingApi } from "../lib/listing-api";
import { adminKeys } from "../lib/query-keys";

function CatalogSectionHeading({
  title,
  count,
  description,
}: {
  title: string;
  count?: number;
  description: string;
}) {
  return (
    <div className="mb-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
          {title}
        </h2>
        {count !== undefined ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-semibold text-muted-foreground tabular-nums">
            {count}
          </span>
        ) : null}
      </div>
      <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
    </div>
  );
}

export function AdminPackagesPage() {
  const [editingPackage, setEditingPackage] =
    useState<AdminListingPackage | null>(null);
  const [editingBoostPrice, setEditingBoostPrice] =
    useState<AdminBoostPrice | null>(null);

  const packagesQuery = useQuery({
    queryKey: adminKeys.packages(),
    queryFn: () => listingApi.listAdminPackages(),
  });

  const boostPricesQuery = useQuery({
    queryKey: adminKeys.boostPrices(),
    queryFn: () => listingApi.listAdminBoostPrices(),
  });

  const packageColumns: DataTableColumn<AdminListingPackage>[] = [
    {
      key: "code",
      header: "Mã",
      width: "128px",
      cell: (pkg) => (
        <span className="font-mono text-xs whitespace-nowrap text-muted-foreground">
          {pkg.code}
        </span>
      ),
    },
    {
      key: "name",
      header: "Tên gói",
      width: "24%",
      cell: (pkg) => (
        <p
          title={pkg.name}
          className="truncate font-medium text-foreground"
        >
          {pkg.name}
        </p>
      ),
    },
    {
      key: "tier",
      header: "Hạng",
      width: "92px",
      cell: (pkg) => <ListingTierBadge tier={pkg.tier} />,
    },
    {
      key: "category",
      header: "Danh mục",
      width: "156px",
      cell: (pkg) => (
        <span className="text-sm text-muted-foreground">
          {listingCategoryLabel(pkg.category)}
        </span>
      ),
    },
    {
      key: "durationDays",
      header: "Thời hạn",
      width: "104px",
      cell: (pkg) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {pkg.durationDays} ngày
        </span>
      ),
    },
    {
      key: "price",
      header: "Giá",
      align: "right",
      width: "140px",
      cell: (pkg) => <MoneyText value={pkg.price} />,
    },
    {
      key: "isActive",
      header: "Trạng thái",
      width: "124px",
      cell: (pkg) => (
        <StatusBadge
          domain="listing_package"
          status={pkg.isActive ? "active" : "inactive"}
        />
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Sửa gói</span>,
      align: "right",
      width: "56px",
      cell: (pkg) => (
        <IconButton
          size="sm"
          variant="ghost"
          label={`Sửa gói ${pkg.name}`}
          icon={<Pencil aria-hidden />}
          onClick={() => setEditingPackage(pkg)}
        />
      ),
    },
  ];

  const boostPriceColumns: DataTableColumn<AdminBoostPrice>[] = [
    {
      key: "package",
      header: "Gói",
      width: "28%",
      cell: (boostPrice) => (
        <div className="min-w-0">
          <p
            title={boostPrice.packageName}
            className="truncate font-medium text-foreground"
          >
            {boostPrice.packageName}
          </p>
          <p className="font-mono text-[11px] text-muted-foreground">
            {boostPrice.packageCode}
          </p>
        </div>
      ),
    },
    {
      key: "tier",
      header: "Hạng",
      width: "92px",
      cell: (boostPrice) => <ListingTierBadge tier={boostPrice.tier} />,
    },
    {
      key: "price",
      header: "Giá đẩy",
      align: "right",
      width: "150px",
      cell: (boostPrice) =>
        boostPrice.price === null ? (
          <span className="text-xs text-muted-foreground">
            Chưa cấu hình
          </span>
        ) : (
          <MoneyText value={boostPrice.price} />
        ),
    },
    {
      key: "durationDays",
      header: "Số ngày",
      width: "96px",
      cell: (boostPrice) => (
        <span className="text-sm whitespace-nowrap text-muted-foreground">
          {boostPrice.durationDays} ngày
        </span>
      ),
    },
    {
      key: "isActive",
      header: "Trạng thái",
      width: "124px",
      cell: (boostPrice) => (
        <StatusBadge
          domain="listing_package"
          status={boostPrice.isActive ? "active" : "inactive"}
        />
      ),
    },
    {
      key: "actions",
      header: <span className="sr-only">Sửa giá đẩy tin</span>,
      align: "right",
      width: "56px",
      cell: (boostPrice) => (
        <IconButton
          size="sm"
          variant="ghost"
          label={`Sửa giá đẩy tin ${boostPrice.packageCode}`}
          icon={<Pencil aria-hidden />}
          onClick={() => setEditingBoostPrice(boostPrice)}
        />
      ),
    },
  ];

  const packages = packagesQuery.data ?? [];
  const boostPrices = boostPricesQuery.data ?? [];

  return (
    <div>
      <PageHeader
        title="Gói đăng tin & giá đẩy tin"
        description="Cấu hình giá bán gói và giá đẩy tin."
      />

      <div className="space-y-8">
        <section aria-label="Gói đăng tin">
          <CatalogSectionHeading
            title="Gói đăng tin"
            count={
              packagesQuery.isSuccess ? packagesQuery.data.length : undefined
            }
            description="Giá hiển thị chưa gồm VAT. Mã gói được cố định và không thể sửa."
          />

          {packagesQuery.isError ? (
            <ErrorState
              title="Không thể tải danh sách gói đăng tin"
              error={packagesQuery.error}
              onRetry={() => void packagesQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={packageColumns}
              rows={packages}
              rowKey={(pkg) => pkg.id}
              loading={packagesQuery.isPending}
              skeletonRows={6}
              ariaLabel="Danh sách gói đăng tin"
              empty={
                <EmptyState
                  icon={<Package className="size-5" strokeWidth={1.8} />}
                  title="Chưa có gói đăng tin"
                  description="Chưa có gói đăng tin nào được cấu hình."
                />
              }
            />
          )}
        </section>

        <section aria-label="Giá đẩy tin">
          <CatalogSectionHeading
            title="Giá đẩy tin"
            count={
              boostPricesQuery.isSuccess
                ? boostPricesQuery.data.length
                : undefined
            }
            description="Giá đẩy tin được tính riêng cho từng gói. Giá hiển thị chưa gồm VAT."
          />

          {boostPricesQuery.isError ? (
            <ErrorState
              title="Không thể tải bảng giá đẩy tin"
              error={boostPricesQuery.error}
              onRetry={() => void boostPricesQuery.refetch()}
            />
          ) : (
            <DataTable
              columns={boostPriceColumns}
              rows={boostPrices}
              rowKey={(boostPrice) => boostPrice.packageId}
              loading={boostPricesQuery.isPending}
              skeletonRows={4}
              ariaLabel="Danh sách giá đẩy tin"
              empty={
                <EmptyState
                  icon={<Rocket className="size-5" strokeWidth={1.8} />}
                  title="Chưa cấu hình giá đẩy tin"
                  description="Chưa có gói nào được cấu hình giá đẩy tin."
                />
              }
            />
          )}
        </section>
      </div>

      {editingPackage !== null ? (
        <PackageEditDialog
          key={editingPackage.id}
          pkg={editingPackage}
          open
          onOpenChange={(open) => {
            if (!open) setEditingPackage(null);
          }}
        />
      ) : null}

      {editingBoostPrice !== null ? (
        <BoostPriceEditDialog
          key={editingBoostPrice.packageId}
          boostPrice={editingBoostPrice}
          open
          onOpenChange={(open) => {
            if (!open) setEditingBoostPrice(null);
          }}
        />
      ) : null}
    </div>
  );
}
