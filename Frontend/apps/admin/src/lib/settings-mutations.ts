import type { UpdateAppSettingsInput } from "@repo/types";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { adminKeys } from "./query-keys";
import { settingsApi } from "./settings-api";

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: UpdateAppSettingsInput) => settingsApi.update(input),
    onSuccess: (result) => {
      queryClient.setQueryData(adminKeys.settings(), result.settings);
      void queryClient.invalidateQueries({ queryKey: ["public-settings"] });
      void queryClient.invalidateQueries({
        queryKey: adminKeys.dashboard({}).slice(0, 2),
      });
    },
  });
}
