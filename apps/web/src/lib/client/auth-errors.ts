/** The sign-in library answers in English; people read what to do next in German. */
const messages:Record<string,string>={
  INVALID_EMAIL_OR_PASSWORD:'E-Mail oder Passwort stimmt nicht. Bitte prüfen Sie beides oder setzen Sie das Passwort zurück.',
  INVALID_EMAIL:'Bitte eine gültige E-Mail-Adresse eingeben.',
  INVALID_PASSWORD:'Das bisherige Passwort stimmt nicht.',
  INVALID_TOKEN:'Der einmalige Link ist ungültig oder abgelaufen. Bitte fordern Sie einen neuen an.',
  TOKEN_EXPIRED:'Der einmalige Link ist abgelaufen. Bitte fordern Sie einen neuen an.',
  PASSWORD_TOO_SHORT:'Das Passwort braucht mindestens 15 Zeichen.',
  PASSWORD_TOO_LONG:'Das Passwort darf höchstens 128 Zeichen haben.',
  SESSION_EXPIRED:'Ihre Anmeldung ist abgelaufen. Bitte melden Sie sich erneut an.',
  SESSION_NOT_FRESH:'Bitte melden Sie sich für diese Änderung erneut an.',
};
export function authErrorMessage(status:number,code?:string,retryAfter?:string|null):string{
  if(status===429){const seconds=Math.ceil(Number(retryAfter));return `Zu viele Versuche in kurzer Zeit. Bitte ${seconds>0&&seconds<=90?`${seconds===1?'eine Sekunde':`${seconds} Sekunden`}`:seconds>90?`${Math.ceil(seconds/60)} Minuten`:'eine Minute'} warten und erneut versuchen.`;}
  if(code&&messages[code])return messages[code];
  if(status===401)return 'Ihre Anmeldung ist nicht mehr gültig. Bitte melden Sie sich erneut an.';
  return `Die Anmeldung konnte gerade nicht bearbeitet werden (${status}). Bitte versuchen Sie es erneut.`;
}
