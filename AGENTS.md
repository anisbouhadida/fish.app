# Repository Guidelines

## Project Structure

Use **Fish.app** as the product name and `fish-app` as the package, Angular project, and Cloudflare Worker identifier. The local Supabase project ID is `fish`.

Start with the [PRD](docs/fish-app-prd.md) for scope, the [V1 spec](docs/fish-app-v1.md) for workflows and calculations, and the [technical design](docs/fish-app-technical-design.md) for stack decisions. The original course notes live in `docs/knowledge/`.

Use [DESIGN.md](DESIGN.md) for visual design and the [Waterline artwork guidelines](DESIGN.md#artwork-and-image-generation) whenever generating new images for Fish.app. Use the approved Waterline artwork as the visual reference so new images share a coherent photographic style.

Organize Angular features under `src/app/` by auth, review, dashboard, and budget. Keep shared money calculations separate from UI and Supabase calls. Place unit tests beside their source and database migrations in `supabase/migrations/`.

## Build, Test, and Development

Use Node.js 24 LTS at 24.15.0 or later within 24.x.

- `npm ci` installs dependencies from the committed lockfile.
- `npm start` starts the local Angular development server.
- `npm run build` builds the static frontend.
- `npm test -- --watch=false` runs the Vitest suite once through Angular CLI.

## Coding Style

Use two-space indentation, typed reactive forms, standalone Angular components, and kebab-case filenames such as `net-worth-summary.ts`. Use camelCase for TypeScript functions and snake_case for database identifiers. Follow the scaffold's formatting conventions. Store amounts in integer minor units, keep currencies separate, and distinguish a missing actual from a reported zero.

## Testing

Name colocated unit tests `*.spec.ts`. Use the worked examples in the V1 spec to check budget, net-worth, and emergency-fund calculations. Test migrations and owner-only access with synthetic data in local Supabase. Verify that backdated updates preserve the latest balance and that retries cannot create a duplicate review.

## Commits and Pull Requests

Use short, imperative commit subjects such as `Add dated balance reviews`. In pull requests, describe the workflow affected, report verification, and flag migration or configuration changes. Link the relevant issue when one exists and include screenshots for visible UI changes.

## Security

Keep credentials, personal workbooks, and financial exports out of commits, fixtures, and builds. Use only the Supabase publishable key in the browser. Enforce owner access in Postgres with row-level security.

## Angular CLI Development Guidance

### TypeScript Best Practices

- Use strict type checking
- Prefer type inference when the type is obvious
- Avoid the `any` type; use `unknown` when type is uncertain

### Angular Best Practices

- Always use standalone components over NgModules
- Must NOT set `standalone: true` inside Angular decorators. It's the default in Angular v20+.
- Do NOT set `changeDetection: ChangeDetectionStrategy.OnPush` explicitly. `OnPush` is the default in Angular v22+.
- Use signals for state management
- Implement lazy loading for feature routes
- Do NOT use the `@HostBinding` and `@HostListener` decorators. Put host bindings inside the `host` object of the `@Component` or `@Directive` decorator instead
- Use `NgOptimizedImage` for all static images.
  - `NgOptimizedImage` does not work for inline base64 images.

### Accessibility Requirements

- It MUST pass all AXE checks.
- It MUST follow all WCAG AA minimums, including focus management, color contrast, and ARIA attributes.

### Components

- Keep components small and focused on a single responsibility
- Use `input()` and `output()` functions instead of decorators
- Use `model()` for two-way bound properties with `[(prop)]` syntax instead of pairing `input()` with `output()`
- Use `computed()` for derived state
- Use `linkedSignal()` for state derived from multiple reactive sources that must stay synchronized
- Prefer inline templates for small components
- Use typed reactive forms for this project.
- Do NOT use `ngClass`, use `class` bindings instead
- Do NOT use `ngStyle`, use `style` bindings instead
- Do NOT import `CommonModule`, import only the directives and pipes the template uses, such as `AsyncPipe` or `DatePipe`
- When using external templates/styles, use paths relative to the component TS file.

### State Management

- Use signals for local component state
- Use `computed()` for derived state
- Keep state transformations pure and predictable
- Do NOT use `mutate` on signals, use `update` or `set` instead

### Templates

- Keep templates simple and avoid complex logic
- Use native control flow (`@if`, `@for`, `@switch`) instead of `*ngIf`, `*ngFor`, `*ngSwitch`
- Use the async pipe to handle observables
- Do not assume globals like (`new Date()`) are available.

### Services

- Design services around a single responsibility
- Use the `providedIn: 'root'` option for singleton services
- Prefer the `@Service` decorator over `@Injectable({providedIn: 'root'})` for new singleton services (Angular v22+)
- Use the `inject()` function instead of constructor injection
