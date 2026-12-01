/**
 * Step ids for create/edit application form error routing.
 * Order: Role & share URL → Candidate → Materials (résumé) → Video → Review/save.
 */

import type { ApplicationFormData } from "@/lib/types/application";

export const APPLICATION_FORM_STEP_IDS = [
  "role",
  "candidate",
  "materials",
  "video",
  "review",
] as const;

export type ApplicationFormStepId =
  (typeof APPLICATION_FORM_STEP_IDS)[number];

/** Field → step ownership for surfacing submit-time errors on the right step. */
const FIELD_TO_STEP: Partial<
  Record<keyof ApplicationFormData, ApplicationFormStepId>
> = {
  company: "role",
  role: "role",
  slug: "role",
  slugSegmentOrder: "role",
  first_name: "candidate",
  last_name: "candidate",
  location: "candidate",
  portfolio_url: "candidate",
  linkedin_url: "candidate",
  cv_url: "materials",
  cv_filename: "materials",
  video_url: "video",
};

/**
 * Step that owns the earliest present form error (by step order), or null
 * when there are none. Unknown fields fall back to `review`.
 */
export function applicationFormStepForErrors(
  errors: Partial<Record<keyof ApplicationFormData, string>>,
): ApplicationFormStepId | null {
  let earliest: ApplicationFormStepId | null = null;
  let earliestIndex = Number.POSITIVE_INFINITY;

  for (const [field, message] of Object.entries(errors)) {
    if (!message) continue;
    const step =
      FIELD_TO_STEP[field as keyof ApplicationFormData] ?? "review";
    const index = APPLICATION_FORM_STEP_IDS.indexOf(step);
    if (index >= 0 && index < earliestIndex) {
      earliest = step;
      earliestIndex = index;
    }
  }

  return earliest;
}
