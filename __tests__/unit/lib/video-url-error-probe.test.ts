import { describe, it } from "vitest";
import {
  applicationCreateSchema,
  applicationUpdateSchema,
  formatApplicationCreateZodError,
  formatApplicationUpdateZodError,
} from "@/lib/validation/application";
import { PROFILE_URL_MAX_LENGTH } from "@/lib/validation/profile";

const BASE = {
  company: "Volvo",
  role: "Software Engineer",
  slug: "volvo-software-engineer",
};

describe("probe video url errors", () => {
  it("prints create and update messages", () => {
    const cases = [
      "ftp://example.com/video",
      "not a url",
      `https://example.com/${"x".repeat(PROFILE_URL_MAX_LENGTH)}`,
    ];
    for (const video_url of cases) {
      const created = applicationCreateSchema.safeParse({ ...BASE, video_url });
      const updated = applicationUpdateSchema.safeParse({
        id: "11111111-1111-4111-8111-111111111111",
        video_url,
      });
      console.log("\nCREATE", video_url.slice(0, 70));
      if (!created.success) {
        console.log("formatted:", formatApplicationCreateZodError(created.error));
        console.log(JSON.stringify(created.error.issues, null, 2));
      } else console.log("accepted", created.data.video_url);
      console.log("UPDATE formatted:", updated.success ? "accepted" : formatApplicationUpdateZodError(updated.error));
      if (!updated.success) {
        console.log("update first code:", updated.error.issues[0]?.code, updated.error.issues[0]?.message);
      }
    }
  });
});
