import {expect,test,type Page} from '@playwright/test';

/** Holds back every script, as a slow connection does: the page can be read and typed into, but nothing answers yet. */
async function slowScripts(page:Page){
  let release=()=>{};const loaded=new Promise<void>(resolve=>{release=resolve;});
  await page.route('**/*',async route=>{if(route.request().resourceType()==='script')await loaded;await route.continue();});
  return release;
}
const email='nobody@example.invalid',password='typed before the page was ready';

test('What is typed before the page has loaded stays, and Enter never sends it with the address',async({page})=>{
  const opened:string[]=[];page.on('request',request=>{if(request.isNavigationRequest())opened.push(request.method()+' '+new URL(request.url()).pathname+new URL(request.url()).search);});
  const release=await slowScripts(page);
  await page.goto('/login',{waitUntil:'commit'});
  await page.locator('#login-email').pressSequentially(email);await page.locator('#login-password').pressSequentially(password);
  await page.locator('#login-password').press('Enter');
  await expect(page.locator('button[type=submit]')).toBeDisabled();
  await expect(page).toHaveURL(url=>url.pathname==='/login'&&url.search==='');
  release();
  await expect(page.getByRole('button',{name:'Sicher anmelden',exact:true})).toBeEnabled({timeout:45000});
  await expect(page.locator('#login-email')).toHaveValue(email);await expect(page.locator('#login-password')).toHaveValue(password);
  await page.getByLabel('Passwort anzeigen').check();
  await expect(page.locator('#login-password')).toHaveAttribute('type','text');await expect(page.locator('#login-password')).toHaveValue(password);
  // The stubbed answer keeps invented credentials away from the real sign-in and its rate limit.
  let sent:unknown=null;await page.route('**/api/auth/sign-in/email',route=>{sent=route.request().postDataJSON();return route.fulfill({status:401,contentType:'application/json',body:JSON.stringify({code:'INVALID_EMAIL_OR_PASSWORD'})});});
  await page.getByRole('button',{name:'Sicher anmelden',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('E-Mail oder Passwort stimmt nicht');
  expect(sent).toEqual({email,password});
  expect(opened).toEqual(['GET /login']);
});

test('A browser that sends the sign-in form by itself keeps the password out of the address',async({browser,baseURL})=>{
  const context=await browser.newContext({javaScriptEnabled:false,baseURL});
  try{
    const page=await context.newPage();await page.goto('/login');
    const form=page.locator('form:has(#login-password)');await expect(form).toHaveAttribute('method','post');
    await page.locator('#login-email').fill(email);await page.locator('#login-password').fill(password);await page.locator('#login-password').press('Enter');
    await expect(page).toHaveURL(url=>url.pathname==='/login'&&url.search==='');
  }finally{await context.close();}
});
