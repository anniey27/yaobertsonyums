import { weekDays } from './dates'
import { assignOptionConsuming, listMealOptions, parseRecipePaste } from './meals'
import type {
  CookBy,
  InventoryItem,
  Location,
  MealFor,
  MealType,
  PlannedMeal,
  PreferenceProfile,
  Recipe,
  Urgency,
} from '../types'

export type YaobertAction =
  | {
      type: 'add_inventory'
      items: Array<{
        name: string
        location: Location
        quantity: string
        urgency: Urgency
      }>
    }
  | { type: 'assign_meal'; meal: PlannedMeal }
  | { type: 'add_recipe'; recipe: Recipe }
  | {
      type: 'log_leftover'
      leftover: {
        name: string
        fromMealTitle?: string
        quantity?: string
        suggestedFor?: MealType | 'either'
      }
    }
  | { type: 'none' }

export type YaobertReply = {
  text: string
  actions: YaobertAction[]
}

export type YaobertContext = {
  inventory: InventoryItem[]
  preferences: PreferenceProfile
  weekStart: string
  weekPlan: PlannedMeal[]
  recipes: Recipe[]
  favorites: string[]
}

const SUBSTITUTES: Record<string, string[]> = {
  broccoli: ['bell peppers', 'romaine (quick wilt)', 'frozen veg if you have it'],
  'pork belly': ['chicken sausage', 'spam', 'ground pork'],
  'chicken sausage': ['ground pork', 'chicken breast', 'spam'],
  tofu: ['eggs', 'chicken breast', 'ground pork'],
  salmon: ['tuna (pantry)', 'chicken breast'],
  tortilla: ['bagel sandwich route', 'rice bowl instead'],
  tortillas: ['bagel sandwich route', 'rice bowl instead'],
  pasta: ['udon', 'ramen', 'rice'],
  rice: ['pasta', 'udon'],
  'mashed potatoes': ['rice', 'pasta'],
  eggs: ['tofu'],
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9\s&+]/g, ' ').replace(/\s+/g, ' ').trim()
}

function findInventoryMatch(name: string, inventory: InventoryItem[]): InventoryItem | undefined {
  const n = normalize(name)
  return inventory.find((i) => {
    const iname = normalize(i.name)
    return iname.includes(n) || n.includes(iname) || iname.split(' ').some((w) => w.length > 3 && n.includes(w))
  })
}

function parseGroceryList(chunk: string): string[] {
  return chunk
    .split(/,| and |\n|&|\+/i)
    .map((s) => s.replace(/^(add|bought|got|grabbed|picked up)\s+/i, '').trim())
    .map((s) => s.replace(/^(some|a|an|the)\s+/i, '').trim())
    .filter((s) => s.length > 1 && s.length < 60)
}

function guessLocation(name: string): Location {
  const n = normalize(name)
  if (/(ice cream|frozen|nugget|steak|salmon|ground|chicken breast)/.test(n)) return 'freezer'
  if (/(sauce|pasta|rice|oil|soy|ramen|can|spice|season|stock|vinegar|mirin)/.test(n)) return 'pantry'
  return 'fridge'
}

function parseCook(text: string): CookBy | undefined {
  const t = normalize(text)
  if (/\bannie cooks\b|\bcook(?:s|ing)? (?:is )?annie\b|\bannie('s)? (?:turn|night)\b/.test(t)) return 'annie'
  if (/\bdrew cooks\b|\bcook(?:s|ing)? (?:is )?drew\b|\bdrew('s)? (?:turn|night)\b/.test(t)) return 'drew'
  if (/\btogether\b|\bboth cook/.test(t)) return 'both'
  if (/\beither\b/.test(t)) return 'either'
  return undefined
}

const DAY_WORDS: Record<string, number> = {
  mon: 0,
  monday: 0,
  tue: 1,
  tues: 1,
  tuesday: 1,
  wed: 2,
  wednesday: 2,
  thu: 3,
  thur: 3,
  thursday: 3,
  fri: 4,
  friday: 4,
  sat: 5,
  saturday: 5,
  sun: 6,
  sunday: 6,
}

function parseDayOffset(text: string): number | undefined {
  const t = normalize(text)
  for (const [word, offset] of Object.entries(DAY_WORDS)) {
    if (new RegExp(`\\b${word}\\b`).test(t)) return offset
  }
  return undefined
}

export function yaobertRespond(message: string, ctx: YaobertContext): YaobertReply {
  const text = message.trim()
  if (!text) {
    return {
      text: 'Hey — grocery haul? Swap? Paste a recipe? Park dinner on Tuesday?',
      actions: [{ type: 'none' }],
    }
  }

  const lower = normalize(text)

  if (/^(hi|hey|hello|yo)\b/.test(lower) || /what can you do|help/.test(lower)) {
    return {
      text:
        "I'm Yaobert — Annie & Drew’s kitchen sidekick. Try:\n" +
        '• “I just bought spinach, feta, and chicken thighs — add them”\n' +
        '• “Can I replace broccoli with peppers?”\n' +
        '• “Put pork belly on Wednesday, Annie cooks”\n' +
        '• Paste a recipe / URL and say “add this recipe”\n' +
        '• “Leftover: sausage pasta from Tuesday”\n' +
        'Shared dinners stay mild — heat on the side for Drew.',
      actions: [{ type: 'none' }],
    }
  }

  // Recipe ingest
  if (
    /add (this |the )?recipe|save (this |the )?recipe|new recipe|recipe:|here'?s a recipe/i.test(text) ||
    (/(https?:\/\/\S+)/i.test(text) && /recipe|cook|ingredients|steps/i.test(text)) ||
    (/^#+\s+\w+/m.test(text) && text.length > 80) ||
    (/\d+\.\s+\w+/.test(text) && /ingredient|cup|tbsp|minute|step/i.test(text) && text.length > 60)
  ) {
    const recipe = parseRecipePaste(text)
    if (recipe) {
      return {
        text: `Nice — shelved “${recipe.title}” (~${recipe.minutes} min) with a full cook page (${recipe.ingredients.length} ingredients, ${recipe.steps.length} timed steps). Open it from Plan → Open recipe, then assign whenever.`,
        actions: [{ type: 'add_recipe', recipe }],
      }
    }
  }

  // Leftover logging
  if (/leftover|left over|left-over/.test(lower)) {
    const m =
      text.match(/leftovers?\s*(?:of|from|:)?\s*(.+?)(?:\s+from\s+(.+))?$/i) ||
      text.match(/(?:log|save|add)\s+leftovers?\s*:?\s*(.+)/i)
    const name = (m?.[1] || text.replace(/.*leftovers?\s*(of|from|:)?\s*/i, '')).trim()
    const fromMeal = m?.[2]?.trim()
    if (name && name.length < 80) {
      return {
        text: `Logged leftover “${name}”${fromMeal ? ` from ${fromMeal}` : ''} — it’s in the fridge as use-soon and will show under meal options / leftovers.`,
        actions: [
          {
            type: 'log_leftover',
            leftover: {
              name,
              fromMealTitle: fromMeal,
              suggestedFor: /lunch/.test(lower) ? 'lunch' : /dinner/.test(lower) ? 'dinner' : 'either',
            },
          },
        ],
      }
    }
  }

  // Add groceries
  const addMatch =
    text.match(/(?:i\s+)?(?:just\s+)?(?:bought|got|grabbed|picked up|have)\s+(.+?)(?:\s*[—\-]\s*add.*)?$/i) ||
    text.match(/add\s+(?:to\s+(?:the\s+)?(?:inventory|fridge|pantry|freezer)\s*:?\s*)?(.+)/i)

  if (
    (addMatch || /add .+ to (?:the )?(?:inventory|fridge|pantry|freezer)/i.test(text)) &&
    !/recipe/i.test(text)
  ) {
    const chunk =
      addMatch?.[1] ??
      text.replace(/add\s+/i, '').replace(/\s+to\s+(the\s+)?(inventory|fridge|pantry|freezer)/i, '')
    const names = parseGroceryList(chunk).filter(
      (n) => !/^(them|it|these|those|please|thanks|recipe)$/i.test(n),
    )
    if (names.length) {
      const locationHint: Location | undefined = /freezer/i.test(text)
        ? 'freezer'
        : /pantry/i.test(text)
          ? 'pantry'
          : /fridge/i.test(text)
            ? 'fridge'
            : undefined
      const items = names.map((name) => ({
        name: name.replace(/\b\w/g, (c) => c.toUpperCase()),
        location: locationHint ?? guessLocation(name),
        quantity: '1',
        urgency: 'fine' as Urgency,
      }))
      return {
        text: `Got it — adding ${items.map((i) => i.name).join(', ')}. Tweak quantities in Kitchen if you want.`,
        actions: [{ type: 'add_inventory', items }],
      }
    }
  }

  // Substitutions
  if (/replace|swap|substitute|instead of|can i use/.test(lower)) {
    const m =
      text.match(/replace\s+(.+?)\s+with\s+(.+?)[\?\.]?$/i) ||
      text.match(/swap\s+(.+?)\s+(?:for|with)\s+(.+?)[\?\.]?$/i) ||
      text.match(/use\s+(.+?)\s+instead of\s+(.+?)[\?\.]?$/i) ||
      text.match(/can i (?:use|replace)\s+(.+?)\s+(?:with|for|instead of)\s+(.+?)[\?\.]?$/i)

    let from = m?.[1]?.trim()
    let to = m?.[2]?.trim()
    if (/instead of/i.test(text) && m && /use\s+/i.test(text)) {
      to = m[1]
      from = m[2]
    }

    if (from) {
      const fromItem = findInventoryMatch(from, ctx.inventory)
      const toItem = to ? findInventoryMatch(to, ctx.inventory) : undefined
      const key = Object.keys(SUBSTITUTES).find(
        (k) => normalize(from!).includes(k) || k.includes(normalize(from!)),
      )
      const suggestions = key ? SUBSTITUTES[key] : ['rice', 'eggs', 'pasta', 'whatever veg is wilting first']
      const haveTo = toItem
        ? `You’ve got ${toItem.name} in the ${toItem.location} — that works.`
        : to
          ? `I don’t see “${to}” yet — add it if you bought it.`
          : `From what you have, try: ${suggestions.join('; ')}.`
      const spicyNote = /chili|spicy|hot sauce|cholula|tabasco/i.test(`${from} ${to ?? ''}`)
        ? ' Keep Annie’s plate mild — heat on the side for Drew.'
        : ''
      return {
        text: `Swap check for ${from}${fromItem ? ` (still have ${fromItem.name})` : ''}: ${haveTo}${spicyNote}`,
        actions: [{ type: 'none' }],
      }
    }
  }

  // Assign meal
  if (/put |plan |make |schedule |assign /.test(lower) || /\bon (mon|tue|wed|thu|fri|sat|sun)/i.test(text)) {
    const options = listMealOptions(ctx.inventory, ctx.preferences, ctx.recipes, ctx.favorites)
    const fuzzy = options.find((o) => {
      const tokens = normalize(o.title).split(' ').filter((w) => w.length > 3)
      return (
        tokens.filter((t) => lower.includes(t)).length >= 2 ||
        (lower.includes('pork') && o.key.includes('pork')) ||
        (lower.includes('turkey') && (o.key.includes('turkey') || o.fromLeftover)) ||
        (lower.includes('udon') && o.key.includes('udon')) ||
        (lower.includes('quesadilla') && o.key.includes('quesadilla')) ||
        (lower.includes('musubi') && o.key.includes('spam')) ||
        (lower.includes('sausage') && o.key.includes('sausage'))
      )
    })
    const option = fuzzy
    const dayOffset = parseDayOffset(text)
    if (option && dayOffset !== undefined) {
      const days = weekDays(ctx.weekStart)
      const day = days[dayOffset] ?? days[0]
      const cookedBy = parseCook(text) ?? 'either'
      const mealType: MealType = /lunch/.test(lower) || option.mealType === 'lunch' ? 'lunch' : 'dinner'
      const forWhom: MealFor =
        mealType === 'lunch' ? (/annie/.test(lower) ? 'annie' : 'drew') : 'both'
      const { meal } = assignOptionConsuming(option, day, ctx.inventory, {
        mealType,
        forWhom,
        cookedBy,
      })
      return {
        text: `Parked “${option.title}” on ${day.slice(5)} as ${mealType}${
          cookedBy !== 'either'
            ? ` — ${cookedBy === 'both' ? 'cook together' : cookedBy + ' cooks'}`
            : ''
        }. Kitchen inventory updated for what it uses.`,
        actions: [{ type: 'assign_meal', meal }],
      }
    }
    if (option && dayOffset === undefined) {
      return {
        text: `“${option.title}” is doable (~${option.minutes} min). Tell me the day — e.g. “put it on Thursday”.`,
        actions: [{ type: 'none' }],
      }
    }
  }

  if (/what can we (make|cook)|ideas|options|what.?s for dinner|suggest/.test(lower)) {
    const options = listMealOptions(ctx.inventory, ctx.preferences, ctx.recipes, ctx.favorites).slice(0, 5)
    if (!options.length) {
      return {
        text: 'Inventory’s thin for my list — add groceries or paste a recipe and I’ll work with it.',
        actions: [{ type: 'none' }],
      }
    }
    return {
      text:
        'From the kitchen right now:\n' +
        options
          .map(
            (o, i) =>
              `${i + 1}. ${o.title} (~${o.minutes} min)${
                o.missingRequired.length ? ` — need ${o.missingRequired.join(', ')}` : ''
              }`,
          )
          .join('\n') +
        '\n\nAssign on Plan, or tell me “put [meal] on Tuesday”.',
      actions: [{ type: 'none' }],
    }
  }

  if (/spicy|heat|chili/.test(lower)) {
    return {
      text: 'House rule: Annie hates spicy, Drew likes it. Shared dinners stay mild — heat on the side for him.',
      actions: [{ type: 'none' }],
    }
  }

  const top = listMealOptions(ctx.inventory, ctx.preferences, ctx.recipes, ctx.favorites)[0]
  return {
    text:
      `Not sure I caught that. Try groceries, swaps, leftover logging, parking a meal, or paste a recipe.` +
      (top ? `\n\nStrong option right now: “${top.title}” (~${top.minutes} min).` : ''),
    actions: [{ type: 'none' }],
  }
}
