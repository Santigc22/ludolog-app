"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import type { CurrentSessionResponse, GlobalRole } from "@ludoteca/contracts";

import { ACHIEVEMENTS_CHANGED_EVENT } from "../../lib/achievements-attention";
import { getAchievementAttention } from "../../lib/api/achievements";
import { ManagedImage } from "../media/managed-image";
import {
  getCurrentSession,
  logout,
  SESSION_CHANGED_EVENT,
} from "../../lib/api/auth";
import { ApiRequestError } from "../../lib/api/client";
import {
  clearFavoritesAttention,
  FAVORITES_ATTENTION_EVENT,
  favoritesAttentionStorageKey,
  hasFavoritesAttention,
  saveFavoritesAttention,
} from "../../lib/favorites-attention";
import { getOwnProfile } from "../../lib/api/profile";
import { getNotificationAttention } from "../../lib/api/notifications";
import { getSocialAttention } from "../../lib/api/social";
import { NOTIFICATIONS_CHANGED_EVENT } from "../../lib/notifications-attention";
import {
  clearWishlistAttention,
  hasWishlistAttention,
  saveWishlistAttention,
  WISHLIST_ATTENTION_EVENT,
  wishlistAttentionStorageKey,
} from "../../lib/wishlist-attention";

type SessionState = "checking" | "authenticated" | "anonymous";
type NavigationUser = Pick<
  CurrentSessionResponse["user"],
  "username" | "profile"
> & { avatarMediaId: string | null };

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 12.25a4.25 4.25 0 1 0 0-8.5 4.25 4.25 0 0 0 0 8.5Zm-7.5 8c.65-4.08 3.15-6.25 7.5-6.25s6.85 2.17 7.5 6.25" />
    </svg>
  );
}

function SocialCenterIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9.25 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm5.5-.75a2.5 2.5 0 1 0 0-5m-11 14.25c.5-4 2.33-6 5.5-6s5 2 5.5 6m1-6.25c2.75.25 4.25 2 4.5 5.25" />
    </svg>
  );
}

function StatisticsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M5 19V11m7 8V5m7 14v-6M3.5 19.25h17" />
    </svg>
  );
}

function NotificationsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6.5 10a5.5 5.5 0 0 1 11 0c0 5 2 5.5 2 5.5h-15S6.5 15 6.5 10Zm3.5 8.5h4" />
    </svg>
  );
}

function FavoritesIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M20.25 8.75c0 5-8.25 10-8.25 10s-8.25-5-8.25-10A4.25 4.25 0 0 1 12 7.3a4.25 4.25 0 0 1 8.25 1.45Z" />
    </svg>
  );
}

function WishlistIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 4.5h12v15l-6-3.75L6 19.5v-15Z" />
    </svg>
  );
}

function AchievementsIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Zm0 2H4.5v1.5A3.5 3.5 0 0 0 8 11m8-5h3.5v1.5A3.5 3.5 0 0 1 16 11m-4 1.5V17m-3 2h6" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M10.5 5H5.75A1.75 1.75 0 0 0 4 6.75v10.5C4 18.22 4.78 19 5.75 19h4.75M14.5 8l4 4-4 4m4-4H9" />
    </svg>
  );
}

function UserAvatar({ user }: { user: NavigationUser }) {
  const label = user.profile.displayName?.trim() || user.username;
  const fallback = (
    <span className="nav-user-avatar-placeholder" aria-hidden="true">
      {label.charAt(0).toLocaleUpperCase("es")}
    </span>
  );

  return user.avatarMediaId ? (
    <ManagedImage
      mediaId={user.avatarMediaId}
      variant="thumbnail"
      alt=""
      width={48}
      height={48}
      className="nav-user-avatar-image"
      fallback={fallback}
    />
  ) : (
    fallback
  );
}

export function SiteNavigation() {
  const pathname = usePathname();
  const router = useRouter();
  const userMenu = useRef<HTMLDivElement>(null);
  const sessionRequest = useRef(0);
  const [sessionState, setSessionState] = useState<SessionState>("checking");
  const [roles, setRoles] = useState<GlobalRole[]>([]);
  const [user, setUser] = useState<NavigationUser | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [logoutPending, setLogoutPending] = useState(false);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [favoritesAttention, setFavoritesAttention] = useState(false);
  const [wishlistAttention, setWishlistAttention] = useState(false);
  const [socialAttention, setSocialAttention] = useState(false);
  const [notificationsAttention, setNotificationsAttention] = useState(false);
  const [achievementsAttention, setAchievementsAttention] = useState(false);

  useEffect(() => {
    let active = true;

    function refreshSession() {
      const request = ++sessionRequest.current;
      void getCurrentSession()
        .then((response) => {
          if (!active || request !== sessionRequest.current) return;
          setRoles(response.user.roles);
          setUser({
            username: response.user.username,
            profile: response.user.profile,
            avatarMediaId: null,
          });
          setSessionState("authenticated");
          setMenuOpen(false);

          void getOwnProfile()
            .then(({ profile }) => {
              if (!active || request !== sessionRequest.current) return;
              setUser({
                username: profile.username,
                profile: {
                  displayName: profile.displayName,
                  visibility: profile.visibility,
                },
                avatarMediaId: profile.avatarMediaId,
              });
            })
            .catch(() => undefined);
        })
        .catch(() => {
          if (!active || request !== sessionRequest.current) return;
          setRoles([]);
          setUser(null);
          setFavoritesAttention(false);
          setWishlistAttention(false);
          setSocialAttention(false);
          setNotificationsAttention(false);
          setAchievementsAttention(false);
          setSessionState("anonymous");
          setMenuOpen(false);
        });
    }

    refreshSession();
    window.addEventListener(SESSION_CHANGED_EVENT, refreshSession);
    return () => {
      active = false;
      window.removeEventListener(SESSION_CHANGED_EVENT, refreshSession);
    };
  }, [pathname]);

  useEffect(() => {
    if (!menuOpen) return;

    function closeFromOutside(event: PointerEvent) {
      if (
        event.target instanceof Node &&
        !userMenu.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    }

    function closeFromKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape") setMenuOpen(false);
    }

    document.addEventListener("pointerdown", closeFromOutside);
    document.addEventListener("keydown", closeFromKeyboard);
    return () => {
      document.removeEventListener("pointerdown", closeFromOutside);
      document.removeEventListener("keydown", closeFromKeyboard);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (sessionState !== "authenticated" || !user) return;

    const username = user.username;
    const storageKey = favoritesAttentionStorageKey(username);
    let active = true;

    if (pathname.startsWith("/favoritos")) {
      clearFavoritesAttention(username);
    }
    queueMicrotask(() => {
      if (!active) return;
      setFavoritesAttention(
        pathname.startsWith("/favoritos")
          ? false
          : hasFavoritesAttention(username),
      );
    });

    function handleFavoriteAdded() {
      if (pathname.startsWith("/favoritos")) return;
      saveFavoritesAttention(username);
      setFavoritesAttention(true);
    }

    function handleStorage(event: StorageEvent) {
      if (event.key !== storageKey) return;
      setFavoritesAttention(event.newValue === "1");
    }

    window.addEventListener(FAVORITES_ATTENTION_EVENT, handleFavoriteAdded);
    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      window.removeEventListener(
        FAVORITES_ATTENTION_EVENT,
        handleFavoriteAdded,
      );
      window.removeEventListener("storage", handleStorage);
    };
  }, [pathname, sessionState, user]);

  useEffect(() => {
    if (sessionState !== "authenticated" || !user) return;
    let active = true;

    async function refreshNotificationAttention() {
      try {
        const response = await getNotificationAttention();
        if (active) setNotificationsAttention(response.unreadCount > 0);
      } catch {
        // Notifications do not prevent the rest of the menu from working.
      }
    }

    void refreshNotificationAttention();
    const interval = window.setInterval(
      () => void refreshNotificationAttention(),
      30_000,
    );
    window.addEventListener("focus", refreshNotificationAttention);
    window.addEventListener(
      NOTIFICATIONS_CHANGED_EVENT,
      refreshNotificationAttention,
    );
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshNotificationAttention);
      window.removeEventListener(
        NOTIFICATIONS_CHANGED_EVENT,
        refreshNotificationAttention,
      );
    };
  }, [sessionState, user]);

  useEffect(() => {
    if (sessionState !== "authenticated" || !user) return;
    let active = true;

    async function refreshAchievementAttention() {
      if (pathname.startsWith("/logros")) {
        setAchievementsAttention(false);
        return;
      }
      try {
        const response = await getAchievementAttention();
        if (active) setAchievementsAttention(response.unseenCount > 0);
      } catch {
        // A secondary indicator must not block account navigation.
      }
    }

    void refreshAchievementAttention();
    const interval = window.setInterval(
      () => void refreshAchievementAttention(),
      30_000,
    );
    window.addEventListener("focus", refreshAchievementAttention);
    window.addEventListener(
      ACHIEVEMENTS_CHANGED_EVENT,
      refreshAchievementAttention,
    );
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshAchievementAttention);
      window.removeEventListener(
        ACHIEVEMENTS_CHANGED_EVENT,
        refreshAchievementAttention,
      );
    };
  }, [pathname, sessionState, user]);

  useEffect(() => {
    if (sessionState !== "authenticated" || !user) return;
    let active = true;

    async function refreshSocialAttention() {
      if (pathname.startsWith("/centro-social")) {
        setSocialAttention(false);
        return;
      }
      try {
        const response = await getSocialAttention();
        if (active) {
          setSocialAttention(response.unseenIncomingRequestCount > 0);
        }
      } catch {
        // The menu remains usable if this secondary indicator cannot refresh.
      }
    }

    void refreshSocialAttention();
    const interval = window.setInterval(
      () => void refreshSocialAttention(),
      30_000,
    );
    window.addEventListener("focus", refreshSocialAttention);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshSocialAttention);
    };
  }, [pathname, sessionState, user]);

  useEffect(() => {
    if (sessionState !== "authenticated" || !user) return;

    const username = user.username;
    const storageKey = wishlistAttentionStorageKey(username);
    let active = true;

    if (pathname.startsWith("/lista-de-deseos")) {
      clearWishlistAttention(username);
    }
    queueMicrotask(() => {
      if (!active) return;
      setWishlistAttention(
        pathname.startsWith("/lista-de-deseos")
          ? false
          : hasWishlistAttention(username),
      );
    });

    function handleWishlistAdded() {
      if (pathname.startsWith("/lista-de-deseos")) return;
      saveWishlistAttention(username);
      setWishlistAttention(true);
    }

    function handleStorage(event: StorageEvent) {
      if (event.key !== storageKey) return;
      setWishlistAttention(event.newValue === "1");
    }

    window.addEventListener(WISHLIST_ATTENTION_EVENT, handleWishlistAdded);
    window.addEventListener("storage", handleStorage);
    return () => {
      active = false;
      window.removeEventListener(WISHLIST_ATTENTION_EVENT, handleWishlistAdded);
      window.removeEventListener("storage", handleStorage);
    };
  }, [pathname, sessionState, user]);

  async function handleLogout() {
    setLogoutPending(true);
    setMenuError(null);
    try {
      await logout();
      setRoles([]);
      setUser(null);
      setFavoritesAttention(false);
      setWishlistAttention(false);
      setSocialAttention(false);
      setNotificationsAttention(false);
      setAchievementsAttention(false);
      setSessionState("anonymous");
      setMenuOpen(false);
      router.replace("/");
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 401) {
        setRoles([]);
        setUser(null);
        setFavoritesAttention(false);
        setWishlistAttention(false);
        setSocialAttention(false);
        setNotificationsAttention(false);
        setAchievementsAttention(false);
        setSessionState("anonymous");
        setMenuOpen(false);
        router.replace("/");
      } else {
        setMenuError("No pudimos cerrar la sesión. Inténtalo nuevamente.");
      }
    } finally {
      setLogoutPending(false);
    }
  }

  const canModerate =
    sessionState === "authenticated" &&
    roles.some((role) => role === "MODERATOR" || role === "ADMIN");

  return (
    <nav aria-label="Navegación principal">
      <Link href="/">Inicio</Link>
      <Link href="/catalogo">Catálogo</Link>
      <Link href="/ludotecas">Mis ludotecas</Link>
      {sessionState === "authenticated" ? (
        <>
          <Link href="/partidas">Partidas</Link>
          <Link href="/calendario">Calendario de juegos</Link>
        </>
      ) : null}
      {canModerate ? <Link href="/moderacion">Moderación</Link> : null}
      {sessionState === "authenticated" && user ? (
        <div className="nav-user-menu" ref={userMenu}>
          <button
            className="nav-user-trigger"
            type="button"
            aria-label="Abrir menú de usuario"
            aria-expanded={menuOpen}
            aria-controls="nav-user-menu-panel"
            onClick={() => {
              setMenuError(null);
              setMenuOpen((open) => !open);
            }}
          >
            <UserAvatar user={user} />
          </button>
          {(favoritesAttention ||
            wishlistAttention ||
            socialAttention ||
            notificationsAttention ||
            achievementsAttention) &&
          !menuOpen ? (
            <span
              className="favorites-attention-dot favorites-attention-dot-avatar"
              aria-hidden="true"
            />
          ) : null}
          <span className="sr-only" role="status" aria-live="polite">
            {favoritesAttention ||
            wishlistAttention ||
            socialAttention ||
            notificationsAttention ||
            achievementsAttention
              ? "Tienes novedades por revisar en tu menú de usuario."
              : ""}
          </span>
          {menuOpen ? (
            <div
              className="nav-user-menu-panel"
              id="nav-user-menu-panel"
              aria-label="Menú de usuario"
            >
              <div className="nav-user-identity">
                <span className="nav-user-identity-avatar">
                  <UserAvatar user={user} />
                </span>
                <span>
                  <strong>
                    {user.profile.displayName?.trim() || user.username}
                  </strong>
                  {user.profile.displayName ? (
                    <small>@{user.username}</small>
                  ) : null}
                </span>
              </div>
              <div className="nav-user-menu-options">
                <Link href="/perfil" onNavigate={() => setMenuOpen(false)}>
                  <ProfileIcon />
                  Mi perfil
                </Link>
                <Link
                  className="nav-social-option"
                  href="/centro-social"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <SocialCenterIcon />
                  Centro social
                  {socialAttention ? (
                    <span
                      className="favorites-attention-dot social-attention-dot-menu"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
                <Link
                  href="/estadisticas"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <StatisticsIcon />
                  Estadísticas
                </Link>
                <Link
                  className="nav-notifications-option"
                  href="/notificaciones"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <NotificationsIcon />
                  Notificaciones
                  {notificationsAttention ? (
                    <span
                      className="favorites-attention-dot notifications-attention-dot-menu"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
                <Link
                  className="nav-favorites-option"
                  href="/favoritos"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <FavoritesIcon />
                  Favoritos
                  {favoritesAttention ? (
                    <span
                      className="favorites-attention-dot favorites-attention-dot-menu"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
                <Link
                  className="nav-wishlist-option"
                  href="/lista-de-deseos"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <WishlistIcon />
                  Lista de deseos
                  {wishlistAttention ? (
                    <span
                      className="favorites-attention-dot wishlist-attention-dot-menu"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
                <Link
                  className="nav-achievements-option"
                  href="/logros"
                  onNavigate={() => setMenuOpen(false)}
                >
                  <AchievementsIcon />
                  Logros
                  {achievementsAttention ? (
                    <span
                      className="favorites-attention-dot achievements-attention-dot-menu"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
                <button
                  type="button"
                  disabled={logoutPending}
                  onClick={() => void handleLogout()}
                >
                  <LogoutIcon />
                  {logoutPending ? "Cerrando sesión…" : "Cerrar sesión"}
                </button>
              </div>
              {menuError ? (
                <p className="nav-user-menu-error" role="alert">
                  {menuError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
      {sessionState === "anonymous" ? (
        <Link className="nav-access" href="/acceso">
          Acceder
        </Link>
      ) : null}
    </nav>
  );
}
