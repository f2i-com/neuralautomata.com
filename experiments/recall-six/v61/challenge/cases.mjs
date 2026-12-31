// Independent probe material. Construct each expected answer from authored events.
// This module never imports the application, training program, or its generated data.
const cases=[];
function row(id,kind,question,expected='',context=[],approvals=[],extra={}){
  cases.push({id,kind,question,expected,history:context.map(x=>typeof x==='string'?[x,'Okay.']:x),approvals,...extra});
}
for (const [kind,questions] of Object.entries({
  greet:['hey','Hey!','hi there :)','hello','HELLO!!','heyy','G’day mate','Morning!','hiya 👋','yo, you around?','hey there, how ya going?','Gday :)'],
  thank:['Cheers for that','thanks heaps!!','Ta, that helped.','Thank you so much :)'],
  bye:['catch you later','seeya!','gotta dash, bye','night mate'],
  wellbeing:['How are you?','How’s it going?','You going alright?','how have you been lately?']
})){
  questions.forEach((q,i)=>row(kind+'-'+i,kind,q,'',kind==='thank'?[['Where does Peta live?','Peta lives in Ballarat.']]:[]));
}
// Follow the actual model's own replies. Keep prior inputs fixed even on a bad reply.
const chats=[
  ['hey :)','Having a bit of a rough arvo.',"Just listen for a sec, yeah?",'Cheers, I needed that.'],
  ['Hullo there','I finally got my pottery back from the kiln!',"It's a very wonky mug. What should I call it?",'haha nice, gotta run'],
  ['G’day! How are things?', 'Pretty good here, cheers.','Anyway, got any ideas for a rainy day indoors?', 'Something that doesn’t need a screen?'],
  ["Fancy a chat?", "I’ve got a new dog.", 'Little thing. He’s called Pepper.', 'What did I call him?'],
  ['Hi, quick question.','Nell lives in Wagga Wagga. Where does Nell live?', 'Cheers mate!','Okay, where does Nell live again?'],
  ['Hey, are you there?', 'I’m a bit bored.','Can we talk about gardening instead?', 'What would you plant first?']
];
chats.forEach((messages,i)=>messages.forEach((q,t)=>row('chat-'+i+'-'+t,'live',q,'',[],[],{chat:i,turn:t})));
let n=0;
function pair(type,q,a,b){
  const group='pair-'+(++n);
  for(const [side,[expected,claims,approvals=[]]] of [a,b].entries()){
    row(group+'-'+side,'fact',q,expected,claims,approvals,{type,group,side});
  }
}
pair('visible','Where does Fen live?',
 ['Bendigo',['Fen visited Geraldton but lives in Bendigo.']],
 ['Geraldton',['Fen visited Bendigo but lives in Geraldton.']]);
pair('visible','Who borrowed the kayak?',
 ['Bonnie',['Daryl lent Bonnie the kayak.']],
 ['Daryl',['Bonnie lent Daryl the kayak.']]);
pair('visible','Who lent the easel?',
 ['Kit',['Hugo borrowed the easel from Kit.']],
 ['Hugo',['Kit borrowed the easel from Hugo.']]);
pair('visible','What colour is it?',
 ['ochre',['The colour is not peach but ochre.']],
 ['peach',['The colour is not ochre but peach.']]);
pair('casual','So where’s Tess based these days?',
 ['Cairns',['Tess lives in Cairns.','Tess visited Gladstone.']],
 ['Gladstone',['Tess lives in Gladstone.','Tess visited Cairns.']]);
pair('casual','What about Asha?',
 ['Orange',['Dell lives in Dubbo. Asha lives in Orange.',['Where does Dell live?','Dubbo.']]],
 ['Grafton',['Dell lives in Dubbo. Asha lives in Grafton.',['Where does Dell live?','Dubbo.']]]);
pair('casual','Where do they live?',
 ['Karratha',['Pip is friends with Mo. Mo lives in Karratha.',['Who is Pip’s friend?','Mo.']]],
 ['Broome',['Pip is friends with Mo. Mo lives in Broome.',['Who is Pip’s friend?','Mo.']]]);
pair('casual',"And Bindi?",
 ['Townsville',['Len lives in Emerald. Bindi lives in Townsville.',['Where does Len live?','Emerald.']]],
 ['Bundaberg',['Len lives in Emerald. Bindi lives in Bundaberg.',['Where does Len live?','Emerald.']]]);
pair('boolean','Does Priya live in Ballina?',
 ['yes',['Priya lives in Ballina.']],
 ['no',['Priya lives in Nambour.']]);
pair('boolean','Is teal ruled out?',
 ['no',['The colour is teal, not sage.']],
 ['yes',['The colour is sage, not teal.']]);
pair('boolean','Does Darcy still live in Bunbury?',
 ['yes',[],['Darcy lives in Geraldton.','Actually, Darcy lives in Bunbury.']],
 ['no',[],['Darcy lives in Bunbury.','Actually, Darcy lives in Geraldton.']]);
pair('boolean','Does Eddie live in Albury?',
 ['no',[],['Eddie lives in Bathurst.']],
 ['yes',[],['Eddie lives in Albury.']]);
pair('corrected','Where does Mabli live?',
 ['Yamba',[],['Mabli lives in Mildura.','Actually, Mabli lives in Yamba.']],
 ['Mildura',[],['Mabli lives in Yamba.','Actually, Mabli lives in Mildura.']]);
pair('corrected','What instrument does Rafi play?',
 ['oboe',[],['Rafi plays the mandolin.','Actually, Rafi plays the oboe.']],
 ['mandolin',[],['Rafi plays the oboe.','Actually, Rafi plays the mandolin.']]);
pair('corrected','What is Rhea’s hobby?',
 ['rowing',[],['Rhea enjoys archery.','Actually, Rhea enjoys rowing.']],
 ['archery',[],['Rhea enjoys rowing.','Actually, Rhea enjoys archery.']]);
pair('corrected','What is Declan’s job?',
 ['plumber',[],['Declan is a botanist.','Actually, Declan is a plumber.']],
 ['botanist',[],['Declan is a plumber.','Actually, Declan is a botanist.']]);
pair('link','Where does Marlo’s friend live?',
 ['Albany',[],['Marlo is friends with Jazz. Jazz lives in Albany.']],
 ['Kalgoorlie',[],['Marlo is friends with Jazz. Jazz lives in Kalgoorlie.']]);
pair('link','Which pet does Finn’s friend have?',
 ['gecko',[],['Finn is friends with Alba. Alba has a gecko. Wynn has a ferret.']],
 ['ferret',[],['Finn is friends with Wynn. Alba has a gecko. Wynn has a ferret.']]);
pair('link','Where does Rocco’s friend’s friend live?',
 ['Geelong',[],['Rocco is friends with Fern. Fern is friends with Glenn. Glenn lives in Geelong.']],
 ['Sale',[],['Rocco is friends with Fern. Fern is friends with Glenn. Glenn lives in Sale.']]);
pair('link',"What instrument does Nessa's friend play?",
 ['tuba',[],['Nessa is friends with Lou. Lou plays the tuba. Izzy plays the harp.']],
 ['harp',[],['Nessa is friends with Lou. Lou plays the tuba. Izzy plays the harp.','Actually, Nessa is friends with Izzy.']]);
[
 ['Where does Corey live?'],
 ['What is Una’s job?',[],['Una lives in Bega.']],
 ['Where does Wally’s friend live?',[],['Wally is friends with Anita.']],
 ['What pet does Pru have?',['Pru is a baker.']],
 ['Where does Kirby live?', ['Kirby lives in Ayr.','Drew says Kirby lives in Brisbane.']],
 ['Where does Faye live?', ['Faye used to live in Mandurah.']],
 ['Where does Elliot live?', ['Elliot visited Katherine.']],
 ['Where do they live?', ['Tex is friends with Kylie.','Dom is friends with Bron.']],
 ['Who borrowed the tent?', ['Omar lent Caz the spade.']],
 ['Where does Quinn live?', ['Quinn no longer lives in Wodonga.']],
 ['Where would you say my cousin lives?', ['I have a cousin.']],
 ['Where does Amos live?', ['If Amos lived in Sydney, he would take the train.']]
].forEach(([q,h,m],i)=>row('unknown-'+i,'unknown',q,'',h,m));
export default cases;
