"use client";

import { useState, type FormEvent } from "react";
import { Button, RatingInput, Textarea } from "@repo/ui";

export interface ReviewFormProps {
  initialRating?: number;
  initialComment?: string | null;
  submitLabel?: string;
  pending?: boolean;
  onSubmit: (input: { rating: number; comment?: string | null }) => void;
  onCancel?: () => void;
}

export function ReviewForm({
  initialRating = 0,
  initialComment = null,
  submitLabel = "Gửi đánh giá",
  pending = false,
  onSubmit,
  onCancel,
}: ReviewFormProps) {
  const [rating, setRating] = useState(initialRating);
  const [comment, setComment] = useState(initialComment ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (rating < 1 || rating > 5) {
      setError("Vui lòng chọn từ 1 đến 5 sao.");
      return;
    }
    setError(null);
    const trimmed = comment.trim();
    onSubmit({
      rating,
      ...(trimmed === "" ? { comment: null } : { comment: trimmed }),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <p className="text-sm font-medium text-foreground">
          Chất lượng chỗ ở
          <span className="ml-0.5 text-destructive" aria-hidden>
            *
          </span>
        </p>
        <RatingInput value={rating} onChange={setRating} disabled={pending} />
      </div>

      <Textarea
        label="Chia sẻ trải nghiệm của bạn"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Điều gì làm bạn hài lòng hoặc cần cải thiện?"
        maxLength={1000}
        hint={`${comment.length}/1000 ký tự`}
        disabled={pending}
      />

      {error !== null ? (
        <p role="alert" className="text-sm font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" loading={pending}>
          {submitLabel}
        </Button>
        {onCancel !== undefined ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={pending}
          >
            Hủy
          </Button>
        ) : null}
      </div>
    </form>
  );
}
