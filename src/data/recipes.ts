import type { CookStep, Recipe, RecipeEquipmentNeed, RecipeIngredient } from '../types'

function step(
  instruction: string,
  extra: Omit<CookStep, 'instruction'> = {},
): CookStep {
  return { instruction, ...extra }
}

function r(partial: Omit<Recipe, 'id'> & { id?: string }): Recipe {
  return {
    id: partial.id ?? `recipe-${partial.key}`,
    source: partial.source ?? 'seed',
    servings: partial.servings ?? '2, with leftovers',
    ...partial,
  }
}

const skillet: RecipeEquipmentNeed[] = [
  { name: 'Large skillet or wok', purpose: 'High heat sear + stir-fry in one pan' },
  { name: 'Rice cooker (or pot)', purpose: 'Hands-off rice while you cook' },
  { name: 'Chef’s knife + board', purpose: 'Slice pork and veg cleanly' },
]

/** Built-in household recipes — cook-mode depth, inventory-first, heat optional for Drew. */
export const SEED_RECIPES: Recipe[] = [
  r({
    key: 'pork-broccoli',
    title: 'Crispy pork belly + broccoli',
    notes: 'Use-soon hero. Mild for Annie; chili oil on the side for Drew.',
    intro:
      'This is the weeknight win when pork belly is calling. You crisp the belly hard, then fold broccoli and onion into the same pan so everything tastes like pork fat and soy — not a spice bomb. One skillet + rice cooker. Annie’s plate stays mild; Drew gets chili oil in a little dish.',
    servings: '2, with leftovers',
    onePot: false,
    minutes: 30,
    priority: 100,
    heat: 'optional-side',
    style: 'asian',
    equipment: [
      ...skillet,
      { name: 'Tongs or chopsticks', purpose: 'Flip pork without tearing the crust' },
    ],
    ingredients: [
      { name: "Trader Joe's pork belly", amount: '1 pack (~12 oz)', inventoryId: 'pork-belly' },
      { name: 'Broccoli', amount: '1 head, florets', inventoryId: 'broccoli' },
      { name: 'Rice', amount: '1–1½ cups dry (or leftover)', inventoryId: 'rice' },
      { name: 'Onion', amount: '½ medium, sliced', inventoryId: 'onions' },
      { name: 'Garlic', amount: '2 cloves, minced', optional: true },
      { name: 'Soy sauce', amount: '1–1½ tbsp' },
      { name: 'Shaoxing wine', amount: '1 tbsp splash', optional: true },
      { name: 'Olive oil', amount: '1 tsp if pan is dry', optional: true },
      { name: 'Chili oil (Drew only)', amount: 'to taste on the side', optional: true },
    ],
    ingredientGroups: [
      {
        heading: 'Main',
        items: [
          { name: "Trader Joe's pork belly", amount: '1 pack (~12 oz)', inventoryId: 'pork-belly' },
          { name: 'Broccoli', amount: '1 head, cut into florets', inventoryId: 'broccoli' },
          { name: 'Onion', amount: '½ medium, thin slices', inventoryId: 'onions' },
          { name: 'Rice', amount: '1–1½ cups dry, or leftover cooked', inventoryId: 'rice' },
        ],
      },
      {
        heading: 'Seasoning',
        items: [
          { name: 'Soy sauce', amount: '1–1½ tbsp' },
          { name: 'Shaoxing wine', amount: '1 tbsp', optional: true },
          { name: 'Garlic', amount: '2 cloves', optional: true },
          { name: 'Olive oil', amount: '1 tsp if pan is dry', optional: true },
          { name: 'Chili oil', amount: 'side dish for Drew', optional: true },
        ],
      },
    ],
    steps: [
      step('Start rice in the cooker (or reheat leftover rice) so it’s ready when the pork is.', {
        minutes: 1,
        tip: 'Leftover rice from earlier in the week is perfect here.',
      }),
      step('Pat pork belly dry. Slice into ⅓–½ inch strips so the edges can crisp.', {
        minutes: 3,
        why: 'Dry meat browns; wet meat steams.',
      }),
      step('Heat the skillet over medium-high until a drop of water skitters. Add pork in a single layer (a little olive oil only if the pan looks dry).', {
        minutes: 1,
      }),
      step('Sear without moving much until the underside is deep golden and edges look lacquered, then flip and crisp the other side.', {
        minutes: 7,
        doneness: 'Fat should look translucent-rendered and edges crackly, not grey or floppy.',
        tip: 'If it smokes hard, nudge the heat down a notch — still hot, just not scorched.',
      }),
      step('Push pork to one side. Add onion (and garlic if using); stir 30–60 seconds until fragrant.', {
        minutes: 1,
      }),
      step('Add broccoli. Splash soy + shaoxing. Toss until florets are bright green and just tender, 3–5 minutes. Splash a spoon of water if the pan is dry.', {
        minutes: 5,
        doneness: 'Broccoli should still have a little bite — not olive drab mush.',
        why: 'Keeping veg crisp keeps the whole plate feeling fresh next to rich pork.',
      }),
      step('Taste the pan juices. Add a touch more soy if needed. Kill the heat.', {
        minutes: 1,
      }),
      step('Plate over rice. Set chili oil / chili crunch in a tiny dish for Drew only — Annie’s plate stays mild.', {
        minutes: 1,
        tip: 'Leftovers reheat beautifully for lunch tomorrow.',
      }),
    ],
    serve: 'Hot over rice. Shared table, separate heat.',
    variations: [
      'No shaoxing? A tiny splash of dry sherry or just soy + water is fine.',
      'Add a soft scrambled egg on the side if you want more protein without spice.',
      'Drew: chili oil, chili crisp, or a few Sichuan pepper flakes — never stirred into Annie’s portion.',
    ],
  }),

  r({
    key: 'sausage-mash',
    title: 'Chicken sausage skillet with peppers & mash',
    notes: 'Clears sausage + leftover mash. Easy weeknight.',
    intro:
      'A skillet dinner that uses the chicken sausage and that leftover mashed potato hanging out in the fridge. Peppers and onion make it feel like a real plate, not fridge roulette. Mild all the way through — no heat needed.',
    servings: '2, with leftovers',
    minutes: 22,
    priority: 95,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Large skillet', purpose: 'Brown sausage and soften peppers together' },
      { name: 'Microwave-safe bowl or small pan', purpose: 'Reheat mash without drying it out' },
    ],
    ingredients: [
      { name: 'Chicken sausage', amount: '1 pack, sliced into coins', inventoryId: 'chicken-sausage' },
      { name: 'Bell peppers', amount: '2, sliced', inventoryId: 'bell-peppers' },
      { name: 'Mashed potatoes', amount: 'leftover portion for 2', inventoryId: 'mashed-potatoes' },
      { name: 'Onion', amount: '½, sliced', inventoryId: 'onions' },
      { name: 'Butter or olive oil', amount: '1 tsp', optional: true },
      { name: 'Black pepper', amount: 'to taste', optional: true },
    ],
    steps: [
      step('Slice sausage into thick coins so they brown instead of steaming.', { minutes: 2 }),
      step('Warm skillet over medium. Brown sausage in a single layer, flipping once, until both sides have color.', {
        minutes: 6,
        doneness: 'Edges should be browned; interior hot (it’s usually pre-cooked — you’re heating + crisping).',
      }),
      step('Add peppers and onion. Cook, stirring occasionally, until soft and sweet with a few blistered spots.', {
        minutes: 7,
        tip: 'Pinch of salt helps peppers release juice and caramelize.',
      }),
      step('Meanwhile, reheat mash: microwave in 45-second bursts, stirring, or warm in a small pan with a splash of water/milk so it loosens.', {
        minutes: 3,
        doneness: 'Steaming hot throughout — no cold center.',
      }),
      step('Taste the skillet; add black pepper. Spoon mash onto plates and pile sausage-pepper mix over or beside it.', {
        minutes: 2,
      }),
    ],
    serve: 'Cozy bowls or plates — mash as the bed, skillet mix on top.',
    variations: [
      'No mash? Rice or toast works in a pinch.',
      'A spoon of mustard on the side is nice for Drew if he wants punch without chili.',
    ],
  }),

  r({
    key: 'sausage-pasta',
    title: 'Sausage & broccoli pasta',
    notes: 'Shared pasta night — mild marinara.',
    intro:
      'One pot of pasta does double duty: broccoli cooks in the last minutes with the noodles, then everything meets mild marinara and browned sausage. Shared dinner energy, Annie-safe heat level.',
    servings: '2, with leftovers',
    minutes: 32,
    priority: 92,
    heat: 'none',
    style: 'pasta',
    equipment: [
      { name: 'Large pot', purpose: 'Boil pasta + blanch broccoli together' },
      { name: 'Skillet', purpose: 'Brown sausage while water works' },
      { name: 'Colander', purpose: 'Drain without losing broccoli' },
    ],
    ingredients: [
      { name: 'Chicken sausage', amount: '1 pack, sliced', inventoryId: 'chicken-sausage' },
      { name: 'Broccoli', amount: '½–1 head, florets', inventoryId: 'broccoli' },
      { name: 'Spiral pasta', amount: '8 oz (½ box-ish)', inventoryId: 'spiral-pasta' },
      { name: 'Garlic marinara or Rosatella', amount: '1½–2 cups', inventoryId: 'garlic-marinara' },
      { name: 'Parmesan', amount: 'for finishing', optional: true },
      { name: 'Salt', amount: 'for pasta water' },
    ],
    ingredientGroups: [
      {
        heading: 'Pasta pot',
        items: [
          { name: 'Spiral pasta', amount: '8 oz', inventoryId: 'spiral-pasta' },
          { name: 'Broccoli florets', amount: 'generous handful', inventoryId: 'broccoli' },
          { name: 'Salt', amount: '1–2 tbsp in the water' },
        ],
      },
      {
        heading: 'Sauce pan',
        items: [
          { name: 'Chicken sausage', amount: 'sliced coins', inventoryId: 'chicken-sausage' },
          { name: 'Garlic marinara / Rosatella', amount: '1½–2 cups', inventoryId: 'garlic-marinara' },
          { name: 'Parmesan', amount: 'optional finish', optional: true },
        ],
      },
    ],
    steps: [
      step('Bring a big pot of well-salted water to a rolling boil.', { minutes: 8, tip: 'Salt like the sea — pasta is bland otherwise.' }),
      step('Meanwhile, brown sliced sausage in a skillet over medium heat until edges color.', {
        minutes: 6,
        doneness: 'Browned spots, hot through.',
      }),
      step('Add pasta to the boiling water. Set a timer for package time minus 3 minutes.', { minutes: 1 }),
      step('When 3 minutes remain, drop broccoli florets into the same pot. Cook until pasta is al dente and broccoli is bright.', {
        minutes: 3,
        doneness: 'Pasta with a little resistance; broccoli tender-crisp.',
      }),
      step('Warm marinara (and Rosatella if mixing) in the sausage pan. Drain pasta + broccoli; save a splash of pasta water.', {
        minutes: 2,
      }),
      step('Toss noodles, broccoli, and sausage with sauce. Loosen with pasta water if it looks tight. Plate and shower with Parmesan.', {
        minutes: 2,
        why: 'Starchy water helps sauce cling instead of sliding off.',
      }),
    ],
    serve: 'Big bowls, fork-twirl ready. Mild marinara only — no red pepper flakes in the pot.',
    variations: [
      'Drew can add chili flakes at the table.',
      'Swap spiral pasta for macaroni if that’s what’s open.',
    ],
  }),

  r({
    key: 'pork-fried-rice',
    title: 'Pork belly fried rice',
    notes: 'Uses leftover rice energy. Heat on the side for Drew.',
    intro:
      'Cold rice + crispy pork belly is the leftover glow-up. Eggs scramble soft, onion sweetens the pan, and soy/sesame finish it. Keep the wok hot; keep the chili off Annie’s mound.',
    servings: '2, with leftovers',
    onePot: true,
    minutes: 22,
    priority: 88,
    heat: 'optional-side',
    style: 'asian',
    equipment: [
      { name: 'Wok or large skillet', purpose: 'High-heat fry so rice doesn’t steam soggy' },
      { name: 'Spatula', purpose: 'Break up rice clumps' },
    ],
    ingredients: [
      { name: 'Pork belly', amount: '½–1 pack, diced', inventoryId: 'pork-belly' },
      { name: 'Cooked rice', amount: '3 cups cold leftover', inventoryId: 'rice' },
      { name: 'Eggs', amount: '2', inventoryId: 'eggs' },
      { name: 'Onion', amount: '½, diced', inventoryId: 'onions' },
      { name: 'Broccoli', amount: 'small handful, chopped', inventoryId: 'broccoli', optional: true },
      { name: 'Soy sauce', amount: '1–2 tbsp' },
      { name: 'Sesame oil', amount: '½ tsp finish', optional: true },
      { name: 'Chili crunch (Drew)', amount: 'side', optional: true },
    ],
    steps: [
      step('Dice pork belly small. Beat eggs with a pinch of salt.', { minutes: 3 }),
      step('Crisp pork in a hot wok/pan; remove to a bowl when edges are crackly.', {
        minutes: 5,
        doneness: 'Browned and rendered, not rubbery.',
      }),
      step('Scramble eggs in the pork fat until just set; remove to the same bowl.', {
        minutes: 2,
        tip: 'Pull eggs early — they keep cooking off-heat.',
      }),
      step('Add onion (and broccoli if using). Stir-fry until onion softens.', { minutes: 2 }),
      step('Add cold rice. Press and break clumps; fry until grains separate and some get toasty.', {
        minutes: 4,
        why: 'Cold rice fries; warm fresh rice turns gluey.',
        doneness: 'Individual grains, lightly toasted in spots.',
      }),
      step('Return pork + eggs. Season with soy (and sesame oil). Toss hard. Taste.', { minutes: 2 }),
      step('Serve. Chili crunch only on Drew’s side of the table.', { minutes: 1 }),
    ],
    serve: 'Straight from the wok into bowls.',
    variations: [
      'No leftover rice? Cook rice earlier and spread on a sheet to cool.',
      'Frozen peas are a fine stand-in if broccoli is gone.',
    ],
  }),

  r({
    key: 'mash-bake',
    title: 'Mash-topped sausage bake',
    notes: 'Broiler finish — cozy and mild.',
    intro:
      'Shepherd’s-pie vibes without the fuss: sausage and peppers under leftover mash, cheese on top, broiled until freckled. Comfort food that clears the fridge.',
    servings: '2, with leftovers',
    minutes: 35,
    priority: 80,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Oven-safe skillet or small baking dish', purpose: 'Sauté then broil in one vessel if possible' },
      { name: 'Broiler', purpose: 'Golden mash top fast' },
    ],
    ingredients: [
      { name: 'Chicken sausage', amount: '1 pack, sliced', inventoryId: 'chicken-sausage' },
      { name: 'Mashed potatoes', amount: 'enough to blanket the dish', inventoryId: 'mashed-potatoes' },
      { name: 'Bell peppers', amount: '1–2, chopped', inventoryId: 'bell-peppers' },
      { name: 'Mexican cheese', amount: '½–1 cup shredded', inventoryId: 'mexican-cheese' },
      { name: 'Onion', amount: '¼–½, chopped', inventoryId: 'onions', optional: true },
    ],
    steps: [
      step('Heat oven broiler on high. Position a rack ~6 inches from the element.', { minutes: 2 }),
      step('Sauté sausage and peppers (and onion) until browned and soft.', {
        minutes: 8,
        doneness: 'Peppers soft; sausage hot with color.',
      }),
      step('Spread the mix in a small baking dish (or keep in the oven-safe skillet). Dollop and spread mash over the top like frosting.', {
        minutes: 4,
        tip: 'Leave little peaks — they brown first under the broiler.',
      }),
      step('Scatter cheese. Broil until mash is blistered and cheese melts — watch the whole time.', {
        minutes: 4,
        doneness: 'Golden freckles, bubbling edges. Not black.',
        why: 'Broilers go from perfect to burnt in under a minute.',
      }),
      step('Rest 3 minutes so the layers set, then scoop onto plates.', { minutes: 3 }),
    ],
    serve: 'Hot scoops with a green side if you have romaine.',
    variations: ['No cheese? Broil mash alone with a brush of butter.', 'Add leftover turkey under the mash for a holiday remix.'],
  }),

  r({
    key: 'tofu-udon',
    title: 'Tofu udon bowl',
    notes: 'Soft Asian bowl — no chili in the broth.',
    intro:
      'A calm dashi-led bowl: seared tofu, slippery udon, seaweed, gentle onion. The broth stays clean and mild so Annie can actually enjoy it; Drew can add chili oil in his own bowl afterward.',
    servings: '2 bowls, with leftovers',
    onePot: false,
    minutes: 28,
    priority: 70,
    heat: 'none',
    style: 'asian',
    equipment: [
      { name: 'Medium pot', purpose: 'Simmer dashi broth' },
      { name: 'Nonstick or well-seasoned pan', purpose: 'Golden tofu without sticking' },
      { name: 'Ladle', purpose: 'Bowl assembly' },
    ],
    ingredients: [
      { name: 'Tofu', amount: '½–1 block, cubed', inventoryId: 'tofu' },
      { name: 'Udon', amount: '2 servings', inventoryId: 'udon' },
      { name: 'Dashi', amount: '3–4 cups prepared', inventoryId: 'dashi' },
      { name: 'Seaweed', amount: 'a few sheets, torn', inventoryId: 'seaweed' },
      { name: 'Onion', amount: '½, sliced', inventoryId: 'onions' },
      { name: 'Green onion', amount: 'for garnish', optional: true },
      { name: 'Ginger', amount: '3–4 slices', optional: true },
      { name: 'Soy sauce', amount: '1–2 tsp to taste', optional: true },
    ],
    ingredientGroups: [
      {
        heading: 'Broth',
        items: [
          { name: 'Dashi', amount: '3–4 cups', inventoryId: 'dashi' },
          { name: 'Onion', amount: '½, sliced', inventoryId: 'onions' },
          { name: 'Ginger', amount: 'few slices', optional: true },
          { name: 'Seaweed', amount: 'torn pieces', inventoryId: 'seaweed' },
        ],
      },
      {
        heading: 'Bowl toppers',
        items: [
          { name: 'Tofu', amount: 'cubed', inventoryId: 'tofu' },
          { name: 'Udon', amount: '2 packs/servings', inventoryId: 'udon' },
          { name: 'Green onion', amount: 'sliced', optional: true },
        ],
      },
    ],
    steps: [
      step('Pat tofu very dry and cube. Press with a towel if it’s watery.', {
        minutes: 3,
        why: 'Dry tofu sears; wet tofu steams and sticks.',
      }),
      step('Sear tofu in a lightly olive-oiled pan over medium-high until at least two sides are golden.', {
        minutes: 6,
        doneness: 'Golden crust, still soft inside.',
      }),
      step('In a pot, warm dashi with onion (and ginger). Gentle simmer — don’t boil hard or it can taste harsh.', {
        minutes: 8,
        tip: 'Taste and add a splash of soy only if it needs salt.',
      }),
      step('Cook udon per package (often just a short boil or soak). Drain.', { minutes: 4 }),
      step('Add seaweed to the broth for the last minute. Divide udon into bowls, ladle broth, top with tofu and green onion.', {
        minutes: 2,
      }),
    ],
    serve: 'Deep bowls. Chili oil optional for Drew after plating — never in the shared pot.',
    variations: [
      'Soft-boil an egg if you have extras.',
      'Leftover pork belly crisped on top is excellent the next night.',
    ],
  }),

  r({
    key: 'marinara-pasta',
    title: 'Garlic marinara pasta night',
    notes: 'Dead-simple shared dinner.',
    intro:
      'When energy is low: boil pasta, warm the jarred garlic marinara, throw a romaine salad on the side. It’s still a real dinner. Keep it mild; mix Rosatella if you want it creamier.',
    servings: '2, with leftovers',
    minutes: 25,
    priority: 68,
    heat: 'none',
    style: 'pasta',
    equipment: [
      { name: 'Pasta pot + colander', purpose: 'Boil and drain' },
      { name: 'Saucepan', purpose: 'Warm sauce gently' },
      { name: 'Salad bowl', purpose: 'Romaine side' },
    ],
    ingredients: [
      { name: 'Macaroni', amount: '8 oz', inventoryId: 'macaroni' },
      { name: 'Garlic marinara', amount: '1½ cups', inventoryId: 'garlic-marinara' },
      { name: 'Rosatella', amount: '½ cup to mellow', inventoryId: 'rosatella', optional: true },
      { name: 'Romaine', amount: '½ heart', inventoryId: 'romaine' },
      { name: 'Croutons', amount: 'handful', inventoryId: 'croutons', optional: true },
      { name: 'Olive oil', amount: 'drizzle for salad', optional: true },
      { name: 'Salt for salad', amount: 'to taste', optional: true },
    ],
    steps: [
      step('Boil salted water; cook macaroni to al dente.', {
        minutes: 12,
        doneness: 'Tender with a little chew in the center.',
      }),
      step('Warm marinara over low heat. Stir in Rosatella if you want a softer, pinker sauce.', {
        minutes: 5,
        tip: 'Low heat keeps jarred sauce from scorching or separating.',
      }),
      step('Drain pasta; toss with sauce. Add a splash of pasta water if thick.', { minutes: 2 }),
      step('Chop romaine; toss with oil, salt, croutons. Serve pasta + salad.', { minutes: 3 }),
    ],
    serve: 'Two plates, salad on the side — not wilted under hot pasta.',
    variations: ['Add browned sausage if you still have some.', 'Drew: chili flakes at the table only.'],
  }),

  r({
    key: 'quesadillas',
    title: 'Pepper & cheese quesadillas',
    notes: 'More Drew energy; Cholula on the side.',
    intro:
      'Crispy tortillas stuffed with sautéed peppers, onion, and Mexican cheese. Salsa verde for dipping, romaine for crunch. Shared-friendly if heat stays in the Cholula bottle for Drew.',
    servings: '2, with leftovers',
    minutes: 22,
    priority: 48,
    heat: 'optional-side',
    style: 'mexican',
    equipment: [
      { name: 'Skillet', purpose: 'Sauté veg + crisp tortillas' },
      { name: 'Spatula', purpose: 'Flip without dumping cheese' },
    ],
    ingredients: [
      { name: 'Tortillas', amount: '4', inventoryId: 'tortillas' },
      { name: 'Bell peppers', amount: '2, sliced', inventoryId: 'bell-peppers' },
      { name: 'Mexican cheese', amount: '1½ cups', inventoryId: 'mexican-cheese' },
      { name: 'Salsa verde', amount: 'for dipping', inventoryId: 'salsa-verde' },
      { name: 'Romaine', amount: 'side salad', inventoryId: 'romaine' },
      { name: 'Onion', amount: '½, sliced', inventoryId: 'onions' },
      { name: 'Cholula (Drew)', amount: 'table only', optional: true },
    ],
    steps: [
      step('Sauté peppers and onion over medium until soft and sweet, 6–8 minutes. Season lightly.', {
        minutes: 7,
        doneness: 'Soft with light browning — not raw crunch.',
      }),
      step('Wipe or use a second dry skillet on medium. Lay a tortilla, scatter cheese, peppers, more cheese, top tortilla (or fold one).', {
        minutes: 2,
      }),
      step('Cook until the underside is speckled brown; flip carefully; crisp the other side until cheese stretches.', {
        minutes: 4,
        doneness: 'Cheese fully melted; tortilla crisp, not burnt.',
        tip: 'Press gently with the spatula so layers fuse.',
      }),
      step('Rest 1 minute, then cut into wedges. Plate with salsa verde and a quick romaine salad.', {
        minutes: 2,
      }),
      step('Cholula only for Drew — leave Annie’s wedges clean.', { minutes: 1 }),
    ],
    serve: 'Wedges on a board with salsa in the middle.',
    variations: ['Add leftover chicken sausage slices inside.', 'Bake on a sheet at 425°F if making a pile at once.'],
  }),

  r({
    key: 'salmon-rice',
    title: 'Salmon with rice & salad',
    notes: 'Freezer pull — calm shared plate.',
    intro:
      'Thaw salmon, cook rice, sear or roast the fish until just opaque, romaine on the side. Quiet, mild, good for both of you. Lemon if you have it.',
    servings: '2, with leftovers',
    minutes: 35,
    priority: 42,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Rice cooker or pot', purpose: 'Rice while salmon cooks' },
      { name: 'Skillet or sheet pan', purpose: 'Sear or roast salmon' },
      { name: 'Fish spatula', purpose: 'Flip without breaking the fillet' },
    ],
    ingredients: [
      { name: 'Salmon', amount: '2 portions', inventoryId: 'salmon' },
      { name: 'Rice', amount: '1 cup dry', inventoryId: 'rice' },
      { name: 'Romaine', amount: '½ heart', inventoryId: 'romaine' },
      { name: 'Croutons', amount: 'handful', inventoryId: 'croutons', optional: true },
      { name: 'Salt, pepper, olive oil', amount: 'to season' },
      { name: 'Lemon', amount: 'wedges', optional: true },
    ],
    steps: [
      step('If frozen, thaw salmon in the fridge earlier — or sealed in cold water, changing water once.', {
        minutes: 5,
        tip: 'Pat very dry before cooking so you get a sear.',
      }),
      step('Start rice.', { minutes: 1 }),
      step('Season salmon with salt and pepper. Pan-sear skin-side down in a film of olive oil over medium, or roast at 400°F.', {
        minutes: 12,
        doneness: 'Flesh flakes easily and is just opaque in the center (or ~125–130°F for medium). Do not cook to dry chalk.',
        why: 'Salmon keeps cooking off-heat — pull a little early.',
      }),
      step('Toss romaine with oil, salt, croutons.', { minutes: 3 }),
      step('Plate rice, salmon, salad. Squeeze lemon if you have it.', { minutes: 2 }),
    ],
    serve: 'Calm plates — no spicy glaze.',
    variations: ['Soy + honey brush in the last 2 minutes if you want glaze (still mild).', 'Leftover salmon flakes into tomorrow’s rice bowl.'],
  }),

  r({
    key: 'spam-musubi',
    title: 'Spam musubi night',
    notes: 'Use the musubi shaper. Pantry classic.',
    intro:
      'Pantry comfort: caramelized Spam, warm rice, seaweed wrap, musubi shaper for clean bricks. Mild, salty, snacky-dinner energy.',
    servings: '4–6 musubi (2 people, leftovers OK)',
    minutes: 30,
    priority: 36,
    heat: 'none',
    style: 'asian',
    equipment: [
      { name: 'Musubi shaper / spam musubi mold', purpose: 'Press tidy rice bricks' },
      { name: 'Skillet', purpose: 'Caramelize Spam' },
      { name: 'Rice cooker', purpose: 'Sticky rice base' },
    ],
    ingredients: [
      { name: 'Spam', amount: '1 can, sliced ~⅜ inch', inventoryId: 'spam' },
      { name: 'Rice', amount: '2 cups cooked, warm', inventoryId: 'rice' },
      { name: 'Seaweed', amount: 'nori sheets, cut to width', inventoryId: 'seaweed' },
      { name: 'Soy sauce + sugar', amount: '2 tbsp soy + 1 tsp sugar for glaze', optional: true },
    ],
    steps: [
      step('Cook rice if you don’t have leftover; keep it warm and slightly sticky.', { minutes: 5 }),
      step('Slice Spam. Pan-fry over medium until both sides are deep brown.', {
        minutes: 6,
        doneness: 'Mahogany edges; hot center.',
      }),
      step('Optional: pour soy + sugar into the pan; flip Spam to coat in a quick sticky glaze, 1 minute.', {
        minutes: 1,
        tip: 'Work fast — sugar burns.',
      }),
      step('Cut nori to musubi width. Press rice into the mold, add Spam, more rice if you like, unmold onto nori, wrap snug.', {
        minutes: 10,
        why: 'Warm rice sticks to itself and the nori better than cold.',
      }),
      step('Eat warm with optional soy dip. No chili needed unless Drew insists on the side.', { minutes: 1 }),
    ],
    serve: 'Stacked on a plate like little gifts.',
    variations: ['Furikake on the rice if you have it.', 'Thin omelet strip under the Spam for a richer bite.'],
  }),

  r({
    key: 'alfredo-chicken',
    title: 'Alfredo pasta with chicken',
    notes: 'Thaw chicken breast ahead if frozen.',
    intro:
      'Creamy alfredo, sliced pan-cooked chicken, optional broccoli in the pasta water. Mild shared pasta — thaw the chicken earlier so dinner isn’t a 90-minute saga.',
    servings: '2, with leftovers',
    minutes: 40,
    priority: 40,
    heat: 'none',
    style: 'pasta',
    equipment: [
      { name: 'Skillet', purpose: 'Cook chicken through' },
      { name: 'Pasta pot', purpose: 'Noodles (+ broccoli)' },
      { name: 'Instant-read thermometer (nice)', purpose: 'Chicken done without drying' },
    ],
    ingredients: [
      { name: 'Chicken breast', amount: '1–2 breasts', inventoryId: 'chicken-breast' },
      { name: 'Macaroni', amount: '8 oz', inventoryId: 'macaroni' },
      { name: 'Alfredo', amount: '1–1½ cups', inventoryId: 'alfredo' },
      { name: 'Broccoli', amount: 'florets in the pasta water', inventoryId: 'broccoli', optional: true },
      { name: 'Salt, pepper, olive oil', amount: 'to cook chicken' },
    ],
    steps: [
      step('Thaw chicken fully if frozen. Slice into cutlets or strips; season with salt and pepper.', {
        minutes: 5,
        tip: 'Even thickness = even cooking.',
      }),
      step('Pan-cook chicken in a little olive oil over medium until cooked through.', {
        minutes: 10,
        doneness: '165°F / juices clear / no pink. Rest 3 minutes before slicing.',
      }),
      step('Boil pasta; add broccoli for the last 3 minutes if using. Drain.', { minutes: 12 }),
      step('Warm alfredo gently. Toss with pasta (and broccoli). Slice chicken on top.', {
        minutes: 4,
        tip: 'Don’t boil alfredo hard — it can break.',
      }),
    ],
    serve: 'Twirl-ready bowls with chicken fanned on top.',
    variations: ['Black pepper finish is plenty of “kick” for a shared plate.', 'Drew: chili flakes on his bowl only.'],
  }),

  r({
    key: 'lamb-stirfry',
    title: 'Lamb roll stir-fry',
    notes: 'Fast after a thaw. Mild; flakes optional for Drew.',
    intro:
      'Thin lamb rolls love a screaming-hot pan. Quick sear, soft peppers and onion, rice underneath. Keep the stir-fry mild; chili flakes stay on Drew’s side.',
    servings: '2, with leftovers',
    minutes: 22,
    priority: 34,
    heat: 'optional-side',
    style: 'asian',
    equipment: [
      { name: 'Wok or skillet', purpose: 'Fast high-heat sear' },
      { name: 'Rice cooker', purpose: 'Rice base' },
    ],
    ingredients: [
      { name: 'Lamb rolls', amount: '1 pack, thawed', inventoryId: 'lamb-rolls' },
      { name: 'Onion', amount: '1, sliced', inventoryId: 'onions' },
      { name: 'Bell peppers', amount: '2, sliced', inventoryId: 'bell-peppers' },
      { name: 'Rice', amount: 'for 2', inventoryId: 'rice' },
      { name: 'Soy sauce', amount: '1 tbsp', optional: true },
      { name: 'Chili flakes (Drew)', amount: 'side', optional: true },
    ],
    steps: [
      step('Thaw lamb rolls. Start rice.', { minutes: 2 }),
      step('Get the pan ripping hot. Sear lamb in batches so it browns, not stews — 1–2 minutes per batch.', {
        minutes: 5,
        doneness: 'Browned edges; just cooked through (thin meat goes fast).',
        why: 'Crowding = grey boiled lamb.',
      }),
      step('Add onion and peppers; toss until just tender with a little char.', {
        minutes: 4,
        doneness: 'Veg bright, not collapsed.',
      }),
      step('Splash soy if you want. Taste. Serve over rice with chili flakes only for Drew.', { minutes: 2 }),
    ],
    serve: 'Hot over rice, family-style.',
    variations: ['Garlic slice in the oil before the lamb if you have it.', 'Leftovers → lunch bowl.'],
  }),

  r({
    key: 'tuna-bake',
    title: 'Tuna pasta bake',
    notes: 'Pantry backup dinner.',
    intro:
      'Pantry hero: tuna, macaroni, something creamy or tomato-y, cheddar on top, bake until bubbly. Not fancy — reliably dinner.',
    servings: '2, with leftovers',
    minutes: 40,
    priority: 32,
    heat: 'none',
    style: 'pasta',
    equipment: [
      { name: 'Pasta pot', purpose: 'Par-cook noodles' },
      { name: 'Baking dish', purpose: 'Oven finish' },
      { name: 'Oven', purpose: '375°F bake' },
    ],
    ingredients: [
      { name: 'Tuna', amount: '1–2 cans, drained', inventoryId: 'tuna' },
      { name: 'Macaroni', amount: '8 oz', inventoryId: 'macaroni' },
      { name: 'Evaporated milk', amount: '½–¾ cup', inventoryId: 'evap-milk', optional: true },
      { name: 'Cheddar', amount: 'several slices, torn', inventoryId: 'cheddar-slices' },
      { name: 'Breadcrumbs', amount: '¼ cup top', inventoryId: 'breadcrumbs', optional: true },
      { name: 'Garlic marinara', amount: '½ cup if skipping evaporated milk', inventoryId: 'garlic-marinara', optional: true },
    ],
    steps: [
      step('Heat oven to 375°F. Boil pasta 2 minutes shy of done; drain.', {
        minutes: 12,
        why: 'It finishes in the oven — full boil now = mush later.',
      }),
      step('Mix pasta with tuna, evaporated milk or a bit of marinara, and most of the cheddar. Taste for salt.', {
        minutes: 4,
      }),
      step('Spread in a baking dish. Top with remaining cheddar and breadcrumbs.', { minutes: 2 }),
      step('Bake until bubbly and the top is lightly browned, 15–20 minutes. Rest 5 minutes.', {
        minutes: 20,
        doneness: 'Bubbling edges, hot center.',
      }),
    ],
    serve: 'Scoops into bowls — careful, lava cheese.',
    variations: ['Stir in frozen peas.', 'No breadcrumbs? Cheese alone is fine.'],
  }),

  r({
    key: 'steak-peppers',
    title: 'Steak night + peppers',
    notes: 'Use steak weight + thermometer. Mild rub.',
    intro:
      'Thaw steaks, season simply, sear hard (steak weight helps), rest properly. Peppers and onion in the same pan afterward. Mild rub only — this is shared.',
    servings: '2, with leftovers',
    minutes: 35,
    priority: 28,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Heavy skillet', purpose: 'Hard sear' },
      { name: 'Steak weight or second pan', purpose: 'Even crust contact' },
      { name: 'Instant-read thermometer', purpose: 'Pull at the temp you actually want' },
    ],
    ingredients: [
      { name: 'Steaks', amount: '2', inventoryId: 'steaks' },
      { name: 'Bell peppers', amount: '2, sliced', inventoryId: 'bell-peppers' },
      { name: 'Onion', amount: '1, sliced', inventoryId: 'onions' },
      { name: 'Salt, pepper, olive oil', amount: 'to season' },
    ],
    steps: [
      step('Thaw steaks. Pat dry. Salt (and pepper) generously. Rest at room temp ~15–20 min while you prep veg if you have time.', {
        minutes: 5,
        why: 'Dry surface + salt early = better crust.',
      }),
      step('Heat skillet until very hot. Film with olive oil. Sear steaks; use the steak weight. Flip once.', {
        minutes: 8,
        doneness: 'Pull ~5°F under target (e.g. 130°F for medium-rare) — carryover finishes it.',
        tip: 'If the smoke alarm is the third diner, lower heat slightly after the first sear.',
      }),
      step('Rest steaks on a plate tented loosely, 5–8 minutes.', {
        minutes: 6,
        why: 'Rest keeps juices in the meat, not on the cutting board.',
      }),
      step('In the steak pan, sauté peppers and onion in the drippings until soft-sweet.', {
        minutes: 6,
        doneness: 'Soft with browned edges.',
      }),
      step('Slice steak against the grain. Serve with the peppers.', { minutes: 2 }),
    ],
    serve: 'Sliced steak, glossy peppers, maybe leftover mash if it’s still around.',
    variations: ['Compound butter on top while resting.', 'Drew: hot sauce on his slices only.'],
  }),

  r({
    key: 'nuggets-mash',
    title: 'Nuggets & leftover mash board',
    notes: 'Air-fryer reset night.',
    intro:
      'No shame dinner: air-fryer nuggets, reheated mash, quick romaine. Reset night that still uses what’s on hand.',
    servings: '2, with leftovers',
    minutes: 20,
    priority: 55,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Air fryer (or oven)', purpose: 'Crisp nuggets' },
      { name: 'Microwave or small pot', purpose: 'Reheat mash' },
    ],
    ingredients: [
      { name: 'Chicken nuggets', amount: 'box portion for 2', inventoryId: 'nuggets' },
      { name: 'Mashed potatoes', amount: 'leftover', inventoryId: 'mashed-potatoes' },
      { name: 'Romaine', amount: 'side', inventoryId: 'romaine' },
    ],
    steps: [
      step('Air-fry or bake nuggets per package until deep golden and hot in the center.', {
        minutes: 12,
        doneness: 'Crisp exterior; steaming interior (check one).',
      }),
      step('Reheat mash with a splash of water/milk so it isn’t gluey.', {
        minutes: 3,
        doneness: 'Hot all the way through.',
      }),
      step('Toss chopped romaine with oil and salt.', { minutes: 2 }),
      step('Board it: nuggets, mash scoop, salad. Call it dinner.', { minutes: 1 }),
    ],
    serve: 'Informal board / plates — ketchup optional.',
    variations: ['BBQ sauce for Drew.', 'Add pickles if you have them.'],
  }),

  r({
    key: 'turkey-lunch',
    title: 'Turkey & stuffing leftovers',
    notes: 'Great as Drew’s lunch.',
    intro:
      'Holiday leftovers deserve better than a sad cold scoop. Reheat until properly hot, keep stuffing moist, pack for Drew’s lunch or eat as a lazy plate.',
    servings: '2, with leftovers',
    mealType: 'lunch',
    forWhom: 'drew',
    minutes: 10,
    priority: 90,
    heat: 'none',
    style: 'easy',
    equipment: [
      { name: 'Microwave-safe container with lid', purpose: 'Even reheat + packing' },
      { name: 'Fork for fluffing stuffing', purpose: 'Release steam pockets' },
    ],
    ingredients: [
      { name: 'Leftover turkey & stuffing', amount: '1 lunch portion', inventoryId: 'turkey-stuffing' },
      { name: 'Splash of water or stock', amount: '1–2 tsp', optional: true },
    ],
    steps: [
      step('Scoop turkey and stuffing into a microwave-safe dish. Sprinkle a tiny splash of water over dry stuffing.', {
        minutes: 1,
        why: 'Steam keeps stuffing from turning into croutons.',
      }),
      step('Cover loosely. Microwave 60–90 seconds, stir/fluff, then another 30–60 seconds.', {
        minutes: 3,
        doneness: 'Steaming hot throughout (165°F if you’re checking leftovers).',
      }),
      step('Taste. Pack for Drew or eat now. Mild — gravy if you have it, no hot sauce required.', {
        minutes: 1,
      }),
    ],
    serve: 'Lunchbox or plate. Optional cranberry if any remains.',
    variations: ['Crisp turkey bits in a skillet for better texture.', 'Stuff into a quesadilla with cheese for Drew-lunch 2.0.'],
  }),

  r({
    key: 'bagel-sando',
    title: 'Everything bagel sandwich',
    notes: 'Drew-leaning lunch or lazy dinner.',
    intro:
      'Toast an everything bagel, stack turkey deli and cheddar, mayo/mustard as you like. Ten-minute lunch that still feels like a decision.',
    servings: '2, with leftovers',
    mealType: 'lunch',
    forWhom: 'drew',
    minutes: 10,
    priority: 38,
    heat: 'none',
    style: 'sandwich',
    equipment: [
      { name: 'Toaster or toaster oven', purpose: 'Crisp the bagel cut-side' },
      { name: 'Serrated knife', purpose: 'Split bagel cleanly' },
    ],
    ingredients: [
      { name: 'Everything bagel', amount: '1', inventoryId: 'bagels' },
      { name: 'Turkey deli', amount: '3–4 slices', inventoryId: 'turkey-deli' },
      { name: 'Cheddar', amount: '1–2 slices', inventoryId: 'cheddar-slices' },
      { name: 'Mayo and/or mustard', amount: 'to taste', optional: true },
    ],
    steps: [
      step('Split bagel. Toast until the cut face is golden.', {
        minutes: 3,
        doneness: 'Crisp face, still chewy rim.',
      }),
      step('Spread mayo and/or mustard on both sides while warm so it melts in a little.', { minutes: 1 }),
      step('Stack turkey, then cheddar. Close. Optional: microwave 15 seconds if you want cheese soft.', {
        minutes: 2,
      }),
      step('Wrap for later or eat immediately.', { minutes: 1 }),
    ],
    serve: 'Halved on a plate or wrapped in paper for the go-bag.',
    variations: ['Add romaine crunch.', 'Everything bagel + leftover steak is elite Drew lunch.'],
  }),

  r({
    key: 'ground-beef-pasta',
    title: 'Easy beef pasta',
    notes: 'Mild shared pasta from freezer beef.',
    intro:
      'Brown thawed ground beef with onion, simmer in garlic marinara, toss with macaroni. Weeknight classic, shared-mild — no chili in the pot.',
    servings: '2, with leftovers',
    minutes: 35,
    priority: 44,
    heat: 'none',
    style: 'pasta',
    equipment: [
      { name: 'Wide skillet', purpose: 'Brown beef without steaming' },
      { name: 'Pasta pot', purpose: 'Macaroni' },
      { name: 'Wooden spoon', purpose: 'Break up beef' },
    ],
    ingredients: [
      { name: 'Ground beef', amount: '~1 lb', inventoryId: 'ground-beef' },
      { name: 'Macaroni', amount: '8 oz', inventoryId: 'macaroni' },
      { name: 'Garlic marinara', amount: '2 cups', inventoryId: 'garlic-marinara' },
      { name: 'Onion', amount: '1, diced', inventoryId: 'onions' },
      { name: 'Salt, pepper, olive oil', amount: 'as needed' },
    ],
    steps: [
      step('Thaw ground beef if frozen. Dice onion. Start a pot of salted water for pasta.', { minutes: 4 }),
      step('Brown beef in a wide skillet over medium-high, breaking it up. Add onion once some fat renders.', {
        minutes: 10,
        doneness: 'No pink left; onion translucent. Drain excess fat if there’s a lake.',
      }),
      step('Stir in marinara. Simmer gently 5–8 minutes so it tastes like dinner, not jar-straight.', {
        minutes: 7,
        tip: 'Lid ajar — sauce should thicken slightly.',
      }),
      step('Boil macaroni to al dente; drain. Toss with beef sauce. Taste salt/pepper.', {
        minutes: 10,
        doneness: 'Pasta coated, not swimming in watery sauce.',
      }),
    ],
    serve: 'Bowls with optional Parmesan. Chili flakes for Drew at the table only.',
    variations: [
      'Half marinara + half Rosatella for a softer sauce.',
      'Fold in leftover broccoli florets at the end.',
    ],
  }),
]

/** Flat ingredient list helper for scoring when groups exist. */
export function recipeIngredientsForScoring(recipe: Recipe): RecipeIngredient[] {
  if (recipe.ingredients?.length) return recipe.ingredients
  return recipe.ingredientGroups?.flatMap((g) => g.items) ?? []
}
