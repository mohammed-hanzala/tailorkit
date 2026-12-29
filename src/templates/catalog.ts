/** What users choose from. Kept apart from the templates, which load fonts and so only run on the server. */
export const TEMPLATE_CHOICES = [
  { id: "classic", name: "Classic", description: "Compact sans serif. Education and skills come first." },
  { id: "modern", name: "Modern", description: "Left-aligned with blue headings. Skills come first." },
  { id: "formal", name: "Formal", description: "Traditional serif. Experience comes first, employer above role." },
] as const;

export type TemplateId = (typeof TEMPLATE_CHOICES)[number]["id"];

export const DEFAULT_TEMPLATE_ID: TemplateId = "classic";

export const isTemplateId = (id: unknown): id is TemplateId => TEMPLATE_CHOICES.some((choice) => choice.id === id);
