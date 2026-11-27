import { GameDetailWorkspace } from "../../../components/games/game-detail-workspace";

export default async function GamePage({
  params,
  searchParams,
}: {
  params: Promise<{ gameId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { gameId } = await params;
  const requestedReturnTo = (await searchParams).returnTo;
  const returnTo = Array.isArray(requestedReturnTo)
    ? requestedReturnTo[0]
    : requestedReturnTo;
  const catalogReturnTo =
    returnTo === "/catalogo" ||
    returnTo === "/favoritos" ||
    returnTo === "/lista-de-deseos" ||
    returnTo?.startsWith("/catalogo?") ||
    returnTo?.startsWith("/ludotecas/")
      ? returnTo
      : "/catalogo";
  return (
    <main className="catalog-layout">
      <GameDetailWorkspace gameId={gameId} catalogReturnTo={catalogReturnTo} />
    </main>
  );
}
