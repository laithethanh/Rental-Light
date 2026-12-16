import { useQuery } from "@tanstack/react-query";
import { fileApi } from "../lib/file-api";
import { queryKeys } from "../lib/query-keys";

export function useSignedFileUrl(mediaId: number | null) {
  return useQuery({
    queryKey: queryKeys.signedFile(mediaId ?? 0),
    queryFn: () => fileApi.getSignedUrl(mediaId as number),
    enabled: mediaId !== null && mediaId > 0,
    staleTime: 5 * 60_000,
    retry: false,
  });
}
