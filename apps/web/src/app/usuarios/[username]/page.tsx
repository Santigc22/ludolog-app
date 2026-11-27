import { PublicProfileWorkspace } from "../../../components/profile/public-profile-workspace";

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <main className="profile-layout">
      <PublicProfileWorkspace username={username} />
    </main>
  );
}
