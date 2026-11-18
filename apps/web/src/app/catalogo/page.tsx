import { GameListQuerySchema } from "@ludoteca/contracts";

import { GameCatalogWorkspace } from "../../components/games/game-catalog-workspace";

function first(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function CatalogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const parsed = GameListQuerySchema.safeParse({
    q: first(params.q),
    mechanic: first(params.mechanic),
    category: first(params.category),
    minPlayers: first(params.minPlayers),
    maxPlayers: first(params.maxPlayers),
    sort: first(params.sort),
    page: first(params.page),
    pageSize: 12,
  });

  return (
    <main className="catalog-layout">
      <GameCatalogWorkspace
        initialQuery={parsed.success ? parsed.data : undefined}
      />
    </main>
  );
}
