import Link from "next/link";

import { PublicProfileMatches } from "./public-profile-matches";

export function PublicProfileMatchDirectory({
  username,
}: {
  username: string;
}) {
  return (
    <section className="public-profile-directory">
      <Link
        className="back-link"
        href={`/usuarios/${encodeURIComponent(username)}`}
      >
        ← Volver al perfil
      </Link>
      <PublicProfileMatches username={username} variant="directory" />
    </section>
  );
}
