"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ContactActions({
  contactId,
  currentCategory,
}: {
  contactId: string;
  currentCategory: string;
}) {
  const router = useRouter();
  const [category, setCategory] = useState(currentCategory);

  async function updateCategory(newCategory: string) {
    setCategory(newCategory);
    await fetch(`/api/contacts/${contactId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ category: newCategory }),
    });
    router.refresh();
  }

  return (
    <select
      value={category}
      onChange={(e) => updateCategory(e.target.value)}
      className="rounded-lg border bg-background px-2 py-1 text-sm"
    >
      <option value="unknown">Unknown</option>
      <option value="professional">Professional</option>
      <option value="personal">Personal</option>
    </select>
  );
}
