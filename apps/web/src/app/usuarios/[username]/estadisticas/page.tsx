import { PublicStatisticsWorkspace } from "../../../../components/statistics/public-statistics-workspace";

export default async function PublicStatisticsPage({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params;
  return (
    <main className="catalog-layout">
      <PublicStatisticsWorkspace username={username} />
    </main>
  );
}
