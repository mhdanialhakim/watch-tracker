// Per-user limits. The DATABASE enforces them (supabase/migrations/*_user_limits.sql);
// these copies are only used to word the error messages. Keep both in sync.

export const ENTRY_LIMIT = 2000;
export const CATEGORY_LIMIT = 50;
export const COVER_LIMIT = 300;

const format = (n: number) => n.toLocaleString("en-US");

export const LIMIT_MESSAGES = {
  entries: `You've reached the limit of ${format(ENTRY_LIMIT)} entries. Delete some to add more.`,
  categories: `You've reached the limit of ${format(CATEGORY_LIMIT)} categories. Delete one to add another.`,
  covers: `You've reached the limit of ${format(COVER_LIMIT)} uploaded covers. Paste an image URL instead, or remove covers from other entries.`,
};
