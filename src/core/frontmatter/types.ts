export interface ContentFrontmatter {
  title: string;
  year: number;
  section: string;
  source: string;
  slug: string;
  canonical_path: string;
  status: 'draft' | 'review' | 'published' | 'archived';
  date?: string;
  created_at?: string;
  published_at?: string;
  updated_at?: string;
  topic?: string;
  original_title?: string;
  migrated_from?: string;
  [key: string]: string | number | boolean | undefined;
}

