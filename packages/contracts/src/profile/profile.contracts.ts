import { z } from "zod";

const nullableTrimmedText = (maximum: number) =>
  z.string().trim().min(1).max(maximum).nullable();
const httpUrl = z
  .url()
  .max(2_048)
  .refine(
    (value) => value.startsWith("http://") || value.startsWith("https://"),
    "URL must use HTTP or HTTPS.",
  );

export const ProfileVisibilitySchema = z.enum(["PRIVATE", "PUBLIC"]);

export const OwnProfileSchema = z.object({
  userId: z.uuid(),
  username: z.string().min(1),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  avatarUrl: httpUrl.nullable(),
  avatarMediaId: z.uuid().nullable(),
  locationText: z.string().nullable(),
  visibility: ProfileVisibilitySchema,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const OwnProfileResponseSchema = z.object({
  profile: OwnProfileSchema,
});

export const PublicProfileCollectionSchema = z.object({
  id: z.uuid(),
  name: z.string().min(1).max(140),
  description: z.string().nullable(),
  copyCount: z.number().int().nonnegative(),
  updatedAt: z.iso.datetime(),
});

export const PublicProfileSchema = z.object({
  userId: z.uuid(),
  username: z.string().min(1),
  displayName: z.string().nullable(),
  bio: z.string().nullable(),
  avatarMediaId: z.uuid().nullable(),
  locationText: z.string().nullable(),
  visibility: ProfileVisibilitySchema,
  isFriend: z.boolean(),
  collections: z.array(PublicProfileCollectionSchema),
});

export const PublicProfileResponseSchema = z.object({
  profile: PublicProfileSchema,
});

export const PublicProfileParamsSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(80)
    .regex(/^[a-zA-Z0-9_-]+$/)
    .transform((value) => value.toLowerCase()),
});

export const UpdateOwnProfileRequestSchema = z
  .object({
    displayName: nullableTrimmedText(120).optional(),
    bio: nullableTrimmedText(2_000).optional(),
    avatarUrl: httpUrl.nullable().optional(),
    locationText: nullableTrimmedText(160).optional(),
    visibility: ProfileVisibilitySchema.optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, {
    message: "At least one profile field is required.",
  });

export type OwnProfile = z.infer<typeof OwnProfileSchema>;
export type OwnProfileResponse = z.infer<typeof OwnProfileResponseSchema>;
export type PublicProfileCollection = z.infer<
  typeof PublicProfileCollectionSchema
>;
export type PublicProfile = z.infer<typeof PublicProfileSchema>;
export type PublicProfileResponse = z.infer<typeof PublicProfileResponseSchema>;
export type PublicProfileParams = z.infer<typeof PublicProfileParamsSchema>;
export type UpdateOwnProfileRequest = z.input<
  typeof UpdateOwnProfileRequestSchema
>;
export type NormalizedUpdateOwnProfileRequest = z.output<
  typeof UpdateOwnProfileRequestSchema
>;
