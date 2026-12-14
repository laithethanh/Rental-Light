export type PaginationItem = number | "ellipsis";

/**
 * Trả về danh sách trang cần hiển thị, chèn "ellipsis" khi tổng số trang lớn.
 * Ví dụ (siblingCount = 1): 1 … 4 5 [6] 7 8 … 20
 */
export const buildPaginationRange = (
  current: number,
  total: number,
  siblingCount = 1,
): PaginationItem[] => {
  if (!Number.isFinite(total) || total <= 0) {
    return [];
  }

  const page = Math.min(Math.max(1, Math.floor(current)), total);
  const maxNumbers = siblingCount * 2 + 5;

  if (total <= maxNumbers) {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  const leftSibling = Math.max(page - siblingCount, 1);
  const rightSibling = Math.min(page + siblingCount, total);
  const showLeftEllipsis = leftSibling > 2;
  const showRightEllipsis = rightSibling < total - 1;

  if (!showLeftEllipsis) {
    const leftCount = maxNumbers - 2;
    const items: PaginationItem[] = [];
    for (let value = 1; value <= leftCount; value += 1) {
      items.push(value);
    }
    items.push("ellipsis", total);
    return items;
  }

  if (!showRightEllipsis) {
    const rightCount = maxNumbers - 2;
    const items: PaginationItem[] = [1, "ellipsis"];
    for (let value = total - rightCount + 1; value <= total; value += 1) {
      items.push(value);
    }
    return items;
  }

  const items: PaginationItem[] = [1, "ellipsis"];
  for (let value = leftSibling; value <= rightSibling; value += 1) {
    items.push(value);
  }
  items.push("ellipsis", total);
  return items;
};
