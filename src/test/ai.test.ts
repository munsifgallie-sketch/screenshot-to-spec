import { describe, expect, it } from "vitest";

import { generateDailySchedule, generateWeeklySchedule } from "@/lib/ai";
import type { Task } from "@/lib/types";

const task = (id: string, priority: Task["priority"], extra: Partial<Task> = {}): Task => ({
  id,
  title: `Task ${id}`,
  deadline: "",
  priority,
  completed: false,
  createdAt: 0,
  ...extra,
});

describe("schedule generation", () => {
  it("orders the daily schedule high, then medium, then low priority", () => {
    const groups = generateDailySchedule([
      task("a", "low"),
      task("b", "high"),
      task("c", "medium"),
    ]);

    expect(groups.map((g) => g.heading)).toEqual([
      "High priority",
      "Medium priority",
      "Low priority",
    ]);
    expect(groups.flatMap((g) => g.blocks.map((b) => b.title))).toEqual([
      "Task b",
      "Task c",
      "Task a",
    ]);
    expect(groups[0]?.blocks[0]?.time).toBe("09:00 – 10:30");
  });

  it("leaves completed tasks out of the schedule", () => {
    const groups = generateDailySchedule([task("a", "high", { completed: true })]);

    expect(groups).toEqual([]);
  });

  it("places a task on its deadline day in the weekly schedule", () => {
    // Monday 4 January 2027; the deadline is that Wednesday.
    const groups = generateWeeklySchedule(
      [task("a", "medium", { deadline: "2027-01-06" })],
      new Date(2027, 0, 4),
    );

    expect(groups).toHaveLength(5);
    expect(groups[2]?.heading).toBe("Wednesday 6 Jan");
    expect(groups[2]?.blocks.map((b) => b.title)).toEqual(["Task a"]);
  });
});
