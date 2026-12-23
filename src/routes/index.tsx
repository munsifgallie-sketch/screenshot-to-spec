import { createFileRoute, Link } from "@tanstack/react-router";
import { formatDistanceToNow } from "date-fns";
import {
  ArrowRight,
  BookOpenText,
  CalendarCheck,
  CheckCircle2,
  CircleDashed,
  ListTodo,
  MessagesSquare,
  type LucideIcon,
} from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { activityStore, tasksStore, useStore } from "@/lib/storage";
import type { ActivityKind } from "@/lib/types";

// The home route ships no og:image, so serve-time hosting can inject the
// project's social preview (explicit og:image or latest screenshot).
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — AI Workplace Productivity Assistant" },
      {
        name: "description",
        content:
          "Your workplace overview: task totals, quick access to the planner, research assistant and chatbot, and recent activity.",
      },
      { property: "og:title", content: "Dashboard — AI Workplace Productivity Assistant" },
      {
        property: "og:description",
        content: "Task totals, quick access to three AI tools and your recent activity.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Dashboard,
});

const TOOLS = [
  {
    to: "/planner",
    title: "AI Task Planner",
    text: "Turn tasks, deadlines and priorities into a daily or weekly schedule.",
    icon: CalendarCheck,
  },
  {
    to: "/research",
    title: "AI Research Assistant",
    text: "Get a summary, key insights and recommendations for a topic or article.",
    icon: BookOpenText,
  },
  {
    to: "/chat",
    title: "AI Workplace Chatbot",
    text: "Ask about productivity, emails, meetings and workplace problems.",
    icon: MessagesSquare,
  },
] as const;

const ACTIVITY_ICON: Record<ActivityKind, LucideIcon> = {
  task: ListTodo,
  schedule: CalendarCheck,
  research: BookOpenText,
  chat: MessagesSquare,
};

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number;
  icon: LucideIcon;
  tone: string;
}) {
  return (
    <Card className="shadow-card">
      <CardContent className="flex items-center gap-4 p-5">
        <div className={`flex size-12 shrink-0 items-center justify-center rounded-xl ${tone}`}>
          <Icon className="size-6" />
        </div>
        <div className="min-w-0">
          <p className="text-sm text-muted-foreground">{label}</p>
          <p
            className="text-3xl font-bold tabular-nums text-foreground"
            data-testid={`stat-${label}`}
          >
            {value}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

function Dashboard() {
  const tasks = useStore(tasksStore);
  const activity = useStore(activityStore);
  const completed = tasks.filter((t) => t.completed).length;

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-2xl bg-navy px-6 py-8 text-navy-foreground shadow-card sm:px-8">
        <div className="absolute -right-16 -top-24 size-64 rounded-full bg-primary/60 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="text-sm font-medium text-navy-foreground/70">Welcome back</p>
          <h1 className="mt-1 text-2xl font-bold sm:text-3xl">
            Your workday, organised in one place
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-navy-foreground/80">
            Plan your tasks, make sense of research and get quick workplace guidance. Everything you
            create here can be edited before you use it.
          </p>
        </div>
      </section>

      <section aria-label="Task overview" className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Total tasks"
          value={tasks.length}
          icon={ListTodo}
          tone="bg-navy-soft text-navy"
        />
        <StatCard
          label="Completed tasks"
          value={completed}
          icon={CheckCircle2}
          tone="bg-success-soft text-success"
        />
        <StatCard
          label="Pending tasks"
          value={tasks.length - completed}
          icon={CircleDashed}
          tone="bg-primary-soft text-primary"
        />
      </section>

      <section aria-label="Quick access">
        <h2 className="mb-3 text-lg font-semibold text-foreground">Quick access</h2>
        <div className="grid gap-4 md:grid-cols-3">
          {TOOLS.map((tool) => (
            <Link
              key={tool.to}
              to={tool.to}
              className="group rounded-xl border bg-card p-5 shadow-card transition hover:-translate-y-0.5 hover:border-primary/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
            >
              <div className="flex size-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
                <tool.icon className="size-5" />
              </div>
              <h3 className="mt-4 font-semibold text-foreground">{tool.title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{tool.text}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
                Open
                <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="text-lg">Recent activity</CardTitle>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <p className="rounded-lg bg-muted px-4 py-6 text-center text-sm text-muted-foreground">
              Nothing yet. Add a task, run a research summary or ask the chatbot a question and it
              will show up here.
            </p>
          ) : (
            <ul className="divide-y">
              {activity.slice(0, 8).map((item) => {
                const Icon = ACTIVITY_ICON[item.kind];
                return (
                  <li key={item.id} className="flex items-center gap-3 py-3">
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-navy-soft text-navy">
                      <Icon className="size-4" />
                    </div>
                    <p className="min-w-0 flex-1 truncate text-sm text-foreground">{item.text}</p>
                    <time className="shrink-0 text-xs text-muted-foreground">
                      {formatDistanceToNow(item.at, { addSuffix: true })}
                    </time>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
