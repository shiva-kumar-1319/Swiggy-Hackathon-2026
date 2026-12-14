import { copy, type Language } from './campusCopy'

export function PickupGuide({lang='en'}:{lang?:Language}) {
  return <details lang={lang} className="mt-2 rounded-xl border border-orange-100 bg-white p-3 text-sm">
    <summary className="cursor-pointer font-semibold">{copy[lang].pickup} · QR</summary>
    <p className="mt-2 leading-6">{copy[lang].help}</p>
  </details>
}
