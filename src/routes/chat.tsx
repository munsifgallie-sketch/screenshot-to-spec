import { createFileRoute } from "@tanstack/react-router";
import { Send, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";

import { Logo } from "@/components/logo";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { generateChatReply, SUGGESTED_PROMPTS } from "@/lib/ai";
import { chatStore, logActivity, newId, useStore } from "@/lib/storage";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/chat")({
  head: () => ({
    meta: [
      { title: "AI Workplace Chatbot — AI Workplace Productivity Assistant" },
      {
        name: "description",
        content:
          "Ask workplace questions about productivity, emails, meetings and problem-solving and get general professional guidance.",
      },
      { property: "og:title", content: "AI Workplace Chatbot" },
      {
        property: "og:description",
        content: "General professional guidance on productivity, emails, meetings and more.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ChatPage,
});

function ChatPage() {
  const messages = useStore(chatStore);
  const [draft, setDraft] = useState("");
  const [typing, setTyping] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, typing]);

  const send = (text: string) => {
    const prompt = text.trim();
    if (!prompt) return;
    chatStore.set((prev) => [...prev, { id: newId(), role: "user", text: prompt, at: Date.now() }]);
    logActivity(
      "chat",
      `Asked the chatbot: "${prompt.length > 50 ? `${prompt.slice(0, 50)}…` : prompt}"`,
    );
    setDraft("");
    setTyping((n) => n + 1);
    window.setTimeout(() => {
      chatStore.set((prev) => [
        ...prev,
        { id: newId(), role: "assistant", text: generateChatReply(prompt), at: Date.now() },
      ]);
      setTyping((n) => Math.max(0, n - 1));
    }, 700);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    send(draft);
  };

  return (
    <div>
      <PageHeader
        title="AI Workplace Chatbot"
        description="Ask a workplace question and get general, professional guidance. Pick a suggested prompt to get started."
        actions={
          <Button
            variant="outline"
            onClick={() => chatStore.set([])}
            disabled={messages.length === 0}
          >
            <Trash2 className="size-4" />
            Clear conversation
          </Button>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Card className="flex h-[65vh] min-h-[26rem] flex-col overflow-hidden shadow-card">
          <div
            ref={listRef}
            className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-6"
            role="log"
            aria-label="Conversation"
          >
            {messages.length === 0 && typing === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center">
                <Logo className="size-12" />
                <p className="mt-4 font-semibold text-foreground">How can I help with your work?</p>
                <p className="mt-1 max-w-sm text-sm text-muted-foreground">
                  Type a question below or choose a suggested prompt.
                </p>
              </div>
            ) : null}
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn("flex gap-3", message.role === "user" && "justify-end")}
              >
                {message.role === "assistant" ? <Logo className="mt-0.5 size-8 shrink-0" /> : null}
                <div
                  className={cn(
                    "max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm leading-relaxed sm:max-w-[75%]",
                    message.role === "user"
                      ? "rounded-br-md bg-navy text-navy-foreground"
                      : "rounded-bl-md bg-muted text-foreground",
                  )}
                >
                  {message.text}
                </div>
              </div>
            ))}
            {typing > 0 ? (
              <div className="flex gap-3">
                <Logo className="mt-0.5 size-8 shrink-0" />
                <div className="rounded-2xl rounded-bl-md bg-muted px-4 py-3 text-sm text-muted-foreground">
                  Writing a reply…
                </div>
              </div>
            ) : null}
          </div>
          <form onSubmit={submit} className="flex gap-2 border-t bg-card p-3 sm:p-4">
            <Input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask a workplace question…"
              aria-label="Your message"
              maxLength={1000}
            />
            <Button type="submit" disabled={!draft.trim()} aria-label="Send message">
              <Send className="size-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </form>
        </Card>

        <aside aria-label="Suggested prompts" className="space-y-4">
          <h2 className="text-sm font-semibold text-foreground">Suggested prompts</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1">
            {SUGGESTED_PROMPTS.map((group) => (
              <div key={group.category}>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {group.category}
                </p>
                <div className="space-y-2">
                  {group.prompts.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => send(prompt)}
                      className="w-full rounded-lg border bg-card px-3 py-2 text-left text-sm text-foreground shadow-card transition hover:border-primary/50 hover:bg-primary-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </aside>
      </div>
    </div>
  );
}
