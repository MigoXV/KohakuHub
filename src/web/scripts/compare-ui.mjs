import {chromium} from '@playwright/test';
import {mkdir} from 'node:fs/promises';

const browser=await chromium.launch({headless:true});
const output=process.env.KOHAKU_VISUAL_OUTPUT||'/tmp/kohaku-visual-final';
await mkdir(output,{recursive:true});
for(const [label,base]of [['vue',process.env.KOHAKU_BASELINE_URL],['react',process.env.KOHAKU_WEB_TEST_URL]]){
  if(!base)continue;
  const page=await browser.newPage({viewport:{width:1440,height:1000}});
  await page.route('https://mcp.figma.com/**',route=>route.fulfill({body:''}));
  await page.route('**/api/**',route=>{
    const path=new URL(route.request().url()).pathname;
    if(path.includes('whoami')||path.endsWith('/auth/me'))return route.fulfill({status:401,json:{detail:'Not authenticated'}});
    return route.fulfill({json:path==='/api/site-config'?{invitation_only:false}:[]});
  });
  for(const [name,path]of [['home','/'],['login','/login']]){
    await page.goto(base+path,{waitUntil:'networkidle'});
    await page.getByRole('heading',{name:name==='home'?'Welcome to KohakuHub':'Login to KohakuHub'}).waitFor();
    await page.screenshot({path:`${output}/${label}-${name}.png`,fullPage:true});
  }
  await page.close();
}
await browser.close();
console.log(output);
