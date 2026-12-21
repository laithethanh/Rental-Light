import type {
  ContractOccupantInput,
  ContractStatus,
  CreateContractInput,
  CreateHandoverInput,
  CreateRentChangeInput,
  MoveOutOccupantInput,
  UpdateContractInput,
  UpdateContractOccupantInput,
  UpdateOccupantResidenceInput,
} from "@repo/types";
import { toast } from "@repo/ui";
import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { getErrorMessage, refreshOnConflict, toApiError } from "../lib/errors";
import { contractApi, handoverApi } from "../lib/lease-api";
import { queryKeys } from "../lib/query-keys";

const PAGE_SIZE = 20;

export interface ContractListFilters {
  status?: ContractStatus;
  houseId?: number | null;
}

export function useContracts(filters: ContractListFilters) {
  const houseId = filters.houseId ?? null;

  return useInfiniteQuery({
    queryKey: queryKeys.contractList({
      status: filters.status ?? null,
      houseId,
    }),
    queryFn: ({ pageParam }) =>
      contractApi.listMine({
        page: pageParam,
        limit: PAGE_SIZE,
        ...(filters.status === undefined ? {} : { status: filters.status }),
        ...(houseId === null || houseId <= 0 ? {} : { houseId }),
      }),
    initialPageParam: 1,
    getNextPageParam: (lastPage) => {
      const pagination = lastPage.pagination;
      if (pagination === null) return undefined;
      return pagination.page < pagination.totalPages
        ? pagination.page + 1
        : undefined;
    },
    staleTime: 15_000,
  });
}

export function useContractDetail(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contract(contractId ?? 0),
    queryFn: () => contractApi.get(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 10_000,
  });
}

export function useContractOccupants(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractOccupants(contractId ?? 0),
    queryFn: () => contractApi.listOccupants(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 10_000,
  });
}

export function useContractRentChanges(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractRentChanges(contractId ?? 0),
    queryFn: () => contractApi.listRentChanges(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 10_000,
  });
}

export function useContractHandovers(contractId: number | null) {
  return useQuery({
    queryKey: queryKeys.contractHandovers(contractId ?? 0),
    queryFn: () => contractApi.listHandovers(contractId as number),
    enabled: contractId !== null && contractId > 0,
    staleTime: 10_000,
  });
}

export function useContractActions(contractId?: number | null) {
  const queryClient = useQueryClient();

  const invalidate = async (houseId?: number | null, id?: number | null) => {
    const tasks = [
      queryClient.invalidateQueries({ queryKey: queryKeys.contracts() }),
    ];

    if (id !== undefined && id !== null) {
      tasks.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.contract(id) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.contractOccupants(id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.contractRentChanges(id),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.contractHandovers(id),
        }),
      );
    }

    if (houseId !== undefined && houseId !== null) {
      tasks.push(
        queryClient.invalidateQueries({ queryKey: queryKeys.house(houseId) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseDashboard(houseId),
        }),
        queryClient.invalidateQueries({ queryKey: queryKeys.houseRooms(houseId) }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.houseDeposits(houseId),
        }),
      );
    }

    await Promise.all(tasks);
  };

  const onError = (
    error: unknown,
    action: string,
    houseId?: number | null,
  ) => {
    const conflict = refreshOnConflict(queryClient, error, houseId);
    const conflictMessage = `${action} vì hợp đồng hoặc dữ liệu liên quan vừa được thay đổi ở nơi khác. Dữ liệu đã được làm mới, vui lòng kiểm tra lại.`;
    if (conflict && contractId !== undefined && contractId !== null) {
      void queryClient.invalidateQueries({
        queryKey: queryKeys.contract(contractId),
      });
    }
    toast.error(
      getErrorMessage(error, `${action}. Vui lòng thử lại.`, conflictMessage),
    );
  };

  const create = useMutation({
    mutationFn: (vars: { houseId: number; input: CreateContractInput }) =>
      contractApi.create(vars.houseId, vars.input),
    onSuccess: async (contract, vars) => {
      toast.success(`Đã tạo hợp đồng ${contract.contractCode}.`);
      await invalidate(vars.houseId, contract.id);
    },
    onError: (error, vars) => {
      const apiError = toApiError(error);
      if (apiError.code === "CONTRACT_ROOM_HAS_OPEN_CONTRACT") {
        toast.error(
          "Phòng đã có hợp đồng đang mở. Dữ liệu phòng vừa được làm mới.",
        );
        void queryClient.invalidateQueries({ queryKey: queryKeys.contracts() });
        void queryClient.invalidateQueries({
          queryKey: queryKeys.houseRooms(vars.houseId),
        });
        return;
      }
      if (
        apiError.code === "CONTRACT_TENANT_NOT_FOUND" ||
        apiError.code === "TENANT_NOT_FOUND"
      ) {
        toast.error(
          "Không tìm thấy tài khoản khách thuê với số điện thoại này.",
        );
        return;
      }
      onError(error, "Không thể tạo hợp đồng", vars.houseId);
    },
  });

  const update = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      input: UpdateContractInput;
    }) => contractApi.update(vars.contractId, vars.input),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã cập nhật hợp đồng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể cập nhật hợp đồng", vars.houseId),
  });

  const sendForSignature = useMutation({
    mutationFn: (vars: { contractId: number; houseId: number }) =>
      contractApi.sendForSignature(vars.contractId),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã gửi hợp đồng cho khách thuê ký.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(
        error,
        "Không thể gửi hợp đồng cho khách thuê ký",
        vars.houseId,
      ),
  });

  const uploadSigned = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      mediaId: number;
    }) => contractApi.uploadSigned(vars.contractId, vars.mediaId),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã tải lên hợp đồng đã ký.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể tải lên hợp đồng đã ký", vars.houseId),
  });

  const activate = useMutation({
    mutationFn: (vars: { contractId: number; houseId: number }) =>
      contractApi.activate(vars.contractId),
    onSuccess: async (_contract, vars) => {
      toast.success("Hợp đồng đã có hiệu lực.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể kích hoạt hợp đồng", vars.houseId),
  });

  const cancel = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      reason?: string;
    }) => contractApi.cancel(vars.contractId, { reason: vars.reason }),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã huỷ hợp đồng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể hủy hợp đồng", vars.houseId),
  });

  const finish = useMutation({
    mutationFn: (vars: { contractId: number; houseId: number }) =>
      contractApi.finish(vars.contractId),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã ghi nhận hợp đồng kết thúc.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể ghi nhận hợp đồng kết thúc", vars.houseId),
  });

  const terminate = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      reason?: string;
    }) => contractApi.terminate(vars.contractId, { reason: vars.reason }),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã chấm dứt hợp đồng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể chấm dứt hợp đồng", vars.houseId),
  });

  const liquidate = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      note?: string;
    }) => contractApi.liquidate(vars.contractId, { note: vars.note }),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã thanh lý hợp đồng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể thanh lý hợp đồng", vars.houseId),
  });

  const extend = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      endDate: string;
      newRent?: string;
      effectiveFrom?: string;
      reason?: string;
    }) =>
      contractApi.extend(vars.contractId, {
        endDate: vars.endDate,
        newRent: vars.newRent,
        effectiveFrom: vars.effectiveFrom,
        reason: vars.reason,
      }),
    onSuccess: async (_contract, vars) => {
      toast.success("Đã gia hạn hợp đồng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể gia hạn hợp đồng", vars.houseId),
  });

  const createRentChange = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      input: CreateRentChangeInput;
    }) => contractApi.createRentChange(vars.contractId, vars.input),
    onSuccess: async (_change, vars) => {
      toast.success("Đã thêm lần điều chỉnh giá thuê.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể thêm lần điều chỉnh giá thuê", vars.houseId),
  });

  const addOccupant = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      input: ContractOccupantInput;
    }) => contractApi.addOccupant(vars.contractId, vars.input),
    onSuccess: async (_occupant, vars) => {
      toast.success("Đã thêm người ở.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể thêm người ở", vars.houseId),
  });

  const updateOccupant = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      occupantId: number;
      input: UpdateContractOccupantInput;
    }) =>
      contractApi.updateOccupant(vars.contractId, vars.occupantId, vars.input),
    onSuccess: async (_occupant, vars) => {
      toast.success("Đã cập nhật người ở.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể cập nhật người ở", vars.houseId),
  });

  const moveOutOccupant = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      occupantId: number;
      input: MoveOutOccupantInput;
    }) =>
      contractApi.moveOutOccupant(
        vars.contractId,
        vars.occupantId,
        vars.input,
      ),
    onSuccess: async (_occupant, vars) => {
      toast.success("Đã ghi nhận khách trả phòng.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể ghi nhận khách trả phòng", vars.houseId),
  });

  const updateResidence = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      occupantId: number;
      input: UpdateOccupantResidenceInput;
    }) =>
      contractApi.updateOccupantResidence(
        vars.contractId,
        vars.occupantId,
        vars.input,
      ),
    onSuccess: async (_occupant, vars) => {
      toast.success("Đã cập nhật tình trạng đăng ký tạm trú.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(
        error,
        "Không thể cập nhật tình trạng đăng ký tạm trú",
        vars.houseId,
      ),
  });

  const createHandover = useMutation({
    mutationFn: (vars: {
      contractId: number;
      houseId: number;
      input: CreateHandoverInput;
    }) => contractApi.createHandover(vars.contractId, vars.input),
    onSuccess: async (_handover, vars) => {
      toast.success("Đã tạo biên bản bàn giao.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(error, "Không thể tạo biên bản bàn giao", vars.houseId),
  });

  const signHandover = useMutation({
    mutationFn: (vars: {
      handoverId: number;
      houseId: number;
      contractId: number;
    }) => handoverApi.sign(vars.handoverId),
    onSuccess: async (_handover, vars) => {
      toast.success("Đã ghi nhận chữ ký chủ trọ.");
      await invalidate(vars.houseId, vars.contractId);
    },
    onError: (error, vars) =>
      onError(
        error,
        "Không thể ghi nhận chữ ký chủ trọ trên biên bản bàn giao",
        vars.houseId,
      ),
  });

  return {
    create,
    update,
    sendForSignature,
    uploadSigned,
    activate,
    cancel,
    finish,
    terminate,
    liquidate,
    extend,
    createRentChange,
    addOccupant,
    updateOccupant,
    moveOutOccupant,
    updateResidence,
    createHandover,
    signHandover,
    invalidate,
    currentContractId: contractId ?? null,
  };
}
