import type { Role } from "@/lib/auth/roles";

/** What the browser needs to know about the signed-in person. Nothing sensitive. */
export type Viewer = {
  id: string;
  role: Role;
  fullName: string;
  title: string | null;
  company: string | null;
};
