import { PublicProfileMatchDetailWorkspace } from "../../../../../components/profile/public-profile-match-detail";

export default async function PublicProfileMatchDetailPage({
  params,
}: {
  params: Promise<{ username: string; matchId: string }>;
}) {
  const { username, matchId } = await params;
  return (
    <main className="profile-layout">
      <PublicProfileMatchDetailWorkspace
        username={username}
        matchId={matchId}
      />
    </main>
  );
}
