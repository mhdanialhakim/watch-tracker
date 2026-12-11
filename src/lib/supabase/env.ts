// Public Supabase settings. Both values are safe for the browser: the publishable key only
// grants what Row Level Security (RLS) policies allow.
//
// Next.js inlines NEXT_PUBLIC_ variables at build time only when they are written out literally
// as `process.env.NEXT_PUBLIC_...`, so don't refactor this into `process.env[name]`.
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

if (!url || !publishableKey) {
  throw new Error(
    "Missing Supabase env vars. Copy .env.example to .env.local and fill in " +
      "NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.",
  );
}

export const supabaseUrl = url;
export const supabasePublishableKey = publishableKey;
