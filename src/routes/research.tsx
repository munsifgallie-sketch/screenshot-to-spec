import { createFileRoute } from "@tanstack/react-router";
import { Copy, Eraser, Loader2, Sparkles } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { generateResearch } from "@/lib/ai";
import { logActivity, researchStore, useStore } from "@/lib/storage";
import type { ResearchResult } from "@/lib/types";

export const Route = createFileRoute("/research")({
  head: () => ({
    meta: [
      { title: "AI Research Assistant — AI Workplace Productivity Assistant" },
      {
        name: "description",
        content:
          "Enter a topic or paste an article to get an editable summary, key insights and recommendations.",
      },
      { property: "og:title", content: "AI Research Assistant" },
      {
        property: "og:description",
        content: "Editable summaries, key insights and recommendations for any topic or article.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ResearchPage,
});

const SECTIONS: { key: keyof ResearchResult; title: string; hint: string }[] = [
  { key: "summary", title: "Summary", hint: "A short overview of the topic or text." },
  { key: "insights", title: "Key insights", hint: "The main points worth noting." },
  { key: "recommendations", title: "Recommendations", hint: "Suggested next steps." },
];

async function copyText(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success(`${label} copied`);
  } catch {
    toast.error("Copying is blocked in this browser. Select the text and copy it manually.");
  }
}

function ResearchPage() {
  const research = useStore(researchStore);
  const [loading, setLoading] = useState(false);
  const hasInput = research.input.trim().length > 0;
  const hasResults = SECTIONS.some((s) => research[s.key].length > 0);

  const generate = () => {
    const input = research.input.trim();
    if (!input) return;
    setLoading(true);
    window.setTimeout(() => {
      researchStore.set((prev) => ({ ...prev, ...generateResearch(input) }));
      const label = input.length > 50 ? `${input.slice(0, 50)}…` : input;
      logActivity("research", `Researched "${label}"`);
      setLoading(false);
    }, 600);
  };

  const clearAll = () =>
    researchStore.set({ input: "", summary: "", insights: "", recommendations: "" });

  return (
    <div>
      <PageHeader
        title="AI Research Assistant"
        description="Enter a topic or paste an article. You'll get a general summary, key insights and recommendations that you can edit freely."
      />

      <Card className="shadow-card">
        <CardHeader>
          <CardTitle className="text-lg">Topic or article</CardTitle>
          <CardDescription>
            A short topic gives a general overview; longer pasted text is condensed from its own
            sentences.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="research-input" className="sr-only">
              Topic or article
            </Label>
            <Textarea
              id="research-input"
              value={research.input}
              onChange={(e) => researchStore.set((prev) => ({ ...prev, input: e.target.value }))}
              placeholder="e.g. Remote work and team communication — or paste an article here"
              className="min-h-36"
              maxLength={20000}
            />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button onClick={generate} disabled={!hasInput || loading}>
              {loading ? (
                <Loader2 className="size-4 animate-spin" />
              ) : (
                <Sparkles className="size-4" />
              )}
              {loading ? "Generating…" : "Generate"}
            </Button>
            <Button variant="outline" onClick={clearAll} disabled={!hasInput && !hasResults}>
              <Eraser className="size-4" />
              Clear all
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {SECTIONS.map((section) => {
          const value = research[section.key];
          return (
            <Card key={section.key} className="shadow-card">
              <CardHeader className="pb-3">
                <CardTitle className="text-base">{section.title}</CardTitle>
                <CardDescription>{section.hint}</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <Textarea
                  aria-label={section.title}
                  value={value}
                  onChange={(e) =>
                    researchStore.set((prev) => ({ ...prev, [section.key]: e.target.value }))
                  }
                  placeholder="Results appear here after you generate. You can also type your own notes."
                  className="min-h-64 text-sm leading-relaxed"
                />
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!value}
                    onClick={() => void copyText(value, section.title)}
                    aria-label={`Copy ${section.title}`}
                  >
                    <Copy className="size-4" />
                    Copy
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={!value}
                    onClick={() => researchStore.set((prev) => ({ ...prev, [section.key]: "" }))}
                    aria-label={`Clear ${section.title}`}
                  >
                    <Eraser className="size-4" />
                    Clear
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
