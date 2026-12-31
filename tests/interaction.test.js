import {JSDOM} from 'jsdom'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('Invoice DOM workflow under a repository path',async()=>{
 const {window}=new JSDOM(readFileSync('index.html','utf8'),{url:'https://example.org/Invoice-Studio/#/settings'})
 Object.assign(globalThis,{window,document:window.document,localStorage:window.localStorage})
 window.scrollTo=()=>{}
 const get=s=>document.querySelector(s)
 const click=s=>get(s).click()
 const fill=(s,v)=>{get(s).value=v;get(s).dispatchEvent(new window.Event('input',{bubbles:true}))}
 const nav=p=>click('nav [data-page="'+p+'"]')
 const action=a=>click('[data-action="'+a+'"]')
 await import('../src/app.js')
 assert.ok(get('#set-name'))
 fill('#set-name','Studio 42');action('save-settings')
 nav('editor');fill('#customer','Test 01');fill('[data-key=description]','Print');fill('[data-key=qty]','3');fill('[data-key=price]','12500')
 assert.match(get('#preview').textContent,/37,500/)
 action('add-row');assert.equal(document.querySelectorAll('.item-row').length,2)
 click('.item-row:last-child .tiny');action('save')
 get('#proof').showModal=()=>get('#proof').open=true
 action('enlarge');assert.match(get('#proofPage').textContent,/Studio 42/)
 get('#proof').open=false
 nav('records');assert.match(get('#recordTable').textContent,/Test 01/)
 fill('#search','none');assert.equal(get('.records'),null)
 action('reset-filters');assert.ok(get('.records'))
 nav('dashboard');assert.ok(get('.chart'));nav('help');assert.ok(get('.guide'))
 nav('backup');assert.ok(get('[data-action=import]'))
 action('language');action('theme')
 assert.equal(document.documentElement.dir,'ltr')
 assert.equal(document.documentElement.dataset.theme,'dark')
 assert.equal(window.location.pathname,'/Invoice-Studio/')
 window.history.back();await new Promise(r=>window.addEventListener('hashchange',r,{once:true}))
 assert.ok(get('.guide'))
 window.close()
})
