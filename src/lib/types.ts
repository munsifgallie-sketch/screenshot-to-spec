export type Priority = "high" | "medium" | "low";

export interface Task {
  id: string;
  title: string;
  /** yyyy-mm-dd, or an empty string when there is no deadline */
  deadline: string;
  priority: Priority;
  completed: boolean;
  createdAt: number;
}

export interface ScheduleBlock {
  id: string;
  time: string;
  title: string;
  priority: Priority;
}

export interface ScheduleGroup {
  id: string;
  heading: string;
  blocks: ScheduleBlock[];
}

export interface Schedule {
  mode: "daily" | "weekly";
  generatedAt: number;
  groups: ScheduleGroup[];
}

export interface ResearchResult {
  summary: string;
  insights: string;
  recommendations: string;
}

export interface ResearchState extends ResearchResult {
  input: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  at: number;
}

export type ActivityKind = "task" | "schedule" | "research" | "chat";

export interface Activity {
  id: string;
  kind: ActivityKind;
  text: string;
  at: number;
}
