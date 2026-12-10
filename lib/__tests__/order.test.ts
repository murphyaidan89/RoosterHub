import { describe, expect, it } from "vitest";

import { sortByOrder, sortProjects, sortTasks, TASK_ORDER } from "@/lib/order";

describe("closest date first", () => {
  const tasks = [
    { id: "far", title: "Far", due: "2027-03-01", status: "todo" },
    { id: "undated", title: "Undated", due: null, status: "todo" },
    { id: "soon", title: "Soon", due: "2026-12-12", status: "in_progress" },
    { id: "late", title: "Late", due: "2026-12-01", status: "blocked" },
    { id: "very-late", title: "Very late", due: "2026-11-20", status: "todo" },
    { id: "done-old", title: "Done old", due: "2026-11-01", status: "done" },
    { id: "done-new", title: "Done new", due: "2026-12-09", status: "done" },
  ];
  const expected = ["very-late", "late", "soon", "far", "undated", "done-new", "done-old"];

  it("puts overdue first, then nearest, then undated, then finished", () => {
    expect(sortTasks(tasks).map((task) => task.id)).toEqual(expected);
  });

  it("the shared table applies the same order to plain rows", () => {
    expect(sortByOrder(tasks, TASK_ORDER).map((task) => task.id)).toEqual(expected);
  });

  it("falls back to the start date when a task has no due date", () => {
    const rows = [
      { id: "b", title: "B", due: null, start: "2026-12-20", status: "todo" },
      { id: "a", title: "A", due: "2026-12-15", status: "todo" },
    ];
    expect(sortTasks(rows).map((row) => row.id)).toEqual(["a", "b"]);
  });

  it("orders projects by delivery date, delivered and wrapped ones last", () => {
    const projects = [
      { id: "wrapped", name: "W", startDate: "2026-01-01", endDate: "2026-02-01", stage: "wrapped" },
      { id: "delivered", name: "D", startDate: "2026-10-01", endDate: "2026-12-05", stage: "delivered" },
      { id: "later", name: "L", startDate: "2026-12-01", endDate: "2027-02-01", stage: "pre_production" },
      { id: "sooner", name: "S", startDate: "2026-11-01", endDate: "2026-12-20", stage: "post" },
    ];
    expect(sortProjects(projects).map((row) => row.id)).toEqual(["sooner", "later", "delivered", "wrapped"]);
  });
});
