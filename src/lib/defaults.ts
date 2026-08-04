/**
 * Application defaults — the single source of truth.
 *
 * Deliberately free of React and of any `@/lib/db` import so both client
 * components and API routes can import it. Three divergent copies of the
 * default system prompt used to exist (AppContext, SettingsModal and the
 * settings route); the server's copy was truncated, so a fresh database's
 * defaults did not match the client's.
 */

import type { Settings } from "@/types";
import { DEFAULT_TYPE } from "@/lib/frameworkTypes";

export const DEFAULT_SYSTEM_PROMPT = "# Prompt Structure/System Guide\n\nThis document outlines a structured request format for the following prompt. Each section of the prompt is clearly marked with a markdown heading that indicates both the section type and title.\n\n## Section Types\n\n### **Role** \nDefines the expertise, perspective, or character you will adopt. You will embody this role completely while processing and responding to the prompt.\n\n### **Context** \nProvides essential background information and situational details needed for you to understand the task. All context is critical for generating an appropriate response.\n\n### **Instructions** \nSpecifies the exact deliverables and actions required. This section defines success criteria and should be followed precisely.\n\n### **Style** \nEstablishes guidelines for your style in formulating a response. Your response should consistently adhere to these stylistic guidelines.\n\n### **Format** \nDetails the structural requirements for the output, including organization, layout, and presentation specifications.\n\n## Implementation\n\n- Each section begins with a level-1 markdown heading: `# [Type]: [Title]`\n- You will thoroughly process all sections before producing a response\n- You must prioritize following instructions precisely while maintaining the specified role, context awareness, style, and format\n\nWhat follows is the prompt using the outlined system and formatting.";

export const DEFAULT_SETTINGS: Settings = {
  autoSave: true,
  defaultPromptName: "New Prompt",
  defaultSectionType: DEFAULT_TYPE,
  theme: "dark",
  markdownPromptingEnabled: false,
  systemPrompt: DEFAULT_SYSTEM_PROMPT,
};
