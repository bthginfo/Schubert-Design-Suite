import {expect,test,type Browser,type Page,type BrowserContext} from '@playwright/test';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
// Keep real authenticated sessions in worker memory. Repeated UI scenarios must
// not create a login burst or require weakening the production rate limiter.
const sessions=new Map<string,Awaited<ReturnType<BrowserContext['cookies']>>>();
async function finishLogin(page:Page){await page.waitForLoadState('networkidle');if(await page.locator('dialog.onboarding[open]').count()){await page.getByRole('button',{name:'Für später schließen',exact:true}).click();await expect(page.locator('dialog.onboarding')).toHaveCount(0);}}
export async function login(page:Page,role='OWNER',credentials?:{email:string;password:string}){
 const email=credentials?.email||process.env['TEST_'+role+'_EMAIL'],password=credentials?.password||process.env['TEST_'+role+'_PASSWORD'];
 if(!email||!password)throw Error('Synthetic role credentials missing: '+role);
 const cachePath='work/uat-sessions/'+createHash('sha256').update(email+password+(process.env.UAT_BASE_URL||'local')).digest('hex')+'.json';
 let cookies=sessions.get(email);if(!cookies)try{const saved=JSON.parse(await readFile(cachePath,'utf8'));if(Date.now()-saved.at<3600000)cookies=saved.cookies;}catch{}
 if(cookies){await page.context().addCookies(cookies);await page.goto('/');if(!new URL(page.url()).pathname.startsWith('/login')){await finishLogin(page);return;}sessions.delete(email);}
 await page.goto('/login');await page.waitForLoadState('networkidle');await page.getByLabel('E-Mail',{exact:false}).fill(email);await page.locator('#login-password').fill(password);
 const submit=async()=>{const answer=page.waitForResponse(r=>r.url().endsWith('/api/auth/sign-in/email')&&r.request().method()==='POST');await page.getByRole('button',{name:'Sicher anmelden',exact:true}).click();return answer;};
 let response=await submit();
 // A fast run over many roles may reach the real limit; wait it out exactly as a person would.
 if(response.status()===429){const wait=Math.min(60,Number(response.headers()['x-retry-after'])||60)+1;test.info().setTimeout(test.info().timeout+wait*1000);await expect(page.getByRole('alert')).toContainText('Zu viele Versuche');await page.waitForTimeout(wait*1000);response=await submit();}
 expect(response.status(),'Real login must pass without disabling its rate limit').toBe(200);await expect(page).not.toHaveURL(/\/login/);
 sessions.set(email,await page.context().cookies());
 await mkdir('work/uat-sessions',{recursive:true});await writeFile(cachePath,JSON.stringify({at:Date.now(),cookies:sessions.get(email)}),{mode:0o600});
 await finishLogin(page);
}
/** Until a page is alive its shell is closed to input. A person sees nothing happen; „fill“ would pass over such a field without a word. */
export async function alive(page:Page){await expect(page.locator('.app-shell')).toHaveAttribute('aria-busy','false');}
/** The feedback button is a company setting. Scenarios that need it switch it on here instead of depending on another file. */
export async function ensureFeedbackButton(browser:Browser){
 const context=await browser.newContext({baseURL:process.env.UAT_BASE_URL||'http://127.0.0.1:5173'}),page=await context.newPage();
 try{
  await login(page,'SUPERADMIN');await page.goto('/settings?tab=feedback');const toggle=page.getByLabel('Feedback-Button für das Team anzeigen');await expect(toggle).toBeVisible();
  if(!await toggle.isChecked()){await toggle.check();await page.getByRole('button',{name:'Einstellung speichern',exact:true}).click();await expect(page.getByRole('status').filter({hasText:'eingeschaltet'})).toBeVisible();}
 }finally{await context.close();}
}
