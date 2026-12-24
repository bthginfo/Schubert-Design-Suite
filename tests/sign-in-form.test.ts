import {readFileSync,readdirSync} from 'node:fs';
import {describe,expect,it} from 'vitest';

const root=new URL('../apps/web/src/',import.meta.url),read=(path:string)=>readFileSync(new URL(path,root),'utf8');
/** Opening tags with their attributes and their place. Expressions in braces may contain `>` as in arrow functions. */
const opening=(name:string)=>new RegExp(`<${name}\\b((?:[^>{]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*)>`,'g');
const tags=(markup:string,name:string)=>[...markup.matchAll(opening(name))].map(match=>match[1]!);
/** A field that takes something secret, also where the text can be shown or a component draws it. */
const secret=/type="password"|type=\{[^}]*password|autocomplete="(?:current|new)-password"|\bid="[^"]*(?:password|secret|api-key)[^"]*"/;
const withSecrets=(readdirSync(root,{recursive:true}) as string[]).filter(path=>path.endsWith('.svelte')).map(path=>({path:path.replaceAll('\\','/'),markup:read(path)}))
  .filter(({markup})=>tags(markup,'input').some(tag=>secret.test(tag)));

/** Without script a form sends its fields itself. Whatever is secret must then travel in the body and never in the address, where logs and history keep it. */
describe('Secret fields',()=>{
  it('are found in every place that has them',()=>{
    expect(withSecrets.length).toBeGreaterThanOrEqual(17);
    for(const name of ['Auth','Account','Portal','SharedPlan','ActionDialog','UserManagement','IntegrationSettings'])expect(withSecrets.map(file=>file.path)).toContain(`lib/components/${name}.svelte`);
  });
  it.each(withSecrets)('$path never puts one into the address',({markup})=>{
    const forms=[...markup.matchAll(opening('form'))].map(match=>({attributes:match[1]!,from:match.index,to:markup.indexOf('</form>',match.index)}));
    for(const match of markup.matchAll(opening('input'))){
      if(!secret.test(match[1]!))continue;
      const form=forms.find(item=>item.from<match.index&&match.index<item.to);
      // Outside a form of its own the field has no name, so a form around the component cannot send it either.
      if(form)expect(form.attributes,match[1]!.trim()).toContain('method="post"');else expect(match[1]).not.toMatch(/\sname=/);
    }
  });
});

/** Pages whose password form already stands in the delivered page, so a person can type before any script has loaded. */
describe.each(['Auth','Account'])('Password form in %s',name=>{
  const markup=read(`lib/components/${name}.svelte`),forms=tags(markup,'form'),passwords=tags(markup,'input').filter(tag=>tag.includes('type="password"'));
  it('sends a password only in the body, never in the address',()=>{
    expect(passwords.length).toBeGreaterThan(0);expect(forms.length).toBeGreaterThan(0);for(const form of forms)expect(form).toContain('method="post"');
  });
  it('offers its button only once the page can answer',()=>{
    const buttons=tags(markup,'button').filter(tag=>/type="submit"|btn primary mt/.test(tag));expect(buttons).toHaveLength(forms.length);for(const button of buttons)expect(button).toMatch(/disabled=\{!ready\|\|/);
  });
  it('keeps what was typed: a directive would connect the value too late',()=>{
    for(const field of tags(markup,'input').filter(tag=>tag.includes('bind:')))expect(field).not.toMatch(/\suse:/);
  });
});
