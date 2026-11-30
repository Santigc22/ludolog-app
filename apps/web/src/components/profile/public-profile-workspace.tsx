"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import type { PublicProfile } from "@ludoteca/contracts";

import { ApiRequestError } from "../../lib/api/client";
import { getPublicProfile } from "../../lib/api/profile";
import { ManagedImage } from "../media/managed-image";
import { PublicProfileMatches } from "./public-profile-matches";
import { PublicStatisticsPreview } from "../statistics/public-statistics-preview";

type ViewState = "loading" | "ready" | "not-found" | "anonymous" | "error";

export function PublicProfileWorkspace({ username }: { username: string }) {
  const [state, setState] = useState<ViewState>("loading");
  const [profile, setProfile] = useState<PublicProfile | null>(null);

  useEffect(() => {
    let active = true;
    void getPublicProfile(username)
      .then(({ profile: response }) => {
        if (!active) return;
        setProfile(response);
        setState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState(
          error instanceof ApiRequestError && error.status === 401
            ? "anonymous"
            : error instanceof ApiRequestError && error.status === 404
              ? "not-found"
              : "error",
        );
      });
    return () => {
      active = false;
    };
  }, [username]);

  if (state === "loading") {
    return <p className="collection-state">Preparando el perfil…</p>;
  }
  if (state === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para consultar perfiles</h1>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (state === "not-found") {
    return (
      <section className="collection-empty">
        <h1>Este perfil no está disponible</h1>
        <p className="lead">
          Puede ser privado, no tener una amistad contigo o ya no existir.
        </p>
        <Link className="secondary-action link-action" href="/centro-social">
          Volver al Centro social
        </Link>
      </section>
    );
  }
  if (state === "error" || profile === null) {
    return <p className="error-message">No pudimos cargar este perfil.</p>;
  }

  const label = profile.displayName?.trim() || profile.username;
  return (
    <section className="public-profile" aria-labelledby="public-profile-title">
      <Link className="back-link" href="/centro-social">
        ← Centro social
      </Link>
      <div className="public-profile-hero">
        <div className="public-profile-avatar">
          {profile.avatarMediaId ? (
            <ManagedImage
              mediaId={profile.avatarMediaId}
              variant="thumbnail"
              alt={`Avatar de ${label}`}
              width={144}
              height={144}
              className="avatar-image"
            />
          ) : (
            <div className="avatar-placeholder" aria-hidden="true">
              {label.charAt(0).toLocaleUpperCase("es")}
            </div>
          )}
        </div>
        <div>
          <div className="eyebrow">
            {profile.visibility === "PUBLIC"
              ? "Perfil público"
              : "Perfil visible por amistad"}
          </div>
          <h1 id="public-profile-title">{label}</h1>
          <p className="username">@{profile.username}</p>
          {profile.bio ? <p className="lead">{profile.bio}</p> : null}
          {profile.locationText ? (
            <p className="public-profile-location">⌖ {profile.locationText}</p>
          ) : null}
          {profile.publicCollectionCount > 0 ? (
            <a
              className="primary-action link-action"
              href={
                profile.publicCollectionCount > 3
                  ? `/usuarios/${encodeURIComponent(profile.username)}/ludotecas`
                  : "#ludotecas-publicas"
              }
            >
              Ver ludotecas ({profile.publicCollectionCount})
            </a>
          ) : null}
        </div>
      </div>

      <PublicStatisticsPreview
        username={profile.username}
        profileLabel={label}
      />

      <PublicProfileMatches username={profile.username} />

      <section id="ludotecas-publicas" className="public-profile-collections">
        <header>
          <div className="eyebrow">Colección compartida</div>
          <h2>Ludotecas públicas</h2>
          <p>
            Solo aparecen los espacios que {label} decidió publicar. Las
            ludotecas privadas permanecen ocultas incluso para sus amigos.
          </p>
        </header>
        {profile.publicCollectionCount === 0 ? (
          <div className="collection-empty compact-empty">
            <h3>No hay ludotecas públicas</h3>
            <p>Este usuario todavía no comparte ninguna colección.</p>
          </div>
        ) : (
          <>
            <div className="public-profile-collection-grid">
              {profile.collections.map((collection) => (
                <article
                  key={collection.id}
                  className="public-profile-collection-card"
                >
                  <div>
                    <span className="visibility-chip visibility-public">
                      Pública
                    </span>
                    <h3>{collection.name}</h3>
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
            {profile.publicCollectionCount > 3 ? (
              <Link
                className="secondary-action link-action public-profile-see-all"
                href={`/usuarios/${encodeURIComponent(profile.username)}/ludotecas`}
              >
                Ver todas las ludotecas ({profile.publicCollectionCount})
              </Link>
            ) : null}
          </>
        )}
      </section>
    </section>
  );
}
