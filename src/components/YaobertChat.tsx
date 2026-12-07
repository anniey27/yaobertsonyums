import { useEffect, useRef, useState } from 'react'
import { yaobertRespond, type YaobertAction, type YaobertContext } from '../lib/yaobert'
import type { InventoryItem, MealType, PlannedMeal, Recipe } from '../types'

type Msg = { id: string; role: 'yaobert' | 'you'; text: string }

type Props = {
  open: boolean
  onClose: () => void
  context: YaobertContext
  onAddItems: (
    items: Array<{
      name: string
      location: InventoryItem['location']
      quantity: string
      urgency: InventoryItem['urgency']
    }>,
  ) => void
  onAssignMeal: (meal: PlannedMeal) => void
  onAddRecipe: (recipe: Recipe) => void
  onLogLeftover: (input: {
    name: string
    fromMealTitle?: string
    quantity?: string
    suggestedFor?: MealType | 'either'
  }) => void
}

export function YaobertChat({
  open,
  onClose,
  context,
  onAddItems,
  onAssignMeal,
  onAddRecipe,
  onLogLeftover,
}: Props) {
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: 'hello',
      role: 'yaobert',
      text: "Hey, I’m Yaobert — Annie & Drew’s kitchen sidekick. Ask about swaps, dump a grocery haul, paste a recipe, or park a meal on a day.",
    },
  ])
  const [draft, setDraft] = useState('')
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, open])

  function applyActions(actions: YaobertAction[]) {
    for (const action of actions) {
      if (action.type === 'add_inventory') onAddItems(action.items)
      if (action.type === 'assign_meal') onAssignMeal(action.meal)
      if (action.type === 'add_recipe') onAddRecipe(action.recipe)
      if (action.type === 'log_leftover') onLogLeftover(action.leftover)
    }
  }

  function send(text: string) {
    const cleaned = text.trim()
    if (!cleaned) return
    const userMsg: Msg = { id: `u-${Date.now()}`, role: 'you', text: cleaned }
    const reply = yaobertRespond(cleaned, context)
    const botMsg: Msg = { id: `y-${Date.now()}`, role: 'yaobert', text: reply.text }
    setMessages((m) => [...m, userMsg, botMsg])
    applyActions(reply.actions)
    setDraft('')
  }

  if (!open) return null

  return (
    <div className="yaobert-layer" role="dialog" aria-label="Yaobert chat">
      <button type="button" className="yaobert-scrim" aria-label="Close Yaobert" onClick={onClose} />
      <div className="yaobert-sheet">
        <header className="yaobert-head">
          <div>
            <p className="yaobert-kicker">Household cook</p>
            <h2>Yaobert</h2>
          </div>
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="yaobert-prompts">
          {[
            'I just bought spinach, feta, and chicken thighs — add them',
            'Can I replace broccoli with peppers?',
            'Put pork belly on Wednesday, Annie cooks',
            'Leftover: sausage pasta from Tuesday',
            'Add this recipe:\nGarlic butter shrimp pasta\n1. Boil pasta 10 min\n2. Sauté shrimp in garlic butter\n3. Toss together — 20 minutes',
          ].map((q) => (
            <button key={q.slice(0, 40)} type="button" className="yaobert-chip" onClick={() => send(q)}>
              {q.split('\n')[0]}
            </button>
          ))}
        </div>

        <div className="yaobert-messages">
          {messages.map((m) => (
            <div key={m.id} className={`yaobert-bubble yaobert-${m.role}`}>
              <span className="yaobert-who">{m.role === 'yaobert' ? 'Yaobert' : 'You'}</span>
              <p>{m.text}</p>
            </div>
          ))}
          <div ref={endRef} />
        </div>

        <form
          className="yaobert-compose"
          onSubmit={(e) => {
            e.preventDefault()
            send(draft)
          }}
        >
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Ask Yaobert… or paste a recipe"
            aria-label="Message Yaobert"
          />
          <button type="submit" className="btn btn-primary">
            Send
          </button>
        </form>
      </div>
    </div>
  )
}
