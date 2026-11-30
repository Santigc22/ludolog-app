"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { PublicProfileCollection } from "@ludoteca/contracts";

import { listPublicProfileCollections } from "../../lib/api/profile";
import { Pagination } from "../layout/pagination";

export function PublicProfileCollectionDirectory({
  username,
}: {
  username: string;
}) {
  const [collections, setCollections] = useState<PublicProfileCollection[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let active = true;
    void listPublicProfileCollections(username, { page, pageSize: 12 })
      .then((response) => {
        if (!active) return;
        setCollections(response.collections);
        setTotalPages(response.pagination.totalPages);
        setState("ready");
      })
      .catch(() => {
        if (active) setState("error");
      });
    return () => {
      active = false;
    };
  }, [page, username]);

  return (
    <section className="public-profile-directory">
      <Link
        className="back-link"
        href={`/usuarios/${encodeURIComponent(username)}`}
      >
        ← Volver al perfil
      </Link>
      <header>
        <div className="eyebrow">Colecciones compartidas</div>
        <h1>Ludotecas públicas de @{username}</h1>
        <p>Solo aparecen las ludotecas que este usuario decidió publicar.</p>
      </header>
      {state === "loading" ? (
        <p className="collection-state">Cargando ludotecas…</p>
      ) : null}
      {state === "error" ? (
        <div className="collection-empty compact-empty">
          <h2>No pudimos mostrar estas ludotecas</h2>
          <p>El perfil puede ser privado o ya no estar disponible.</p>
        </div>
      ) : null}
      {state === "ready" && collections.length === 0 ? (
        <div className="collection-empty compact-empty">
          <h2>No hay ludotecas públicas</h2>
          <p>Este usuario todavía no comparte ninguna colección.</p>
        </div>
      ) : null}
      {state === "ready" && collections.length > 0 ? (
        <div className="public-profile-collection-grid">
          {collections.map((collection) => (
            <article
              key={collection.id}
              className="public-profile-collection-card"
            >
              <div>
                <span className="visibility-chip visibility-public">
                  Pública
                </span>
                <h2>{collection.name}</h2>
                <p>{collection.description ?? "Sin descripción."}</p>
              </div>
              <footer>
                <span>
                  {collection.copyCount}{" "}
                  {collection.copyCount === 1 ? "copia" : "copias"}
                </span>
                <Link
                  className="secondary-action link-action"
                  href={`/ludotecas/${collection.id}`}
                >
                  Ver colección
                </Link>
              </footer>
            </article>
          ))}
        </div>
      ) : null}
      {state === "ready" ? (
        <Pagination
          currentPage={page}
          totalPages={totalPages}
          ariaLabel="Paginación de ludotecas públicas"
          onPageChange={(nextPage) => {
            setState("loading");
            setPage(nextPage);
          }}
        />
      ) : null}
    </section>
  );
}
