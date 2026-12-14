import Image from 'next/image'
import { useState } from 'react'

export function MealPhoto({ url, name, large = false }: { url?: string; name: string; large?: boolean }) {
  const [failed, setFailed] = useState<string>()
  const fallback = /salad|greens/i.test(name) ? 'salad-bowl'
    : /chicken|kebab|grill/i.test(name) ? 'grilled-chicken'
    : /paneer|rice|biryani|curry/i.test(name) ? 'curry-rice' : 'indian-thali'
  const actual = url && failed !== url
  return (
    <span className={'relative block shrink-0 overflow-hidden rounded-xl bg-orange-50 ' +
      (large ? 'h-36 w-full' : 'size-20 sm:size-24')}>
      <Image src={actual ? url : '/images/meals/' + fallback + '.jpg'}
        alt={actual ? name : 'Illustrative meal photo'} fill unoptimized referrerPolicy="no-referrer"
        className="object-cover" onError={() => setFailed(url)} />
      {!actual && <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[10px] text-white">Illustration</span>}
    </span>
  )
}
