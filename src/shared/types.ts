/** A user-defined group of URL regex patterns. */
export interface Category {
  id: string;
  name: string;
  /** Hex colour (#rrggbb) used as the category accent. */
  color: string;
  /** JavaScript regex sources, tested case-insensitively against the full tab URL. */
  patterns: string[];
}

export interface Settings {
  /** When true, category/site closes leave pinned tabs open. */
  protectPinned: boolean;
}

export interface Config {
  version: 1;
  /** Array order is display order. */
  categories: Category[];
  settings: Settings;
}

/** The subset of chrome.tabs.Tab the UI needs, with every field defined. */
export interface TabInfo {
  id: number;
  windowId: number;
  index: number;
  url: string;
  title: string;
  favIconUrl?: string;
  pinned: boolean;
  audible: boolean;
  muted: boolean;
  discarded: boolean;
}

export interface SiteNode {
  /** Grouping key, also the label: a hostname, or a scheme such as "edge://". */
  key: string;
  tabs: TabInfo[];
}

export interface CategoryNode {
  id: string;
  name: string;
  color: string;
  /** True for the built-in Uncategorized bucket. */
  builtin: boolean;
  sites: SiteNode[];
  tabCount: number;
}

export const UNCATEGORIZED_ID = '__uncategorized__';
export const UNCATEGORIZED_NAME = 'Uncategorized';
export const UNCATEGORIZED_COLOR = '#8a8f98';
