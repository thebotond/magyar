import { expect, test } from 'vitest'
import { context, type Exchange } from './tutor'
const pair: Exchange = {message:'Szia!',reply:{reply_hu:'Szia, hogy vagy?',help_text:null,correction:null,suggestions:[]},support:'english'}
test('history includes recent complete pairs, no private notes', () => {
  const history = context(Array(9).fill(pair), 'Ő jól van.')
  expect(history).toHaveLength(12)
  expect(history[0]).toEqual({role:'user',text:'Szia!'})
  expect(history[11]).toEqual({role:'assistant',text:'Szia, hogy vagy?'})
})
test('history respects context budget', () => {
  const large = {...pair,message:'ő'.repeat(1200),reply:{...pair.reply,reply_hu:'ű'.repeat(1200)}}
  const history = context([large, large, large], 'á'.repeat(1200))
  expect(history).toHaveLength(4)
})
