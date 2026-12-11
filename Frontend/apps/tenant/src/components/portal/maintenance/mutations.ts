"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CreateMaintenanceInput } from "@repo/api-client";
import type {
  MaintenanceComment,
  MaintenanceRequestDetail,
} from "@repo/types";
import { maintenanceApi } from "@/lib/api-domains";
import { maintenanceQueryKeys } from "./queries";

export function useCreateMaintenance() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: CreateMaintenanceInput) => maintenanceApi.create(input),
    onSuccess: (request) => {
      queryClient.setQueryData(
        maintenanceQueryKeys.detail(request.id),
        request,
      );
      void queryClient.invalidateQueries({ queryKey: ["maintenance", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["overview", "maintenance"] });
    },
  });
}

export function useCancelMaintenance(requestId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: () => maintenanceApi.cancel(requestId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: maintenanceQueryKeys.detail(requestId),
      });
      void queryClient.invalidateQueries({ queryKey: ["maintenance", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["overview", "maintenance"] });
    },
  });
}

export function useAddMaintenanceImages(requestId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (imageMediaIds: number[]) =>
      maintenanceApi.addImages(requestId, imageMediaIds),
    onSuccess: (detail) => {
      queryClient.setQueryData(
        maintenanceQueryKeys.detail(requestId),
        detail,
      );
      void queryClient.invalidateQueries({ queryKey: ["maintenance", "list"] });
      void queryClient.invalidateQueries({ queryKey: ["overview", "maintenance"] });
    },
  });
}

interface CommentContext {
  previous: MaintenanceRequestDetail | undefined;
}

export function useAddMaintenanceComment(
  requestId: number,
  author: { id: number; fullName: string } | null,
) {
  const queryClient = useQueryClient();
  const queryKey = maintenanceQueryKeys.detail(requestId);

  return useMutation<MaintenanceComment, Error, string, CommentContext>({
    mutationFn: (message) => maintenanceApi.addComment(requestId, message),
    onMutate: async (message) => {
      await queryClient.cancelQueries({ queryKey });
      const previous =
        queryClient.getQueryData<MaintenanceRequestDetail>(queryKey);

      if (previous !== undefined && author !== null) {
        const optimistic: MaintenanceComment = {
          id: -Date.now(),
          userId: author.id,
          message,
          createdAt: new Date().toISOString(),
          author: { id: author.id, fullName: author.fullName },
        };

        queryClient.setQueryData<MaintenanceRequestDetail>(queryKey, {
          ...previous,
          comments: [...previous.comments, optimistic],
        });
      }

      return { previous };
    },
    onError: (_error, _message, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSuccess: (comment) => {
      const current =
        queryClient.getQueryData<MaintenanceRequestDetail>(queryKey);

      if (current === undefined) {
        return;
      }

      const withoutOptimistic = current.comments.filter(
        (item) => item.id > 0 || item.message !== comment.message,
      );

      queryClient.setQueryData<MaintenanceRequestDetail>(queryKey, {
        ...current,
        comments: [...withoutOptimistic, comment],
      });
    },
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey });
    },
  });
}
