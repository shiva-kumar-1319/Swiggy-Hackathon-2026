import { expect, it } from 'vitest'
import { count, money, routeModel, results, parseSurvey, header } from '@/components/pilotModel'

it('formats fractional credit and one dish correctly',()=>{
  expect(money(63.3)).toBe('₹63.30')
  expect(money(1999)).toBe('₹1,999')
  expect(count(1,'dish','dishes')).toBe('1 dish')
  expect(count(0,'dish','dishes')).toBe('0 dishes')
})
it('requires both platform and kitchen to cover costs and respects the batch cap',()=>{
  expect(routeModel(69,320,40,0,60)).toMatchObject({minimum:47,net:-44,aboveCap:true,viable:false})
  expect(routeModel(100,320,40,0,80)).toMatchObject({net:80,kitchen:400,minimum:36,floor:89,viable:true})
  expect(routeModel(100,320,40,8,80)).toMatchObject({net:0,kitchen:-320,viable:false})
  expect(routeModel(100,320,40,40,80)).toMatchObject({floor:null,viable:false})
})
it('separates intent, savings and compulsory fee subgroups',()=>{
  const rows=parseSurvey(header+'\r\n140,99,1\r\n100,80,0\r\n95,100,1\r\n150,120,0\r\n')
  expect(results(rows,99)).toEqual({matches:2,median:46,mandatory:2,eligibleMandatory:1})
  expect(results(rows,150).median).toBeNull()
})
it('rejects malformed, extra or out-of-range data',()=>{
  for(const row of ['','100,,0','10,20,2','4,5,0,name','1,5001,0','=1,2,0']) {
    expect(()=>parseSurvey(header+'\n'+row)).toThrow()
  }
})
