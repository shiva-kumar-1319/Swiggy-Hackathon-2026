import { batchSize } from '@/lib/plan/batch'

export function money(n:number) {
  const amount = Math.round(n*100)/100
  return (amount<0?'−':'')+'₹'+Math.abs(amount).toLocaleString('en-IN',{
    minimumFractionDigits:Number.isInteger(amount)?0:2, maximumFractionDigits:2
  })
}

export function count(n:number, noun:string, plural=noun+'s') {
  return n+' '+(n===1?noun:plural)
}

export function routeModel(price:number, route:number, orders:number, missed:number, quote:number) {
  const paid = orders-missed
  // All inputs are whole rupees. Use paise until the final display.
  const fee = price*10
  const net = (paid*fee-route*100)/100
  const kitchen = (paid*price*90-orders*quote*100)/100
  const minimum = Math.max(Math.ceil(route*100/fee), Math.ceil(orders*quote*100/(price*90)))
  const floor = paid ? Math.max(Math.ceil(route*10/paid), Math.ceil(orders*quote*100/(paid*90))) : null
  return {paid,net,kitchen,minimum,floor,aboveCap:minimum>batchSize,viable:paid>0 && net>0 && kitchen>0}
}

export type ResponseRow = [number,number,number]
export const header='previous_price,max_pickup_price,compulsory_fee'

export function parseSurvey(raw:string):ResponseRow[] {
  const [columns,...lines]=raw.trim().split(/\r?\n/)
  if (columns!==header || !lines.length || lines.length>2000) throw Error('Use the template header and 1–2,000 anonymous responses.')
  return lines.map((line,i)=>{
    const cells=line.split(',').map(v=>v.trim())
    const [paid,limit,required]=cells.map(Number)
    if (cells.length!==3 || cells.some(v=>!/^\d{1,4}$/.test(v)) || paid<1 || paid>5000 || limit>5000 || required>1)
      throw Error('Check row '+(i+2)+'. Use whole rupees and 1 or 0 for the compulsory fee.')
    return [paid,limit,required]
  })
}

export function results(rows:ResponseRow[],price:number) {
  const matches=rows.filter(([paid,limit])=>paid>price && limit>=price)
  const mandatory=rows.filter(r=>r[2]===1).length
  const gaps=matches.map(r=>r[0]-price).sort((a,b)=>a-b)
  const mid=Math.floor(gaps.length/2)
  return {matches:matches.length,mandatory,eligibleMandatory:matches.filter(r=>r[2]===1).length,
    median:gaps.length?(gaps[mid]+gaps[Math.floor((gaps.length-1)/2)])/2:null}
}
