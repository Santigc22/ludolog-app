import { render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";

import { PublicProfileWorkspace } from "../src/components/profile/public-profile-workspace";
import { ApiRequestError } from "../src/lib/api/client";

const getPublicProfile = vi.fn();

vi.mock("../src/lib/api/profile", () => ({
  getPublicProfile: (...arguments_: unknown[]) =>
    getPublicProfile(...arguments_),
}));

const profile = {
  userId: "4e145b05-1f8c-4b3f-a535-3c474bb55e95",
  username: "laura",
  displayName: "Laura",
  bio: "Eurogames y cooperativos",
  avatarMediaId: null,
  locationText: "Bogotá",
  visibility: "PUBLIC" as const,
  isFriend: false,
  collections: [
    {
      id: "3297a863-b2f0-4746-bfec-e76517342f86",
      name: "Juegos de casa",
      description: "Nuestra estantería familiar",
      copyCount: 8,
      updatedAt: "2026-11-25T20:00:00.000Z",
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  getPublicProfile.mockResolvedValue({ profile });
});

test("shows the public identity and only the collections returned by the API", async () => {
  render(<PublicProfileWorkspace username="laura" />);

  expect(await screen.findByRole("heading", { name: "Laura" })).toBeVisible();
  expect(screen.getByText("@laura")).toBeVisible();
  expect(screen.getByText("Eurogames y cooperativos")).toBeVisible();
  expect(
    screen.getByRole("link", { name: "Ver ludotecas (1)" }),
  ).toHaveAttribute("href", "#ludotecas-publicas");
  expect(screen.getByRole("link", { name: "Ver colección" })).toHaveAttribute(
    "href",
    `/ludotecas/${profile.collections[0]!.id}`,
  );
  expect(screen.getByText("8 copias")).toBeVisible();
});

test("explains an inaccessible private profile without revealing data", async () => {
  getPublicProfile.mockRejectedValue(
    new ApiRequestError(404, "PROFILE_NOT_FOUND"),
  );
  render(<PublicProfileWorkspace username="laura" />);

  expect(
    await screen.findByRole("heading", {
      name: "Este perfil no está disponible",
    }),
  ).toBeVisible();
  expect(screen.queryByText("Eurogames y cooperativos")).toBeNull();
});
