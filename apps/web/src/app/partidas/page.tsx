import { MatchWorkspace } from "../../components/matches/match-workspace";

import type { MatchStatus } from "@ludoteca/contracts";

const matchStatuses: MatchStatus[] = [
  "PLANNED",
  "COMPLETED",
  "INCOMPLETE",
  "CANCELLED",
];

export default async function MatchesPage({
  searchParams,
}: {
  searchParams: Promise<{
    gameId?: string;
    editionId?: string;
    copyId?: string;
    historyGameId?: string;
    plannedDate?: string;
    status?: string;
    rangeStart?: string;
    rangeEnd?: string;
  }>;
}) {
  const query = await searchParams;
  const initialStatusFilter = matchStatuses.find(
    (status) => status === query.status,
  );
  return (
    <main className="collections-layout">
      <MatchWorkspace
        initialGameId={query.gameId}
        initialEditionId={query.editionId}
        initialCopyId={query.copyId}
        initialHistoryGameId={query.historyGameId}
        initialPlannedDate={query.plannedDate}
        initialStatusFilter={initialStatusFilter}
        initialRangeStart={query.rangeStart}
        initialRangeEnd={query.rangeEnd}
      />
    </main>
  );
}
