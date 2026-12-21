import {describe,expect,it} from 'vitest';
import {authErrorMessage} from '../apps/web/src/lib/client/auth-errors.js';

describe('Sign-in messages',()=>{
  it('explains wrong credentials, a short passphrase and a used link in German without revealing which part was wrong',()=>{
    expect(authErrorMessage(401,'INVALID_EMAIL_OR_PASSWORD')).toContain('E-Mail oder Passwort stimmt nicht');
    expect(authErrorMessage(400,'PASSWORD_TOO_SHORT')).toContain('mindestens 15 Zeichen');expect(authErrorMessage(400,'INVALID_TOKEN')).toContain('neuen');
  });
  it('names the waiting time of the rate limit',()=>{
    expect(authErrorMessage(429,undefined,'42')).toContain('42 Sekunden');expect(authErrorMessage(429,undefined,'240')).toContain('4 Minuten');expect(authErrorMessage(429,undefined,null)).toContain('eine Minute');
  });
  it('never passes an unknown English message on',()=>{expect(authErrorMessage(500,'SOMETHING_NEW')).toMatch(/^Die Anmeldung konnte gerade nicht/);});
});
