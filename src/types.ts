/** Configuration options for astro-webmcp */
export interface WebMCPOptions {
  /** Collections to expose (default: all that have pages) */
  collections?: string[];
  /** Additional custom tools */
  customTools?: CustomTool[];
  /** Security options */
  security?: SecurityOptions;
  /** Search backend configuration for search_content tool */
  search?: SearchOptions;
  /**
   * Generate /.well-known/skills/index.json for Agent Skills Discovery.
   * Set to false to disable. Default: true.
   * Only generated at build time (static output).
   */
  skills?: boolean;
  /** Name for the skills index (default: "WebMCP Tools") */
  skillsName?: string;
  /** Description for the skills index */
  skillsDescription?: string;
  /**
   * Declarative API helpers.
   * When enabled, generates CSS for :tool-form-active and :tool-submit-active pseudo-classes.
   * Default: true
   */
  declarativeCSS?: boolean;
}

/**
 * Search backend options for the search_content tool.
 * Inspired by @freshjuice/astro-webmcp.
 */
export interface SearchOptions {
  /**
   * Search backend for search_content.
   * - 'manifest': substring search on the generated manifest (default, always works)
   * - 'pagefind': full-text search via window.pagefind (requires astro-pagefind or pagefind)
   * - 'orama': full-text search via @orama/orama with a pre-built index
   *
   * All backends fall back to manifest search if the primary backend fails.
   */
  backend?: 'manifest' | 'pagefind' | 'orama';
  /** URL of the serialized Orama index JSON (required when backend='orama') */
  oramaIndexUrl?: string;
  /** Pagefind bundle path (default: '/pagefind/') */
  pagefindBundlePath?: string;
}

/**
 * Security options per Chrome Agent Security Guidelines.
 * @see https://developer.chrome.com/docs/ai/webmcp/secure-tools
 */
export interface SecurityOptions {
  /**
   * Origins allowed to access tools via exposedTo.
   * Default: undefined (same-origin only, most secure).
   */
  exposedTo?: string[];
  /**
   * Maximum character limit per tool output.
   * Prevents context window overflow and reduces prompt injection surface.
   * Default: 1500 (Chrome recommendation)
   */
  maxOutputLength?: number;
  /**
   * Enables output sanitization to mitigate indirect prompt injection.
   * Strips patterns that resemble LLM instructions from content.
   * Default: true
   */
  sanitizeOutputs?: boolean;
}

/**
 * Security annotations for WebMCP tools.
 * @see https://developer.chrome.com/docs/ai/webmcp/secure-tools
 * @see https://developer.chrome.com/docs/ai/webmcp/imperative-api (September 2026 update)
 */
export interface ToolAnnotations {
  /**
   * Tool does not mutate state (default: true for built-in read tools).
   * Helps agents decide when to ask for user confirmation.
   */
  readOnlyHint?: boolean;
  /**
   * Output may contain untrusted content (UGC, external data).
   * Signals to agent that returned payload requires heightened scrutiny
   * (sanitization, delimiting) to mitigate indirect prompt injection.
   */
  untrustedContentHint?: boolean;
  /**
   * Tool results in significant, real-world, or non-reversible actions.
   * Examples: booking flights, transferring money, deleting data.
   * When true, agents/browsers may enforce mandatory user confirmation.
   * @since Chrome 153 / WebMCP spec September 2026
   */
  consequentialHint?: boolean;
}

/** User-defined custom tool */
export interface CustomTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  /**
   * Optional output schema (spec draft, Issue #9).
   * Declares the structure of the tool's return value for agent validation.
   * Not yet enforced by Chrome — included for forward compatibility.
   */
  outputSchema?: Record<string, unknown>;
  /**
   * Serialized execute function body (runs in browser).
   * Receives `params` (tool arguments), `context` object with `signal` (AbortSignal)
   * and `safeOutput` (sanitize+truncate helper).
   * Must return data or a Promise.
   *
   * @example
   * // Basic example
   * executeBody: `return fetch('/api/search?q=' + encodeURIComponent(params.query))
   *   .then(r => r.json())
   *   .then(d => safeOutput(d));`
   *
   * @example
   * // With cancellation support (Chrome 153+)
   * executeBody: `return fetch('/api/data', { signal: context.signal })
   *   .then(r => r.json())
   *   .then(d => safeOutput(d));`
   */
  executeBody: string;
  /** Security annotations */
  annotations?: ToolAnnotations;
}

/**
 * Structured content response per WebMCP spec.
 * Tools return content as typed parts (currently only "text").
 */
export interface ToolContentResponse {
  content: Array<{ type: string; text: string }>;
}

/**
 * Execute context passed to tool functions.
 * @since v0.6.0 / Chrome 153
 */
export interface ToolExecuteContext {
  /**
   * AbortSignal for graceful cancellation of long-running operations.
   * Pass this to fetch() and other async operations.
   */
  signal: AbortSignal;
}

/**
 * Declarative API form attributes helper.
 * Use these attributes on HTML forms to expose them as WebMCP tools.
 * @see https://developer.chrome.com/docs/ai/webmcp/declarative-api
 */
export interface DeclarativeFormAttributes {
  /** Tool name (required) - e.g., "search_products" */
  toolname: string;
  /** Tool description (required) - e.g., "Search the product catalog" */
  tooldescription: string;
  /** Auto-submit when agent invokes (optional) */
  toolautosubmit?: boolean;
}

/**
 * Declarative API parameter attributes helper.
 * Use on individual form elements (input, select, textarea).
 */
export interface DeclarativeParamAttributes {
  /** Parameter description for JSON Schema generation */
  toolparamdescription?: string;
}

/**
 * SubmitEvent extensions for Declarative API.
 * Available when a form with toolname is submitted.
 */
export interface WebMCPSubmitEvent extends SubmitEvent {
  /** True when form was triggered by an AI agent */
  agentInvoked: boolean;
  /**
   * Pass a promise that resolves with the tool's result.
   * Must call preventDefault() first.
   */
  respondWith(promise: Promise<unknown>): void;
}

/**
 * Tool activation event fired on window when agent fills a declarative form.
 * @event toolactivated
 */
export interface ToolActivatedEvent extends Event {
  /** Name of the activated tool */
  toolName: string;
}

/**
 * Tool cancel event fired on window when agent cancels or form is reset.
 * @event toolcancel
 */
export interface ToolCancelEvent extends Event {
  /** Name of the cancelled tool */
  toolName: string;
}

/** Entry in the generated manifest */
export interface ManifestEntry {
  slug: string;
  url: string;
  title: string;
  description?: string;
  collection?: string;
  tags?: string[];
  /** Heading IDs extracted from built HTML (for deep-linking) */
  headings?: Array<{ id: string; text: string; level: number }>;
  /** OpenGraph title (if different from <title>) */
  ogTitle?: string;
  /** OpenGraph description */
  ogDescription?: string;
  /** Canonical URL */
  canonical?: string;
  /** Page language (from <html lang>) */
  lang?: string;
  /** Approximate word count of main content */
  wordCount?: number;
}

/** Full manifest generated at build time */
export interface WebMCPManifest {
  generatedAt: string;
  site?: string;
  collections: Array<{ name: string; count: number }>;
  entries: ManifestEntry[];
}

// =============================================================================
// Global type augmentations for WebMCP APIs
// =============================================================================

declare global {
  interface WindowEventMap {
    toolactivated: ToolActivatedEvent;
    toolcancel: ToolCancelEvent;
  }

  interface Document {
    modelContext?: ModelContext;
  }

  interface Navigator {
    modelContext?: ModelContext;
  }

  /**
   * WebMCP ModelContext interface.
   * Available via document.modelContext (Chrome 150+) or navigator.modelContext (Chrome 149).
   */
  interface ModelContext {
    /** Register a single tool */
    registerTool(
      tool: RegisteredTool,
      options?: ToolRegistrationOptions
    ): Promise<void>;

    /** Batch register tools (preferred) */
    provideContext?(
      context: { tools: RegisteredTool[] },
      options?: ToolRegistrationOptions
    ): void;

    /** Get all available tools */
    getTools(options?: GetToolsOptions): Promise<RegisteredTool[]>;

    /** Execute a tool */
    executeTool(
      tool: RegisteredTool,
      args: Record<string, unknown> | string,
      options?: ExecuteToolOptions
    ): Promise<unknown>;

    /** Request user interaction (for state-mutating tools) */
    requestUserInteraction?(request: UserInteractionRequest): Promise<boolean>;
  }

  interface RegisteredTool {
    name: string;
    description: string;
    inputSchema: Record<string, unknown>;
    outputSchema?: Record<string, unknown>;
    annotations?: ToolAnnotations;
    execute?: (
      args: Record<string, unknown>,
      context?: ToolExecuteContext
    ) => Promise<unknown> | unknown;
    /** Origin that registered this tool (read-only, set by browser) */
    origin?: string;
    /** Title (Declarative API) */
    title?: string;
    /** Window reference (cross-origin tools) */
    window?: Window;
  }

  interface ToolRegistrationOptions {
    signal?: AbortSignal;
    exposedTo?: string[];
  }

  interface GetToolsOptions {
    /** Include tools from these cross-origin documents */
    fromOrigins?: string[];
  }

  interface ExecuteToolOptions {
    signal?: AbortSignal;
  }

  interface UserInteractionRequest {
    message: string;
  }
}

export {};
