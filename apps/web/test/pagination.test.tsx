import { fireEvent, render, screen } from "@testing-library/react";
import { expect, test, vi } from "vitest";

import {
  Pagination,
  paginationItems,
} from "../src/components/layout/pagination";

test("shows the current page, five following shortcuts and the last page", () => {
  expect(paginationItems(1, 100)).toEqual([1, 2, 3, 4, 5, 6, "ellipsis", 100]);
  const onPageChange = vi.fn();
  render(
    <Pagination
      currentPage={1}
      totalPages={100}
      ariaLabel="Paginación de prueba"
      onPageChange={onPageChange}
    />,
  );

  expect(
    screen.getByRole("button", { name: "Página 1, actual" }),
  ).toHaveAttribute("aria-current", "page");
  expect(
    screen.getByRole("button", { name: "Ir a la página 6" }),
  ).toBeVisible();
  expect(
    screen.getByRole("button", { name: "Ir a la página 100" }),
  ).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "Ir a la página 5" }));
  expect(onPageChange).toHaveBeenCalledWith(5);
});

test("moves the shortcut block backwards near the end", () => {
  expect(paginationItems(98, 100)).toEqual([
    1,
    "ellipsis",
    95,
    96,
    97,
    98,
    99,
    100,
  ]);
});
