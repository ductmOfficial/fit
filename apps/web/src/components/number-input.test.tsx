import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";

import { NumberInput, parseWhole } from "./number-input";

function Harness({ decimal }: { readonly decimal?: boolean }) {
  const [value, setValue] = useState("");
  return <NumberInput label="Load" value={value} onChange={setValue} decimal={decimal} />;
}

describe("NumberInput", () => {
  it("keeps only digits and opens the numeric keypad", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole("textbox", { name: "Load" });
    expect(input).toHaveAttribute("inputmode", "numeric");
    await user.type(input, "1a2.5");
    expect(input).toHaveValue("125");
  });

  it("allows one decimal separator for loads", async () => {
    const user = userEvent.setup();
    render(<Harness decimal />);
    const input = screen.getByRole("textbox", { name: "Load" });
    expect(input).toHaveAttribute("inputmode", "decimal");
    await user.type(input, "102,5.5");
    expect(input).toHaveValue("102,55");
  });
});

describe("parseWhole", () => {
  it("reads digits and treats an empty field as no value", () => {
    expect(parseWhole("08")).toBe(8);
    expect(parseWhole("  ")).toBeNull();
  });
});

describe("signed NumberInput", () => {
  it("accepts a leading minus", async () => {
    const user = userEvent.setup();
    function Signed() {
      const [value, setValue] = useState("");
      return <NumberInput label="Change" value={value} onChange={setValue} decimal signed />;
    }
    render(<Signed />);
    const input = screen.getByRole("textbox", { name: "Change" });
    await user.type(input, "-7.4-");
    expect(input).toHaveValue("-7.4");
  });
});
