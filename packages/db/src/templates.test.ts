import { beforeEach, describe, expect, it } from "vitest";

import { builtinExerciseId } from "./builtin-exercises";
import type { Db } from "./client";
import { InvalidInputError } from "./exercises";
import {
  DEFAULT_REST_S,
  createTemplate,
  deleteTemplate,
  getTemplate,
  listTemplates,
  updateTemplate,
  validateTemplateItem,
  type TemplateItemInput,
} from "./templates";
import { memoryDb } from "./test-utils";

let db: Db;

beforeEach(async () => {
  ({ db } = await memoryDb());
});

const item = (key: string, extra: Partial<TemplateItemInput> = {}): TemplateItemInput => ({
  exerciseId: builtinExerciseId(key),
  targetSets: 3,
  repsMin: 5,
  repsMax: 8,
  restS: DEFAULT_REST_S,
  ...extra,
});

describe("validateTemplateItem", () => {
  it("accepts sensible targets", () => {
    expect(() => {
      validateTemplateItem(item("bench-press", { repsMin: null, repsMax: null, restS: 0 }));
    }).not.toThrow();
  });

  it.each([
    [{ targetSets: 0 }, "targetSets"],
    [{ targetSets: 21 }, "targetSets"],
    [{ targetSets: 2.5 }, "targetSets"],
    [{ repsMin: -1 }, "repsMin"],
    [{ repsMax: 1000 }, "repsMax"],
    [{ repsMin: 10, repsMax: 5 }, "repsMax"],
    [{ restS: 3601 }, "restS"],
  ] as const)("rejects %o", (extra, field) => {
    expect(() => {
      validateTemplateItem(item("bench-press", extra));
    }).toThrow(expect.objectContaining({ field }) as InvalidInputError);
  });
});

describe("templates", () => {
  it("creates templates in order with their exercises", async () => {
    const push = await createTemplate(db, {
      name: " Push ",
      notes: "  ",
      items: [item("bench-press"), item("overhead-press", { repsMin: 8, repsMax: 12 })],
    });
    const legs = await createTemplate(db, { name: "Legs", notes: "Heavy day", items: [] });

    const list = await listTemplates(db);
    expect(list.map((t) => t.name)).toEqual(["Push", "Legs"]);
    expect(list.map((t) => t.position)).toEqual([0, 1]);
    const first = await getTemplate(db, push);
    expect(first?.notes).toBeNull();
    expect(first?.items.map((i) => [i.exercise.builtinKey, i.position, i.repsMin])).toEqual([
      ["bench-press", 0, 5],
      ["overhead-press", 1, 8],
    ]);
    expect((await getTemplate(db, legs))?.notes).toBe("Heavy day");
  });

  it("replaces name, notes and rows on update", async () => {
    const id = await createTemplate(db, { name: "Push", items: [item("bench-press")] });
    const before = await getTemplate(db, id);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await updateTemplate(db, id, {
      name: "Push A",
      notes: "Pause the first rep",
      items: [item("dip", { targetSets: 4 }), item("bench-press")],
    });
    const after = await getTemplate(db, id);
    expect(after).toMatchObject({ name: "Push A", notes: "Pause the first rep" });
    expect(after?.items.map((i) => [i.exercise.builtinKey, i.targetSets])).toEqual([
      ["dip", 4],
      ["bench-press", 3],
    ]);
    expect(after?.updatedAt.getTime()).toBeGreaterThan(before?.updatedAt.getTime() ?? Infinity);
  });

  it("deletes a template as a tombstone", async () => {
    const id = await createTemplate(db, { name: "Push", items: [item("bench-press")] });
    await deleteTemplate(db, id);
    expect(await listTemplates(db)).toEqual([]);
    expect(await getTemplate(db, id)).toBeUndefined();
  });

  it("validates before writing anything", async () => {
    await expect(createTemplate(db, { name: "", items: [] })).rejects.toThrow(InvalidInputError);
    await expect(
      createTemplate(db, { name: "Push", items: [item("bench-press", { targetSets: 0 })] }),
    ).rejects.toThrow(InvalidInputError);
    expect(await listTemplates(db)).toEqual([]);
  });

  it("returns nothing for an unknown id", async () => {
    expect(await getTemplate(db, "nope")).toBeUndefined();
  });
});
