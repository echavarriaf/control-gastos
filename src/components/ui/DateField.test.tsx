import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { DateField } from "./DateField";

describe("Shared date field preserves native financial form contracts", () => {
  it("retains exact date strings, identifiers, names, min/max, required and description", () => {
    const html = renderToStaticMarkup(<DateField id="bank-date" name="fecha" value="2028-02-29" min="2026-11-01" max="2028-03-01" required aria-describedby="bank-help" onChange={() => {}} />);
    for (const value of ['type="date"', 'id="bank-date"', 'name="fecha"', 'value="2028-02-29"', 'min="2026-11-01"', 'max="2028-03-01"', 'required=""', 'aria-describedby="bank-help"']) expect(html).toContain(value);
    expect(html).toContain('aria-haspopup="dialog"'); expect(html).toContain('aria-expanded="false"');
  });
  it("retains empty optional values without inventing today's financial date", () => {
    const html = renderToStaticMarkup(<DateField value="" onChange={() => {}} />);
    expect(html).toContain('value=""'); expect(html).not.toContain('<dialog');
  });
  it.each([{ disabled: true }, { readOnly: true }])("disables the custom trigger when editing is disallowed: %j", props => {
    const html = renderToStaticMarkup(<DateField {...props} value="2026-11-08" onChange={() => {}} />);
    expect(html).toMatch(/<button[^>]*disabled=""/);
  });
});
