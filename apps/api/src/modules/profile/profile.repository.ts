import type {
  NormalizedUpdateOwnProfileRequest,
  OwnProfile,
  PublicProfile,
} from "@ludoteca/contracts";

import { databasePool } from "../../infrastructure/database/index.js";

type ProfileRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_url: string | null;
  avatar_media_id: string | null;
  location_text: string | null;
  visibility_code: "PRIVATE" | "PUBLIC";
  created_at: Date;
  updated_at: Date;
}>;

function mapProfile(row: ProfileRow): OwnProfile {
  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarUrl: row.avatar_url,
    avatarMediaId: row.avatar_media_id,
    locationText: row.location_text,
    visibility: row.visibility_code,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  };
}

const selectOwnProfile = `
  SELECT profiles.user_id, users.username, profiles.display_name, profiles.bio,
         profiles.avatar_url, profiles.avatar_media_id, profiles.location_text,
         profiles.visibility_code,
         profiles.created_at, profiles.updated_at
  FROM profiles
  INNER JOIN users ON users.id = profiles.user_id`;

export async function findOwnProfile(
  userId: string,
): Promise<OwnProfile | null> {
  const result = await databasePool.query<ProfileRow>(
    `${selectOwnProfile} WHERE profiles.user_id = $1`,
    [userId],
  );
  const row = result.rows[0];

  return row === undefined ? null : mapProfile(row);
}

type PublicProfileRow = Readonly<{
  user_id: string;
  username: string;
  display_name: string | null;
  bio: string | null;
  avatar_media_id: string | null;
  location_text: string | null;
  visibility_code: "PRIVATE" | "PUBLIC";
  is_friend: boolean;
}>;

export async function findPublicProfileForViewer(
  username: string,
  viewerUserId: string,
): Promise<PublicProfile | null> {
  const result = await databasePool.query<PublicProfileRow>(
    `SELECT profiles.user_id, users.username, profiles.display_name,
            profiles.bio, profiles.avatar_media_id, profiles.location_text,
            profiles.visibility_code,
            EXISTS (
              SELECT 1 FROM friendships
              WHERE friendships.status_code = 'ACCEPTED'
                AND (
                  (friendships.requester_user_id = $2
                   AND friendships.addressee_user_id = users.id)
                  OR
                  (friendships.addressee_user_id = $2
                   AND friendships.requester_user_id = users.id)
                )
            ) AS is_friend
     FROM profiles
     INNER JOIN users ON users.id = profiles.user_id
     WHERE lower(users.username) = lower($1)
       AND users.status_code = 'ACTIVE'
       AND (
         profiles.visibility_code = 'PUBLIC'
         OR users.id = $2
         OR EXISTS (
           SELECT 1 FROM friendships
           WHERE friendships.status_code = 'ACCEPTED'
             AND (
               (friendships.requester_user_id = $2
                AND friendships.addressee_user_id = users.id)
               OR
               (friendships.addressee_user_id = $2
                AND friendships.requester_user_id = users.id)
             )
         )
       )`,
    [username, viewerUserId],
  );
  const row = result.rows[0];
  if (!row) return null;

  const collections = await databasePool.query<{
    id: string;
    name: string;
    description: string | null;
    copy_count: number;
    updated_at: Date;
  }>(
    `SELECT collections.id, collections.name, collections.description,
            collections.updated_at,
            COUNT(games.id)::integer AS copy_count
     FROM collections
     INNER JOIN collection_members
       ON collection_members.collection_id = collections.id
      AND collection_members.user_id = $1
      AND collection_members.role_code = 'OWNER'
     LEFT JOIN copies
       ON copies.current_collection_id = collections.id
      AND copies.lifecycle_code = 'ACTIVE'
     LEFT JOIN games
       ON games.id = copies.game_id
      AND games.visibility_code = 'PUBLIC'
      AND games.moderation_status_code = 'APPROVED'
     WHERE collections.status_code = 'ACTIVE'
       AND collections.visibility_code = 'PUBLIC'
     GROUP BY collections.id
     ORDER BY collections.updated_at DESC, collections.id DESC`,
    [row.user_id],
  );

  return {
    userId: row.user_id,
    username: row.username,
    displayName: row.display_name,
    bio: row.bio,
    avatarMediaId: row.avatar_media_id,
    locationText: row.location_text,
    visibility: row.visibility_code,
    isFriend: row.is_friend,
    collections: collections.rows.map((collection) => ({
      id: collection.id,
      name: collection.name,
      description: collection.description,
      copyCount: collection.copy_count,
      updatedAt: collection.updated_at.toISOString(),
    })),
  };
}

export async function updateOwnProfile(
  userId: string,
  input: NormalizedUpdateOwnProfileRequest,
): Promise<OwnProfile | null> {
  const assignments: string[] = [];
  const values: unknown[] = [];
  const fields = [
    ["displayName", "display_name"],
    ["bio", "bio"],
    ["avatarUrl", "avatar_url"],
    ["locationText", "location_text"],
    ["visibility", "visibility_code"],
  ] as const;

  for (const [property, column] of fields) {
    if (Object.hasOwn(input, property)) {
      values.push(input[property]);
      assignments.push(`${column} = $${values.length}`);
    }
  }

  values.push(userId);
  await databasePool.query(
    `UPDATE profiles
     SET ${assignments.join(", ")}, updated_at = CURRENT_TIMESTAMP
     WHERE user_id = $${values.length}`,
    values,
  );

  return findOwnProfile(userId);
}
