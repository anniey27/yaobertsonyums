import { asCookSteps, normalizeRecipe } from '../lib/recipeFormat'
import type { Recipe } from '../types'

type Props = {
  recipe: Recipe
  onBack: () => void
  onFavorite?: () => void
  isFavorite?: boolean
  onAssign?: () => void
}

export function RecipeView({ recipe, onBack, onFavorite, isFavorite, onAssign }: Props) {
  const r = normalizeRecipe(recipe)
  const steps = asCookSteps(r.steps)
  const groups =
    r.ingredientGroups && r.ingredientGroups.length > 0
      ? r.ingredientGroups
      : [{ heading: 'Ingredients', items: r.ingredients }]

  return (
    <article className="recipe-page">
      <header className="recipe-page-top">
        <button type="button" className="btn" onClick={onBack}>
          ← Back
        </button>
        <div className="recipe-page-actions">
          {onFavorite && (
            <button
              type="button"
              className={`heart-btn ${isFavorite ? 'on' : ''}`}
              aria-label={isFavorite ? 'Remove favorite' : 'Favorite'}
              onClick={onFavorite}
            >
              <span aria-hidden="true">{isFavorite ? '♥' : '♡'}</span>
            </button>
          )}
          {onAssign && (
            <button type="button" className="btn btn-primary assign-desktop" onClick={onAssign}>
              Assign
            </button>
          )}
        </div>
      </header>

      <div className="recipe-hero-block">
        <p className="recipe-kicker">Cook mode</p>
        <h1 className="recipe-page-title">{r.title}</h1>
        <p className="recipe-intro">{r.intro || r.notes}</p>
        <div className="recipe-meta-row">
          <span className="soft-tag">~{r.minutes} min total</span>
          {r.servings && (
            <span className="soft-tag">
              {/serve|plate|bowl|people|person/i.test(r.servings)
                ? r.servings
                : `Serves ${r.servings}`}
            </span>
          )}
          {r.onePot && <span className="soft-tag">One-pot / one-pan friendly</span>}
          {r.heat === 'optional-side' && (
            <span className="soft-tag cook-tag">Mild shared · heat on the side for Drew</span>
          )}
          {r.heat === 'none' && <span className="soft-tag">Mild for both</span>}
        </div>
      </div>

      {r.equipment && r.equipment.length > 0 && (
        <section className="recipe-section">
          <h2>Equipment</h2>
          <ul className="recipe-equip-list">
            {r.equipment.map((e) => (
              <li key={e.name}>
                <strong>{e.name}</strong>
                <span>{e.purpose}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="recipe-section">
        <h2>Ingredients</h2>
        {groups.map((g) => (
          <div key={g.heading} className="ingredient-group">
            {groups.length > 1 && <h3>{g.heading}</h3>}
            <ul className="recipe-ing-list">
              {g.items.map((item, i) => (
                <li key={`${item.name}-${i}`} className={item.optional ? 'optional' : ''}>
                  {item.amount ? (
                    <>
                      <span className="ing-amount">{item.amount}</span>
                      <span className="ing-name">
                        {item.name}
                        {item.optional ? ' (optional)' : ''}
                      </span>
                    </>
                  ) : (
                    <span className="ing-name">
                      {item.name}
                      {item.optional ? ' (optional)' : ''}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <section className="recipe-section recipe-steps-section">
        <h2>Instructions</h2>
        <ol className="cook-steps">
          {steps.map((s, i) => (
            <li key={i} className="cook-step">
              <div className="cook-step-head">
                <span className="cook-step-num">{i + 1}</span>
                {s.minutes != null && <span className="soft-tag">~{s.minutes} min</span>}
              </div>
              <p className="cook-step-text">{s.instruction}</p>
              {s.why && (
                <p className="cook-aside why">
                  <span className="aside-label">Why</span>
                  {s.why}
                </p>
              )}
              {s.tip && (
                <p className="cook-aside tip">
                  <span className="aside-label">Tip</span>
                  {s.tip}
                </p>
              )}
              {s.doneness && (
                <p className="cook-aside doneness">
                  <span className="aside-label">Doneness</span>
                  {s.doneness}
                </p>
              )}
            </li>
          ))}
        </ol>
      </section>

      {r.serve && (
        <section className="recipe-section">
          <h2>Serve</h2>
          <p className="recipe-prose">{r.serve}</p>
        </section>
      )}

      {r.variations && r.variations.length > 0 && (
        <section className="recipe-section">
          <h2>Variations</h2>
          <ul className="recipe-var-list">
            {r.variations.map((v) => (
              <li key={v}>{v}</li>
            ))}
          </ul>
        </section>
      )}

      {onAssign && (
        <div className="recipe-assign-bar">
          <button type="button" className="btn btn-primary" onClick={onAssign}>
            Assign to a day
          </button>
        </div>
      )}
    </article>
  )
}
