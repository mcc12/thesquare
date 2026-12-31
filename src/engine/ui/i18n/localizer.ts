import { FluentBundle, FluentResource, type FluentVariable } from '@fluent/bundle';

import { fallbackLanguage, languages, type Language } from './languages';

export type MessageArgs = Record<string, FluentVariable>;

/** Fluent source text for each language. */
export type MessageSources = Record<Language, readonly string[]>;

export interface LocalizerOptions {
  language?: Language;
  /** Receives missing messages and formatting errors. Defaults to `console.warn`. */
  onError?: (error: Error) => void;
}

/** Formats messages in the current language, falling back to English, and announces language changes. */
export class Localizer {
  private readonly bundles: Record<Language, FluentBundle>;
  private readonly listeners = new Set<(language: Language) => void>();
  private readonly onError: (error: Error) => void;
  private current: Language;
  private variables: ((language: Language) => MessageArgs) | null = null;
  private readonly variableCache = new Map<Language, MessageArgs>();

  constructor(sources: MessageSources, options: LocalizerOptions = {}) {
    this.current = options.language ?? fallbackLanguage;
    this.onError = options.onError ?? ((error) => console.warn(error.message));
    // Bidi isolation marks only matter for right-to-left text, and canvas fonts draw them as boxes.
    this.bundles = Object.fromEntries(
      languages.map((language) => [language, new FluentBundle(language, { useIsolating: false })]),
    ) as Record<Language, FluentBundle>;

    for (const language of languages) {
      for (const source of sources[language]) {
        this.addResource(language, source);
      }
    }
  }

  get language(): Language {
    return this.current;
  }

  /** Adds more messages, such as a story's. Throws if a message ID is already defined. */
  addResource(language: Language, source: string): void {
    const errors = this.bundles[language].addResource(new FluentResource(source));
    if (errors.length > 0) {
      throw new Error(`Invalid ${language} messages: ${errors.map((error) => error.message).join('; ')}`);
    }
  }

  setLanguage(language: Language): void {
    if (language === this.current) {
      return;
    }
    this.current = language;
    for (const listener of this.listeners) {
      listener(language);
    }
  }

  /** Calls `listener` after every language change. Returns a function that stops listening. */
  onChange(listener: (language: Language) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Arguments every message can use, such as the detective's name, worked out per language.
   * Messages the provider formats itself get none of them.
   */
  setVariables(provider: (language: Language) => MessageArgs): void {
    this.variables = provider;
    this.variableCache.clear();
  }

  private variablesFor(language: Language): MessageArgs {
    let cached = this.variableCache.get(language);
    if (!cached) {
      this.variableCache.set(language, {});
      cached = this.variables?.(language) ?? {};
      this.variableCache.set(language, cached);
    }
    return cached;
  }

  /** Formats a message. A missing message falls back to English, then to its ID. */
  format(id: string, args?: MessageArgs): string {
    return this.formatIn(this.current, id, args);
  }

  /** Formats a message in a given language, such as each language's own name. */
  formatIn(preferred: Language, id: string, args?: MessageArgs): string {
    const all = { ...this.variablesFor(preferred), ...args };
    for (const language of new Set([preferred, fallbackLanguage])) {
      const bundle = this.bundles[language];
      const pattern = bundle.getMessage(id)?.value;
      if (pattern) {
        if (language !== preferred) {
          this.onError(new Error(`Missing message "${id}" in ${preferred}`));
        }
        const errors: Error[] = [];
        const text = bundle.formatPattern(pattern, all, errors);
        errors.forEach(this.onError);
        return text;
      }
    }
    this.onError(new Error(`Missing message "${id}"`));
    return id;
  }
}
