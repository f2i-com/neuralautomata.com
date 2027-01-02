'use strict';
// Written after freezing E388…3206. The first 32 are reused diagnostics.
const row=(message,state,actor='unknown',primary='acknowledge',ask=false,detail={})=>
 ({message,plan:{state,actor,primary,ask,short:false,serious:false,...detail}});
const finish=(message,item,ask=true,more={})=>row(message,'complete','self','celebrate',ask,{item,sourceItem:item,work:/ing /.test(item.split(' ')[0]+' ')?item:'finishing '+item,...more});
module.exports=[
 finish('I just completed the bat census.', 'the bat census'),
 row('I almost completed the bat census.', 'denied'),
 finish('Finally finished polishing the brass telescope.', 'polishing the brass telescope'),
 row('Leon finished polishing the brass telescope.', 'complete','other','acknowledge',false,{item:'polishing the brass telescope',sourceItem:'polishing the brass telescope',who:'Leon',whoLower:'Leon',sourceWho:'Leon'}),
 finish('I got the recipe zine done. Please keep it short.', 'the recipe zine',true,{short:true}),
 row('Aunt Rita finished the recipe zine.', 'complete','other','acknowledge',false,{item:'the recipe zine',sourceItem:'the recipe zine',who:'Aunt Rita',whoLower:'Aunt Rita',sourceWho:'Aunt Rita'}),
 finish('My flood map is complete. Please do not ask anything.', 'your flood map',false,{sourceItem:'My flood map',implicit:true}),
 row('I’m hoping to finish the flood map by May.', 'possible'),
 finish('I finished editing the field recording. Be serious.', 'editing the field recording',true,{serious:true}),
 row('I finished editing the field recording. Nobody will play it. I just need to vent.', 'listen','self','empathise'),
 finish('The conservation grant is in the bag. I finished the proposal.', 'the proposal'),
 row('“I finished the proposal” appeared on the slide.', 'quoted')
];
