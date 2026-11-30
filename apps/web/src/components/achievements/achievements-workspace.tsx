"use client";

import Link from "next/link";
import { useEffect, useState, type CSSProperties } from "react";

import type {
  Achievement,
  AchievementCatalogResponse,
  AchievementCategory,
} from "@ludoteca/contracts";

import { getAchievements } from "../../lib/api/achievements";
import { ApiRequestError } from "../../lib/api/client";

type ViewState = "loading" | "ready" | "anonymous" | "error";

type CategoryPresentation = Readonly<{
  label: string;
  description: string;
  eyebrow: string;
  unit: string;
  iconPath: string;
}>;

const categoryOrder: AchievementCategory[] = [
  "COLLECTION",
  "MATCHES",
  "VICTORIES",
  "SOCIAL",
];

const categoryPresentation: Record<AchievementCategory, CategoryPresentation> =
  {
    COLLECTION: {
      label: "Colección",
      description:
        "Haz crecer tus ludotecas con títulos diferentes y construye una colección memorable.",
      eyebrow: "Tu ludoteca",
      unit: "juegos",
      iconPath: "M5 5.5h5.5v13H5v-13Zm5.5 1.25H16v11.75h-5.5M16 8h3v10.5h-3",
    },
    MATCHES: {
      label: "Partidas",
      description:
        "Cada partida completada deja una historia más en tu recorrido por LudoLog.",
      eyebrow: "Tu historial",
      unit: "partidas",
      iconPath:
        "M6 4.5h12v15H6v-15Zm3 0V3m6 1.5V3M6 8h12m-9 3.5h2m2 0h2m-6 4h2m2 0h2",
    },
    VICTORIES: {
      label: "Victorias",
      description:
        "Celebra las partidas en las que la estrategia, la fortuna o ambas jugaron a tu favor.",
      eyebrow: "Tus triunfos",
      unit: "victorias",
      iconPath:
        "M8 4h8v4.5a4 4 0 0 1-8 0V4Zm0 2H4.5v1.5A3.5 3.5 0 0 0 8 11m8-5h3.5v1.5A3.5 3.5 0 0 1 16 11m-4 1.5V17m-3 2h6",
    },
    SOCIAL: {
      label: "Comunidad",
      description:
        "Porque una buena mesa se disfruta aún más cuando encuentras personas con quienes compartirla.",
      eyebrow: "Tu comunidad",
      unit: "amistades",
      iconPath:
        "M9.25 11a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Zm5.5-.75a2.5 2.5 0 1 0 0-5m-11 14.25c.5-4 2.33-6 5.5-6s5 2 5.5 6m1-6.25c2.75.25 4.25 2 4.5 5.25",
    },
  };

const integerFormatter = new Intl.NumberFormat("es-CO");
const unlockedDateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

const achievementRules = [
  {
    title: "Títulos diferentes",
    description:
      "Varias copias del mismo juego cuentan como un solo título para los logros de colección.",
  },
  {
    title: "Propiedad activa",
    description:
      "Cuentan juegos activos en ludotecas donde eres propietario; las ludotecas archivadas y copias retiradas no aumentan el progreso.",
  },
  {
    title: "Partidas completadas",
    description:
      "Las planeadas, inconclusas o canceladas no cuentan. Una invitación cuenta cuando la aceptas.",
  },
  {
    title: "Victoria confirmada",
    description:
      "Solo suma una victoria cuando figuras con resultado Victoria en una partida completada.",
  },
  {
    title: "Amistades aceptadas",
    description:
      "Las solicitudes pendientes no cuentan; ambos usuarios progresan cuando la amistad es aceptada.",
  },
  {
    title: "Desbloqueo permanente",
    description:
      "Una insignia conseguida no se pierde aunque después retires un juego, una partida o una amistad.",
  },
] as const;

function categoryId(category: AchievementCategory): string {
  return `logros-${category.toLocaleLowerCase("es")}`;
}

function formatUnlockedAt(value: string): string {
  return unlockedDateFormatter.format(new Date(value)).replace(" de ", " ");
}

function AchievementBadge({
  achievement,
  tier,
}: {
  achievement: Achievement;
  tier: number;
}) {
  const presentation = categoryPresentation[achievement.category];
  return (
    <div
      className="achievement-badge"
      data-category={achievement.category}
      data-unlocked={achievement.unlocked}
      aria-hidden="true"
    >
      <span className="achievement-badge-rim">
        <svg viewBox="0 0 24 24">
          <path d={presentation.iconPath} />
        </svg>
        <small>{String(tier).padStart(2, "0")}</small>
      </span>
      {achievement.unlocked ? (
        <span className="achievement-badge-check">✓</span>
      ) : (
        <span className="achievement-badge-lock">
          <svg viewBox="0 0 24 24">
            <path d="M7.5 10V7.5a4.5 4.5 0 0 1 9 0V10m-10 0h11v9h-11v-9Z" />
          </svg>
        </span>
      )}
    </div>
  );
}

function AchievementCard({
  achievement,
  tier,
}: {
  achievement: Achievement;
  tier: number;
}) {
  const presentation = categoryPresentation[achievement.category];
  const shownProgress = Math.min(achievement.progress, achievement.threshold);
  return (
    <article
      className="achievement-card"
      data-category={achievement.category}
      data-unlocked={achievement.unlocked}
    >
      <AchievementBadge achievement={achievement} tier={tier} />
      <div className="achievement-card-copy">
        <div className="achievement-card-status">
          <span>{achievement.unlocked ? "Conseguido" : "En progreso"}</span>
          {achievement.unlockedAt ? (
            <time dateTime={achievement.unlockedAt}>
              {formatUnlockedAt(achievement.unlockedAt)}
            </time>
          ) : null}
        </div>
        <h3>{achievement.name}</h3>
        <p>{achievement.description}</p>
        <div className="achievement-progress-copy">
          <strong>
            {integerFormatter.format(shownProgress)} de{" "}
            {integerFormatter.format(achievement.threshold)}
          </strong>
          <span>{presentation.unit}</span>
        </div>
        <div
          className="achievement-progress-track"
          role="progressbar"
          aria-label={`Progreso de ${achievement.name}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={achievement.progressPercentage}
        >
          <span
            style={
              {
                "--achievement-progress": `${achievement.progressPercentage}%`,
              } as CSSProperties
            }
          />
        </div>
      </div>
    </article>
  );
}

function AchievementCategorySection({
  category,
  achievements,
}: {
  category: AchievementCategory;
  achievements: Achievement[];
}) {
  const presentation = categoryPresentation[category];
  const unlockedCount = achievements.filter(({ unlocked }) => unlocked).length;
  return (
    <section
      className="achievement-category-section"
      id={categoryId(category)}
      aria-labelledby={`${categoryId(category)}-title`}
      data-category={category}
    >
      <header className="achievement-category-heading">
        <div>
          <div className="eyebrow">{presentation.eyebrow}</div>
          <h2 id={`${categoryId(category)}-title`}>{presentation.label}</h2>
          <p>{presentation.description}</p>
        </div>
        <strong>
          {unlockedCount} / {achievements.length}
          <small>desbloqueados</small>
        </strong>
      </header>
      <div className="achievement-grid">
        {achievements.map((achievement, index) => (
          <AchievementCard
            achievement={achievement}
            key={achievement.code}
            tier={index + 1}
          />
        ))}
      </div>
    </section>
  );
}

function AchievementOverview({
  response,
}: {
  response: AchievementCatalogResponse;
}) {
  const nextAchievement = response.achievements
    .filter(({ unlocked }) => !unlocked)
    .toSorted(
      (left, right) =>
        right.progressPercentage - left.progressPercentage ||
        left.threshold - right.threshold,
    )[0];

  return (
    <section className="achievement-overview" aria-label="Resumen de logros">
      <div
        className="achievement-overall-progress"
        style={
          {
            "--achievement-overall": `${response.summary.progressPercentage}%`,
          } as CSSProperties
        }
      >
        <div>
          <strong>{response.summary.progressPercentage}%</strong>
          <span>completado</span>
        </div>
      </div>
      <div className="achievement-overview-copy">
        <div className="eyebrow">Vitrina personal</div>
        <h2>
          {response.summary.unlockedCount} de {response.summary.totalCount}{" "}
          insignias
        </h2>
        <p>
          Tus logros reconocen lo que ya has construido. Una vez desbloqueada,
          una insignia permanece para siempre en tu recorrido.
        </p>
      </div>
      <div className="achievement-next-goal">
        <span>
          {nextAchievement ? "Siguiente objetivo" : "Colección completa"}
        </span>
        <strong>
          {nextAchievement?.name ?? "Has desbloqueado todas las insignias"}
        </strong>
        {nextAchievement ? (
          <small>
            {nextAchievement.progressPercentage}% completado · faltan{" "}
            {integerFormatter.format(
              Math.max(0, nextAchievement.threshold - nextAchievement.progress),
            )}
          </small>
        ) : (
          <small>Tu vitrina está completa por ahora.</small>
        )}
      </div>
    </section>
  );
}

export function AchievementsWorkspace() {
  const [viewState, setViewState] = useState<ViewState>("loading");
  const [response, setResponse] = useState<AchievementCatalogResponse | null>(
    null,
  );

  useEffect(() => {
    let active = true;
    void getAchievements()
      .then((result) => {
        if (!active) return;
        setResponse(result);
        setViewState("ready");
      })
      .catch((error: unknown) => {
        if (!active) return;
        setViewState(
          error instanceof ApiRequestError && error.status === 401
            ? "anonymous"
            : "error",
        );
      });
    return () => {
      active = false;
    };
  }, []);

  if (viewState === "loading") {
    return <p className="collection-state">Preparando tu vitrina de logros…</p>;
  }
  if (viewState === "anonymous") {
    return (
      <section className="collection-empty">
        <h1>Inicia sesión para ver tus logros</h1>
        <p>Tu progreso e insignias están vinculados a tu cuenta.</p>
        <Link className="primary-action link-action" href="/acceso">
          Ir al acceso
        </Link>
      </section>
    );
  }
  if (viewState === "error" || response === null) {
    return <p className="error-message">No pudimos cargar tus logros.</p>;
  }

  return (
    <section
      className="achievements-workspace"
      aria-labelledby="achievements-title"
    >
      <header className="collection-heading achievements-heading">
        <div>
          <div className="eyebrow">Tu recorrido en LudoLog</div>
          <h1 id="achievements-title">Logros e insignias</h1>
          <p className="lead">
            Cada colección, partida, victoria y amistad deja una marca en tu
            historia.
          </p>
        </div>
      </header>

      <AchievementOverview response={response} />

      <section
        className="achievement-rules"
        aria-labelledby="achievement-rules-title"
      >
        <header>
          <div className="eyebrow">Criterios transparentes</div>
          <h2 id="achievement-rules-title">Cómo se calcula tu progreso</h2>
          <p>
            Las mismas reglas se aplican a todos los usuarios y el sistema evita
            contar dos veces un mismo registro.
          </p>
        </header>
        <ul>
          {achievementRules.map((rule, index) => (
            <li key={rule.title}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <div>
                <strong>{rule.title}</strong>
                <p>{rule.description}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <nav
        className="achievement-category-nav"
        aria-label="Categorías de logros"
      >
        {categoryOrder.map((category) => {
          const achievements = response.achievements.filter(
            (achievement) => achievement.category === category,
          );
          const unlockedCount = achievements.filter(
            ({ unlocked }) => unlocked,
          ).length;
          return (
            <a
              aria-label={`${categoryPresentation[category].label}: ${unlockedCount} de ${achievements.length} desbloqueados`}
              data-category={category}
              href={`#${categoryId(category)}`}
              key={category}
            >
              <span>{categoryPresentation[category].label}</span>
              <strong>
                {unlockedCount}/{achievements.length}
              </strong>
            </a>
          );
        })}
      </nav>

      {categoryOrder.map((category) => (
        <AchievementCategorySection
          achievements={response.achievements.filter(
            (achievement) => achievement.category === category,
          )}
          category={category}
          key={category}
        />
      ))}
    </section>
  );
}
