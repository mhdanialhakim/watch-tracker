import type { Metadata } from "next";
import { Suspense } from "react";

import { CategoryRow, type CategoryRowData } from "@/components/categories/category-row";
import { CreateCategoryForm } from "@/components/categories/create-category-form";
import { requirePageUser } from "@/lib/entries/queries";

export const metadata: Metadata = { title: "Categories · Watch Tracker" };

// No proxy change needed for this new route: deny-by-default already protects it.
export default function CategoriesPage() {
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight">Categories</h1>
      <CreateCategoryForm />
      <Suspense fallback={<CategoriesSkeleton />}>
        <CategoryList />
      </Suspense>
    </div>
  );
}

async function CategoryList() {
  const { supabase } = await requirePageUser();

  // watch_entries(count): PostgREST counts each category's related entries (through the
  // composite foreign key) in the same query. RLS applies to the counted rows too.
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, watch_entries(count)")
    .order("name");

  if (error) {
    console.error("[db] CategoryList:", error);
    throw new Error("Could not load your categories."); // -> (app)/error.tsx
  }

  const categories: CategoryRowData[] = data.map((row) => ({
    id: row.id,
    name: row.name,
    entryCount: row.watch_entries[0]?.count ?? 0,
  }));

  if (categories.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        No categories yet. Add one above to start organizing your entries.
      </p>
    );
  }

  return (
    <ul className="flex flex-col gap-2">
      {categories.map((category) => (
        <CategoryRow
          key={category.id}
          category={category}
          otherCategories={categories
            .filter((other) => other.id !== category.id)
            .map(({ id, name }) => ({ id, name }))}
        />
      ))}
    </ul>
  );
}

function CategoriesSkeleton() {
  return (
    <div className="flex animate-pulse flex-col gap-2" aria-busy="true" aria-label="Loading">
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-14 rounded-xl border bg-card" />
      ))}
    </div>
  );
}
