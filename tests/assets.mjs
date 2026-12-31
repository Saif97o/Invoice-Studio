import {readFileSync,existsSync,readdirSync} from 'node:fs'
import assert from 'node:assert/strict'
const repo=process.env.GITHUB_REPOSITORY?.split('/')[1]
const base=process.env.PAGES_BASE || (repo&&!repo.endsWith('.github.io')?'/'+repo+'/':'/')
const check=url=>{
 if(url.startsWith('data:'))return
 assert(url.startsWith(base),url)
 assert(existsSync('dist/'+url.slice(base.length)),url)
}
const html=readFileSync('dist/index.html','utf8')
for(const [,url] of html.matchAll(/(?:href|src)="([^"]+)"/g)){
 if(url.startsWith('#'))assert(html.includes('id="'+url.slice(1)+'"'))
 else check(url)
}
for(const name of readdirSync('dist/assets').filter(x=>x.endsWith('.css'))){
 for(const [,url] of readFileSync('dist/assets/'+name,'utf8').matchAll(/url\(["']?([^"')]+)/g))check(url)
}
console.log('All static links and assets verified at',base)
