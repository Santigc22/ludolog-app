import { PublicProfileCollectionDirectory } from "../../../../components/profile/public-profile-collection-directory";

export default async function PublicProfileCollectionsPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <main className="profile-layout">
      <PublicProfileCollectionDirectory username={username} />
    </main>
  );
}
