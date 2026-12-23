import { createFileRoute } from "@tanstack/react-router";
import { CalendarDays, CalendarRange, Pencil, Plus, Sparkles, Trash2, X } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { PRIORITY_BAR, PriorityBadge } from "@/components/priority-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDeadline, generateDailySchedule, generateWeeklySchedule, sortTasks } from "@/lib/ai";
import { logActivity, newId, scheduleStore, tasksStore, useStore } from "@/lib/storage";
import type { Priority, ScheduleBlock, Task } from "@/lib/types";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/planner")({
  head: () => ({
    meta: [
      { title: "AI Task Planner — AI Workplace Productivity Assistant" },
      {
        name: "description",
        content:
          "Enter tasks, deadlines and priorities, then generate an editable daily or weekly work schedule.",
      },
      { property: "og:title", content: "AI Task Planner" },
      {
        property: "og:description",
        content: "Generate editable daily and weekly schedules ordered by priority.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PlannerPage,
});

interface TaskValues {
  title: string;
  deadline: string;
  priority: Priority;
}

const isPriority = (value: string): value is Priority =>
  value === "high" || value === "medium" || value === "low";

function TaskForm({
  idPrefix,
  initial,
  submitLabel,
  onSubmit,
}: {
  idPrefix: string;
  initial: TaskValues;
  submitLabel: string;
  onSubmit: (values: TaskValues) => void;
}) {
  const [title, setTitle] = useState(initial.title);
  const [deadline, setDeadline] = useState(initial.deadline);
  const [priority, setPriority] = useState<Priority>(initial.priority);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = title.trim();
    if (!trimmed) return;
    onSubmit({ title: trimmed, deadline, priority });
    setTitle("");
    setDeadline("");
    setPriority("medium");
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-title`}>Task</Label>
        <Input
          id={`${idPrefix}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="e.g. Prepare quarterly report"
          maxLength={120}
          required
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-deadline`}>Deadline</Label>
          <Input
            id={`${idPrefix}-deadline`}
            type="date"
            value={deadline}
            onChange={(e) => setDeadline(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${idPrefix}-priority`}>Priority</Label>
          <Select value={priority} onValueChange={(v) => isPriority(v) && setPriority(v)}>
            <SelectTrigger id={`${idPrefix}-priority`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="high">High</SelectItem>
              <SelectItem value="medium">Medium</SelectItem>
              <SelectItem value="low">Low</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <Button type="submit" className="w-full sm:w-auto">
        <Plus className="size-4" />
        {submitLabel}
      </Button>
    </form>
  );
}

function exampleTasks(): Task[] {
  const day = (offset: number) => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };
  const make = (title: string, offset: number, priority: Priority): Task => ({
    id: newId(),
    title,
    deadline: day(offset),
    priority,
    completed: false,
    createdAt: Date.now(),
  });
  return [
    make("Prepare quarterly report", 1, "high"),
    make("Reply to client emails", 0, "medium"),
    make("Plan team meeting agenda", 2, "medium"),
    make("Tidy shared project folder", 4, "low"),
  ];
}

function PlannerPage() {
  const tasks = useStore(tasksStore);
  const schedule = useStore(scheduleStore);
  const [editing, setEditing] = useState<Task | null>(null);

  const ordered = [
    ...sortTasks(tasks.filter((t) => !t.completed)),
    ...sortTasks(tasks.filter((t) => t.completed)),
  ];
  const pendingCount = tasks.filter((t) => !t.completed).length;

  const addTask = (values: TaskValues) => {
    tasksStore.set((prev) => [
      ...prev,
      { id: newId(), ...values, completed: false, createdAt: Date.now() },
    ]);
    logActivity("task", `Added task "${values.title}"`);
    toast.success("Task added");
  };

  const toggleTask = (task: Task) => {
    tasksStore.set((prev) =>
      prev.map((t) => (t.id === task.id ? { ...t, completed: !t.completed } : t)),
    );
    logActivity(
      "task",
      task.completed ? `Reopened task "${task.title}"` : `Completed task "${task.title}"`,
    );
  };

  const deleteTask = (task: Task) => {
    tasksStore.set((prev) => prev.filter((t) => t.id !== task.id));
    logActivity("task", `Deleted task "${task.title}"`);
    toast("Task deleted");
  };

  const saveEdit = (values: TaskValues) => {
    if (!editing) return;
    tasksStore.set((prev) => prev.map((t) => (t.id === editing.id ? { ...t, ...values } : t)));
    logActivity("task", `Edited task "${values.title}"`);
    setEditing(null);
    toast.success("Task updated");
  };

  const generate = (mode: "daily" | "weekly") => {
    const groups =
      mode === "daily" ? generateDailySchedule(tasks) : generateWeeklySchedule(tasks, new Date());
    scheduleStore.set({ mode, generatedAt: Date.now(), groups });
    logActivity("schedule", `Generated a ${mode} schedule`);
    toast.success(`${mode === "daily" ? "Daily" : "Weekly"} schedule generated`);
  };

  const updateBlock = (groupId: string, blockId: string, patch: Partial<ScheduleBlock>) => {
    scheduleStore.set((prev) =>
      prev
        ? {
            ...prev,
            groups: prev.groups.map((g) =>
              g.id === groupId
                ? { ...g, blocks: g.blocks.map((b) => (b.id === blockId ? { ...b, ...patch } : b)) }
                : g,
            ),
          }
        : prev,
    );
  };

  const removeBlock = (groupId: string, blockId: string) => {
    scheduleStore.set((prev) =>
      prev
        ? {
            ...prev,
            groups: prev.groups.map((g) =>
              g.id === groupId ? { ...g, blocks: g.blocks.filter((b) => b.id !== blockId) } : g,
            ),
          }
        : prev,
    );
  };

  return (
    <div>
      <PageHeader
        title="AI Task Planner"
        description="Add your tasks with a deadline and priority, then generate a daily or weekly schedule. High-priority work is always placed first."
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card className="h-fit shadow-card">
          <CardHeader>
            <CardTitle className="text-lg">Add a task</CardTitle>
            <CardDescription>Tasks are saved in this browser.</CardDescription>
          </CardHeader>
          <CardContent>
            <TaskForm
              idPrefix="new"
              initial={{ title: "", deadline: "", priority: "medium" }}
              submitLabel="Add task"
              onSubmit={addTask}
            />
          </CardContent>
        </Card>

        <Card className="shadow-card">
          <CardHeader>
            <CardTitle className="text-lg">Your tasks</CardTitle>
            <CardDescription>
              {tasks.length === 0
                ? "No tasks yet."
                : `${pendingCount} pending, ${tasks.length - pendingCount} completed`}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <div className="rounded-lg bg-muted px-4 py-8 text-center">
                <p className="text-sm text-muted-foreground">
                  Add your first task, or start with a few examples.
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    tasksStore.set(exampleTasks());
                    logActivity("task", "Loaded example tasks");
                  }}
                >
                  Load example tasks
                </Button>
              </div>
            ) : (
              <ul className="space-y-2">
                {ordered.map((task) => (
                  <li
                    key={task.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-lg border bg-card p-3"
                  >
                    <Checkbox
                      checked={task.completed}
                      onCheckedChange={() => toggleTask(task)}
                      aria-label={`Mark "${task.title}" as ${task.completed ? "pending" : "completed"}`}
                    />
                    <div className="min-w-0">
                      <p
                        className={cn(
                          "truncate text-sm font-medium text-foreground",
                          task.completed && "text-muted-foreground line-through",
                        )}
                      >
                        {task.title}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <PriorityBadge priority={task.priority} />
                        <span className="text-xs text-muted-foreground">
                          {formatDeadline(task.deadline)}
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit "${task.title}"`}
                        onClick={() => setEditing(task)}
                      >
                        <Pencil className="size-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        aria-label={`Delete "${task.title}"`}
                        onClick={() => deleteTask(task)}
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6 shadow-card">
        <CardHeader className="gap-4 sm:flex-row sm:items-start sm:justify-between sm:space-y-0">
          <div className="min-w-0">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Sparkles className="size-5 text-primary" />
              Generated schedule
            </CardTitle>
            <CardDescription className="mt-1.5">
              Built from your pending tasks. Every time and title below can be edited.
            </CardDescription>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button onClick={() => generate("daily")} disabled={pendingCount === 0}>
              <CalendarDays className="size-4" />
              Generate daily schedule
            </Button>
            <Button
              onClick={() => generate("weekly")}
              disabled={pendingCount === 0}
              className="bg-navy text-navy-foreground hover:bg-navy/90"
            >
              <CalendarRange className="size-4" />
              Generate weekly schedule
            </Button>
            {schedule ? (
              <Button variant="outline" onClick={() => scheduleStore.set(null)}>
                Clear
              </Button>
            ) : null}
          </div>
        </CardHeader>
        <CardContent>
          {!schedule ? (
            <p className="rounded-lg bg-muted px-4 py-8 text-center text-sm text-muted-foreground">
              {pendingCount === 0
                ? "Add at least one pending task to generate a schedule."
                : "Choose daily or weekly above to generate your schedule."}
            </p>
          ) : (
            <div className="space-y-5">
              <p className="text-sm font-medium text-foreground">
                {schedule.mode === "daily"
                  ? "Daily schedule — 09:00 to 17:30 with an hour kept free for lunch"
                  : "Weekly schedule — your next five working days"}
              </p>
              <div className={cn("grid gap-4", schedule.mode === "weekly" && "md:grid-cols-2")}>
                {schedule.groups.map((group) => (
                  <section key={group.id} className="rounded-xl border bg-muted/50 p-4">
                    <h3 className="mb-3 text-sm font-semibold text-foreground">{group.heading}</h3>
                    {group.blocks.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nothing planned.</p>
                    ) : (
                      <ul className="space-y-2">
                        {group.blocks.map((block) => (
                          <li
                            key={block.id}
                            className="flex items-stretch gap-2 rounded-lg border bg-card p-2 pl-0"
                          >
                            <span
                              className={cn(
                                "w-1 shrink-0 rounded-full",
                                PRIORITY_BAR[block.priority],
                              )}
                            />
                            <div
                              className={cn(
                                "grid min-w-0 flex-1 gap-1.5",
                                schedule.mode === "daily" && "sm:grid-cols-[9.5rem_minmax(0,1fr)]",
                              )}
                            >
                              <Input
                                value={block.time}
                                onChange={(e) =>
                                  updateBlock(group.id, block.id, { time: e.target.value })
                                }
                                aria-label="Time"
                                className="h-9 text-sm tabular-nums"
                              />
                              <Input
                                value={block.title}
                                onChange={(e) =>
                                  updateBlock(group.id, block.id, { title: e.target.value })
                                }
                                aria-label="Scheduled task"
                                className="h-9 text-sm"
                              />
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <PriorityBadge
                                priority={block.priority}
                                className="hidden sm:inline-flex"
                              />
                              <Button
                                variant="ghost"
                                size="icon"
                                className="size-8"
                                aria-label={`Remove "${block.title}" from schedule`}
                                onClick={() => removeBlock(group.id, block.id)}
                              >
                                <X className="size-4" />
                              </Button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                ))}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit task</DialogTitle>
            <DialogDescription>Change the task, its deadline or its priority.</DialogDescription>
          </DialogHeader>
          {editing ? (
            <TaskForm
              key={editing.id}
              idPrefix="edit"
              initial={{
                title: editing.title,
                deadline: editing.deadline,
                priority: editing.priority,
              }}
              submitLabel="Save changes"
              onSubmit={saveEdit}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
