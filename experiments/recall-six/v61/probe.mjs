// Interactive development probes, deliberately outside the scored suites.
import {prepare,finish} from './chat.mjs';
import {workspace,generate} from '../core.mjs';
import {native} from './native.mjs';
const model=await native();
const w=await workspace();
const conversations=[
 ['hey','how are you?', 'pretty good, thanks', 'I went for a walk today', 'down to the beach', 'thanks heaps :)','bye'],
 ["hey mate, how's it going?",'doing well','What\'s your name?', 'what can you do?','Tell me a joke','another one'],
 ['Hi there!', "I've had a rough day", "I've been working", 'I just want to vent', 'thanks for listening'],
 ['hello','I am Kelsey', 'I like reading','how about you?'],
 ['hey', 'Leo lives in Perth.', 'Where does Leo live?', 'Actually, Leo lives in Hobart.', 'Where does Leo live now?','what about Mia?'],
 ['Mira is friends with Leo. Leo lives in Perth.', 'Where does Mira’s friend live?', 'thanks!'],
 ['It is not Friday but Monday. What is the day now?', 'Is Friday ruled out?', 'Is it Friday?'],
 ['who are you?'], ['yo'], ['how r u'], ['g’day mate'], ['hi :)'], ['hey there :D'], ["how's your day going?"], ['hey, what are you up to?'], ['hey hey'], ["how's it going?"], ['can we chat?'], ['what is my name?'], ['what is the capital of Australia?'], ['what day is it?']
];
for(const prompts of conversations){
  const history=[];
  for(const question of prompts){
    const t=await prepare({question,history,snapshot:w.snapshot()},'D');
    const raw=await generate(t,model);
    const a=await finish(t,raw,w.snapshot());
    console.log(question,' → ',raw.text, a.checked===raw.text?'':' | '+a.checked);
    history.push([question,a.checked||raw.text]);
  }
  console.log();
}
