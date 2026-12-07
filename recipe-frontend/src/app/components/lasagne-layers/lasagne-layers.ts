import {
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { DecimalPipe, NgTemplateOutlet } from '@angular/common';

import { RecipeService } from '../../services/recipe.service';
import { Recipe, averageRating } from '../../models/recipe';
import { formatMinutes } from '../../utils/text';
import { Icon } from '../icon/icon';

/** Rich No Boil Lasagne: the recipe the steps are taken from. */
const RECIPE_ID = 326416;
/** Extra scroll distance per step, on top of one screen. */
const VH_PER_STEP = 22;
/** Start preloading the images this far before the section scrolls into view. */
const PRELOAD_MARGIN = '600px 0px';

interface LasagneStep {
  title: string;
  text: string;
  alt: string;
}

const STEPS: LasagneStep[] = [
  {
    title: 'Preheat & prepare',
    text: 'Preheat the oven to 375°F and grab your baking dish.',
    alt: 'An empty white rectangular baking dish.',
  },
  {
    title: 'Sauce & noodles',
    text: 'Spread a cup of Italian sausage & tomato sauce, then lay the no-boil noodles.',
    alt: 'The baking dish with a layer of sausage and tomato sauce, covered by three flat lasagne noodles.',
  },
  {
    title: 'The cheese layer',
    text: 'Cottage cheese, egg, mozzarella and parmesan, seasoned with basil & oregano.',
    alt: 'The noodles covered with a creamy layer of cottage cheese and shredded mozzarella.',
  },
  {
    title: 'Layer it up',
    text: 'Repeat noodles, cheese and sauce twice, finishing with sauce.',
    alt: 'The dish filled to the top, finished with a thick layer of meaty tomato sauce.',
  },
  {
    title: 'Into the oven',
    text: 'Top with 2 cups of mozzarella. Bake covered 55 min, then 5 min uncovered to brown.',
    alt: 'The baked lasagne with bubbling, golden-brown melted mozzarella on top.',
  },
  {
    title: 'Let it rest, then slice',
    text: 'Stand 15 minutes before cutting.',
    alt: 'The finished lasagne with one slice lifted out on a server, showing the noodle, cheese and sauce layers.',
  },
];

/**
 * Home page section "How a lasagne comes together": a sticky scene where the
 * dish fills up one layer per scroll step (scrolling back up goes back a step).
 * With reduced motion it is a plain picture of the finished dish next to a
 * numbered list of the steps.
 */
@Component({
  selector: 'app-lasagne-layers',
  imports: [RouterLink, DecimalPipe, NgTemplateOutlet, Icon],
  templateUrl: './lasagne-layers.html',
  styleUrl: './lasagne-layers.css',
})
export class LasagneLayers {
  private destroyRef = inject(DestroyRef);
  private recipeService = inject(RecipeService);

  readonly steps = STEPS;
  readonly recipeId = RECIPE_ID;
  readonly numbers = STEPS.map((_, i) => i + 1);

  /** Index (0-5) of the step shown. */
  active = signal(0);
  reducedMotion = signal(false);
  /** True once the section is near the viewport: the images are then rendered (and load). */
  near = signal(false);

  private recipe = signal<Recipe | null>(null);
  rating = computed(() => averageRating(this.recipe()?.reviews));
  /** Reviews with a star rating (some imported reviews have a comment only). */
  reviewCount = computed(
    () => (this.recipe()?.reviews ?? []).filter(r => typeof r.rating === 'number' && r.rating >= 1 && r.rating <= 5).length,
  );
  time = computed(() => {
    const recipe = this.recipe();
    return recipe ? formatMinutes(recipe.minutes) : null;
  });

  current = computed(() => this.steps[this.active()]);
  /** One-item list, so the text block is re-created (and animates in) on each change. */
  currentList = computed(() => [this.active()]);

  sectionHeight = computed(() =>
    this.reducedMotion() ? null : `calc(100vh + ${STEPS.length * VH_PER_STEP}vh)`,
  );

  private section = viewChild.required<ElementRef<HTMLElement>>('section');
  private raf = 0;

  constructor() {
    this.recipeService
      .getRecipe(RECIPE_ID)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: recipe => this.recipe.set(recipe), error: () => this.recipe.set(null) });

    afterNextRender(() => {
      const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion.set(reduce.matches);
      const onReduce = (e: MediaQueryListEvent) => {
        this.reducedMotion.set(e.matches);
        this.schedule();
      };
      reduce.addEventListener('change', onReduce);

      const io = new IntersectionObserver(
        entries => {
          if (entries.some(e => e.isIntersecting)) {
            this.near.set(true);
            io.disconnect();
          }
        },
        { rootMargin: PRELOAD_MARGIN },
      );
      io.observe(this.section().nativeElement);

      const onScroll = () => this.schedule();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll, { passive: true });
      this.update();

      this.destroyRef.onDestroy(() => {
        reduce.removeEventListener('change', onReduce);
        io.disconnect();
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        cancelAnimationFrame(this.raf);
      });
    });
  }

  private schedule(): void {
    if (!this.raf) {
      this.raf = requestAnimationFrame(() => {
        this.raf = 0;
        this.update();
      });
    }
  }

  private progress(): number {
    const rect = this.section().nativeElement.getBoundingClientRect();
    const scrollable = rect.height - window.innerHeight;
    return scrollable > 0 ? Math.min(1, Math.max(0, -rect.top / scrollable)) : 1;
  }

  /** Step i is active once the scroll progress passes i / 6. */
  private update(): void {
    if (this.reducedMotion()) {
      this.active.set(STEPS.length - 1);
      return;
    }
    const step = Math.min(STEPS.length - 1, Math.floor(this.progress() * STEPS.length));
    if (step !== this.active()) {
      this.active.set(step);
    }
  }

  /** Progress dot: scroll to the middle of that step's part of the section. */
  goTo(index: number): void {
    const el = this.section().nativeElement;
    const scrollable = el.offsetHeight - window.innerHeight;
    const top = el.getBoundingClientRect().top + window.scrollY;
    window.scrollTo({
      top: top + scrollable * ((index + 0.5) / STEPS.length),
      behavior: this.reducedMotion() ? 'auto' : 'smooth',
    });
  }
}
