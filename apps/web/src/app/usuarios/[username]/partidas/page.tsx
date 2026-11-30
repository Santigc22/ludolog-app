import { PublicProfileMatchDirectory } from "../../../../components/profile/public-profile-match-directory";

export default async function PublicProfileMatchesPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <main className="profile-layout">
      <PublicProfileMatchDirectory username={username} />
    </main>
  );
}
