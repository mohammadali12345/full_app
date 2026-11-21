import { describe, expect, it } from "vitest";
import { escapeCsvCell } from "../src/api/appUsers";
import { shopifyNumericId } from "../src/ui/format";
import { shopifyAdminUrl } from "../src/config/shop";

describe("regression R4 (client export): selected-users CSV neutralises formulas", () => {
  it("prefixes formula-like text and still quotes", () => {
    expect(escapeCsvCell('=HYPERLINK("http://x.test","x")')).toBe(`"'=HYPERLINK(""http://x.test"",""x"")"`);
    expect(escapeCsvCell("+cmd")).toBe("'+cmd");
    expect(escapeCsvCell("@sum")).toBe("'@sum");
    expect(escapeCsvCell("-5.00")).toBe("-5.00"); // plain numbers unchanged
    expect(escapeCsvCell("Layla Aziz")).toBe("Layla Aziz");
    expect(escapeCsvCell("a,b")).toBe('"a,b"');
  });
});

describe("regression R1 (client): numeric Shopify order ids link to the order", () => {
  it("accepts GIDs and bare numeric ids", () => {
    expect(shopifyNumericId("gid://shopify/Order/5551234567890")).toBe("5551234567890");
    expect(shopifyNumericId("5551234567890")).toBe("5551234567890");
    expect(shopifyNumericId("preview-1876")).toBeNull();
    expect(shopifyAdminUrl("orders", "5551234567890")).toMatch(/\/orders\/5551234567890$/);
  });
});
