import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import { LineChart } from "./line-chart";

const points = [
  { date: new Date(2026, 10, 20), value: 100 },
  { date: new Date(2026, 10, 24), value: 105 },
  { date: new Date(2026, 10, 28), value: 103 },
];

function renderChart(data = points) {
  return render(
    <LineChart
      label="Estimated 1RM per session"
      points={data}
      formatValue={(v) => `${v.toFixed(0)} kg`}
      formatDate={(d) => `${String(d.getMonth() + 1)}/${String(d.getDate())}`}
      valueHeading="Estimated 1RM"
    />,
  );
}

describe("LineChart", () => {
  it("never repeats a grid label", () => {
    const { container } = renderChart([
      { date: new Date(2026, 10, 20), value: 100 },
      { date: new Date(2026, 10, 24), value: 100.4 },
    ]);
    const labels = [...container.querySelectorAll("text")].map((el) => el.textContent);
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("summarises the series and offers the numbers as a table", () => {
    renderChart();
    expect(screen.getByRole("img")).toHaveAccessibleName(
      "Estimated 1RM per session, from 11/20 to 11/28. Latest 103 kg.",
    );
    const rows = within(screen.getByRole("table", { hidden: true })).getAllByRole("row", {
      hidden: true,
    });
    expect(rows.map((r) => r.textContent)).toEqual([
      "DateEstimated 1RM",
      "11/20100 kg",
      "11/24105 kg",
      "11/28103 kg",
    ]);
  });

  it("moves a tooltip with the arrow keys and hides it on blur", async () => {
    const user = userEvent.setup();
    renderChart();
    await user.tab();
    await user.keyboard("{ArrowLeft}");
    expect(screen.getByRole("status")).toHaveTextContent("11/24 105 kg");
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("status")).toHaveTextContent("11/20 100 kg");
    await user.keyboard("{ArrowRight}{Enter}");
    expect(screen.getByRole("status")).toHaveTextContent("11/24 105 kg");
    await user.tab();
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("follows the pointer to the nearest point", () => {
    renderChart();
    const svg = screen.getByRole("img");
    svg.getBoundingClientRect = () => ({ left: 0, width: 320, top: 0, height: 160 }) as DOMRect;
    fireEvent.pointerMove(svg, { clientX: 300 });
    expect(screen.getByRole("status")).toHaveTextContent("11/28 103 kg");
    fireEvent.pointerLeave(svg);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("draws a single point with one grid line, and nothing for no data", () => {
    const { container, rerender } = renderChart([{ date: new Date(2026, 10, 20), value: 80 }]);
    expect(container.querySelectorAll("circle")).toHaveLength(1);
    expect(container.querySelectorAll("line")).toHaveLength(1);
    rerender(
      <LineChart
        label="Empty"
        points={[]}
        formatValue={String}
        formatDate={String}
        valueHeading="Value"
      />,
    );
    expect(container.querySelector("svg")).toBeNull();
  });
});
