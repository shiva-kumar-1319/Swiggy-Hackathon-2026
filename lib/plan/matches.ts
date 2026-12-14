import type { MenuMeal } from '../types/meal'

// Content-based nearest neighbours. Keep filters as hard constraints and
// use collected dishes only, never a cancellation or a search as a preference.
export function neighbours<T extends MenuMeal>(catalog:T[], options:T[], history:string[], ceiling:number) {
  const examples = catalog.filter(m=>history.includes(m.name))
  if (!examples.length) return []
  const distance = (a:T,b:T) =>
    Number(a.cuisine_type!==b.cuisine_type) + Number(a.dietary_pref!==b.dietary_pref)*2 +
    Math.abs(a.price-b.price)/100 +
    Math.abs((a.nutrition_info?.protein??0)-(b.nutrition_info?.protein??0))/30
  return options.filter(m=>!history.includes(m.name) && m.price<=ceiling &&
      examples.some(e=>e.dietary_pref===m.dietary_pref))
    .map(meal=>({meal,score:Math.min(...examples.map(e=>distance(e,meal)))}))
    .sort((a,b)=>a.score-b.score || a.meal.price-b.meal.price)
    .slice(0,3).map(match=>match.meal)
}
