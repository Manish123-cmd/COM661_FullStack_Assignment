import { DOCUMENT, Injectable, inject } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { Recipe, averageRating } from '../models/recipe';
import { decodeEntities } from '../pipes/decode-entities.pipe';
import { photoUrl } from '../utils/recipe-photo';
import { titleCase } from '../utils/text';

export const SITE_NAME = 'Recipe Finder';
export const SITE_URL = 'https://com661-fullstack-assignment.netlify.app';
export const DEFAULT_DESCRIPTION =
  'Search 110 recipes by ingredient, category and cooking time, read real reviews, ' +
  'and share your own. Built with Angular, Flask and MongoDB by Manish Kafle.';

const JSON_LD_ID = 'recipe-jsonld';
const MAX_DESCRIPTION = 155;

/** Route data read by the SEO service. */
export interface SeoRouteData {
  /** Page description; the site description when missing. */
  description?: string;
  /** Adds <meta name="robots" content="noindex"> (login, admin, 404, ...). */
  noindex?: boolean;
}

/**
 * Page title, description, canonical URL, Open Graph / Twitter tags, robots
 * and JSON-LD. Every navigation resets them from the route (SeoTitleStrategy);
 * the recipe page then adds the recipe's details once it has loaded.
 */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private title = inject(Title);
  private meta = inject(Meta);
  private document = inject(DOCUMENT);

  /** Called after every navigation with the route's title and data. */
  applyPage(pageTitle: string | undefined, path: string, data: SeoRouteData): void {
    const title = pageTitle ? `${pageTitle} | ${SITE_NAME}` : SITE_NAME;
    this.setBasics(title, data.description ?? DEFAULT_DESCRIPTION, path);
    this.setNoindex(!!data.noindex);
    this.removeRecipeJsonLd();
  }

  /** Recipe page, once the recipe has loaded. */
  applyRecipe(recipe: Recipe): void {
    const name = titleCase(decodeEntities(recipe.name));
    this.setBasics(
      `${name} recipe – ${recipe.minutes} min | ${SITE_NAME}`,
      recipeDescription(recipe),
      `/recipes/${recipe.recipe_id}`,
    );
    this.setNoindex(false);
    this.setRecipeJsonLd(recipe);
  }

  /** A recipe id that does not exist: keep the error page out of search results. */
  markNotFound(): void {
    this.title.setTitle(`Recipe not found | ${SITE_NAME}`);
    this.setNoindex(true);
    this.removeRecipeJsonLd();
  }

  removeRecipeJsonLd(): void {
    this.document.getElementById(JSON_LD_ID)?.remove();
  }

  private setBasics(title: string, description: string, path: string): void {
    const url = SITE_URL + path;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ name: 'twitter:title', content: title });
    this.meta.updateTag({ name: 'twitter:description', content: description });
    this.setCanonical(url);
  }

  private setNoindex(noindex: boolean): void {
    if (noindex) {
      this.meta.updateTag({ name: 'robots', content: 'noindex' });
    } else {
      this.meta.removeTag('name="robots"');
    }
  }

  private setCanonical(url: string): void {
    let link = this.document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      this.document.head.appendChild(link);
    }
    link.href = url;
  }

  private setRecipeJsonLd(recipe: Recipe): void {
    this.removeRecipeJsonLd();
    const script = this.document.createElement('script');
    script.type = 'application/ld+json';
    script.id = JSON_LD_ID;
    // Recipe text comes from the database: escape "<" so it can never close the script tag.
    script.textContent = JSON.stringify(recipeJsonLd(recipe)).replace(/</g, '\\u003c');
    this.document.head.appendChild(script);
  }
}

/**
 * Sets "<Page> | Recipe Finder" plus the other SEO tags after each navigation,
 * using the deepest route's `title` and the `description` / `noindex` data
 * of any route on the way there.
 */
@Injectable({ providedIn: 'root' })
export class SeoTitleStrategy extends TitleStrategy {
  private seo = inject(SeoService);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    const data: SeoRouteData = {};
    let route: ActivatedRouteSnapshot | null = snapshot.root;
    while (route) {
      Object.assign(data, pick(route.data as SeoRouteData));
      route = route.firstChild;
    }
    const path = snapshot.url.split(/[?#]/)[0] || '/';
    this.seo.applyPage(this.buildTitle(snapshot), path, data);
  }
}

function pick(data: SeoRouteData): SeoRouteData {
  const out: SeoRouteData = {};
  if (data.description !== undefined) out.description = data.description;
  if (data.noindex !== undefined) out.noindex = data.noindex;
  return out;
}

/** 45 -> "PT45M", 135 -> "PT2H15M" (ISO 8601 duration). */
export function isoDuration(minutes: number): string {
  const total = Math.max(0, Math.round(minutes));
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) {
    return `PT${mins}M`;
  }
  return mins === 0 ? `PT${hours}H` : `PT${hours}H${mins}M`;
}

/** About 150 characters: time, ingredients, then the first step, cut at a word. */
export function recipeDescription(recipe: Recipe): string {
  const name = titleCase(decodeEntities(recipe.name));
  const parts = [
    `${name}: ready in ${recipe.minutes} min with ${recipe.ingredients.length} ingredients`,
    recipe.ingredients.length ? `(${recipe.ingredients.join(', ')})` : '',
  ];
  let text = parts.filter(Boolean).join(' ') + '.';
  if (recipe.steps.length) {
    text += ` ${capitalise(decodeEntities(recipe.steps[0]))}.`;
  }
  return truncate(text, MAX_DESCRIPTION);
}

/** schema.org Recipe for Google's recipe results. */
export function recipeJsonLd(recipe: Recipe): Record<string, unknown> {
  const ld: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Recipe',
    name: titleCase(decodeEntities(recipe.name)),
    url: `${SITE_URL}/recipes/${recipe.recipe_id}`,
    description: recipeDescription(recipe),
    totalTime: isoDuration(recipe.minutes),
    recipeIngredient: recipe.ingredients.map(i => decodeEntities(i)),
    recipeInstructions: recipe.steps.map(step => ({
      '@type': 'HowToStep',
      text: capitalise(decodeEntities(step)),
    })),
  };
  const photo = photoUrl(recipe.recipe_id);
  if (photo) {
    ld['image'] = `${SITE_URL}/${photo}`;
  }
  const ratings = recipe.reviews.filter(r => r.rating >= 1 && r.rating <= 5);
  const avg = averageRating(recipe.reviews);
  if (avg !== null) {
    ld['aggregateRating'] = {
      '@type': 'AggregateRating',
      ratingValue: Math.round(avg * 10) / 10,
      ratingCount: ratings.length,
      bestRating: 5,
      worstRating: 1,
    };
  }
  return ld;
}

function capitalise(text: string): string {
  const t = text.trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function truncate(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:(]+$/, '')}…`;
}
