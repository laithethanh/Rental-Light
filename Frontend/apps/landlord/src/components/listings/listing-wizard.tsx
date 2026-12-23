import type {
  AdminListingDetail,
  CreateListingInput,
  UpdateListingInput,
} from "@repo/api-client";
import { createListingFormSchema } from "@repo/contracts";
import type {
  ListingCategory,
  ListingOrderResult,
  ListingSourceHouse,
  ListingSourceRoom,
} from "@repo/types";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  Textarea,
  TextField,
  toast,
} from "@repo/ui";
import { Select } from "../ui/select";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Info,
  Loader2,
  RefreshCw,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import {
  ApiError,
  getActionErrorMessage,
  getErrorMessage,
  getFieldErrors,
  refreshOnConflict,
} from "../../lib/errors";
import { useOptionalHouseContext } from "../../lib/house-context";
import { useHouseSubscription } from "../../hooks/use-house-subscription";
import { listingApi } from "../../lib/listing-api";
import { cn } from "../../lib/cn";
import { PERMISSION_CODES } from "@repo/types";
import { publicApi } from "../../lib/public-api";
import { queryKeys } from "../../lib/query-keys";
import { usePermissions } from "@repo/ui/vite";
import { PageHeader } from "../ui/page-header";
import { ErrorBlock, LoadingBlock } from "../ui/states";
import { CategoryPicker } from "./category-picker";
import { ListingImageManager, type ListingImageItem } from "./listing-image-manager";
import { ListingOrderResultDialog } from "./listing-order-result-dialog";
import { ListingPreviewCard } from "./listing-preview-card";
import { ListingReadOnlyView } from "./listing-read-only-view";
import { ListingSourcePicker } from "./listing-source-picker";
import {
  LISTING_IMAGE_MAX,
  hasSuccessfulOrder,
  isEditableListingStatus,
  isListingCategoryValue,
  moneyInputValue,
} from "./listing-utils";
import { PackagePickerSheet } from "./package-picker-sheet";

const listingFormSchema = createListingFormSchema.extend({
  districtName: z
    .string()
    .trim()
    .max(100, "Quận/huyện không được vượt quá 100 ký tự.")
    .optional(),
  latitude: z
    .number()
    .min(-90, "Vĩ độ không hợp lệ.")
    .max(90, "Vĩ độ không hợp lệ.")
    .nullable()
    .optional(),
  longitude: z
    .number()
    .min(-180, "Kinh độ không hợp lệ.")
    .max(180, "Kinh độ không hợp lệ.")
    .nullable()
    .optional(),
  amenities: z
    .array(z.number().int().positive())
    .max(30, "Chọn tối đa 30 tiện ích.")
    .optional(),
});

type ListingFormState = {
  houseId: number | null;
  roomId: number | null;
  category: ListingCategory;
  title: string;
  description: string;
  price: string;
  depositAmount: string;
  area: string;
  address: string;
  provinceName: string;
  districtName: string;
  wardName: string;
  latitude: number | null;
  longitude: number | null;
  contactName: string;
  contactPhone: string;
  amenities: number[];
};

const EMPTY_FORM: ListingFormState = {
  houseId: null,
  roomId: null,
  category: "phong_tro",
  title: "",
  description: "",
  price: "",
  depositAmount: "",
  area: "",
  address: "",
  provinceName: "",
  districtName: "",
  wardName: "",
  latitude: null,
  longitude: null,
  contactName: "",
  contactPhone: "",
  amenities: [],
};

const STEPS = [
  { id: 1, label: "Nguồn & loại tin" },
  { id: 2, label: "Nội dung & vị trí" },
  { id: 3, label: "Hình ảnh & xem trước" },
] as const;

const STEP_OF_FIELD: Record<string, number> = {
  houseId: 1,
  roomId: 1,
  category: 1,
  title: 2,
  description: 2,
  price: 2,
  depositAmount: 2,
  area: 2,
  address: 2,
  provinceName: 2,
  districtName: 2,
  wardName: 2,
  latitude: 2,
  longitude: 2,
  contactName: 2,
  contactPhone: 2,
  amenities: 2,
  mediaIds: 3,
};

const toCoord = (
  value: string | null,
  min: number,
  max: number,
): number | null => {
  if (value === null || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed >= min && parsed <= max
    ? parsed
    : null;
};

const formFromDetail = (detail: AdminListingDetail): ListingFormState => ({
  houseId: detail.houseId,
  roomId: detail.roomId,
  category: detail.category,
  title: detail.title,
  description: detail.description,
  price: moneyInputValue(detail.price),
  depositAmount: moneyInputValue(detail.depositAmount),
  area: detail.area === null ? "" : moneyInputValue(detail.area),
  address: detail.address,
  provinceName: detail.provinceName,
  districtName: detail.districtName ?? "",
  wardName: detail.wardName ?? "",
  latitude: toCoord(detail.latitude, -90, 90),
  longitude: toCoord(detail.longitude, -180, 180),
  contactName: detail.contactName,
  contactPhone: detail.contactPhone,
  amenities: detail.amenities.map((amenity) => amenity.id),
});

const imagesFromDetail = (detail: AdminListingDetail): ListingImageItem[] =>
  detail.images
    .slice()
    .sort(
      (a, b) =>
        Number(b.isPrimary) - Number(a.isPrimary) ||
        a.sortOrder - b.sortOrder,
    )
    .map((image) => ({
      id: `media-${image.mediaId}`,
      mediaId: image.mediaId,
      url: image.url ?? "",
    }));

const stepNumber = (value: number): 1 | 2 | 3 =>
  value === 1 ? 1 : value === 2 ? 2 : 3;

export interface ListingWizardProps {
  listingId: number | null;
}

export function ListingWizard({ listingId }: ListingWizardProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const permissions = usePermissions();
  const houseContext = useOptionalHouseContext();
  const isCreate = listingId === null;

  const canView = permissions.has(PERMISSION_CODES.LISTING_VIEW);
  const canCreate = permissions.has(PERMISSION_CODES.LISTING_CREATE);
  const canUpdate = permissions.has(PERMISSION_CODES.LISTING_UPDATE);

  const [form, setForm] = useState<ListingFormState>(EMPTY_FORM);
  const [images, setImages] = useState<ListingImageItem[]>([]);
  const [imagesUploading, setImagesUploading] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [confirmError, setConfirmError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [activeListingId, setActiveListingId] = useState<number | null>(
    listingId,
  );
  const [initialStatus, setInitialStatus] = useState<
    AdminListingDetail["status"] | null
  >(null);
  const [submittingAction, setSubmittingAction] = useState<
    "draft" | "submit" | null
  >(null);
  const [packageSheet, setPackageSheet] = useState<{
    listingId: number;
    mode: "new";
    category: ListingCategory;
    title: string;
  } | null>(null);
  const [orderResult, setOrderResult] = useState<ListingOrderResult | null>(
    null,
  );
  const [orderResultOpen, setOrderResultOpen] = useState(false);
  const orderCreatedFromSheetRef = useRef(false);
  const initializedRef = useRef(false);
  const sourcesInitializedRef = useRef(false);

  const detailQuery = useQuery({
    queryKey: queryKeys.listing(listingId ?? 0),
    queryFn: () => listingApi.getMyListing(listingId ?? 0),
    enabled: listingId !== null && canView,
  });
  const detail = listingId !== null ? detailQuery.data : undefined;

  const detailEditable =
    detail !== undefined &&
    canUpdate &&
    isEditableListingStatus(detail.status);

  const sourcesQuery = useQuery({
    queryKey: queryKeys.listingSources(),
    queryFn: () => listingApi.listMyListingSources(),
    enabled:
      canCreate &&
      (listingId === null || (detail !== undefined && detailEditable)),
    staleTime: 30_000,
  });

  const regionsQuery = useQuery({
    queryKey: queryKeys.regionCatalog(),
    queryFn: () => publicApi.listRegions(),
    staleTime: 5 * 60_000,
  });

  const amenitiesQuery = useQuery({
    queryKey: queryKeys.amenityCatalog(),
    queryFn: () => publicApi.listAmenities(),
    staleTime: 5 * 60_000,
  });

  const regions = regionsQuery.data?.provinces ?? [];
  const amenities = amenitiesQuery.data?.amenities ?? [];
  const sources = sourcesQuery.data?.houses ?? [];

  const subscriptionHouseId = form.houseId ?? detail?.houseId ?? null;
  const houseSubscription = useHouseSubscription(subscriptionHouseId);
  const subscriptionLocked = houseSubscription.locked;

  useEffect(() => {
    if (listingId === null || initializedRef.current) return;
    if (detail === undefined) return;
    initializedRef.current = true;
    setForm(formFromDetail(detail));
    setImages(imagesFromDetail(detail));
    setInitialStatus(detail.status);
    setDirty(false);
  }, [listingId, detail]);

  const clearErrors = useCallback((keys: string[]) => {
    setErrors((previous) => {
      let changed = false;
      const next = { ...previous };
      for (const key of keys) {
        if (key in next) {
          delete next[key];
          changed = true;
        }
      }
      return changed ? next : previous;
    });
  }, []);

  const applySource = useCallback(
    (
      house: ListingSourceHouse,
      room: ListingSourceRoom | null,
      markDirty: boolean,
    ) => {
      setForm((previous) => {
        const next: ListingFormState = {
          ...previous,
          houseId: house.id,
          roomId: room?.id ?? null,
          address: house.address.trim() !== "" ? house.address : previous.address,
          provinceName:
            house.provinceName.trim() !== ""
              ? house.provinceName
              : previous.provinceName,
          districtName: house.districtName ?? "",
          wardName: house.wardName ?? "",
          latitude: toCoord(house.latitude, -90, 90),
          longitude: toCoord(house.longitude, -180, 180),
          contactName:
            house.contactName !== null && house.contactName.trim() !== ""
              ? house.contactName
              : previous.contactName,
          contactPhone:
            house.contactPhone !== null && house.contactPhone.trim() !== ""
              ? house.contactPhone
              : previous.contactPhone,
        };

        if (room !== null) {
          if (isListingCategoryValue(room.propertyType)) {
            next.category = room.propertyType;
          }
          const roomPrice = moneyInputValue(room.priceRoom);
          if (roomPrice !== "") next.price = roomPrice;
          const roomDeposit = moneyInputValue(room.depositAmount);
          if (roomDeposit !== "") next.depositAmount = roomDeposit;
          if (room.area !== null && room.area !== "") {
            next.area = moneyInputValue(room.area);
          }
          next.amenities = room.amenities.map((amenity) => amenity.id);
        } else if (previous.roomId !== null) {
          next.amenities = [];
        }

        return next;
      });

      if (markDirty) {
        setDirty(true);
        clearErrors(["houseId", "roomId"]);
      }
    },
    [clearErrors],
  );

  useEffect(() => {
    if (listingId !== null || sourcesInitializedRef.current) return;
    if (!canCreate) return;
    if (sources.length === 0) return;
    sourcesInitializedRef.current = true;
    const contextHouseId = houseContext?.selectedHouseId ?? null;
    const preferred =
      contextHouseId !== null
        ? sources.find((house) => house.id === contextHouseId)
        : undefined;
    const house = preferred ?? sources[0];
    if (house !== undefined) applySource(house, null, false);
  }, [
    listingId,
    canCreate,
    sources,
    houseContext?.selectedHouseId,
    applySource,
  ]);

  useEffect(() => {
    if (!dirty) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty]);

  const setField = (
    key: keyof ListingFormState,
    value: ListingFormState[keyof ListingFormState],
  ) => {
    setForm((previous) => ({ ...previous, [key]: value }));
    clearErrors([key]);
    setDirty(true);
  };

  const validateCandidate = (): Record<string, string> => {
    const candidate = {
      category: form.category,
      title: form.title,
      description: form.description,
      price: form.price.trim(),
      area: form.area.trim(),
      address: form.address,
      provinceName: form.provinceName,
      contactName: form.contactName,
      contactPhone: form.contactPhone,
      ...(form.roomId === null ? { amenities: form.amenities } : {}),
      ...(form.depositAmount.trim() === ""
        ? {}
        : { depositAmount: form.depositAmount.trim() }),
      ...(form.districtName.trim() === ""
        ? {}
        : { districtName: form.districtName.trim() }),
      ...(form.wardName.trim() === ""
        ? {}
        : { wardName: form.wardName.trim() }),
      ...(form.houseId === null ? {} : { houseId: form.houseId }),
      ...(form.roomId === null ? {} : { roomId: form.roomId }),
      ...(form.latitude !== null && form.longitude !== null
        ? { latitude: form.latitude, longitude: form.longitude }
        : {}),
    };

    const result = listingFormSchema.safeParse(candidate);
    const nextErrors: Record<string, string> = {};
    if (!result.success) {
      for (const issue of result.error.issues) {
        const key =
          typeof issue.path[0] === "string" ? issue.path[0] : "";
        if (key !== "" && nextErrors[key] === undefined) {
          nextErrors[key] = issue.message;
        }
      }
    }

    if (listingId === null && form.houseId === null) {
      nextErrors.houseId = "Vui lòng chọn nhà cho tin đăng.";
    }

    return nextErrors;
  };

  const buildCreateInput = (): CreateListingInput => ({
    category: form.category,
    title: form.title.trim(),
    description: form.description.trim(),
    price: form.price.trim(),
    area: form.area.trim(),
    address: form.address.trim(),
    provinceName: form.provinceName.trim(),
    contactName: form.contactName.trim(),
    contactPhone: form.contactPhone.trim(),
    ...(form.roomId === null ? { amenities: form.amenities } : {}),
    mediaIds: images.map((item) => item.mediaId),
    ...(form.depositAmount.trim() === ""
      ? {}
      : { depositAmount: form.depositAmount.trim() }),
    ...(form.districtName.trim() === ""
      ? {}
      : { districtName: form.districtName.trim() }),
    ...(form.wardName.trim() === ""
      ? {}
      : { wardName: form.wardName.trim() }),
    ...(form.houseId === null ? {} : { houseId: form.houseId }),
    ...(form.roomId === null ? {} : { roomId: form.roomId }),
    ...(form.latitude !== null && form.longitude !== null
      ? { latitude: form.latitude, longitude: form.longitude }
      : {}),
  });

  const buildUpdateInput = (): UpdateListingInput => ({
    category: form.category,
    title: form.title.trim(),
    description: form.description.trim(),
    price: form.price.trim(),
    area: form.area.trim(),
    address: form.address.trim(),
    provinceName: form.provinceName.trim(),
    contactName: form.contactName.trim(),
    contactPhone: form.contactPhone.trim(),
    ...(form.roomId === null ? { amenities: form.amenities } : {}),
    mediaIds: images.map((item) => item.mediaId),
    depositAmount:
      form.depositAmount.trim() === "" ? null : form.depositAmount.trim(),
    districtName:
      form.districtName.trim() === "" ? null : form.districtName.trim(),
    wardName: form.wardName.trim() === "" ? null : form.wardName.trim(),
    latitude:
      form.latitude !== null && form.longitude !== null ? form.latitude : null,
    longitude:
      form.latitude !== null && form.longitude !== null
        ? form.longitude
        : null,
  });

  const refreshListingConflict = (error: unknown) => {
    if (!refreshOnConflict(queryClient, error, form.houseId)) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
    const id = activeListingId ?? listingId;
    if (id !== null) {
      void queryClient.invalidateQueries({ queryKey: queryKeys.listing(id) });
    }
  };

  const handleSaveError = (error: unknown) => {
    refreshListingConflict(error);
    const rawFieldErrors = getFieldErrors(error);
    const fieldErrors: Record<string, string> = {};
    for (const [key, message] of Object.entries(rawFieldErrors)) {
      const base = key.split(".")[0] ?? key;
      if (fieldErrors[base] === undefined) fieldErrors[base] = message;
    }

    const keys = Object.keys(fieldErrors);
    if (keys.length > 0) {
      setErrors((previous) => ({ ...previous, ...fieldErrors }));
      const firstStep = Math.min(
        ...keys.map((key) => STEP_OF_FIELD[key] ?? 2),
      );
      setStep(stepNumber(firstStep));
    }

    const message = getActionErrorMessage(
      error,
      "Không thể lưu tin đăng",
      "tin đăng hoặc gói đăng tin",
    );
    setGeneralError(message);
    if (keys.length === 0) toast.error(message);
  };

  const invalidateListingQueries = async (id: number) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.listings() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.listing(id) }),
    ]);
  };

  const openPackageSheet = (saved: AdminListingDetail) => {
    orderCreatedFromSheetRef.current = false;
    setPackageSheet({
      listingId: saved.id,
      mode: "new",
      category: saved.category,
      title: saved.title,
    });
  };

  const handleSave = async (submit: boolean) => {
    if (submittingAction !== null) return;

    if (subscriptionLocked) {
      setGeneralError(
        "Gói quản lý của nhà đang bị khóa do chưa thanh toán. Vui lòng thanh toán để tiếp tục lưu hoặc gửi duyệt tin đăng.",
      );
      return;
    }

    const nextErrors = validateCandidate();
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstStep = Math.min(
        ...Object.keys(nextErrors).map((key) => STEP_OF_FIELD[key] ?? 2),
      );
      setStep(stepNumber(firstStep));
      return;
    }

    if (imagesUploading) {
      toast.error("Vui lòng đợi ảnh tải lên xong trước khi lưu.");
      return;
    }

    if (!confirmed) {
      setConfirmError(
        "Vui lòng xác nhận thông tin trước khi lưu hoặc gửi duyệt.",
      );
      setStep(3);
      return;
    }

    setErrors({});
    setConfirmError(null);
    setGeneralError(null);
    const targetListingId = activeListingId;
    const isCreating = targetListingId === null;
    setSubmittingAction(submit ? "submit" : "draft");

    try {
      const saved =
        targetListingId === null
          ? await listingApi.createListing(buildCreateInput())
          : await listingApi.updateListing(targetListingId, buildUpdateInput());

      setActiveListingId(saved.id);
      setInitialStatus(saved.status);
      await invalidateListingQueries(saved.id);

      if (!submit) {
        setDirty(false);
        toast.success(isCreating ? "Đã lưu tin nháp." : "Đã lưu thay đổi tin đăng.");
        navigate("/listings");
        return;
      }

      if (hasSuccessfulOrder(saved)) {
        try {
          const submitted = await listingApi.submitListing(saved.id);
          setDirty(false);
          await invalidateListingQueries(saved.id);
          toast.success(
            submitted.status === "published"
              ? "Tin VIP đã được đăng ngay."
              : "Đã gửi duyệt tin đăng.",
          );
          navigate("/listings");
        } catch (error) {
          refreshListingConflict(error);
          const message = getActionErrorMessage(
            error,
            "Không thể gửi duyệt tin đăng",
            "tin đăng hoặc gói đăng tin",
          );
          if (message.toLowerCase().includes("thanh toán")) {
            openPackageSheet(saved);
          } else {
            throw error;
          }
        }
      } else {
        openPackageSheet(saved);
      }
    } catch (error) {
      handleSaveError(error);
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleNext = () => {
    if (step === 1) {
      if (listingId === null && form.houseId === null) {
        setErrors((previous) => ({
          ...previous,
          houseId: "Vui lòng chọn nhà cho tin đăng.",
        }));
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      const nextErrors = validateCandidate();
      if (Object.keys(nextErrors).length > 0) {
        const blockingKeys = Object.keys(nextErrors).filter(
          (key) => (STEP_OF_FIELD[key] ?? 2) < 3,
        );
        if (blockingKeys.length > 0) {
          setErrors(nextErrors);
          const firstStep = Math.min(
            ...blockingKeys.map((key) => STEP_OF_FIELD[key] ?? 2),
          );
          setStep(stepNumber(firstStep));
          return;
        }
      }
      setErrors(nextErrors);
      setStep(3);
    }
  };

  const requestLeave = () => {
    if (dirty) {
      setLeaveConfirmOpen(true);
      return;
    }
    navigate("/listings");
  };

  const handleBack = () => {
    if (step === 1) {
      requestLeave();
      return;
    }
    setStep(stepNumber(step - 1));
  };

  const handlePackageSheetOpenChange = (open: boolean) => {
    if (open) return;
    if (orderCreatedFromSheetRef.current) {
      orderCreatedFromSheetRef.current = false;
      setPackageSheet(null);
      return;
    }
    setPackageSheet(null);
    setDirty(false);
    navigate("/listings");
  };

  const handleOrderResultOpenChange = (open: boolean) => {
    setOrderResultOpen(open);
    if (!open) {
      setOrderResult(null);
      setDirty(false);
      navigate("/listings");
    }
  };

  const handleResultRefresh = () => {
    if (activeListingId !== null) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.listing(activeListingId),
      });
    }
    void queryClient.invalidateQueries({ queryKey: queryKeys.listings() });
    setOrderResultOpen(false);
    setOrderResult(null);
    setDirty(false);
    navigate("/listings");
  };

  const header = (
    <PageHeader
      title={isCreate ? "Tạo tin đăng mới" : "Chỉnh sửa tin đăng"}
      eyebrow="Tin đăng cho thuê"
      breadcrumbs={[
        { label: "Tin đăng", to: "/listings" },
        { label: isCreate ? "Tạo tin đăng" : "Chỉnh sửa" },
      ]}
      description={
        isCreate
          ? "Chọn nguồn nhà/phòng, nhập thông tin và xem trước tin đăng trước khi lưu hoặc gửi duyệt."
          : undefined
      }
    />
  );

  if (permissions.isLoading) {
    return (
      <div className="space-y-5">
        {header}
        <LoadingBlock label="Đang kiểm tra quyền truy cập..." rows={3} />
      </div>
    );
  }

  if (isCreate && !canCreate) {
    return (
      <div className="space-y-5">
        {header}
        <ErrorBlock
          title="Không có quyền truy cập"
          error={
            new ApiError(
              403,
              "Tài khoản của bạn chưa được cấp quyền tạo tin đăng.",
            )
          }
          action={
            <Button variant="outline" size="sm" onClick={() => navigate("/listings")}>
              Quay lại danh sách
            </Button>
          }
        />
      </div>
    );
  }

  if (!isCreate && !canView) {
    return (
      <div className="space-y-5">
        {header}
        <ErrorBlock
          title="Không có quyền truy cập"
          error={
            new ApiError(
              403,
              "Tài khoản của bạn chưa được cấp quyền xem tin đăng.",
            )
          }
          action={
            <Button variant="outline" size="sm" onClick={() => navigate("/listings")}>
              Quay lại danh sách
            </Button>
          }
        />
      </div>
    );
  }

  if (!isCreate) {
    if (detailQuery.isLoading) {
      return (
        <div className="space-y-5">
          {header}
          <LoadingBlock label="Đang tải thông tin tin đăng..." rows={4} />
        </div>
      );
    }

    if (detailQuery.isError || detail === undefined) {
      return (
        <div className="space-y-5">
          {header}
          <ErrorBlock
            error={detailQuery.error}
            title="Không tải được tin đăng"
            onRetry={() => void detailQuery.refetch()}
            retrying={detailQuery.isFetching}
            action={
              <Button variant="outline" size="sm" onClick={() => navigate("/listings")}>
                Quay lại danh sách
              </Button>
            }
          />
        </div>
      );
    }

    if (!detailEditable) {
      return <ListingReadOnlyView detail={detail} canUpdate={canUpdate} />;
    }
  }

  if (isCreate) {
    if (sourcesQuery.isLoading) {
      return (
        <div className="space-y-5">
          {header}
          <LoadingBlock label="Đang tải nguồn nhà/phòng..." rows={3} />
        </div>
      );
    }

    if (sourcesQuery.isError) {
      return (
        <div className="space-y-5">
          {header}
          <ErrorBlock
            error={sourcesQuery.error}
            title="Không tải được nguồn nhà/phòng"
            onRetry={() => void sourcesQuery.refetch()}
            retrying={sourcesQuery.isFetching}
          />
        </div>
      );
    }

    if (sources.length === 0) {
      return (
        <div className="space-y-5">
          {header}
          <EmptyState
            icon={<Building2 className="size-5" strokeWidth={1.8} aria-hidden />}
            title="Chưa có nhà hoặc phòng để đăng tin"
            description="Bạn cần có ít nhất một nhà đã được duyệt trước khi tạo tin đăng cho thuê."
            action={
              <Button type="button" onClick={() => navigate("/houses")}>
                Quản lý nhà trọ
              </Button>
            }
          />
        </div>
      );
    }
  }

  const selectedHouse =
    sources.find((house) => house.id === form.houseId) ?? null;
  const selectedRoom =
    selectedHouse?.rooms.find((room) => room.id === form.roomId) ?? null;

  const sourceHouseForDisplay =
    !isCreate && detail !== undefined
      ? (sources.find((house) => house.id === detail.houseId) ?? null)
      : selectedHouse;
  const sourceRoomForDisplay =
    !isCreate && detail !== undefined
      ? (sourceHouseForDisplay?.rooms.find((room) => room.id === detail.roomId) ??
        null)
      : selectedRoom;

  const provinces = regions;
  const selectedProvince = provinces.find(
    (province) => province.name === form.provinceName,
  );
  const wards = selectedProvince?.wards ?? [];

  const amenityNames = form.amenities
    .map((id) => amenities.find((amenity) => amenity.id === id)?.name)
    .filter((name): name is string => name !== undefined);

  const roomAmenitiesForDisplay = selectedRoom?.amenities ?? null;
  const previewAmenityNames =
    form.roomId !== null && roomAmenitiesForDisplay !== null
      ? roomAmenitiesForDisplay.map((amenity) => amenity.name)
      : amenityNames;

  const canSubmitStatus =
    initialStatus === null ||
    initialStatus === "draft" ||
    initialStatus === "rejected";

  const busy = submittingAction !== null;

  const handleProvinceChange = (value: string) => {
    const province = provinces.find((item) => item.name === value);
    setForm((previous) => ({
      ...previous,
      provinceName: value,
      wardName: "",
      districtName: "",
      latitude: province !== undefined ? province.latitude : null,
      longitude: province !== undefined ? province.longitude : null,
    }));
    clearErrors(["provinceName"]);
    setDirty(true);
  };

  const handleWardChange = (value: string) => {
    const ward = wards.find((item) => item.name === value);
    setForm((previous) => ({
      ...previous,
      wardName: value,
      ...(ward !== undefined
        ? { latitude: ward.latitude, longitude: ward.longitude }
        : {}),
    }));
    clearErrors(["wardName"]);
    setDirty(true);
  };

  const toggleAmenity = (id: number) => {
    if (form.roomId !== null) return;
    setForm((previous) => {
      const active = previous.amenities.includes(id);
      if (active) {
        return {
          ...previous,
          amenities: previous.amenities.filter((item) => item !== id),
        };
      }
      if (previous.amenities.length >= 30) return previous;
      return { ...previous, amenities: [...previous.amenities, id] };
    });
    clearErrors(["amenities"]);
    setDirty(true);
  };

  return (
    <div className="space-y-5">
      {header}

      <ol
        aria-label="Các bước tạo tin đăng"
        className="surface-panel flex items-center gap-2 p-3 sm:gap-3 sm:p-4"
      >
        {STEPS.map((item, index) => {
          const active = step === item.id;
          const done = step > item.id;

          return (
            <li
              key={item.id}
              className="flex min-w-0 flex-1 items-center gap-2"
            >
              <button
                type="button"
                disabled={item.id >= step || busy}
                onClick={() => setStep(item.id)}
                className={cn(
                  "flex min-w-0 items-center gap-2 rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default",
                )}
              >
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold",
                    active
                      ? "bg-primary text-primary-foreground"
                      : done
                        ? "bg-primary/15 text-primary"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {done ? (
                    <Check className="size-3.5" strokeWidth={2.4} aria-hidden />
                  ) : (
                    item.id
                  )}
                </span>
                <span
                  className={cn(
                    "truncate text-xs font-medium sm:text-sm",
                    active ? "text-foreground" : "text-muted-foreground",
                    !active && "hidden sm:inline",
                  )}
                >
                  {item.label}
                </span>
              </button>
              {index < STEPS.length - 1 ? (
                <span
                  aria-hidden
                  className={cn(
                    "h-px min-w-2 flex-1",
                    step > item.id ? "bg-primary/50" : "bg-border",
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>

      {generalError !== null ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <p>{generalError}</p>
        </div>
      ) : null}

      {subscriptionLocked ? (
        <div
          role="alert"
          className="flex flex-wrap items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/5 p-3 text-sm leading-relaxed text-destructive"
        >
          <AlertTriangle
            className="mt-0.5 size-4 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
          <p className="min-w-48 flex-1">
            Gói quản lý của nhà đang bị khóa do chưa thanh toán. Vui lòng thanh
            toán để tiếp tục lưu hoặc gửi duyệt tin đăng.
          </p>
          {subscriptionHouseId !== null ? (
            <Link
              to={`/subscription?houseId=${subscriptionHouseId}`}
              className="font-semibold text-primary hover:underline"
            >
              Thanh toán gói quản lý
            </Link>
          ) : null}
        </div>
      ) : null}

      {step === 1 ? (
        <div className="space-y-5">
          {isCreate ? (
            <section className="surface-panel space-y-3 p-4 sm:p-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Nguồn tin
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Chọn nhà hoặc phòng của bạn để điền sẵn địa chỉ, giá thuê và
                  thông tin liên hệ.
                </p>
              </div>

              {errors.houseId !== undefined ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.houseId}
                </p>
              ) : null}
              {errors.roomId !== undefined ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {errors.roomId}
                </p>
              ) : null}

              <ListingSourcePicker
                sources={sources}
                selectedHouseId={form.houseId}
                selectedRoomId={form.roomId}
                onSelect={(house, room) => applySource(house, room, true)}
                disabled={busy}
              />

              {selectedHouse !== null ? (
                <p className="flex items-center gap-1.5 rounded-lg bg-primary/5 px-3 py-2 text-xs font-medium text-primary">
                  <Check className="size-3.5" strokeWidth={2.2} aria-hidden />
                  Đang chọn: {selectedHouse.name}
                  {selectedRoom !== null
                    ? ` · Phòng ${selectedRoom.roomNumber}`
                    : ""}
                </p>
              ) : null}
            </section>
          ) : (
            <section className="surface-panel space-y-2 p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-foreground">Nguồn tin</h2>
              {sourceHouseForDisplay !== null ? (
                <p className="text-sm text-foreground">
                  {sourceHouseForDisplay.name}
                  {sourceRoomForDisplay !== null
                    ? ` · Phòng ${sourceRoomForDisplay.roomNumber}`
                    : ""}
                </p>
              ) : detail?.houseId !== null && detail?.houseId !== undefined ? (
                <p className="text-sm text-foreground">
                  Nhà #{detail.houseId}
                  {detail.roomId !== null ? ` · Phòng #${detail.roomId}` : ""}
                </p>
              ) : (
                <p className="text-sm text-muted-foreground">
                  Tin đăng không gắn với nhà/phòng cụ thể.
                </p>
              )}
              <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
                Nguồn tin không thể thay đổi sau khi tạo.
              </p>
            </section>
          )}

          <section className="surface-panel space-y-3 p-4 sm:p-5">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Loại hình tin đăng
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                Chọn loại hình phù hợp với phòng/nhà bạn cho thuê.
              </p>
            </div>
            <CategoryPicker
              value={form.category}
              onChange={(value) => setField("category", value)}
              disabled={busy}
            />
            {errors.category !== undefined ? (
              <p role="alert" className="text-xs font-medium text-destructive">
                {errors.category}
              </p>
            ) : null}
          </section>
        </div>
      ) : null}

      {step === 2 ? (
        <div className="space-y-5">
          <section className="surface-panel space-y-4 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Nội dung tin đăng
            </h2>

            <TextField
              label="Tiêu đề"
              required
              placeholder="VD: Phòng trọ 25m² gần trường đại học, có ban công"
              value={form.title}
              onChange={(event) => setField("title", event.target.value)}
              error={errors.title}
              hint={`${form.title.length}/255 ký tự · tối thiểu 10 ký tự`}
              maxLength={255}
              disabled={busy}
            />

            <Textarea
              label="Mô tả chi tiết"
              required
              placeholder="Mô tả không gian, tiện ích, điều kiện thuê, giờ giấc..."
              value={form.description}
              onChange={(event) =>
                setField("description", event.target.value)
              }
              error={errors.description}
              hint={`${form.description.length}/20000 ký tự · tối thiểu 20 ký tự`}
              maxLength={20000}
              className="min-h-40"
              disabled={busy}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Giá thuê (VND/tháng)"
                required
                inputMode="decimal"
                placeholder="VD: 3000000"
                value={form.price}
                onChange={(event) => setField("price", event.target.value)}
                error={errors.price}
                hint="Chỉ nhập số, tối đa 2 chữ số thập phân."
                disabled={busy}
              />
              <TextField
                label="Tiền cọc (VND)"
                optional
                inputMode="decimal"
                placeholder="VD: 3000000"
                value={form.depositAmount}
                onChange={(event) =>
                  setField("depositAmount", event.target.value)
                }
                error={errors.depositAmount}
                disabled={busy}
              />
              <TextField
                label="Diện tích (m²)"
                required
                inputMode="decimal"
                placeholder="VD: 25"
                value={form.area}
                onChange={(event) => setField("area", event.target.value)}
                error={errors.area}
                disabled={busy}
              />
              <TextField
                label="Quận/huyện"
                optional
                placeholder="VD: Quận Cầu Giấy"
                value={form.districtName}
                onChange={(event) =>
                  setField("districtName", event.target.value)
                }
                error={errors.districtName}
                maxLength={100}
                disabled={busy}
              />
            </div>
          </section>

          <section className="surface-panel space-y-4 p-4 sm:p-5">
            <h2 className="text-sm font-semibold text-foreground">
              Vị trí &amp; liên hệ
            </h2>

            <TextField
              label="Địa chỉ"
              required
              placeholder="Số nhà, tên đường, khu vực..."
              value={form.address}
              onChange={(event) => setField("address", event.target.value)}
              error={errors.address}
              maxLength={255}
              disabled={busy}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1">
                <Select
                  label="Tỉnh/Thành phố"
                  required
                  value={form.provinceName}
                  onChange={(event) => handleProvinceChange(event.target.value)}
                  error={errors.provinceName}
                  disabled={
                    busy ||
                    (regionsQuery.isLoading && form.provinceName === "")
                  }
                >
                  <option value="">
                    {regionsQuery.isLoading
                      ? "Đang tải tỉnh/thành phố..."
                      : "Chọn tỉnh/thành phố"}
                  </option>
                  {form.provinceName !== "" &&
                  !provinces.some(
                    (province) => province.name === form.provinceName,
                  ) ? (
                    <option value={form.provinceName}>
                      {form.provinceName}
                    </option>
                  ) : null}
                  {provinces.map((province) => (
                    <option key={province.name} value={province.name}>
                      {province.name}
                    </option>
                  ))}
                </Select>
                {regionsQuery.isError ? (
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-destructive">
                    <span
                      title={getErrorMessage(
                        regionsQuery.error,
                        "Không tải được danh sách tỉnh/thành phố. Bạn vẫn có thể nhập theo nguồn tin.",
                      )}
                    >
                      Không tải được danh sách tỉnh/thành phố. Bạn vẫn có thể nhập
                      theo nguồn tin.
                    </span>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
                      onClick={() => void regionsQuery.refetch()}
                      disabled={regionsQuery.isFetching}
                    >
                      {regionsQuery.isFetching ? (
                        <Loader2 className="size-3.5 animate-spin" strokeWidth={1.9} aria-hidden />
                      ) : (
                        <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                      )}
                      Thử lại
                    </button>
                  </div>
                ) : null}
              </div>

              <Select
                label="Phường/Xã"
                optional
                value={form.wardName}
                onChange={(event) => handleWardChange(event.target.value)}
                error={errors.wardName}
                disabled={busy || form.provinceName === ""}
              >
                <option value="">
                  {form.provinceName === ""
                    ? "Chọn tỉnh/thành phố trước"
                    : wards.length === 0
                      ? "Chưa có dữ liệu phường/xã"
                      : "Chọn phường/xã"}
                </option>
                {form.wardName !== "" &&
                !wards.some((ward) => ward.name === form.wardName) ? (
                  <option value={form.wardName}>{form.wardName}</option>
                ) : null}
                {wards.map((ward) => (
                  <option key={ward.name} value={ward.name}>
                    {ward.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                label="Tên người liên hệ"
                required
                placeholder="VD: Nguyễn Văn A"
                value={form.contactName}
                onChange={(event) =>
                  setField("contactName", event.target.value)
                }
                error={errors.contactName}
                maxLength={100}
                disabled={busy}
              />
              <TextField
                label="Số điện thoại liên hệ"
                required
                inputMode="tel"
                placeholder="VD: 0912345678"
                value={form.contactPhone}
                onChange={(event) =>
                  setField("contactPhone", event.target.value)
                }
                error={errors.contactPhone}
                hint="9–15 chữ số, có thể bắt đầu bằng +."
                disabled={busy}
              />
            </div>

            <Field
              label="Tiện ích"
              optional={form.roomId === null}
              hint={
                form.roomId !== null
                  ? "Tiện ích được lấy tự động từ phòng đã chọn. Thay đổi tiện ích tại trang phòng."
                  : "Chọn các tiện ích nổi bật của phòng/nhà (tối đa 30)."
              }
              error={errors.amenities}
            >
              {form.roomId !== null ? (
                roomAmenitiesForDisplay !== null ? (
                  roomAmenitiesForDisplay.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      Phòng chưa có tiện ích nào.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-muted/20 p-3">
                      {roomAmenitiesForDisplay.map((amenity) => (
                        <span
                          key={amenity.id}
                          className="rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary"
                        >
                          {amenity.name}
                        </span>
                      ))}
                    </div>
                  )
                ) : previewAmenityNames.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    {sourcesQuery.isLoading
                      ? "Đang tải tiện ích phòng..."
                      : "Phòng chưa có tiện ích nào."}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-muted/20 p-3">
                    {previewAmenityNames.map((name) => (
                      <span
                        key={name}
                        className="rounded-lg bg-primary/10 px-2.5 py-1.5 text-xs font-medium text-primary"
                      >
                        {name}
                      </span>
                    ))}
                  </div>
                )
              ) : amenitiesQuery.isLoading ? (
                <p className="text-xs text-muted-foreground">
                  Đang tải danh sách tiện ích...
                </p>
              ) : amenitiesQuery.isError ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-destructive">
                  <span
                    title={getErrorMessage(
                      amenitiesQuery.error,
                      "Không tải được danh sách tiện ích. Vui lòng thử lại.",
                    )}
                  >
                    Không tải được danh sách tiện ích.
                  </span>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 font-medium text-primary hover:underline disabled:opacity-60"
                    onClick={() => void amenitiesQuery.refetch()}
                    disabled={amenitiesQuery.isFetching}
                  >
                    {amenitiesQuery.isFetching ? (
                      <Loader2 className="size-3.5 animate-spin" strokeWidth={1.9} aria-hidden />
                    ) : (
                      <RefreshCw className="size-3.5" strokeWidth={1.9} aria-hidden />
                    )}
                    Thử lại
                  </button>
                </div>
              ) : amenities.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Chưa có dữ liệu tiện ích.
                </p>
              ) : (
                <div className="flex max-h-56 flex-wrap gap-2 overflow-y-auto rounded-xl border border-border bg-muted/20 p-3">
                  {amenities.map((amenity) => {
                    const active = form.amenities.includes(amenity.id);
                    return (
                      <button
                        key={amenity.id}
                        type="button"
                        aria-pressed={active}
                        disabled={
                          busy ||
                          (!active && form.amenities.length >= 30)
                        }
                        onClick={() => toggleAmenity(amenity.id)}
                        className={cn(
                          "rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50",
                          active
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-card text-foreground hover:border-primary/40",
                        )}
                      >
                        {amenity.name}
                      </button>
                    );
                  })}
                </div>
              )}
            </Field>
          </section>
        </div>
      ) : null}

      {step === 3 ? (
        <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_400px]">
          <div className="space-y-5">
            <section className="surface-panel space-y-3 p-4 sm:p-5">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  Hình ảnh tin đăng
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                  Ảnh rõ ràng giúp tin đăng thu hút người thuê hơn.
                </p>
              </div>
              <ListingImageManager
                value={images}
                onChange={(next) => {
                  if (next.length > LISTING_IMAGE_MAX) return;
                  setImages(next);
                  setDirty(true);
                }}
                onUploadingChange={setImagesUploading}
                disabled={busy}
                error={errors.mediaIds}
              />
            </section>

            <section className="surface-panel space-y-3 p-4 sm:p-5">
              <h2 className="text-sm font-semibold text-foreground">
                Xác nhận thông tin
              </h2>
              <label className="flex cursor-pointer items-start gap-2 rounded-xl border border-border bg-muted/30 p-3 text-sm leading-relaxed text-foreground">
                <input
                  type="checkbox"
                  checked={confirmed}
                  disabled={busy}
                  onChange={(event) => {
                    setConfirmed(event.target.checked);
                    if (event.target.checked) setConfirmError(null);
                  }}
                  className="mt-0.5 size-4 shrink-0 accent-primary"
                />
                <span>
                  Tôi xác nhận thông tin và hình ảnh đăng tải là chính xác, hợp
                  lệ và không vi phạm quy định đăng tin.
                </span>
              </label>
              {confirmError !== null ? (
                <p role="alert" className="text-xs font-medium text-destructive">
                  {confirmError}
                </p>
              ) : null}
              <p className="flex items-start gap-1.5 text-xs leading-relaxed text-muted-foreground">
                <Info className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.8} aria-hidden />
                {canSubmitStatus
                  ? "Sau khi lưu, bạn sẽ chọn gói đăng tin và thanh toán qua VNPay nếu chưa có gói."
                  : "Tin ở trạng thái này chỉ có thể lưu thay đổi nội dung, chưa thể gửi duyệt lại."}
              </p>
            </section>
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-foreground">
                Xem trước tin đăng
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Đây là cách tin của bạn hiển thị với người thuê.
              </p>
            </div>
            <ListingPreviewCard
              title={form.title}
              category={form.category}
              price={form.price}
              depositAmount={form.depositAmount}
              area={form.area}
              address={form.address}
              provinceName={form.provinceName}
              districtName={form.districtName}
              wardName={form.wardName}
              description={form.description}
              contactName={form.contactName}
              contactPhone={form.contactPhone}
              images={images
                .map((item) => item.url)
                .filter((url) => url !== "")}
              amenities={previewAmenityNames}
            />
          </div>
        </div>
      ) : null}

      <div className="surface-panel sticky bottom-3 z-10 flex flex-wrap items-center justify-between gap-2 p-3 sm:p-4">
        <Button
          type="button"
          variant="outline"
          onClick={handleBack}
          disabled={busy}
          leftIcon={
            step === 1 ? (
              <ArrowLeft className="size-3.5" strokeWidth={1.9} aria-hidden />
            ) : undefined
          }
        >
          {step === 1 ? "Hủy" : "Quay lại"}
        </Button>

        <div className="flex flex-wrap items-center justify-end gap-2">
          {step < 3 ? (
            <Button
              type="button"
              onClick={handleNext}
              disabled={busy}
              rightIcon={
                <ArrowRight className="size-4" strokeWidth={1.9} aria-hidden />
              }
            >
              Tiếp tục
            </Button>
          ) : (
            <>
              <Button
                type="button"
                variant="outline"
                loading={submittingAction === "draft"}
                disabled={busy || imagesUploading || subscriptionLocked}
                onClick={() => void handleSave(false)}
              >
                {isCreate ? "Lưu nháp" : "Lưu thay đổi"}
              </Button>
              {canSubmitStatus ? (
                <Button
                  type="button"
                  loading={submittingAction === "submit"}
                  disabled={busy || imagesUploading || subscriptionLocked}
                  onClick={() => void handleSave(true)}
                >
                  Lưu &amp; gửi duyệt
                </Button>
              ) : null}
            </>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={leaveConfirmOpen}
        onOpenChange={setLeaveConfirmOpen}
        title="Rời khỏi trang?"
        description="Thay đổi chưa lưu sẽ bị mất. Bạn có chắc muốn rời khỏi trang này?"
        confirmLabel="Rời khỏi"
        cancelLabel="Ở lại"
        variant="destructive"
        onConfirm={() => {
          setDirty(false);
          navigate("/listings");
        }}
      />

      {packageSheet !== null ? (
        <PackagePickerSheet
          open
          onOpenChange={handlePackageSheetOpenChange}
          mode={packageSheet.mode}
          category={packageSheet.category}
          listingId={packageSheet.listingId}
          listingTitle={packageSheet.title}
          onOrderCreated={(result) => {
            orderCreatedFromSheetRef.current = true;
            setOrderResult(result);
            setOrderResultOpen(true);
          }}
        />
      ) : null}

      <ListingOrderResultDialog
        open={orderResultOpen}
        onOpenChange={handleOrderResultOpenChange}
        result={orderResult}
        onRefresh={handleResultRefresh}
        refreshing={false}
      />

      {isCreate ? (
        <p className="text-center text-xs text-muted-foreground">
          Cần quản lý nhà/phòng?{" "}
          <Link to="/houses" className="font-medium text-primary hover:underline">
            Đi tới Nhà trọ
          </Link>
        </p>
      ) : null}
    </div>
  );
}
