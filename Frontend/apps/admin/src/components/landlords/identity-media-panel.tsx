import type { AdminLandlordDetail } from "@repo/types";
import { Button, Modal, Skeleton, cn } from "@repo/ui";
import { Eye, ImageOff, RefreshCw, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";

type IdentityMedia = AdminLandlordDetail["identity"]["media"]["front"];

export interface IdentityMediaPanelProps {
  front: IdentityMedia;
  back: IdentityMedia;
  isComplete: boolean;
  missingItems: readonly string[];
  onReload: () => void;
  reloading?: boolean;
}

interface LightboxState {
  label: string;
  url: string;
}

function isSignedUrlExpired(expiresAt: string | null): boolean {
  if (expiresAt === null) return false;

  const timestamp = new Date(expiresAt).getTime();

  return Number.isFinite(timestamp) && timestamp <= Date.now();
}

interface IdentityMediaFrameProps {
  label: string;
  media: IdentityMedia;
  onOpen: () => void;
  onReload: () => void;
  reloading: boolean;
}

function IdentityMediaFrame({
  label,
  media,
  onOpen,
  onReload,
  reloading,
}: IdentityMediaFrameProps) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  const expired = isSignedUrlExpired(media.expiresAt);
  const hasUrl = media.url !== null && !expired;
  const frameClass =
    "relative aspect-[1.586/1] w-full overflow-hidden rounded-lg border border-border bg-muted/40";

  if (!hasUrl || failed) {
    return (
      <div
        className={cn(
          frameClass,
          "flex flex-col items-center justify-center gap-1.5 px-3 text-center",
        )}
      >
        <ImageOff
          className="size-5 text-muted-foreground"
          strokeWidth={1.8}
          aria-hidden
        />
        <p className="text-xs font-medium text-muted-foreground">
          Không tải được ảnh
        </p>
        {expired ? (
          <p className="text-[11px] text-muted-foreground">
            Liên kết ảnh đã hết hạn.
          </p>
        ) : null}
        <Button
          variant="outline"
          size="sm"
          loading={reloading}
          leftIcon={<RefreshCw aria-hidden />}
          onClick={onReload}
        >
          Tải lại hồ sơ
        </Button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Phóng to ảnh CCCD ${label.toLowerCase()}`}
      className={cn(
        frameClass,
        "group block cursor-zoom-in outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
      )}
    >
      {!loaded ? <Skeleton className="absolute inset-0 rounded-none" /> : null}
      <img
        src={media.url ?? ""}
        alt={`Ảnh CCCD ${label.toLowerCase()}`}
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
        className={cn(
          "h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]",
          !loaded && "opacity-0",
        )}
      />
      <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/65 to-transparent px-2.5 py-2 text-[11px] font-medium text-white opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">
        <Eye className="size-3.5" strokeWidth={1.9} aria-hidden />
        Bấm để phóng to
      </span>
    </button>
  );
}

function LightboxImage({ url, label }: { url: string; label: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 px-4 py-12 text-center">
        <ImageOff
          className="size-8 text-muted-foreground"
          strokeWidth={1.6}
          aria-hidden
        />
        <p className="text-sm font-medium text-muted-foreground">
          Không tải được ảnh
        </p>
      </div>
    );
  }

  return (
    <img
      src={url}
      alt={`Ảnh CCCD ${label.toLowerCase()}`}
      onError={() => setFailed(true)}
      className="max-h-[70dvh] max-w-full rounded-lg object-contain"
    />
  );
}

export function IdentityMediaPanel({
  front,
  back,
  isComplete,
  missingItems,
  onReload,
  reloading = false,
}: IdentityMediaPanelProps) {
  const [lightbox, setLightbox] = useState<LightboxState | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const handleReload = () => {
    setReloadNonce((nonce) => nonce + 1);
    onReload();
  };

  const openLightbox = (label: string, media: IdentityMedia) => {
    if (media.url === null || isSignedUrlExpired(media.expiresAt)) return;
    setLightbox({ label, url: media.url });
  };

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Mặt trước
          </p>
          <IdentityMediaFrame
            key={`front-${reloadNonce}-${front.url ?? "none"}-${front.expiresAt ?? "none"}`}
            label="Mặt trước"
            media={front}
            onOpen={() => openLightbox("Mặt trước", front)}
            onReload={handleReload}
            reloading={reloading}
          />
        </div>
        <div className="space-y-1.5">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Mặt sau
          </p>
          <IdentityMediaFrame
            key={`back-${reloadNonce}-${back.url ?? "none"}-${back.expiresAt ?? "none"}`}
            label="Mặt sau"
            media={back}
            onOpen={() => openLightbox("Mặt sau", back)}
            onReload={handleReload}
            reloading={reloading}
          />
        </div>
      </div>

      <p className="mt-2 text-[11px] text-muted-foreground">
        Bấm vào ảnh để phóng to.
      </p>

      <div
        className={cn(
          "mt-4 flex items-start gap-2 rounded-lg px-3 py-2 text-xs leading-relaxed",
          isComplete
            ? "bg-status-green-bg text-status-green-fg"
            : "bg-status-yellow-bg text-status-yellow-fg",
        )}
      >
        {isComplete ? (
          <ShieldCheck
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
        ) : (
          <TriangleAlert
            className="mt-0.5 size-3.5 shrink-0"
            strokeWidth={1.9}
            aria-hidden
          />
        )}
        <div>
          <p className="font-medium">
            Hồ sơ định danh: {isComplete ? "Đầy đủ" : "Chưa đầy đủ"}
          </p>
          {!isComplete ? (
            <p className="mt-0.5">
              {missingItems.length > 0
                ? `Còn thiếu: ${missingItems.join(", ")}.`
                : "Một số thông tin định danh còn thiếu."}
            </p>
          ) : null}
        </div>
      </div>

      <Modal
        open={lightbox !== null}
        onOpenChange={(open) => {
          if (!open) setLightbox(null);
        }}
        title={
          lightbox === null ? undefined : `Ảnh CCCD — ${lightbox.label}`
        }
        description="Bấm Esc hoặc nút đóng để thoát."
        size="2xl"
        className="sm:max-w-4xl"
        footer={
          <Button
            variant="outline"
            size="md"
            onClick={() => setLightbox(null)}
          >
            Đóng
          </Button>
        }
      >
        {lightbox === null ? null : (
          <div className="flex items-center justify-center rounded-lg bg-muted/30 p-2">
            <LightboxImage
              key={lightbox.url}
              url={lightbox.url}
              label={lightbox.label}
            />
          </div>
        )}
      </Modal>
    </>
  );
}
