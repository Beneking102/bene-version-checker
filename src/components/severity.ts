import type { Severity } from "@/lib/types";

export const SEVERITY: Record<Severity, { label: string; text: string; fill: string; tint: string }> = {
  CRITICAL: { label: "Critical", text: "text-critical", fill: "bg-critical", tint: "bg-critical/14" },
  HIGH: { label: "High", text: "text-high", fill: "bg-high", tint: "bg-high/14" },
  MEDIUM: { label: "Medium", text: "text-medium", fill: "bg-medium", tint: "bg-medium/14" },
  LOW: { label: "Low", text: "text-low", fill: "bg-low", tint: "bg-low/14" },
  UNKNOWN: { label: "Not rated", text: "text-unknown", fill: "bg-unknown", tint: "bg-unknown/14" },
};

export const plural = (count: number, one: string, many = `${one}s`) => `${count.toLocaleString("en")} ${count === 1 ? one : many}`;
