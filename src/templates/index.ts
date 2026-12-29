import { DEFAULT_TEMPLATE_ID, isTemplateId, type TemplateId } from "./catalog.ts";
import { classicTemplate } from "./classic/index.ts";
import { formalTemplate } from "./formal/index.ts";
import { modernTemplate } from "./modern/index.ts";
import type { ResumeTemplate } from "./template.ts";

const TEMPLATES: Record<TemplateId, ResumeTemplate> = {
  classic: classicTemplate,
  modern: modernTemplate,
  formal: formalTemplate,
};

/** Falls back to the default, in case an application uses a template that was since removed. */
export const getTemplate = (id: string): ResumeTemplate => TEMPLATES[isTemplateId(id) ? id : DEFAULT_TEMPLATE_ID];
