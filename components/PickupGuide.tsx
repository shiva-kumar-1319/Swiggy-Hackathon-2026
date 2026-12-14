'use client'

import { useState } from 'react'

const guides = {
  en: ['English','How pickup works','Select a meal and a pickup point. Your credit is held for 30 minutes. Show staff the QR when your meal is ready. Only collection deducts credit.'],
  te: ['తెలుగు','భోజనం ఎలా తీసుకోవాలి?','భోజనం, పికప్ స్థలం ఎంచుకోండి. మీ ఖాతాలో ఆ మొత్తం 30 నిమిషాలు నిలిపి ఉంచుతాం. భోజనం సిద్ధమైనప్పుడు సిబ్బందికి QR కోడ్ చూపండి. భోజనం తీసుకున్నప్పుడే ఆ మొత్తం కట్ అవుతుంది.'],
  hi: ['हिन्दी','खाना कैसे लें?','खाना और पिकअप की जगह चुनें। राशि 30 मिनट के लिए रोक दी जाएगी। खाना तैयार होने पर स्टाफ को QR कोड दिखाएँ। राशि खाना लेने पर ही कटेगी।']
}

export function PickupGuide() {
  const [lang,setLang]=useState<keyof typeof guides>('en')
  return <details className="mt-2 rounded-xl border border-orange-100 bg-white p-3 text-sm">
    <summary className="cursor-pointer font-semibold">Pickup guide · తెలుగు · हिन्दी</summary>
    <div className="my-2 flex gap-2">{(Object.keys(guides) as (keyof typeof guides)[]).map(k=>
      <button key={k} lang={k} aria-pressed={k===lang} onClick={()=>setLang(k)}
        className="rounded-full px-3 py-2 aria-pressed:bg-orange-100">{guides[k][0]}</button>)}</div>
    <p lang={lang} className="leading-6"><b>{guides[lang][1]}</b><br/>{guides[lang][2]}</p>
  </details>
}
