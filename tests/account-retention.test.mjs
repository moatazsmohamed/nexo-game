// Actual checked-in Worker, D1Store and schema against a disposable SQLite :memory: DB.
// SQLite emulates D1's SQL calls; no Cloudflare binding, real accounts or production credentials.
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import worker from '../server/worker.ts'
import { TOKENS_PER_ACCOUNT } from '../server/types.ts'

const sqlite = await import('node:sqlite').catch(()=>null)
const withStore = async run => {
  const db = new sqlite.DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../server/schema.sql',import.meta.url),'utf8'))
  let failAccountDelete=false
  const env={
    PEPPER:'synthetic-only-not-a-real-secret',
    DB:{prepare(sql){return{bind(...params){return{
      async run(){
        if(failAccountDelete&&sql==='DELETE FROM accounts WHERE id = ?')throw Error('synthetic second delete failure')
        return db.prepare(sql).run(...params)
      },
      async first(){return db.prepare(sql).get(...params)??null},
      async all(){return{results:db.prepare(sql).all(...params)}},
    }}}}},
  }
  const call=async(method,path,body,token)=>{
    const res=await worker.fetch(new Request('https://synthetic.invalid'+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:JSON.stringify(body)}:{})}),env)
    expect(res.headers.get('Cache-Control')).toBe('no-store')
    return {status:res.status,body:await res.json()}
  }
  try{await run({db,call,fail:()=>{failAccountDelete=true}})}finally{db.close();vi.restoreAllMocks()}
}
const count=(db,query,...params)=>db.prepare(query).get(...params).n
describe.skipIf(!sqlite)('source-only account retention and deletion with real SQLite statements (Node 22.13+)',()=>{
  it('retains older rows without an automatic TTL, caps tokens, deletes only authenticated target and revokes code/all its tokens',async()=>{
    await withStore(async({db,call})=>{
      let now=1_000_000
      vi.spyOn(Date,'now').mockImplementation(()=>now++)
      const created=await call('POST','/api/accounts',{nickname:'Synthetic A'})
      const other=await call('POST','/api/accounts',{nickname:'Synthetic B'})
      expect(created.status).toBe(201);expect(other.status).toBe(201)
      const a=created.body,b=other.body
      const saved=JSON.stringify({version:2,xp:7})
      expect((await call('PUT','/api/progress',{save:saved,rev:0},a.token)).status).toBe(200)
      const old=db.prepare('SELECT * FROM accounts WHERE id=?').get(a.id)
      now+=30*365*24*60*60*1000
      expect((await call('GET','/api/progress',null,a.token)).body.save).toBe(saved)
      expect(db.prepare('SELECT * FROM accounts WHERE id=?').get(a.id)).toEqual(old)
      expect((await call('DELETE','/api/accounts',null,'f'.repeat(64))).status).toBe(401)
      expect(count(db,'SELECT count(*) n FROM accounts')).toBe(2)
      const deviceTokens=[a.token]
      for(let i=0;i<TOKENS_PER_ACCOUNT;i++){
        const joined=await call('POST','/api/accounts/session',{code:a.code})
        expect(joined.status).toBe(200);deviceTokens.push(joined.body.token)
      }
      expect(count(db,'SELECT count(*) n FROM tokens WHERE account_id=?',a.id)).toBe(TOKENS_PER_ACCOUNT)
      expect((await call('GET','/api/progress',null,a.token)).status).toBe(401)
      expect((await call('GET','/api/progress',null,deviceTokens[1])).status).toBe(200)
      const removed=await call('DELETE','/api/accounts',null,deviceTokens.at(-1))
      expect(removed).toEqual({status:200,body:{deleted:true}})
      expect(count(db,'SELECT count(*) n FROM accounts WHERE id=?',a.id)).toBe(0)
      expect(count(db,'SELECT count(*) n FROM tokens WHERE account_id=?',a.id)).toBe(0)
      for(const token of deviceTokens)expect((await call('GET','/api/progress',null,token)).status).toBe(401)
      expect((await call('POST','/api/accounts/session',{code:a.code})).status).toBe(404)
      expect((await call('GET','/api/progress',null,b.token)).status).toBe(200)
      expect(count(db,'SELECT count(*) n FROM accounts')).toBe(1)
      expect(count(db,'SELECT count(*) n FROM tokens WHERE account_id=?',b.id)).toBe(1)
    })
  })
  it('demonstrates why two sequential deletes are not atomic: second statement failure leaves account/code but removes tokens',async()=>{
    await withStore(async({db,call,fail})=>{
      const a=(await call('POST','/api/accounts',{nickname:'Synthetic C'})).body
      fail()
      await expect(call('DELETE','/api/accounts',null,a.token)).rejects.toThrow('synthetic second delete failure')
      expect(count(db,'SELECT count(*) n FROM accounts WHERE id=?',a.id)).toBe(1)
      expect(count(db,'SELECT count(*) n FROM tokens WHERE account_id=?',a.id)).toBe(0)
      expect((await call('GET','/api/progress',null,a.token)).status).toBe(401)
      expect((await call('POST','/api/accounts/session',{code:a.code})).status).toBe(200)
    })
  })
})
