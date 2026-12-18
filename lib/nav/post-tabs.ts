/** Client review rounds live on /reviews; these tabs link across so Post & reviews reads as one place. */
export const REVIEW_TABS = [
  { id: "reviews", label: "Client reviews", href: "/reviews" },
  { id: "reviews-all", label: "All rounds", href: "/reviews?tab=all" },
  { id: "reviews-comments", label: "Review comments", href: "/reviews?tab=comments" },
];

export const POST_TABS = [
  { id: "post-board", label: "Edit board", href: "/post" },
  { id: "post-gate", label: "Internal review", href: "/post?tab=gate" },
  { id: "post-matrix", label: "Deliverables matrix", href: "/post?tab=matrix" },
];
