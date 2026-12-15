import { X } from "lucide-react";
import {
  useId,
  useRef,
  type HTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "../lib/cn";
import { IconButton } from "./icon-button";
import { useOverlay } from "./overlay";

const SIZE_CLASS = {
  sm: "sm:max-w-sm",
  md: "sm:max-w-md",
  lg: "sm:max-w-lg",
  xl: "sm:max-w-xl",
  "2xl": "sm:max-w-2xl",
} as const;

export interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: keyof typeof SIZE_CLASS;
  hideHeader?: boolean;
  hideCloseButton?: boolean;
  closeOnBackdrop?: boolean;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
  footerClassName?: string;
  ariaLabel?: string;
}

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
  hideHeader = false,
  hideCloseButton = false,
  closeOnBackdrop = true,
  className,
  headerClassName,
  bodyClassName,
  footerClassName,
  ariaLabel,
}: ModalProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  const close = () => onOpenChange(false);
  useOverlay(open, close, panelRef);

  if (!open) return null;

  const handleBackdropClick = (event: MouseEvent<HTMLDivElement>) => {
    if (closeOnBackdrop && event.target === event.currentTarget) close();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center p-0 sm:items-center sm:p-4"
    >
      <div
        role="presentation"
        className="absolute inset-0 animate-console-fade-in bg-black/50 backdrop-blur-[1px]"
        aria-hidden="true"
        onClick={handleBackdropClick}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title === undefined ? ariaLabel : undefined}
        aria-labelledby={title !== undefined && !hideHeader ? titleId : undefined}
        aria-describedby={
          description !== undefined && !hideHeader ? descriptionId : undefined
        }
        tabIndex={-1}
        className={cn(
          "relative z-10 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-border bg-card text-card-foreground shadow-pop outline-none animate-console-scale-in sm:rounded-2xl",
          SIZE_CLASS[size],
          className,
        )}
      >
        {!hideHeader ? (
          <div
            className={cn(
              "flex items-start justify-between gap-3 border-b border-border px-5 py-4",
              headerClassName,
            )}
          >
            <div className="min-w-0">
              {title !== undefined ? (
                <h2
                  id={titleId}
                  className="text-base font-semibold tracking-tight text-foreground"
                >
                  {title}
                </h2>
              ) : null}
              {description !== undefined ? (
                <div
                  id={descriptionId}
                  className="mt-1 text-sm leading-relaxed text-muted-foreground"
                >
                  {description}
                </div>
              ) : null}
            </div>
            {hideCloseButton ? null : (
              <IconButton
                size="sm"
                label="Đóng"
                onClick={close}
                className="-mt-1 -mr-1"
                icon={<X strokeWidth={1.9} aria-hidden />}
              />
            )}
          </div>
        ) : null}

        <div
          className={cn(
            "min-h-0 flex-1 overflow-y-auto px-5 py-4",
            bodyClassName,
          )}
        >
          {children}
        </div>

        {footer !== undefined ? (
          <div
            className={cn(
              "flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3.5",
              footerClassName,
            )}
          >
            {footer}
          </div>
        ) : null}
      </div>
    </div>,
    document.body,
  );
}

export interface ModalSectionProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
}

export function ModalSection({
  className,
  children,
  ...props
}: ModalSectionProps) {
  return (
    <div className={cn("space-y-4", className)} {...props}>
      {children}
    </div>
  );
}
