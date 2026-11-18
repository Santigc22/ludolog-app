type PaginationItem = number | "ellipsis";

export function paginationItems(
  currentPage: number,
  totalPages: number,
): PaginationItem[] {
  if (totalPages <= 1) return [];
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, index) => index + 1);
  }

  const lastPage = Math.max(1, totalPages);
  const safeCurrentPage = Math.min(Math.max(1, currentPage), lastPage);
  const blockStart =
    safeCurrentPage + 5 >= lastPage
      ? Math.max(2, lastPage - 5)
      : safeCurrentPage;
  const blockEnd = Math.min(lastPage, blockStart + 5);
  const pages = Array.from(
    { length: blockEnd - blockStart + 1 },
    (_, index) => blockStart + index,
  );
  const items: PaginationItem[] = [];

  if (blockStart > 1) {
    items.push(1);
    if (blockStart > 2) items.push("ellipsis");
  }
  items.push(...pages);
  if (blockEnd < lastPage) {
    if (blockEnd < lastPage - 1) items.push("ellipsis");
    items.push(lastPage);
  }

  return items;
}

export function Pagination({
  currentPage,
  totalPages,
  ariaLabel,
  onPageChange,
}: {
  currentPage: number;
  totalPages: number;
  ariaLabel: string;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  const items = paginationItems(currentPage, totalPages);

  return (
    <nav className="pagination" aria-label={ariaLabel}>
      <button
        className="secondary-action pagination-direction"
        type="button"
        disabled={currentPage <= 1}
        onClick={() => onPageChange(currentPage - 1)}
      >
        Anterior
      </button>
      <div className="pagination-pages">
        {items.map((item, index) =>
          item === "ellipsis" ? (
            <span
              className="pagination-ellipsis"
              aria-hidden="true"
              key={`ellipsis-${index}`}
            >
              …
            </span>
          ) : (
            <button
              className={`pagination-page${item === currentPage ? " pagination-page-current" : ""}`}
              type="button"
              aria-current={item === currentPage ? "page" : undefined}
              aria-label={
                item === currentPage
                  ? `Página ${item}, actual`
                  : `Ir a la página ${item}`
              }
              disabled={item === currentPage}
              key={item}
              onClick={() => onPageChange(item)}
            >
              {item}
            </button>
          ),
        )}
      </div>
      <button
        className="secondary-action pagination-direction"
        type="button"
        disabled={currentPage >= totalPages}
        onClick={() => onPageChange(currentPage + 1)}
      >
        Siguiente
      </button>
      <span className="pagination-summary">
        Página {currentPage} de {totalPages}
      </span>
    </nav>
  );
}
