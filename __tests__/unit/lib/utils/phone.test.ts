import { describe, expect, it } from "vitest";
import { phoneTelHref } from "@/lib/utils/phone";

describe("phoneTelHref", () => {
  it("keeps a leading plus and strips other non-digits", () => {
    expect(phoneTelHref("+1 (555) 123-4567")).toBe("tel:+15551234567");
  });

  it("drops plus signs that are not at the start of the value", () => {
    expect(phoneTelHref("+1 555+1234")).toBe("tel:+15551234");
    expect(phoneTelHref("1 555+1234")).toBe("tel:15551234");
  });

  it("returns null when no digits remain", () => {
    expect(phoneTelHref("N/A")).toBeNull();
    expect(phoneTelHref("+++")).toBeNull();
    expect(phoneTelHref("   ")).toBeNull();
  });
});
