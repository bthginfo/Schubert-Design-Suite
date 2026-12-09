import {describe,it,expect} from 'vitest';
import {clarificationControls} from '@schubert/contracts';
import {alignClarifications} from './response-format.js';

const choice=(question:string)=>({question,kind:'choice' as const,options:['Poliert','Geschliffen']});
const length=(question:string)=>({question,kind:'length' as const,options:[]});

describe('Open questions keep their tap-to-answer control',()=>{
  it('keeps exact pairs unchanged',()=>{
    const aligned=alignClarifications(['Welche Oberfläche?','Wie breit ist der Stein?'],[length('Wie breit ist der Stein?'),choice('Welche Oberfläche?')]);
    expect(aligned.missingInputs).toEqual(['Welche Oberfläche?','Wie breit ist der Stein?']);
    expect(clarificationControls(aligned.missingInputs,aligned.clarifications).map(field=>field.kind)).toEqual(['choice','length']);
  });
  it('matches a question whose punctuation or capitals differ instead of falling back to free text',()=>{
    const aligned=alignClarifications(['Welche Oberfläche wünschen Sie – poliert oder geschliffen?'],[choice('welche Oberfläche wünschen Sie: poliert oder geschliffen')]);
    const [field]=clarificationControls(aligned.missingInputs,aligned.clarifications);
    expect(field).toMatchObject({kind:'choice',question:'Welche Oberfläche wünschen Sie – poliert oder geschliffen?',options:['Poliert','Geschliffen']});
  });
  it('pairs reworded questions by position only when both lists have the same length',()=>{
    const paired=alignClarifications(['Breite des Steins?','Oberfläche?'],[length('Wie breit soll der Stein werden?'),choice('Welche Oberfläche?')]);
    expect(paired.clarifications.map(item=>item.kind)).toEqual(['length','choice']);
    const unpaired=alignClarifications(['Breite des Steins?','Oberfläche?','Wortlaut?'],[choice('Welche Oberfläche?')]);
    expect(unpaired.clarifications).toEqual([]);
    expect(clarificationControls(unpaired.missingInputs,unpaired.clarifications).every(field=>field.kind==='text')).toBe(true);
  });
  it('still asks a question that only arrived with its control',()=>{
    const aligned=alignClarifications([],[choice('Welche Oberfläche?')]);
    expect(aligned.missingInputs).toEqual(['Welche Oberfläche?']);
    expect(aligned.clarifications).toHaveLength(1);
  });
});
